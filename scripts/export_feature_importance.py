"""Copy a verified feature-importance analysis into the offline website; no model fits."""
from pathlib import Path
import hashlib
import json
import shutil

ROOT = Path(__file__).resolve().parents[1]


def main():
    site = ROOT / 'site'
    pointer = json.loads((ROOT / 'results/feature_importance/latest.json').read_text())
    folder = ROOT / pointer['directory']
    data = json.loads((folder / 'feature-importance.json').read_text())
    analysis = data['analysis']
    display = json.loads((site / 'downloads/explorer-data.json').read_text())
    if analysis['status'] != 'complete' or not analysis['protected_inputs_unchanged']:
        raise ValueError('The importance analysis has not completed its integrity checks.')
    if analysis['models_directory'] != display['meta']['position_model_directory'] or analysis['search_directory'] != display['meta']['parameter_search_directory']:
        raise ValueError('Importance and displayed models are from different experiments.')
    cohort_sha = hashlib.sha256((site / 'downloads/reconciled-position-cohort.csv').read_bytes()).hexdigest()
    if cohort_sha != analysis['cohort_dataset_sha256']:
        raise ValueError('Importance and displayed records differ.')
    for path, digest in analysis['input_sha256'].items():
        if hashlib.sha256((ROOT / path).read_bytes()).hexdigest() != digest:
            raise ValueError(f'An inspected model/input changed: {path}')
    graph_dir = site / 'downloads/feature-importance'
    graph_dir.mkdir(exist_ok=True)
    for path in folder.glob('*'):
        if path.suffix in {'.png', '.pdf'}:
            shutil.copyfile(path, graph_dir / path.name)
    for name in ['coefficients.csv', 'neural-permutation-summary.csv', 'neural-permutation-repeats.csv',
                 'fold-verification.json', 'manifest.json']:
        shutil.copyfile(folder / name, graph_dir / name)
    data['source_directory'] = pointer['directory']
    text = json.dumps(data, ensure_ascii=False, allow_nan=False, separators=(',', ':')).replace('<', '\\u003c')
    (site / 'assets/feature-importance-data.js').write_text('window.FOOTBALL_FEATURE_IMPORTANCE = ' + text + ';\n')
    (graph_dir / 'feature-importance.json').write_text(json.dumps(data, indent=2, allow_nan=False) + '\n')
    print(f'Exported 4 coefficient heatmaps and 2 held-out neural permutation plots: {analysis["records"]:,} records.')


if __name__ == '__main__':
    main()
