/* Reader explanations follow the existing model controls and saved evidence. */
(() => {
  'use strict';
  const D=window.FOOTBALL_DATA, E=window.FOOTBALL_MODEL_INTERPRETATION;
  const $=id=>document.getElementById(id), number=n=>n.toLocaleString('en-GB');
  const pct=n=>`${(100*n).toFixed(1)}%`, roles={DF:'Defenders',MF:'Midfielders',FW:'Forwards'};
  if (!D || !E || !$('panel-models') || $('model-reading')) return;
  const sheet=document.createElement('link');sheet.rel='stylesheet';sheet.href='model-interpretation.css';document.head.append(sheet);
  document.querySelector('#panel-models > .section-heading p').textContent='How much do advanced statistics help predict DF, MF or FW?';
  const meaning=document.createElement('p');meaning.id='model-score-meaning';meaning.className='model-score-meaning';
  $('selected-score').parentElement.querySelector('.detail-description').after(meaning);
  const section=document.createElement('section');section.id='model-reading';section.className='model-reading';
  section.setAttribute('aria-labelledby','model-reading-title');
  section.innerHTML=`<div class="reading-heading"><h3 id="model-reading-title">The effect of adding statistics</h3><span id="reading-scope"></span></div>
    <div class="result-statistics" id="reading-highlights"></div>
    <details class="reading-details"><summary>Scoring and evaluation details</summary>
    <p id="reading-change" class="reading-lead"></p><p id="reading-errors"></p>
    <div class="reading-cards"><article><h4>What counts as a match?</h4><p id="reading-definition"></p><p id="reading-example" class="reading-example"></p></article>
    <article><h4>How was it tested?</h4><p id="reading-evaluation"></p><p class="reading-limit">This measures agreement with recorded DF/MF/FW labels from season statistics. A player's quality, a particular prediction's confidence and performance in a future season need separate evidence.</p></article></div>
    <p id="reading-model-choice"></p></details>
    <details class="reading-details"><summary>Class balance, position breakdown and remaining errors</summary>
      <p id="reading-reference"></p><div id="reading-breakdown"><div class="table-wrap"><table><caption>Advanced model: matches grouped by the first-listed position, using the selected CV scoring rule</caption><thead><tr><th scope="col">Recorded group</th><th scope="col">Matches / evaluated</th><th scope="col">Match rate</th></tr></thead><tbody id="reading-position-rows"></tbody></table></div><p id="reading-position-note"></p><p id="reading-transitions"></p></div>
      <p id="reading-holdout-note" hidden>Select 5-fold CV to compare performance within the three recorded position groups.</p>
      <a class="text-link" href="downloads/model-interpretation.json" download>Download interpretation counts</a>
    </details>`;
  document.querySelector('#panel-models > .model-grid').after(section);
  if ($('tuning-takeaway')) {
    const note=document.createElement('div');note.id='tuning-reading';note.className='tuning-reading';
    $('tuning-takeaway').after(note);
  }

  function render() {
    const kind=$('model-select').value, metric=$('model-metric').value;
    const evaluation=document.querySelector('[data-evaluation][aria-pressed="true"]').dataset.evaluation;
    const model=D.models.find(m=>m.id===kind), stats=E.models[kind][evaluation][metric];
    const n=stats.records, a=stats.baseline_correct, b=stats.advanced_correct, change=b-a;
    const baseline=a/n, advanced=b/n, errorBefore=n-a, errorAfter=n-b;
    const rule=metric==='primary_accuracy' ? 'the first-listed position' : metric==='single_position_accuracy' ? 'the sole listed position' : 'at least one listed position';
    $('model-score-meaning').textContent=`${number(b)} / ${number(n)} correct`;
    $('model-score-meaning').setAttribute('aria-label',`${number(b)} of ${number(n)} records matched ${rule}; ${number(errorAfter)} did not.`);
    $('reading-scope').textContent=`${model.name} · ${evaluation==='cv'?'5-fold CV':'Group holdout'}`;
    $('reading-change').textContent=`Adding the eleven advanced statistics changes accuracy from ${pct(baseline)} to ${pct(advanced)}: ${change===0?'no net change in matches':`${number(Math.abs(change))} ${change>0?'more':'fewer'} matching predictions on the same ${number(n)} records`}.`;
    const pp=100*(advanced-baseline), relative=errorBefore ? 100*(errorBefore-errorAfter)/errorBefore : null;
    $('reading-errors').textContent=`${Math.abs(pp).toFixed(1)} percentage points ${pp>=0?'higher':'lower'}. Mismatches: ${number(errorBefore)} → ${number(errorAfter)}${relative!==null && relative!==0 ? ` (${Math.abs(relative).toFixed(1)}% ${relative>0?'fewer':'more'} mismatches)` : ''}.`;
    $('reading-highlights').innerHTML=`<article><strong class="${change<0?'loss':''}">${change>=0?'+':'−'}${number(Math.abs(change))}</strong><span>correct predictions</span></article><article><strong class="${relative<0?'loss':''}">${relative===null?'—':`${Math.abs(relative).toFixed(1)}%`}</strong><span>${relative>=0?'fewer':'more'} errors</span></article><article><strong>${number(errorBefore)} <small>→</small> ${number(errorAfter)}</strong><span>errors · baseline → advanced</span></article>`;
    const definitions={
      any_position_accuracy:`The prediction may match any supplied label. The full CV cohort contains ${number(D.cohort.multi_position_records)} records with two valid positions, so this is the most permissive score.`,
      primary_accuracy:'Only the first supplied label is accepted. A second listed position can be a valid football role while still counting as a mismatch under this stricter rule.',
      single_position_accuracy:'Only records with one supplied position are scored. This removes alternative-label ambiguity and changes the population, so its percentage is not directly comparable with a score on all records.'};
    $('reading-definition').textContent=definitions[metric];
    $('reading-example').textContent=`Example: recorded MF,FW; predicted FW. ${metric==='any_position_accuracy'?'This counts as a match.':metric==='primary_accuracy'?'This counts as a mismatch because MF is first.':'This record is excluded because it has two labels.'}`;
    $('reading-evaluation').textContent=evaluation==='cv'
      ? `Players are divided into five groups. Each model trains on four groups and predicts the fifth; the displayed score pools those held-out predictions. Every evaluated record is predicted once by a model trained without that player's group.`
      : `The model trains on roughly 80% of player groups and is scored on the reserved 20%. The selected rule evaluates ${number(n)} records here. This holdout uses the same season and overlaps the CV population, so it is an additional view rather than an independent replication.`;
    const ranking=D.models.map(m=>({name:m.name,score:m.result.arms['Baseline + advanced'][evaluation][metric]})).sort((x,y)=>y.score-x.score);
    $('reading-model-choice').textContent=`Across the fixed configurations, ${ranking[0].name} has the highest observed score (${pct(ranking[0].score)}), followed by ${ranking[1].name} (${pct(ranking[1].score)}) and ${ranking[2].name} (${pct(ranking[2].score)}). Treat this as a comparison on this cohort; a small gap does not establish a dependable winner for other seasons.`;
    const scope=E.evaluations[evaluation][metric];
    $('reading-reference').textContent=`Class mix in this evaluation: ${Object.entries(scope.class_counts).map(([c,count])=>`${c} ${number(count)} (${pct(count/n)})`).join('; ')}. Always predicting MF would match ${number(scope.always_mf_correct)} of ${number(n)} records (${pct(scope.always_mf_correct/n)}) under this scoring rule. The chart's “Baseline” is a trained model with 12 predictors, rather than this simple reference. Overall accuracy reflects how often each group occurs.`;
    $('reading-breakdown').hidden=evaluation!=='cv';$('reading-holdout-note').hidden=evaluation==='cv';
    if (stats.by_position) {
      $('reading-position-rows').innerHTML=stats.by_position.map(r=>`<tr><th scope="row">${roles[r.position]} · ${r.position}</th><td>${number(r.correct)} / ${number(r.records)}</td><td>${pct(r.correct/r.records)}</td></tr>`).join('');
      const lowest=[...stats.by_position].sort((x,y)=>x.correct/x.records-y.correct/y.records)[0];
      $('reading-position-note').textContent=`${roles[lowest.position]} have the lowest match rate in this view (${pct(lowest.correct/lowest.records)}). These rows group records by their first-listed label; the selected rule determines whether an alternative predicted label is accepted. Smaller groups give fewer observations for assessing performance.`;
      $('reading-transitions').textContent=`Record by record, the advanced model corrects ${number(stats.corrected)} baseline mismatches and introduces ${number(stats.newly_mismatched)} new mismatches. Their difference explains the net change above. Better aggregate accuracy does not mean every player's prediction improves.`;
    }
  }

  function renderTuning() {
    if (!D.tuning || !$('tuning-reading')) return;
    const kind=$('tuning-model').value, metric=$('tuning-metric').value;
    const row=D.tuning.summary.find(r=>r.model===kind);
    const keys={accuracy:['fixed_accuracy','nested_tuned_accuracy'],primary_accuracy:['fixed_primary_accuracy','tuned_primary_accuracy'],single_position_accuracy:['fixed_single_position_accuracy','tuned_single_position_accuracy'],macro_f1:['fixed_macro_f1','tuned_macro_f1'],balanced_accuracy:['fixed_balanced_accuracy','tuned_balanced_accuracy']};
    const [fixed,tuned]=keys[metric], before=row[fixed],after=row[tuned];
    let meaning, outcome;
    if (metric==='macro_f1') {
      meaning=`Macro F1 averages the three first-listed classes' F1 scores equally; F1 balances precision and recall. It cannot be read as a percentage of correct predictions.`;
      outcome=`<strong class="${after<before?'loss':''}">${after>=before?'+':''}${(after-before).toFixed(3)}</strong><span>macro F1 · equal class weight</span>`;
    }
    else if (metric==='balanced_accuracy') {
      meaning=`Balanced accuracy is the mean recall across DF, MF and FW, giving each class equal weight.`;
      outcome=`<strong class="${after<before?'loss':''}">${after>=before?'+':''}${(100*(after-before)).toFixed(1)} pp</strong><span>mean recall · equal class weight</span>`;
    }
    else {
      const scoreMetric=metric==='accuracy'?'any_position_accuracy':metric;
      const n=E.evaluations.cv[scoreMetric].records, count=Math.round(after*n), change=count-Math.round(before*n);
      meaning=`After tuning, ${number(count)} of ${number(n)} outer-CV predictions match under this rule: ${change===0?'the same total as the fixed configuration':`${number(Math.abs(change))} ${change>0?'more':'fewer'} matches than the fixed configuration`}.`;
      outcome=`<strong class="${change<0?'loss':''}">${change>=0?'+':'−'}${number(Math.abs(change))}</strong><span>${change>=0?'more':'fewer'} correct predictions</span><small>${number(count)} / ${number(n)} correct · outer CV</small>`;
      if (metric==='accuracy') {
        const others=D.tuning.summary.filter(r=>r.model!==kind).map(r=>Math.round(r.nested_tuned_accuracy*n));
        const gap=count-Math.max(...others);
        if (gap>=0 && gap<=2) meaning+=` Its lead over the next tuned family amounts to ${gap===0?'a tie':`${gap} prediction${gap===1?'':'s'}`}; that is too narrow to establish a reliable winner here.`;
      }
    }
    $('tuning-reading').innerHTML=outcome;
    $('tuning-metric-definition').textContent=meaning;
  }
  new MutationObserver(render).observe($('selected-score'),{childList:true,subtree:true,characterData:true});
  if ($('tuning-selected-score')) new MutationObserver(renderTuning).observe($('tuning-selected-score'),{childList:true,subtree:true,characterData:true});
  render();renderTuning();
})();
