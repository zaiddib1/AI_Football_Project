/* Offline presentation of the saved WhoScored fit. Never trains in the browser. */
(() => {
  'use strict';
  if (window.self !== window.top) {
    document.body.classList.add('embedded');
    new ResizeObserver(() => parent.postMessage({type:'whoscored-styles-height',height:document.body.scrollHeight},'*')).observe(document.body);
  }
  const D = window.WHOSCORED_STYLES, $ = id => document.getElementById(id);
  const colors = ['#a6c0e3', '#e4b583', '#a4d4b4', '#d69eaf', '#b9b3dd'];
  const posColors = {DF:'#a6c0e3', MF:'#a4d4b4', FW:'#e4b583'};
  const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const num = n => n.toLocaleString('en-GB');
  const percent = n => `${(100*n).toFixed(1)}%`;
  const players = new Map(D.players.map(p => [p.record_id,p]));
  let selected = D.players.find(p => p.Player === 'Pedri')?.record_id || D.players[0].record_id;
  let visible = D.players, revision = 0;
  const layout = extra => ({paper_bgcolor:'rgba(0,0,0,0)',plot_bgcolor:'rgba(0,0,0,0)',
    font:{color:'#edf3ee',family:'-apple-system, BlinkMacSystemFont, Segoe UI, sans-serif',size:14},
    margin:{l:48,r:12,t:20,b:50},xaxis:{gridcolor:'#405246',zeroline:false,automargin:true},
    yaxis:{gridcolor:'#405246',zeroline:false,automargin:true},
    hoverlabel:{bgcolor:'#20362a',font:{color:'#edf3ee'}},...extra});
  const plot = (id,traces,l) => Plotly.react($(id),traces,l,{responsive:true,displaylogo:false,displayModeBar:false,
    scrollZoom:false,modeBarButtonsToRemove:['lasso2d','select2d'],toImageButtonOptions:{scale:2}});
  const legend = (id,items) => {$(id).innerHTML = items.map(([name,color]) =>
    `<span role="listitem"><i style="background:${color}" aria-hidden="true"></i>${esc(name)}</span>`).join('');};

  function profile() {
    const p = players.get(selected), centroid = D.profiles.find(c => c.cluster === p.cluster);
    $('ws-player').textContent = p.Player;
    $('ws-player-meta').textContent = `${p.Squad} · ${p.Comp} · ${p.official_position} · ${num(p.Min)} minutes`;
    $('ws-player-style').textContent = p.style;
    $('ws-player-style').style.color = colors[p.cluster];
    const chosen = D.features.filter(f => !f.key.startsWith('foul')).sort((a,b) => Math.abs(p[`z_${b.key}`])-Math.abs(p[`z_${a.key}`])).slice(0,8).reverse();
    plot('ws-player-chart',[
      {type:'bar',orientation:'h',x:chosen.map(f => p[`z_${f.key}`]),y:chosen.map(f => f.label),
        marker:{color:colors[p.cluster]},name:'Player',hovertemplate:'%{y}: %{x:.2f} SD<extra>Player</extra>'},
      {type:'scatter',mode:'markers',x:chosen.map(f => centroid[f.key]),y:chosen.map(f => f.label),
        marker:{color:'#fff',size:7,symbol:'diamond'},name:'Style mean',hovertemplate:'%{y}: %{x:.2f} SD<extra>Style mean</extra>'},
    ],layout({margin:{l:10,r:20,t:10,b:40},showlegend:false,xaxis:{title:{text:'Cohort standard deviations'},gridcolor:'#405246',zeroline:true,zerolinecolor:'#a6b8ab',automargin:true},yaxis:{automargin:true,tickfont:{size:12}}}));
    $('ws-stability').textContent = `The assignment agreed with the full fit in ${percent(p.assignment_stability)} of 20 aligned resampling refits. This is descriptive stability, not a probability of correctness.`;
    $('ws-rates').innerHTML = D.features.map(f => `<tr><th scope="row">${esc(f.label)}</th><td>${p[f.key] == null ? 'Missing' : p[f.key].toFixed(2)}</td><td>${f.unit}</td></tr>`).join('');
  }

  async function render() {
    const current = ++revision;
    const query = $('ws-search').value.trim().normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase();
    visible = D.players.filter(p => `${p.Player} ${p.Squad}`.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().includes(query)
      && ($('ws-league').value === 'all' || p.Comp === $('ws-league').value)
      && ($('ws-position').value === 'all' || p.official_position === $('ws-position').value)
      && ($('ws-style').value === 'all' || String(p.cluster) === $('ws-style').value)
      && p.Min >= Math.max(180,Number($('ws-minutes').value) || 180));
    $('ws-count').textContent = `${num(visible.length)} of ${num(D.players.length)} player–club records`;
    $('ws-empty').hidden = visible.length !== 0;
    if (visible.length && !visible.some(p => p.record_id === selected)) selected = visible[0].record_id;
    $('ws-player-list').innerHTML = [...visible].sort((a,b) => b.Min-a.Min).slice(0,10).map(p =>
      `<button data-record="${esc(p.record_id)}">${esc(p.Player)}<small>${esc(p.Squad)} · ${num(p.Min)} min</small></button>`).join('');
    const byPosition = $('ws-color').value === 'position', neighbors = $('ws-layout').value;
    const groups = byPosition ? ['DF','MF','FW'] : D.styles.map(s => s.cluster);
    legend('ws-legend',byPosition ? groups.map(g => [g,posColors[g]]) : D.styles.map(s => [s.style,colors[s.cluster]]));
    const traces = groups.map(group => {
      const rows = visible.filter(p => byPosition ? p.official_position === group : p.cluster === group);
      return {type:'scattergl',mode:'markers',name:byPosition ? group : D.styles.find(s => s.cluster === group).style,
        x:rows.map(p => p[`umap_${neighbors}_1`]),y:rows.map(p => p[`umap_${neighbors}_2`]),
        customdata:rows.map(p => p.record_id),
        text:rows.map(p => `${esc(p.Player)} · ${esc(p.Squad)}<br>${esc(p.style)}<br>${p.official_position} · ${num(p.Min)} min`),
        hovertemplate:'%{text}<extra></extra>',marker:{size:8,opacity:.75,color:byPosition ? posColors[group] : colors[group]}};
    });
    const p = players.get(selected);
    if (visible.some(row => row.record_id === selected)) traces.push({type:'scattergl',mode:'markers',name:'Selected',showlegend:false,
      x:[p[`umap_${neighbors}_1`]],y:[p[`umap_${neighbors}_2`]],customdata:[p.record_id],hoverinfo:'skip',marker:{size:17,color:'rgba(0,0,0,0)',line:{width:2,color:'#fff'}}});
    await plot('ws-map',traces,layout({uirevision:neighbors,showlegend:false,
      margin:{l:48,r:12,t:15,b:50},xaxis:{title:{text:'UMAP 1'},showgrid:false,zeroline:false},yaxis:{title:{text:'UMAP 2'},showgrid:false,zeroline:false}}));
    if (current !== revision) return;
    const map = $('ws-map'); if (map.removeAllListeners) map.removeAllListeners('plotly_click');
    map.on('plotly_click', e => {if (players.has(e.points[0].customdata)) {selected=e.points[0].customdata;render();}});
    if (visible.length) profile();
    else {
      $('ws-player').textContent='No matching player'; $('ws-player-meta').textContent='';
      $('ws-player-style').textContent=''; $('ws-stability').textContent=''; $('ws-rates').replaceChildren();
      Plotly.purge($('ws-player-chart'));
    }
  }

  function evidence() {
    const m = D.manifest, q=m.quality;
    $('ws-summary').innerHTML = `<span><b>${num(m.records)}</b> records</span><span><b>${m.features.length}</b> statistics</span><span><b>5</b> styles</span><span><b>${m.minimum_minutes}+</b> minutes</span>`;
    $('ws-style-cards').innerHTML = D.styles.map(s => `<article class="style-card" style="border-color:${colors[s.cluster]}"><h3>${esc(s.style)}</h3><strong>${num(s.records)} records · ${percent(s.records/m.records)}</strong><p>${esc(s.description)}</p></article>`).join('');
    const mf = D.position_styles.filter(r => r.official_position==='MF').sort((a,b) => b.percent-a.percent);
    $('ws-position-takeaway').textContent = 'Midfielders span all five styles.';
    legend('ws-position-legend',D.styles.map(s => [s.style,colors[s.cluster]]));
    plot('ws-position-chart',D.styles.map(s => ({type:'bar',orientation:'h',name:s.style,marker:{color:colors[s.cluster]},
      y:['DF','MF','FW'],x:['DF','MF','FW'].map(pos => D.position_styles.find(r => r.official_position===pos && r.cluster===s.cluster)?.percent || 0),
      hovertemplate:'%{y}: %{x:.1f}%<extra>%{fullData.name}</extra>'})),layout({barmode:'stack',showlegend:false,margin:{l:40,r:10,t:15,b:45},
      xaxis:{title:{text:'Share within position (%)'},range:[0,100],gridcolor:'#405246'},yaxis:{automargin:true}}));
    // Hide the two semantically unresolved foul fields in the compact overview; all 21 are in the player table/CSV.
    const overview = D.features.filter(f => !f.key.startsWith('foul'));
    const heatmap = () => plot('ws-heatmap',[{type:'heatmap',z:overview.map(f => D.profiles.map(c => c[f.key])),
      x:D.styles.map(s => s.style),y:overview.map(f => f.label),zmid:0,colorscale:[[0,'#345d86'],[.5,'#213028'],[1,'#d4ad71']],
      colorbar:{title:{text:'SD'},thickness:12},hovertemplate:'%{x}<br>%{y}: %{z:.2f} SD<extra></extra>'}],layout({margin:{l:10,r:10,t:20,b:125},xaxis:{tickangle:-30,automargin:true},yaxis:{automargin:true}}));
    $('ws-heatmap').closest('details').addEventListener('toggle',e => {if(e.target.open) heatmap();});
    $('ws-comparison').textContent = `The paired comparison uses the same ${num(m.records)} players and the same five-cluster configuration: ten current WhoScored core rates versus 21 statistics after adding eleven advanced features. Adjusted Rand agreement is ${m.baseline_enriched_ari.toFixed(2)} (1 means identical partitions). The original 1,484-record CSV result is preserved separately; different snapshots and populations prevent a direct attribution of those changes to features.`;
    const reduced = D.sensitivity.find(r => r.experiment === 'remove_correlated_accurate_passes');
    const higherMinutes = D.sensitivity.find(r => r.experiment === 'minimum_450_minutes');
    $('ws-comparison-score').textContent=m.baseline_enriched_ari.toFixed(2);
    const flows=Array.from({length:5},()=>Array(5).fill(0));
    for(const player of D.players) flows[player.baseline_cluster][player.cluster]++;
    const source=[],target=[],value=[],linkColors=[];
    for(let core=0;core<5;core++) for(let enriched=0;enriched<5;enriched++) {
      if(!flows[core][enriched]) continue;
      source.push(core);target.push(5+enriched);value.push(flows[core][enriched]);
      const hex=colors[enriched];
      linkColors.push(`rgba(${parseInt(hex.slice(1,3),16)},${parseInt(hex.slice(3,5),16)},${parseInt(hex.slice(5,7),16)},0.28)`);
    }
    plot('ws-feature-flow',[{type:'sankey',orientation:'h',arrangement:'snap',
      node:{pad:22,thickness:14,line:{width:0},
        label:[...Array.from({length:5},(_,i)=>`Core group ${i+1}`),...D.styles.map(s=>s.style.replace(' and ',' &<br>'))],
        color:[...Array(5).fill('#65776b'),...colors],
        hovertemplate:'%{label}<br>%{value:,} records<extra></extra>'},
      link:{source,target,value,color:linkColors,hovertemplate:'%{source.label} → %{target.label}<br>%{value:,} records<extra></extra>'}
    }],layout({margin:{l:10,r:10,t:15,b:15},font:{size:innerWidth<540?10:15,color:'#edf3ee'}}));
    $('ws-method-details').innerHTML = `<h3>Sample accounting</h3><div class="table-wrap"><table><thead><tr><th>Stage</th><th>Records</th></tr></thead><tbody><tr><th>Source records</th><td>${num(q.source_player_club_records)}</td></tr><tr><th>Goalkeepers excluded</th><td>−${num(q.exclusion_counts.excluded_goalkeeper)}</td></tr><tr><th>Below 180 minutes</th><td>−${num(q.exclusion_counts.fewer_than_180_minutes)}</td></tr><tr><th>Exposure mismatches</th><td>−${num(q.exclusion_counts.baseline_advanced_exposure_mismatch)}</td></tr><tr><th>Final cohort</th><td>${num(m.records)}</td></tr></tbody></table></div><p class="caption">Mutually exclusive exclusions, applied in the order shown.</p><div class="position-balance" aria-label="Position balance">${Object.entries(q.position_counts).map(([k,v])=>`<span style="flex:${v}"><b>${k} ${percent(v/m.records)}</b><small>${num(v)} records</small></span>`).join('')}</div><h3>Assignment agreement</h3><div class="table-wrap"><table><thead><tr><th>Comparison with full fit</th><th>Adjusted Rand agreement</th></tr></thead><tbody><tr><th>20 resampling refits · mean</th><td>${m.resampling_ari_mean.toFixed(2)}</td></tr><tr><th>Remove accurate passes</th><td>${reduced.ari_vs_primary_shared_records.toFixed(2)}</td></tr><tr><th>450+ minutes · ${num(higherMinutes.records)} shared records</th><td>${higherMinutes.ari_vs_primary_shared_records.toFixed(2)}</td></tr></tbody></table></div><h3>Clustering diagnostics</h3><div class="table-wrap"><table><thead><tr><th>Feature set</th><th>Silhouette</th><th>Fit + transform</th></tr></thead><tbody>${D.comparison.map(r=>`<tr><th>${r.features} statistics</th><td>${r.silhouette.toFixed(3)}</td><td>${r.fit_transform_seconds.toFixed(3)} s</td></tr>`).join('')}</tbody></table></div><p class="caption">Different feature spaces: silhouettes do not establish an improvement. The k=2…8 scan favors k=2 by silhouette; k=5 is a chosen exploratory granularity. Local timings exclude UMAP and diagnostics.</p>`;

  }

  for (const league of [...new Set(D.players.map(p => p.Comp))].sort()) $('ws-league').add(new Option(league,league));
  for (const style of D.styles) $('ws-style').add(new Option(style.style,String(style.cluster)));
  for (const id of ['ws-search','ws-minutes']) $(id).addEventListener('input',render);
  for (const id of ['ws-league','ws-position','ws-style','ws-color','ws-layout']) $(id).addEventListener('change',render);
  $('ws-reset').addEventListener('click',() => {for(const id of ['ws-league','ws-position','ws-style']) $(id).value='all';$('ws-search').value='';$('ws-minutes').value=180;render();});
  $('ws-player-list').addEventListener('click',e => {const b=e.target.closest('[data-record]');if(b){selected=b.dataset.record;render();}});
  $('ws-download').addEventListener('click',() => {
    const fields=['record_id','Player','Squad','Comp','official_position','Min','cluster','style',...D.features.map(f => f.key)];
    const quote = value => `"${String(value ?? '').replace(/"/g,'""')}"`;
    const csv=[fields,...visible.map(p => fields.map(k => p[k]))].map(row => row.map(quote).join(',')).join('\r\n');
    const url=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}));
    const link=document.createElement('a');link.href=url;link.download='whoscored-player-styles-filtered.csv';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
  evidence();render();
})();
