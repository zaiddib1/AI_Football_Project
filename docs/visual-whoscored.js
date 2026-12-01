/* Keep the new default map separate from the preserved CSV case-study snapshot. */
(() => {
  let selector = document.getElementById('styles-source');
  if (!selector) {
    const panel = document.getElementById('panel-styles');
    if (!panel) return;
    const original = document.createElement('div');
    original.id = 'original-style-view'; original.hidden = true;
    original.append(...panel.childNodes);
    panel.append(original);
    const intro = document.createElement('div');
    intro.innerHTML = `<div class="style-source-picker"><label>Clustering data<select id="styles-source"><option value="whoscored">WhoScored · 21 statistics · updated</option><option value="original">Original CSV · 10 statistics</option></select></label><p>The updated map adds passing, creativity, dribbling, aerial and defensive statistics. The original map remains available for comparison and player stories.</p></div><div id="whoscored-style-view"><p><a href="whoscored-styles.html" target="_blank" rel="noopener">Open the updated WhoScored map in its own tab</a></p><iframe id="whoscored-style-frame" src="whoscored-styles.html?embed=1" title="Updated WhoScored player-style clustering" loading="lazy"></iframe></div>`;
    panel.prepend(...intro.childNodes);
    selector = document.getElementById('styles-source');
  }
  if (!selector) return;
  const sheet = document.createElement('link');sheet.rel='stylesheet';sheet.href='whoscored-bridge.css';document.head.append(sheet);
  const frame = document.getElementById('whoscored-style-frame');
  const choose = source => {
    selector.value = source;
    document.getElementById('whoscored-style-view').hidden = source !== 'whoscored';
    document.getElementById('original-style-view').hidden = source !== 'original';
    requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
  };
  selector.addEventListener('change',() => choose(selector.value));
  // Case narratives and source_row IDs intentionally retain the original fit.
  document.getElementById('case-open-map')?.addEventListener('click',() => choose('original'));
  window.addEventListener('message',event => {
    if (event.source !== frame.contentWindow || event.data?.type !== 'whoscored-styles-height') return;
    const height = Number(event.data.height);
    if (Number.isFinite(height) && height > 400 && height < 30000) frame.style.height = `${Math.ceil(height) + 12}px`;
  });
  choose(new URLSearchParams(location.search).get('style-source') === 'original' ? 'original' : 'whoscored');
  const methods = document.querySelector('#methods-dialog .dialog-body');
  if (methods) {
    const note = document.createElement('p');
    note.textContent = 'The Player styles tab now defaults to a separate WhoScored study: 1,542 records, at least 180 minutes and 21 performance statistics. Its map includes its own sample accounting and methods. The original 1,484-record study described below remains selectable and supplies the player-story profiles.';
    methods.prepend(note);
  }
})();
