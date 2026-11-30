"""Inspect saved position models and reproduce held-out neural permutation importance.

Original datasets, trained pipelines and evaluation outputs are read-only. The neural
outer-fold fits are reconstructed solely to inspect their held-out predictions; every
unperturbed probability must reproduce the archived outer-fold evidence first.
"""
from __future__ import annotations

import argparse
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
from time import perf_counter
import warnings

import joblib
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.colors import TwoSlopeNorm
import numpy as np
import pandas as pd
import sklearn
from sklearn.base import clone
from sklearn.exceptions import ConvergenceWarning
from sklearn.neural_network import MLPClassifier
from threadpoolctl import threadpool_limits

ROOT = Path(__file__).resolve().parents[1]
CLASSES = ['DF', 'MF', 'FW']
LABELS = {'Sh_p90': 'Shots', 'SoT_p90': 'Shots on target', 'Gls_p90': 'Goals',
    'Ast_p90': 'Assists', 'Crs_p90': 'Crosses', 'Int_p90': 'Interceptions',
    'TklW_p90': 'Tackles won', 'foulGiven_p90': 'foulGiven (source)',
    'foulCommitted_p90': 'foulCommitted (source)', 'Off_p90': 'Offsides',
    'CrdY_p90': 'Yellow cards', 'Age': 'Age', 'key_passes_p90': 'Key passes',
    'passes_p90': 'Passes', 'accurate_passes_p90': 'Accurate passes',
    'pass_completion_pct': 'Pass completion', 'long_balls_p90': 'Long balls',
    'successful_dribbles_p90': 'Successful dribbles', 'aerial_duels_won_p90': 'Aerial duels won',
    'clearances_p90': 'Clearances', 'blocks_p90': 'Blocks',
    'dispossessions_p90': 'Dispossessions', 'poor_controls_p90': 'Poor controls'}


def sha(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def read(path):
    return json.loads(Path(path).read_text())


def write(path, value):
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    Path(path).write_text(json.dumps(value, indent=2, allow_nan=False) + '\n')


def protected_hashes():
    files = []
    for folder in ['position_models', 'position_models_reconciled', 'hyperparameter_search',
                   'hyperparameter_search_reconciled', 'position_reconciliation']:
        files.extend(p for p in (ROOT / 'results' / folder).rglob('*')
                     if p.is_file() and p.suffix in {'.csv', '.json', '.joblib'})
    files.extend((ROOT / 'notebooks').glob('*.ipynb'))
    return {p.relative_to(ROOT).as_posix(): sha(p) for p in files}


def coefficient_table(pipeline, kind, features, version):
    """Signed standardized weights; center logits to remove softmax common offsets."""
    coef = np.array(pipeline[-1].coef_, dtype=float)
    if coef.shape != (3, len(features)) or pipeline.n_features_in_ != len(features):
        raise ValueError('Unexpected coefficient dimensions or feature order.')
    if kind == 'logistic':
        if list(pipeline[-1].classes_) != [0, 1, 2]:
            raise ValueError('Unexpected classifier output order.')
        shown = coef - coef.mean(axis=0, keepdims=True)
    else:
        shown = coef.copy()
    scaler = pipeline.named_steps['standardscaler']
    rows = []
    for index, feature in enumerate(features):
        for position, label in enumerate(CLASSES):
            rows.append({'version': version, 'model': kind, 'feature': feature,
                'label': LABELS[feature], 'position': label,
                'standardized_coefficient': float(coef[position, index]),
                'display_coefficient': float(shown[position, index]),
                'training_scale': float(scaler.scale_[index]),
                'raw_unit_coefficient': float(coef[position, index] / scaler.scale_[index])})
    return pd.DataFrame(rows)


def shuffle_importance(pipeline, X, valid, repeats, seed, fold):
    """Permute held-out columns only; pair shuffles across the two NN procedures."""
    with threadpool_limits(limits=1):
        predicted = pipeline.predict_proba(X).argmax(axis=1)
        base_correct = int(valid[np.arange(len(X)), predicted].sum())
        rows = []
        for column in range(X.shape[1]):
            changed = X.copy()
            for repeat in range(repeats):
                rng = np.random.default_rng(np.random.SeedSequence([seed, fold, column, repeat]))
                changed[:, column] = X[rng.permutation(len(X)), column]
                predicted = pipeline.predict_proba(changed).argmax(axis=1)
                permuted_correct = int(valid[np.arange(len(X)), predicted].sum())
                rows.append({'fold': fold, 'feature_index': column, 'repeat': repeat,
                    'records': len(X), 'baseline_correct': base_correct,
                    'permuted_correct': permuted_correct,
                    'drop_pp': 100 * (base_correct - permuted_correct) / len(X)})
            changed[:, column] = X[:, column]
    return pd.DataFrame(rows)


def pool_permutations(details, features):
    """Pool counts across folds for each repeat before estimating shuffle variability."""
    pooled = details.groupby(['feature_index', 'repeat'])[
        ['records', 'baseline_correct', 'permuted_correct']].sum()
    pooled['drop_pp'] = 100 * (pooled.baseline_correct - pooled.permuted_correct) / pooled.records
    output = []
    for index, feature in enumerate(features):
        values = pooled.loc[index, 'drop_pp']
        folds = details[details.feature_index.eq(index)].groupby('fold').drop_pp.mean()
        output.append({'feature': feature, 'label': LABELS[feature],
            'mean_drop_pp': float(values.mean()), 'shuffle_std_pp': float(values.std(ddof=1)),
            'fold_std_pp': float(folds.std(ddof=1)), 'minimum_shuffle_drop_pp': float(values.min()),
            'maximum_shuffle_drop_pp': float(values.max())})
    return output


def save_figures(folder, coefficients, neural, features, repeats):
    plt.rcParams.update({'font.size': 11, 'axes.spines.top': False, 'axes.spines.right': False,
                         'pdf.fonttype': 42, 'svg.fonttype': 'none'})
    for version in ['fixed', 'tuned']:
        for kind in ['linear', 'logistic']:
            table = coefficients[(coefficients.version == version) & coefficients.model.eq(kind)]
            matrix = table.pivot(index='feature', columns='position', values='display_coefficient').loc[features, CLASSES].to_numpy()
            limit = max(float(np.max(np.abs(matrix))), 1e-9)
            fig, ax = plt.subplots(figsize=(8.5, 10.2), layout='constrained')
            image = ax.imshow(matrix, cmap='RdBu', norm=TwoSlopeNorm(0, -limit, limit), aspect='auto')
            ax.set(xticks=range(3), xticklabels=CLASSES, yticks=range(len(features)),
                   yticklabels=[LABELS[f] for f in features])
            ax.xaxis.tick_top()
            ax.tick_params(axis='x', labelsize=14, length=0, pad=10)
            ax.tick_params(axis='y', length=0)
            for row in range(len(features)):
                for col in range(3):
                    ax.text(col, row, f'{matrix[row,col]:+.2f}', ha='center', va='center',
                            color='white' if abs(matrix[row,col]) > .55*limit else '#18201b', fontsize=9)
            title = 'Linear regression' if kind == 'linear' and version == 'fixed' else 'Multi-task elastic net' if kind == 'linear' else 'Logistic regression'
            ax.set_title(f'{title} · {version} advanced model\n23 predictors · signed weights per training SD', pad=25, fontsize=15)
            unit = 'Position-share score before clipping / normalization' if kind == 'linear' else 'Class logit relative to the three-class mean'
            bar = fig.colorbar(image, ax=ax, shrink=.65, pad=.04)
            bar.set_label(unit)
            name = folder / f'{kind}-{version}-heatmap'
            fig.savefig(name.with_suffix('.png'), dpi=180)
            fig.savefig(name.with_suffix('.pdf'))
            plt.close(fig)
        rows = sorted(neural[version]['features'], key=lambda row: row['mean_drop_pp'])
        fig, ax = plt.subplots(figsize=(9.5, 10.2), layout='constrained')
        ax.barh([r['label'] for r in rows], [r['mean_drop_pp'] for r in rows],
            xerr=[r['shuffle_std_pp'] for r in rows], capsize=3,
            color=['#397f67' if r['mean_drop_pp'] >= 0 else '#ae7145' for r in rows],
            error_kw={'elinewidth': 1, 'ecolor': '#253b32'})
        ax.axvline(0, color='#7a8a82', linewidth=.8)
        ax.set_xlabel('Drop in any-listed accuracy (percentage points)')
        ax.set_title(f'Neural network · {version} procedure\n5 player-grouped outer folds · {repeats} shuffles per feature\nWhiskers: ±1 shuffle SD, not a confidence interval', fontsize=14)
        ax.grid(axis='x', alpha=.15)
        name = folder / f'neural-{version}-permutation'
        fig.savefig(name.with_suffix('.png'), dpi=180)
        fig.savefig(name.with_suffix('.pdf'))
        plt.close(fig)


def run(repeats=20, seed=20261130, resume=None):
    started = perf_counter()
    active = read(ROOT / 'results/position_experiments/latest.json')
    if active['status'] != 'complete':
        raise ValueError('Complete the position experiment first.')
    model_root, search_root = [ROOT / active[key] for key in ['models_directory', 'search_directory']]
    search_manifest = read(search_root / 'manifest.json')
    if sklearn.__version__ != search_manifest['versions']['scikit-learn']:
        raise ValueError('Use the evaluated scikit-learn version to reconstruct saved folds.')
    frame = pd.read_csv(model_root / 'comparison_dataset.csv')
    features = read(search_root / 'neural/model_metadata.json')['features']
    split = read(search_root / 'split_manifest.json')
    if split['row_ids'] != frame.official_source_row.tolist():
        raise ValueError('Saved split and cohort row identities differ.')
    X = frame[features].to_numpy(dtype=float)
    positions = frame.Pos.str.split(',').map(lambda labels: [s.strip() for s in labels])
    valid = np.array([[label in values for label in CLASSES] for values in positions])
    labels = [[CLASSES.index(label) for label in values] for values in positions]
    templates = {}
    inputs = [model_root / 'comparison_dataset.csv', search_root / 'split_manifest.json',
              search_root / 'neural/results.json', search_root / 'neural/out_of_fold_predictions.csv']
    for version, folder, name in [('fixed', model_root, 'advanced_pipeline'), ('tuned', search_root, 'selected_pipeline')]:
        templates[version] = {}
        for kind in ['linear', 'logistic', 'neural']:
            path = folder / kind / (name + '.joblib')
            meta_path = folder / kind / ('advanced_pipeline.json' if version == 'fixed' else 'model_metadata.json')
            meta = read(meta_path)
            if meta['features'] != features or meta['pipeline_sha256'] != sha(path):
                raise ValueError('Saved pipeline checksum or feature order differs.')
            templates[version][kind] = joblib.load(path)
            inputs.extend([path, meta_path])
    inputs.append(Path(__file__))
    input_hashes = {p.relative_to(ROOT).as_posix(): sha(p) for p in inputs}
    signature = hashlib.sha256(json.dumps({'inputs': input_hashes, 'repeats': repeats, 'seed': seed}, sort_keys=True).encode()).hexdigest()
    folder = Path(resume) if resume else ROOT / 'results/feature_importance' / datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ')
    folder = folder.resolve()
    folder.relative_to(ROOT)
    folder.mkdir(parents=True, exist_ok=True)
    if resume and read(folder / 'manifest.json')['signature'] != signature:
        raise ValueError('Inputs or analysis settings changed; start a fresh run.')
    protected = protected_hashes()
    manifest = {'status': 'running', 'signature': signature, 'records': len(frame),
        'models_directory': active['models_directory'], 'search_directory': active['search_directory'],
        'cohort_dataset_sha256': sha(model_root / 'comparison_dataset.csv'), 'features': features,
        'class_order': CLASSES, 'repeats': repeats, 'permutation_seed': seed, 'outer_folds': len(split['outer']),
        'input_sha256': input_hashes, 'versions': search_manifest['versions'],
        'coefficient_scope': 'Existing full-data fixed advanced / selected full-data pipelines. Intercepts excluded.',
        'neural_scope': 'Reconstructed saved outer-fold fixed / nested-selected models; no new parameter search.',
        'permutation_metric': 'Any-listed accuracy: a predicted DF/MF/FW label matches any recorded label.',
        'uncertainty': 'SD across repeated pooled-fold shuffles, not a confidence interval or model-seed uncertainty.'}
    write(folder / 'manifest.json', manifest)
    coefficients = pd.concat([coefficient_table(templates[v][k], k, features, v)
        for v in ['fixed', 'tuned'] for k in ['linear', 'logistic']], ignore_index=True)
    coefficients.to_csv(folder / 'coefficients.csv', index=False)
    saved = pd.read_csv(search_root / 'neural/out_of_fold_predictions.csv')
    neural_results = read(search_root / 'neural/results.json')
    neural, all_details, fold_evidence = {}, [], []
    for version, arm in [('fixed', 'Fixed advanced'), ('tuned', 'Nested tuned')]:
        expected = saved[saved.arm.eq(arm)].reset_index(drop=True)
        if expected.official_source_row.tolist() != frame.official_source_row.tolist():
            raise ValueError('Archived neural predictions have different identities/order.')
        details = []
        base_correct = 0
        for outer in split['outer']:
            fold = outer['fold']
            train, test = np.array(outer['train_rows']), np.array(outer['test_rows'])
            if set(frame.source_player_id.iloc[train]) & set(frame.source_player_id.iloc[test]):
                raise ValueError('A player crosses this inspection split.')
            cache = folder / f'{version}-fold-{fold}'
            cache.mkdir(exist_ok=True)
            pipeline = clone(templates[version]['neural'])
            if version == 'tuned':
                config = dict(neural_results['outer_fold_selected_configs'][fold - 1])
                config.pop('estimator')
                config['hidden_layer_sizes'] = tuple(config['hidden_layer_sizes'])
                pipeline.steps[-1] = (pipeline.steps[-1][0], MLPClassifier(**config, early_stopping=False, random_state=42))
            if (cache / 'pipeline.joblib').exists():
                pipeline = joblib.load(cache / 'pipeline.joblib')
                fit_info = read(cache / 'fit.json')
            else:
                expanded = [row for row in train for _ in labels[row]]
                y = [label for row in train for label in labels[row]]
                fit_started = perf_counter()
                with threadpool_limits(limits=1), warnings.catch_warnings(record=True) as caught:
                    warnings.simplefilter('always')
                    pipeline.fit(X[expanded], y)
                fit_info = {'fit_seconds': perf_counter()-fit_started,
                    'convergence_warnings': sum(issubclass(w.category, ConvergenceWarning) for w in caught)}
                joblib.dump(pipeline, cache / 'pipeline.joblib')
                write(cache / 'fit.json', fit_info)
            with threadpool_limits(limits=1):
                probabilities = pipeline.predict_proba(X[test])
            archived = expected[['p_DF', 'p_MF', 'p_FW']].to_numpy()[test]
            np.testing.assert_allclose(probabilities, archived, atol=1e-9, rtol=1e-9)
            correct = int(valid[test][np.arange(len(test)), probabilities.argmax(axis=1)].sum())
            base_correct += correct
            if (cache / 'permutations.csv').exists():
                table = pd.read_csv(cache / 'permutations.csv')
            else:
                table = shuffle_importance(pipeline, X[test], valid[test], repeats, seed, fold)
                table.to_csv(cache / 'permutations.csv', index=False)
            if len(table) != len(features)*repeats or not table.baseline_correct.eq(correct).all():
                raise ValueError('Permutation checkpoint does not match the saved fold.')
            details.append(table)
            fold_evidence.append({'version': version, 'fold': fold, 'records': len(test),
                'baseline_correct': correct, 'maximum_probability_difference': float(np.max(np.abs(probabilities-archived))),
                'pipeline_sha256': sha(cache / 'pipeline.joblib'), **fit_info})
            print(f'{version}: fold {fold}/5 verified; {len(table)} held-out permutations complete', flush=True)
        table = pd.concat(details, ignore_index=True)
        table['version'] = version
        all_details.append(table)
        key = 'fixed_cv' if version == 'fixed' else 'nested_cv'
        if not np.isclose(base_correct/len(frame), neural_results[key]['any_position_accuracy'], atol=1e-12):
            raise ValueError('Reconstructed neural accuracy differs from the original run.')
        neural[version] = {'baseline_accuracy': base_correct/len(frame),
            'baseline_correct': base_correct, 'records': len(frame),
            'features': pool_permutations(table, features)}
    pd.concat(all_details, ignore_index=True).to_csv(folder / 'neural-permutation-repeats.csv', index=False)
    summary = pd.DataFrame([{'version': v, **row} for v in neural for row in neural[v]['features']])
    summary.to_csv(folder / 'neural-permutation-summary.csv', index=False)
    write(folder / 'fold-verification.json', fold_evidence)
    payload = {'records': len(frame), 'features': [{'key': f, 'label': LABELS[f]} for f in features],
        'class_order': CLASSES, 'neural': neural, 'coefficients': {}, 'analysis': manifest}
    for version in ['fixed', 'tuned']:
        payload['coefficients'][version] = {}
        for kind in ['linear', 'logistic']:
            rows = coefficients[coefficients.version.eq(version) & coefficients.model.eq(kind)]
            payload['coefficients'][version][kind] = {
                'estimator': type(templates[version][kind][-1]).__name__,
                'matrix': rows.pivot(index='feature', columns='position', values='display_coefficient').loc[features, CLASSES].to_numpy().tolist()}
    save_figures(folder, coefficients, neural, features, repeats)
    if protected_hashes() != protected:
        raise AssertionError('An original result, pipeline, dataset or notebook changed during inspection.')
    manifest.update(status='complete', protected_inputs_unchanged=True, protected_file_count=len(protected),
        completed_at_utc=datetime.now(timezone.utc).isoformat(), elapsed_wall_seconds=perf_counter()-started,
        fold_probability_tolerance=1e-9)
    write(folder / 'manifest.json', manifest)
    payload['analysis'] = manifest
    write(folder / 'feature-importance.json', payload)
    write(ROOT / 'results/feature_importance/latest.json', {'directory': folder.relative_to(ROOT).as_posix()})
    print(f'COMPLETE: {folder}', flush=True)
    return folder


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--repeats', type=int, default=20)
    parser.add_argument('--seed', type=int, default=20261130)
    parser.add_argument('--resume', type=Path)
    args = parser.parse_args()
    if args.repeats < 2:
        parser.error('At least two shuffles are needed to report variability.')
    run(args.repeats, args.seed, args.resume)
