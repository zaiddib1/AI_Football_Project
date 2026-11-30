"""Build a photography-led static edition without overwriting concurrent main-page edits."""
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
SITE = ROOT/'site'
ICONS = '''<svg class="icon-defs" aria-hidden="true" xmlns="http://www.w3.org/2000/svg"><symbol id="icon-chart" viewBox="0 0 24 24"><path d="M4 4v16h16M8 15v-4m5 4V7m5 8v-6"/></symbol><symbol id="icon-clock" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3 2"/></symbol><symbol id="icon-pitch" viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 12h18M8 3v4h8V3m-8 18v-4h8v4"/><circle cx="12" cy="12" r="3"/></symbol><symbol id="icon-people" viewBox="0 0 24 24"><circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2m2-15a3 3 0 0 1 0 6m2 9v-2a6 6 0 0 0-3-5"/></symbol><symbol id="icon-jersey" viewBox="0 0 24 24"><path d="m8 3-6 4 3 5 3-2v11h8V10l3 2 3-5-6-4a4 4 0 0 1-8 0Z"/></symbol></svg>'''


def integrate_whoscored_styles():
    """Patch only our visual edition, never the concurrently edited main files."""
    target = SITE/'visual.html'
    html = target.read_text()
    if 'id="styles-source"' in html:
        return
    start = html.index('    <section id="panel-styles"')
    opening_end = html.index('>', start) + 1
    end = html.index('</section>', opening_end)
    content = html[opening_end:end]
    addition = '''
      <div class="style-source-picker"><label>Clustering data<select id="styles-source"><option value="whoscored">WhoScored · 21 statistics · updated</option><option value="original">Original CSV · 10 statistics</option></select></label><p>The updated map adds passing, creativity, dribbling, aerial and defensive statistics. The original map remains available for comparison and player stories.</p></div>
      <div id="whoscored-style-view"><p><a href="whoscored-styles.html" target="_blank" rel="noopener">Open the updated WhoScored map in its own tab</a></p><iframe id="whoscored-style-frame" src="whoscored-styles.html?embed=1" title="Updated WhoScored player-style clustering" loading="lazy"></iframe></div>
      <div id="original-style-view" hidden>'''
    html = html[:opening_end] + addition + content + '\n      </div>\n    ' + html[end:]
    if 'src="visual-whoscored.js"' not in html:
        html = html.replace('</body>', '<script defer src="visual-whoscored.js"></script>\n</body>')
    target.write_text(html)


def main():
    html = (SITE/'index.html').read_text()
    html = html.replace('href="styles.css"','href="visual-base.css"')
    if 'href="visuals.css"' not in html:
        html = html.replace('<link rel="stylesheet" href="visual-base.css">',
                            '<link rel="stylesheet" href="visual-base.css">\n  <link rel="stylesheet" href="visuals.css">')
    html = html.replace('src="app.js"','src="visual-app.js"')
    if 'id="icon-chart"' not in html:
        html = html.replace('<body>','<body>\n'+ICONS,1)
    if 'class="visual-intro"' not in html:
        start = html.index('    <section class="page-intro"')
        end = html.index('</section>',start)+len('</section>')
        intro = html[start:end]
        html = html[:start]+'''<div class="visual-intro">\n'''+intro+'''
    <figure class="photo-scene"><img src="assets/photos/stadium.webp" width="1800" height="1280" alt="An illuminated football stadium viewed from above" fetchpriority="high"><figcaption>From the pitch to the player profile</figcaption></figure></div>'''+html[end:]
    if 'class="case-photo-banner"' not in html:
        marker = '<section id="panel-cases" role="tabpanel" aria-labelledby="tab-cases" class="view" hidden>'
        html = html.replace(marker,marker+'''
      <div class="case-photo-banner"><img src="assets/photos/football.webp" width="1200" height="1600" alt="A football on a green pitch" loading="lazy"><div><span>Behind the statistics</span><h2>15 players. Different stories.</h2><p>Profiles, comparisons and model predictions from the saved records.</p></div></div>''')
    icon_map = {'models':'chart','importance':'chart','runtime':'clock','styles':'pitch','cases':'people'}
    def decorate(match):
        start,view,label = match.groups()
        if '<svg' in label:return match.group(0)
        return start+f'<svg class="icon" aria-hidden="true"><use href="#icon-{icon_map[view]}"/></svg>'+label+'</button>'
    html = re.sub(r'(<button[^>]*data-view="(models|importance|runtime|styles|cases)"[^>]*>)(.*?)</button>',decorate,html)
    if 'id="visual-photo-credits"' not in html:
        html = html.replace('<h3>Reproducibility</h3>', '<h3 id="visual-photo-credits">Photography</h3><p>Photos by <a href="https://unsplash.com/photos/wnmtuxbOuAs" target="_blank" rel="noreferrer">Willian Justen de Vasconcellos</a> and <a href="https://unsplash.com/photos/kl6VSadl5mA" target="_blank" rel="noreferrer">Joshua Hoehne</a> / Unsplash.</p><h3>Reproducibility</h3>', 1)
    script = (SITE/'app.js').read_text()
    if 'class="case-avatar"' not in script:
        script = script.replace('return `<article class="case-card"><div><h3>',
            'return `<article class="case-card"><div><span class="case-avatar" aria-hidden="true"><svg class="icon"><use href="#icon-jersey"/></svg></span><h3>',1)
    (SITE/'visual.html').write_text(html)
    (SITE/'visual-app.js').write_text(script)
    (SITE/'visual-base.css').write_text((SITE/'styles.css').read_text())
    integrate_whoscored_styles()
    print(SITE/'visual.html')


if __name__=='__main__':
    main()
