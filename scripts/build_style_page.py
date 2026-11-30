"""Rebuild the portable style map from saved data, without importing or fitting models."""
from pathlib import Path
import json

ROOT = Path(__file__).resolve().parents[1]


def main():
    site = ROOT / 'site'
    saved = (site / 'assets/whoscored-styles-data.js').read_text()
    encoded = saved.split(' = ', 1)[1].rsplit(';', 1)[0]
    json.loads(encoded)
    # Self-contained, portable map alongside the study outputs, including Plotly.
    html = (site / 'whoscored-styles.html').read_text()
    html = html.replace('<link rel="stylesheet" href="whoscored-styles.css">',
                        '<style>' + (site / 'whoscored-styles.css').read_text() + '</style>')
    scripts = {
        'assets/plotly.min.js': (site / 'assets/plotly.min.js').read_text(),
        'assets/whoscored-styles-data.js': 'window.WHOSCORED_STYLES = ' + encoded + ';',
        'whoscored-styles.js': (site / 'whoscored-styles.js').read_text(),
    }
    for path, code in scripts.items():
        html = html.replace(f'<script defer src="{path}"></script>', '')
        html = html.replace('</body>', '<script>' + code.replace('</script', '<\\/script') + '</script></body>')
    html = html.replace('href="visual.html', 'href="../../site/visual.html')
    html = html.replace('href="downloads/', 'href="../../site/downloads/')
    html = html.replace('href="../notebooks/', 'href="../../notebooks/')
    html = html.replace('href="../results/player_styles/', 'href="../player_styles/')
    output = ROOT / 'results/player_styles_whoscored/player_styles_umap.html'
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(html)
    return output


if __name__ == '__main__':
    print(main())
