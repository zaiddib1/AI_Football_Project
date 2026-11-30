/* Coefficients and permutation scores are precomputed; the page never fits models. */
(() => {
  'use strict';
  const D=window.FOOTBALL_FEATURE_IMPORTANCE;
  const $=id=>document.getElementById(id);
  if(!D || !$('panel-importance') || !window.Plotly) return;
  const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const signed=(n,d=2)=>`${n>=0?'+':'−'}${Math.abs(n).toFixed(d)}`;
  const theme={text:'#e7ece9',muted:'#a7b4ac',line:'#333d37',positive:'#91b8d5',negative:'#d8b47c'};
  const palette=[[0,'#9b602e'],[.25,'#d7ad79'],[.5,'#202824'],[.75,'#6497b5'],[1,'#b4d7ec']];
  function cellTextColor(value,limit) {
    const t=(value/limit+1)/2;
    const index=Math.min(3,Math.floor(t*4));
    const [a,hexA]=palette[index],[b,hexB]=palette[index+1];
    const ratio=(t-a)/(b-a);
    const linear=[1,3,5].map(offset=>{
      const channel=(parseInt(hexA.slice(offset,offset+2),16)*(1-ratio)+parseInt(hexB.slice(offset,offset+2),16)*ratio)/255;
      return channel<=.04045?channel/12.92:((channel+.055)/1.055)**2.4;
    });
    return .2126*linear[0]+.7152*linear[1]+.0722*linear[2]>.2?'#142019':'#f2f6f3';
  }

  async function render() {
    const kind=$('importance-model').value, version=$('importance-version').value;
    const neural=kind==='neural', tuned=version==='tuned';
    const small=innerWidth<600;
    const base={paper_bgcolor:'rgba(0,0,0,0)',plot_bgcolor:'rgba(0,0,0,0)',
      font:{color:theme.text,family:'-apple-system, BlinkMacSystemFont, Segoe UI, sans-serif',size:14},
      hoverlabel:{bgcolor:'#242d28',bordercolor:'#637e6c',font:{color:theme.text,size:14}}};
    $('importance-sample').textContent=`${D.records.toLocaleString('en-GB')} records · 23 predictors`;
    $('importance-chart').setAttribute('aria-label',neural?'Neural feature importance: loss of held-out accuracy when each feature is shuffled':`${kind==='linear'?'Linear':'Logistic'} signed feature weights for DF, MF and FW`);
    $('importance-process').hidden=!neural;
    const filename=`${kind}-${version}-${neural?'permutation':'heatmap'}`;
    for(const format of ['png','pdf']) {
      const link=$(`importance-${format}`);
      link.href=`downloads/feature-importance/${filename}.${format}`;
      link.setAttribute('download',`${filename}.${format}`);
    }
    let traces, layout;
    if(!neural) {
      const model=D.coefficients[version][kind], matrix=model.matrix;
      const limit=Math.max(...matrix.flat().map(Math.abs),1e-9);
      const names={LinearRegression:'Linear regression',MultiTaskElasticNet:'Multi-task elastic net',Ridge:'Ridge regression',LogisticRegression:'Logistic regression'};
      $('importance-chart-title').textContent=`${names[model.estimator] || model.estimator} · ${tuned?'selected full-data fit':'fixed advanced fit'}`;
      $('importance-unit').textContent=kind==='linear'?'Position-share score':'Relative class logit';
      $('importance-caption').textContent='Blue favours a position · ochre opposes it · one training SD';
      $('importance-insight-title').textContent='Strongest positive weight';
      $('importance-insights').innerHTML=D.class_order.map((position,column)=>{
        const index=matrix.reduce((best,row,i)=>row[column]>matrix[best][column]?i:best,0);
        return `<article class="importance-finding"><span>${position}</span><strong>${esc(D.features[index].label)}</strong><small>${signed(matrix[index][column])} per training SD</small></article>`;
      }).join('');
      traces=[{type:'heatmap',x:D.class_order,y:D.features.map(f=>f.label),z:matrix,
        zmin:-limit,zmax:limit,zmid:0,colorscale:palette,
        xgap:4,ygap:2,
        colorbar:{orientation:'h',x:.5,y:-.04,len:.85,thickness:10,
          tickvals:[-limit,0,limit],ticktext:[signed(-limit), '0',signed(limit)],tickfont:{color:theme.muted,size:11}},
        hovertemplate:'%{y}<br>%{x}: %{z:+.4f} per training SD<extra></extra>'}];
      layout={...base,margin:{l:small?158:200,r:12,t:44,b:58},
        annotations:matrix.flatMap((row,index)=>row.map((value,column)=>({x:D.class_order[column],y:D.features[index].label,
          xref:'x',yref:'y',showarrow:false,text:signed(value),font:{size:small?10:13,color:cellTextColor(value,limit)}}))),
        xaxis:{side:'top',tickfont:{size:18,color:theme.text},fixedrange:true,showgrid:false,zeroline:false},
        yaxis:{autorange:'reversed',tickfont:{size:small?11:14,color:theme.text},fixedrange:true,showgrid:false,zeroline:false}};
    } else {
      const result=D.neural[version];
      const rows=[...result.features].sort((a,b)=>a.mean_drop_pp-b.mean_drop_pp);
      const top=rows[rows.length-1];
      $('importance-chart-title').textContent=`Neural network · ${tuned?'nested tuning':'fixed configuration'}`;
      $('importance-unit').textContent='Held-out permutation importance';
      $('importance-caption').textContent=`${D.analysis.outer_folds} player-grouped test folds · ${D.analysis.repeats} shuffles per feature · whiskers: ±1 shuffle SD`;
      $('importance-insight-title').textContent='Largest held-out accuracy drop';
      $('importance-insights').innerHTML=`<article class="importance-finding importance-top"><strong>${esc(top.label)}</strong><b>${signed(top.mean_drop_pp)} pp</b><small>when shuffled</small></article><article class="importance-finding"><span>Unperturbed accuracy</span><strong>${(result.baseline_accuracy*100).toFixed(2)}%</strong><small>${result.baseline_correct.toLocaleString('en-GB')} / ${result.records.toLocaleString('en-GB')} correct</small></article>`;
      traces=[{type:'bar',orientation:'h',x:rows.map(r=>r.mean_drop_pp),y:rows.map(r=>r.label),
        marker:{color:rows.map(r=>r.mean_drop_pp>=0?theme.positive:theme.negative)},
        error_x:{type:'data',array:rows.map(r=>r.shuffle_std_pp),color:'#c6d6cc',thickness:1,width:3},
        customdata:rows.map(r=>[r.shuffle_std_pp,r.fold_std_pp]),
        hovertemplate:'%{y}<br>Accuracy drop: %{x:.3f} pp<br>Shuffle SD: %{customdata[0]:.3f} pp<extra></extra>'}];
      layout={...base,margin:{l:small?158:200,r:20,t:16,b:68},
        xaxis:{title:{text:'Accuracy drop (percentage points)',font:{size:small?11:14}},gridcolor:theme.line,zeroline:true,zerolinecolor:theme.muted,fixedrange:true},
        yaxis:{tickfont:{size:small?11:14,color:theme.text},fixedrange:true,automargin:true,categoryorder:'array',categoryarray:rows.map(r=>r.label)},bargap:.26};
    }
    await Plotly.react($('importance-chart'),traces,layout,{responsive:true,displayModeBar:false,displaylogo:false});
  }
  for(const id of ['importance-model','importance-version']) $(id).addEventListener('change',render);
  window.addEventListener('football-importance-show',render);
  if(!$('panel-importance').hidden) render();
})();
