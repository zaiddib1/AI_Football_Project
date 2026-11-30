/* Football Role Explorer: precomputed evidence, no network or model fitting. */
(() => {
  'use strict';
  const D = window.FOOTBALL_DATA;
  if (!D || !window.Plotly) {
    const message = document.createElement('p'); message.className = 'no-script';
    message.textContent = 'The local chart assets could not be loaded. Keep the assets folder beside index.html and reopen the page.';
    document.body.prepend(message); return;
  }
  const $ = (id) => document.getElementById(id);
  const pct = (n, digits = 1) => `${(100 * n).toFixed(digits)}%`;
  const num = (n) => Number(n).toLocaleString('en-GB');
  const delta = (a, b) => `${b >= a ? '+' : ''}${(100 * (b - a)).toFixed(1)} pp`;
  const escape = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const normalize = (s) => String(s).toLowerCase().replace(/[øłđßæœðþ]/g,
    (c) => ({'ø': 'o', 'ł': 'l', 'đ': 'd', 'ß': 'ss', 'æ': 'ae', 'œ': 'oe', 'ð': 'd', 'þ': 'th'}[c]))
    .normalize('NFKD').replace(/\p{M}/gu, '');
  const COLORS = {text: '#e7ece9', muted: '#a7b4ac', grid: '#333d37', accent: '#a2c9af', baseline: '#65776b'};
  const STYLE_COLORS = ['#93a49a', '#d8b47c', '#79b3aa', '#a2c9af', '#91b1d1'];
  const ROLE_COLORS = {DF: '#91b1d1', MF: '#79b3aa', FW: '#d8b47c'};
  const MODEL_COLORS = {linear: '#91b1d1', logistic: '#a2c9af', neural: '#c6a2b6'};
  const LEAGUES = {'eng Premier League': 'Premier League', 'es La Liga': 'La Liga', 'de Bundesliga': 'Bundesliga', 'it Serie A': 'Serie A', 'fr Ligue 1': 'Ligue 1'};
  const modelNames = Object.fromEntries(D.models.map((m) => [m.id, m.name]));
  const styleNames = Object.fromEntries(D.players.map((p) => [p.cluster, p.style]));
  const playersById = new Map(D.players.map((p) => [p.source_row, p]));
  const casesById = new Map((D.case_studies || []).map((c) => [c.id, c]));
  const metricNames = {any_position_accuracy: 'any listed position', primary_accuracy: 'first-listed position', single_position_accuracy: 'single-position players'};
  const state = {view: 'models', evaluation: 'cv', selectedBenchmark: null, selectedPlayer: null, filteredPlayers: D.players};
  let styleRevision = 0;
  let currentCase = null;

  function layout(extra = {}) {
    return {paper_bgcolor: 'rgba(0,0,0,0)', plot_bgcolor: 'rgba(0,0,0,0)',
      font: {family: '-apple-system, BlinkMacSystemFont, Segoe UI, sans-serif', color: COLORS.text, size: 13},
      margin: {l: 54, r: 24, t: 42, b: 48}, hoverlabel: {bgcolor: '#242d28', bordercolor: '#637e6c', font: {color: COLORS.text, size: 13}},
      xaxis: {gridcolor: COLORS.grid, zeroline: false, tickfont: {color: COLORS.muted, size: 13}, automargin: true},
      yaxis: {gridcolor: COLORS.grid, zeroline: false, tickfont: {color: COLORS.muted, size: 13}, automargin: true},
      legend: {orientation: 'h', x: 0, y: 1.18, font: {size: 12, color: COLORS.muted}}, ...extra};
  }

  function plot(id, traces, chartLayout) {
    return Plotly.react($(id), traces, chartLayout, {responsive: true, displaylogo: false, scrollZoom: false,
      modeBarButtonsToRemove: ['select2d', 'lasso2d', 'autoScale2d'],
      toImageButtonOptions: {filename: `football-${id}`, format: 'png', scale: 2}});
  }

  function clickHandler(id, handler) {
    const element = $(id);
    if (element.removeAllListeners) element.removeAllListeners('plotly_click');
    element.on('plotly_click', handler);
  }

  function notify(text) {
    $('toast').textContent = text;
    $('toast').hidden = false;
    clearTimeout(notify.timer);
    notify.timer = setTimeout(() => { $('toast').hidden = true; }, 2800);
  }

  function initCohort() {
    $('cohort-strip').innerHTML = [
      `<span><b>${num(D.cohort.comparison_records)}</b> matched records</span>`,
      `<span><b>${num(D.cohort.unique_players)}</b> unique players</span>`,
      `<span><b>${num(D.cohort.multi_position_records)}</b> multi-position records</span>`,
      '<span><b>5 folds</b> grouped by player</span>',
    ].join('');
    const reconciliation = D.reconciliation;
    const update = $('cohort-update');
    if (update && reconciliation) {
      update.hidden = false;
      update.textContent = `Retrained on the reconciled cohort: ${num(reconciliation.recovered_records)} previously excluded records recovered, expanding ${num(reconciliation.original_records)} to ${num(D.cohort.comparison_records)} records. All model comparisons and tuning below use this cohort. The ${num(reconciliation.rounding_sensitivity_records)}-record rounding sensitivity is separate.`;
    }
    const populations = $('methods-populations');
    if (populations) populations.textContent = `The position comparison uses ${num(D.cohort.comparison_records)} matched player–club records (${num(D.cohort.unique_players)} players), with original eligibility of at least three rounded 90s and exact current minutes of at least 270. The original style study uses ${num(D.meta.style_records)} outfield records with at least 180 minutes. Their metrics describe different populations.`;
  }

  async function renderModels() {
    const kind = $('model-select').value;
    const metric = $('model-metric').value;
    const evaluation = state.evaluation;
    const selected = D.models.find((m) => m.id === kind);
    const arms = selected.result.arms;
    const base = arms.Baseline[evaluation][metric];
    const advanced = arms['Baseline + advanced'][evaluation][metric];
    const config = D.configurations[kind];
    $('selected-model-name').textContent = selected.name;
    $('selected-score').textContent = pct(advanced);
    $('selected-baseline').textContent = pct(base);
    $('selected-gain').textContent = delta(base, advanced);
    $('model-parameters').innerHTML = config.parameters.map((p) => `<li>${escape(p)}</li>`).join('');
    $('model-config-note').textContent = config.note;
    $('evaluation-chip').textContent = evaluation === 'cv' ? '5-fold cross-validation' : '20% player-group holdout';
    const foldImprovement = selected.folds.filter((f) => f.arm === 'Baseline + advanced').filter((f) => {
      const baseline = selected.folds.find((b) => b.arm === 'Baseline' && b.fold === f.fold);
      return f[metric] > baseline[metric];
    }).length;
    $('fold-conclusion').textContent = evaluation === 'cv'
      ? `${foldImprovement} of 5 folds improve on this accuracy measure.`
      : `The holdout contains ${arms.Baseline.n_holdout} matched records before any single-position restriction.`;
    const notes = {
      any_position_accuracy: `A prediction is correct if it matches any official label. ${D.cohort.multi_position_records} multi-position records have more than one valid answer.`,
      primary_accuracy: 'Only the first official position counts as correct. Alternative position labels do not add valid answers.',
      single_position_accuracy: 'Only players with a single official position are evaluated. The denominator is smaller than the full cohort.',
    };
    $('model-metric-note').textContent = `${notes[metric]} ${evaluation === 'cv' ? 'CV scores pool held-out predictions across all five folds.' : 'This holdout overlaps the CV population; it is not an independent replication.'}`;
    $('model-table').querySelector('tbody').innerHTML = D.models.map((m) => {
      const b = m.result.arms.Baseline[evaluation][metric];
      const a = m.result.arms['Baseline + advanced'][evaluation][metric];
      return `<tr class="${m.id === kind ? 'selected-row' : ''}"><th scope="row">${escape(m.name)}</th><td>${pct(b, 2)}</td><td>${pct(a, 2)}</td><td>${delta(b, a)}</td></tr>`;
    }).join('');
    const traces = ['Baseline', 'Baseline + advanced'].map((arm, index) => ({
      type: 'bar', name: index ? 'With advanced stats · 23 predictors' : 'Baseline · 12 predictors',
      x: D.models.map((m) => m.id === 'neural' ? 'Neural network' : m.name.replace(' regression', '')),
      y: D.models.map((m) => 100 * m.result.arms[arm][evaluation][metric]),
      text: D.models.map((m) => pct(m.result.arms[arm][evaluation][metric])),
      customdata: D.models.map((m) => m.id), textposition: 'outside', cliponaxis: false,
      textfont: {size: 13, color: index ? COLORS.accent : COLORS.muted},
      marker: {color: index ? D.models.map((m) => m.id === kind ? COLORS.accent : '#7b9e86') : COLORS.baseline,
        line: {color: D.models.map((m) => m.id === kind ? '#d1dfd5' : 'rgba(0,0,0,0)'), width: 1}},
      hovertemplate: `%{x}<br>${index ? 'Advanced' : 'Baseline'}: %{y:.2f}%<extra></extra>`,
    }));
    await plot('model-chart', traces, layout({barmode: 'group', bargap: .3, bargroupgap: .12,
      margin: {l: 55, r: 12, t: 48, b: 42},
      yaxis: {range: [0, 108], tickvals: [0, 20, 40, 60, 80, 100], ticksuffix: '%', gridcolor: COLORS.grid,
        zeroline: false, tickfont: {color: COLORS.muted, size: 12}},
      xaxis: {showgrid: false, tickfont: {color: COLORS.text, size: 13}, fixedrange: true},
      legend: {orientation: 'h', x: 0, y: 1.22, font: {size: 12, color: COLORS.muted}},
    }));
    clickHandler('model-chart', (event) => {
      const id = event.points[0]?.customdata;
      if (modelNames[id]) { $('model-select').value = id; renderModels(); }
    });
  }

  function readableConfiguration(config) {
    const names = {ols: 'Ordinary least squares', ridge: 'Ridge regression', multitask_elastic_net: 'Multi-task elastic net',
      logistic: 'Logistic regression', mlp: 'MLP classifier'};
    const concise = (v) => Number(v) !== 0 && Math.abs(Number(v)) < .0001 ? Number(v).toExponential(2)
      : Number(v).toLocaleString('en-GB', {useGrouping: false, maximumSignificantDigits: 3});
    const rows = [`Estimator: ${names[config.estimator] || config.estimator}`];
    if (config.hidden_layer_sizes) rows.push(`Hidden layers: (${config.hidden_layer_sizes.join(', ')})`);
    if (config.activation) rows.push(`Activation: ${config.activation} · optimizer: ${config.solver}`);
    if (config.alpha != null) rows.push(`Regularization α = ${concise(config.alpha)}`);
    if (config.C != null) rows.push(`C = ${config.C} · solver: ${config.solver}`);
    if (config.l1_ratio != null) rows.push(`L1 ratio: ${config.l1_ratio}`);
    if (config.class_weight !== undefined) rows.push(`Class weighting: ${config.class_weight || 'none'}`);
    if (config.learning_rate_init != null) rows.push(`Initial learning rate: ${concise(config.learning_rate_init)}`);
    if (config.learning_rate) rows.push(`Learning-rate schedule: ${config.learning_rate}`);
    if (config.batch_size != null) rows.push(`Batch size: ${config.batch_size}`);
    if (config.momentum != null) rows.push(`Momentum: ${config.momentum}`);
    if (config.fit_intercept != null) rows.push(`Intercept: ${config.fit_intercept ? 'yes' : 'no'}`);
    if (config.positive != null) rows.push(`Nonnegative coefficients: ${config.positive ? 'yes' : 'no'}`);
    if (config.max_iter != null) rows.push(`Iteration cap: ${num(config.max_iter)}`);
    return rows;
  }

  async function renderTuning() {
    if (!D.tuning) return;
    $('tuning-section').hidden = false;
    $('tuning-prompt').hidden = false;
    const rows = D.tuning.summary;
    const count = Object.values(D.tuning.candidate_counts).reduce((a, b) => a + b, 0);
    $('tuning-description').textContent = `Evaluate ${num(count)} configurations through ${num(count * 18)} inner-validation fits, using all 23 predictors.`;
    const mapping = {
      accuracy: ['fixed_accuracy', 'nested_tuned_accuracy'],
      primary_accuracy: ['fixed_primary_accuracy', 'tuned_primary_accuracy'],
      single_position_accuracy: ['fixed_single_position_accuracy', 'tuned_single_position_accuracy'],
      macro_f1: ['fixed_macro_f1', 'tuned_macro_f1'],
      balanced_accuracy: ['fixed_balanced_accuracy', 'tuned_balanced_accuracy'],
    };
    const metric = $('tuning-metric').value;
    const [fixedKey, tunedKey] = mapping[metric];
    const kind = $('tuning-model').value;
    const selected = rows.find((row) => row.model === kind);
    $('tuning-selected-name').textContent = selected.model_label;
    $('tuning-selected-score').textContent = metric === 'macro_f1' ? selected[tunedKey].toFixed(3) : pct(selected[tunedKey]);
    $('tuning-fixed-score').textContent = metric === 'macro_f1' ? selected[fixedKey].toFixed(3) : pct(selected[fixedKey]);
    $('tuning-gain').textContent = metric === 'macro_f1' ? `${selected[tunedKey] >= selected[fixedKey] ? '+' : ''}${(selected[tunedKey] - selected[fixedKey]).toFixed(3)}` : delta(selected[fixedKey], selected[tunedKey]);
    $('tuning-gain').classList.toggle('loss', selected[tunedKey] < selected[fixedKey]);
    const config = D.tuning.models[kind].full_data_selected_config;
    $('tuning-config').innerHTML = readableConfiguration(config).map((line) => `<li>${escape(line)}</li>`).join('');
    const duration = (value) => value >= 60 ? `${(value / 60).toFixed(1)} min` : `${value.toFixed(1)} s`;
    $('tuning-cost-table').querySelector('tbody').innerHTML = rows.map((row) => `<tr><th scope="row">${escape(row.model_label)}</th><td>${duration(row.search_wall_seconds)}</td><td>${(row.fixed_final_fit_seconds * 1000).toFixed(2)} ms</td><td>${(row.tuned_final_fit_seconds * 1000).toFixed(2)} ms</td></tr>`).join('');
    $('tuning-cost-note').textContent = `Search includes five nested selections plus final full-data selection, with ${D.tuning.parallel_workers} candidate workers. Final fitting uses all ${num(D.cohort.comparison_records)} records: median of three fresh fits, one numerical-library thread. ${D.tuning.cpu}. Search time and fitting time have different scopes.`;
    const improved = rows.filter((row) => row.nested_tuned_accuracy > row.fixed_accuracy + 1e-10).length;
    $('tuning-takeaway').textContent = `Parameter selection improves any-listed outer-CV accuracy for ${improved} of the ${rows.length} model families. The cost table separates the search from fitting the final model.`;
    const scale = metric === 'macro_f1' ? 1 : 100;
    const traces = [false, true].map((tuned) => ({type: 'bar', name: tuned ? 'Nested parameter selection' : 'Fixed advanced configuration',
      x: rows.map((row) => row.model === 'linear' ? 'Linear family' : row.model_label),
      y: rows.map((row) => scale * row[tuned ? tunedKey : fixedKey]),
      text: rows.map((row) => metric === 'macro_f1' ? row[tuned ? tunedKey : fixedKey].toFixed(3) : pct(row[tuned ? tunedKey : fixedKey])),
      textposition: 'outside', cliponaxis: false, textfont: {color: tuned ? COLORS.accent : COLORS.muted, size: 13},
      marker: {color: tuned ? COLORS.accent : COLORS.baseline}, customdata: rows.map((row) => row.model),
      hovertemplate: '%{x}<br>%{text}<extra></extra>',
    }));
    await plot('tuning-chart', traces, layout({barmode: 'group', bargap: .28, bargroupgap: .12,
      margin: {l: 55, r: 12, t: 48, b: 42},
      yaxis: {range: [0, scale * 1.08], tickvals: [0, .2, .4, .6, .8, 1].map((v) => v * scale), ticksuffix: metric === 'macro_f1' ? '' : '%',
        gridcolor: COLORS.grid, zeroline: false, tickfont: {color: COLORS.muted, size: 12}},
      xaxis: {showgrid: false, tickfont: {color: COLORS.text, size: 12}, fixedrange: true},
      legend: {orientation: 'h', x: 0, y: 1.22, font: {size: 12, color: COLORS.muted}},
    }));
    clickHandler('tuning-chart', (event) => {
      const model = event.points[0]?.customdata;
      if (model) { $('tuning-model').value = model; renderTuning(); }
    });
  }

  const benchmarkId = (r) => `${r.model}|${r.arm}|${r.max_iter}`;
  const benchmarkLabel = (r) => `${modelNames[r.model]}${r.model === 'neural' ? ` · ${num(r.max_iter)} cap` : ''}`;
  function seconds(value) {
    return value < .1 ? `${value.toFixed(3)} s` : `${value.toFixed(2)} s`;
  }

  function benchmarkDetail(row) {
    state.selectedBenchmark = benchmarkId(row);
    $('runtime-inspect').value = state.selectedBenchmark;
    const metric = $('runtime-metric').value;
    const time = $('runtime-time').value;
    $('runtime-name').textContent = benchmarkLabel(row);
    $('runtime-arm').textContent = `${row.arm === 'Baseline' ? 'Baseline' : 'With advanced statistics'} · ${row.features} predictors`;
    $('runtime-score').textContent = pct(row[metric]);
    $('runtime-score-label').textContent = metric === 'holdout_accuracy' ? 'group-holdout accuracy' : '5-fold CV accuracy';
    $('runtime-seconds').textContent = seconds(row[time]);
    $('runtime-time-label').textContent = {median_evaluation_seconds: 'evaluation time', median_fit_seconds: 'fit time only', median_predict_seconds: 'prediction time only'}[time];
    const settings = [['Fits per repeat', '5 CV + 1 holdout'], ['Timing repeats', `${D.benchmark.repeats} (median)`],
      ['Iteration cap', row.max_iter ? num(row.max_iter) : 'Not applicable'],
      ['Mean actual iterations', row.mean_actual_iterations == null ? 'Not applicable' : row.mean_actual_iterations.toFixed(1)],
      ['Convergence warnings', `${row.convergence_warnings_per_repeat} / repeat`]];
    $('runtime-config').innerHTML = settings.map(([key, value]) => `<dt>${escape(key)}</dt><dd>${escape(value)}</dd>`).join('');
    $('runtime-warning').textContent = row.convergence_warnings_per_repeat > 0
      ? 'Some fits reached the iteration cap. A warning indicates incomplete convergence, not a measured loss of predictive quality.'
      : 'No convergence warnings in these fits. Convergence alone does not guarantee better held-out accuracy.';
  }

  async function renderRuntime() {
    const metric = $('runtime-metric').value;
    const time = $('runtime-time').value;
    const cap = $('runtime-cap').value;
    const rows = D.benchmark.rows.filter((r) => r.model !== 'neural' || cap === 'all' || r.max_iter === Number(cap));
    const selected = rows.find((r) => benchmarkId(r) === state.selectedBenchmark) || rows.find((r) => r.model === 'logistic' && r.arm !== 'Baseline');
    $('runtime-inspect').replaceChildren(...rows.map((r) => new Option(`${benchmarkLabel(r)} · ${r.arm === 'Baseline' ? 'baseline' : 'advanced'}`, benchmarkId(r))));
    benchmarkDetail(selected);
    const traces = [];
    for (const kind of ['linear', 'logistic', 'neural']) {
      for (const iteration of [...new Set(rows.filter((r) => r.model === kind).map((r) => r.max_iter))]) {
        const pair = rows.filter((r) => r.model === kind && r.max_iter === iteration);
        traces.push({type: 'scatter', mode: 'lines', x: pair.map((r) => r[time]), y: pair.map((r) => 100 * r[metric]),
          line: {color: MODEL_COLORS[kind], width: 1.5, dash: kind === 'neural' && iteration === 500 ? 'dot' : 'solid'},
          opacity: .5, hoverinfo: 'skip', showlegend: false});
      }
    }
    for (const kind of ['linear', 'logistic', 'neural']) {
      for (const advanced of [false, true]) {
        const points = rows.filter((r) => r.model === kind && (r.arm !== 'Baseline') === advanced);
        const shape = {linear: 'circle', logistic: 'square', neural: 'diamond'}[kind];
        traces.push({type: 'scatter', mode: 'markers', name: `${modelNames[kind]}${advanced ? '' : ' · baseline'}`,
          x: points.map((r) => r[time]), y: points.map((r) => 100 * r[metric]),
          marker: {symbol: points.map((r) => {
            const symbol = kind === 'neural' && r.max_iter === 1500 ? 'triangle-up' : shape;
            return advanced ? symbol : `${symbol}-open`;
          }), size: 14,
            color: MODEL_COLORS[kind], line: {color: MODEL_COLORS[kind], width: 2}},
          customdata: points.map((r) => [benchmarkId(r), benchmarkLabel(r), r.features, r.max_iter, r.convergence_warnings_per_repeat]),
          showlegend: advanced, hovertemplate: '%{customdata[1]}<br>%{customdata[2]} predictors<br>Accuracy: %{y:.2f}%<br>Time: %{x:.4f} s<br>Warnings: %{customdata[4]}<extra></extra>',
        });
      }
    }
    $('runtime-table').querySelector('tbody').innerHTML = rows.map((r) => `<tr><th scope="row">${escape(benchmarkLabel(r))}</th><td>${r.features} · ${r.arm === 'Baseline' ? 'baseline' : 'advanced'}</td><td>${pct(r[metric], 2)}</td><td>${seconds(r[time])}</td><td>${r.convergence_warnings_per_repeat}</td></tr>`).join('');
    const neural500 = D.benchmark.rows.find((r) => r.model === 'neural' && r.arm === 'Baseline' && r.max_iter === 500);
    const neural1500 = D.benchmark.rows.find((r) => r.model === 'neural' && r.arm === 'Baseline' && r.max_iter === 1500);
    $('runtime-takeaway').textContent = `More iterations did not reliably improve accuracy. With baseline predictors, neural-network any-listed CV accuracy changed from ${pct(neural500.cv_accuracy)} at the 500 cap to ${pct(neural1500.cv_accuracy)} at the 1,500 cap. The added feature bundle produced the larger improvement.`;
    $('runtime-scope').textContent = `${D.benchmark.cpu} · ${D.benchmark.threads} numerical-library thread · median of ${D.benchmark.repeats} repeats · measured ${D.meta.benchmark_date}. Each measurement covers five CV fits and one group-holdout fit.`;
    $('timing-definition').textContent = `${D.benchmark.scope} Total evaluation time includes pipeline creation, training-label expansion, fits, predictions, normalization and scoring. Fit and prediction times sum those six operations separately. Training caps are maxima; actual iteration counts can be lower.`;
    const ys = rows.map((r) => 100 * r[metric]);
    const xs = rows.map((r) => Math.log10(r[time]));
    await plot('runtime-chart', traces, layout({margin: {l: 57, r: 25, t: 52, b: 58},
      xaxis: {type: 'log', title: {text: time === 'median_predict_seconds' ? 'Prediction time across six fits (seconds)' : 'Time for six fits (seconds)', font: {size: 12, color: COLORS.muted}},
        range: [Math.min(...xs) - .35, Math.max(...xs) + .3], gridcolor: COLORS.grid, zeroline: false,
        tickmode: 'array', tickvals: [.001, .002, .005, .01, .02, .05, .1, .2, .5, 1, 2, 5, 10],
        ticktext: ['0.001', '0.002', '0.005', '0.01', '0.02', '0.05', '0.1', '0.2', '0.5', '1', '2', '5', '10'],
        tickfont: {size: 12, color: COLORS.muted}},
      yaxis: {title: {text: 'Accuracy', font: {size: 12, color: COLORS.muted}}, range: [Math.floor(Math.min(...ys) / 5) * 5 - 2, Math.ceil(Math.max(...ys) / 5) * 5 + 2],
        ticksuffix: '%', gridcolor: COLORS.grid, zeroline: false, tickfont: {size: 12, color: COLORS.muted}},
      legend: {orientation: 'h', x: 0, y: 1.22, font: {size: 12, color: COLORS.muted}},
    }));
    clickHandler('runtime-chart', (event) => {
      const id = event.points[0]?.customdata?.[0];
      const row = D.benchmark.rows.find((r) => benchmarkId(r) === id);
      if (row) benchmarkDetail(row);
    });
  }

  function initStyleControls() {
    for (const [value, name] of Object.entries(LEAGUES)) $('league-filter').add(new Option(name, value));
    for (const [id, name] of Object.entries(styleNames)) $('style-filter').add(new Option(name, id));
    const max = Math.floor(Math.max(...D.players.map((p) => p.Min)) / 10) * 10;
    $('minutes-filter').max = Math.max(180, max);
    state.selectedPlayer = D.players.find((p) => p.Player === 'Pedri')?.source_row
      ?? D.players.find((p) => p.official_position === 'MF')?.source_row ?? D.players[0].source_row;
    const midfielder = D.position_styles.find((r) => r.position === 'MF');
    $('position-takeaway').textContent = `Among first-listed midfielders in this cohort, ${midfielder['2'].toFixed(1)}% have ball-winning profiles, ${midfielder['4'].toFixed(1)}% crossing and assist profiles, and ${midfielder['1'].toFixed(1)}% shots-and-fouls-drawn profiles.`;
  }

  function filteredPlayers() {
    const query = normalize($('player-search').value.trim());
    return D.players.filter((p) => ($('league-filter').value === 'all' || p.Comp === $('league-filter').value)
      && ($('position-filter').value === 'all' || p.official_position === $('position-filter').value)
      && ($('style-filter').value === 'all' || p.cluster === Number($('style-filter').value))
      && p.Min >= Number($('minutes-filter').value)
      && (!query || normalize(`${p.Player} ${p.Squad}`).includes(query)));
  }

  async function renderProfile(player) {
    $('profile-chart').hidden = !player;
    $('profile-caption').hidden = !player;
    $('rate-details').hidden = !player;
    if (!player) {
      $('player-profile').innerHTML = '<p class="small-copy">No player matches these filters. Reset them to explore another profile.</p>';
      return;
    }
    const color = STYLE_COLORS[player.cluster];
    $('player-profile').innerHTML = `<h3 class="player-name">${escape(player.Player)}</h3><p class="player-subtitle">${escape(player.Squad)} · ${escape(LEAGUES[player.Comp] || player.Comp)}</p><span class="player-style" style="color:${color}">${escape(player.style)}</span><p class="player-meta">Official: <b>${escape(player.Pos)}</b> · ${num(player.Min)} minutes<br>Resample agreement: ${pct(player.assignment_stability, 0)}</p>`;
    $('rate-table').querySelector('tbody').innerHTML = D.features.map((f) => `<tr><th scope="row">${escape(f.label)}</th><td>${player[f.key] == null ? 'Missing' : player[f.key].toFixed(2)}</td></tr>`).join('');
    const centroid = D.profiles.find((p) => p.cluster === player.cluster);
    const values = D.features.map((f) => player[`z_${f.key}`]);
    const means = D.features.map((f) => centroid[f.key]);
    const lo = Math.min(-1.7, ...values, ...means) - .2;
    const hi = Math.max(2, ...values, ...means) + .3;
    await plot('profile-chart', [
      {type: 'bar', orientation: 'h', x: values, y: D.features.map((f) => f.label), name: 'Player',
        marker: {color: values.map((v) => v >= 0 ? color : '#657d70')},
        hovertemplate: '%{y}<br>%{x:.2f} standard deviations<extra>Player</extra>'},
      {type: 'scatter', mode: 'markers', x: means, y: D.features.map((f) => f.label), name: 'Style mean',
        marker: {symbol: 'circle-open', size: 7, color: COLORS.text, line: {width: 1.5}},
        hovertemplate: '%{y}<br>%{x:.2f} standard deviations<extra>Style mean</extra>'},
    ], layout({margin: {l: 110, r: 10, t: 25, b: 30}, bargap: .32,
      xaxis: {range: [lo, hi], zeroline: true, zerolinecolor: '#7a9480', gridcolor: COLORS.grid,
        tickfont: {size: 11, color: COLORS.muted}, title: {text: 'Standard deviations', font: {size: 11, color: COLORS.muted}}},
      yaxis: {autorange: 'reversed', showgrid: false, tickfont: {size: 11, color: COLORS.muted}, fixedrange: true},
      legend: {orientation: 'h', x: 0, y: 1.15, font: {size: 11, color: COLORS.muted}},
    }));
  }

  function renderPlayerList(players) {
    const top = [...players].sort((a, b) => b.Min - a.Min || a.Player.localeCompare(b.Player)).slice(0, 8);
    $('player-list-caption').textContent = players.length ? `${top.length} of ${num(players.length)} matches · most minutes first` : 'No matches';
    $('player-list').innerHTML = top.map((p) => `<button class="player-option" data-player-id="${p.source_row}" aria-pressed="${p.source_row === state.selectedPlayer}" aria-label="Inspect ${escape(p.Player)} at ${escape(p.Squad)}"><strong>${escape(p.Player)}</strong><span>${escape(p.Squad)} · ${escape(p.Pos)}</span><em>${num(p.Min)} min · ${escape(p.style)}</em></button>`).join('');
  }

  async function renderStyles() {
    const revision = ++styleRevision;
    const players = filteredPlayers();
    state.filteredPlayers = players;
    if (!players.some((p) => p.source_row === state.selectedPlayer)) state.selectedPlayer = players[0]?.source_row ?? null;
    const selected = playersById.get(state.selectedPlayer);
    $('player-count').textContent = `${num(players.length)} / ${num(D.players.length)} records`;
    $('minutes-value').textContent = num($('minutes-filter').value);
    $('empty-map').hidden = players.length !== 0;
    $('download-players').disabled = players.length === 0;
    renderPlayerList(players);
    renderProfile(selected);
    const position = $('map-color').value === 'position';
    const categories = position ? Object.keys(ROLE_COLORS) : Object.keys(styleNames).map(Number);
    $('map-legend').innerHTML = categories.map((key) => `<span class="legend-item"><span class="legend-swatch" style="background:${position ? ROLE_COLORS[key] : STYLE_COLORS[key]}"></span>${escape(position ? {DF: 'Defender', MF: 'Midfielder', FW: 'Forward'}[key] : styleNames[key])}</span>`).join('');
    const neighbors = $('map-layout').value;
    const x = `umap_${neighbors}_neighbors_1`;
    const y = `umap_${neighbors}_neighbors_2`;
    const traces = categories.map((category) => {
      const subset = players.filter((p) => (position ? p.official_position : p.cluster) === category);
      return {type: 'scatter', mode: 'markers', name: position ? category : styleNames[category],
        x: subset.map((p) => p[x]), y: subset.map((p) => p[y]),
        marker: {size: 6.5, color: position ? ROLE_COLORS[category] : STYLE_COLORS[category], opacity: .8, line: {width: 0}},
        customdata: subset.map((p) => [p.source_row, escape(p.Player), escape(p.Squad), escape(p.Pos), p.Min, escape(p.style)]),
        hovertemplate: '<b>%{customdata[1]}</b><br>%{customdata[2]} · %{customdata[3]}<br>%{customdata[4]} minutes<br>%{customdata[5]}<extra></extra>',
      };
    });
    if (selected) traces.push({type: 'scatter', mode: 'markers', x: [selected[x]], y: [selected[y]],
      marker: {size: 14, color: position ? ROLE_COLORS[selected.official_position] : STYLE_COLORS[selected.cluster], line: {color: '#fff', width: 2.5}},
      customdata: [[selected.source_row, escape(selected.Player), escape(selected.Squad)]],
      hovertemplate: '<b>%{customdata[1]}</b><br>%{customdata[2]}<extra>Selected</extra>', name: 'Selected player'});
    await plot('style-map', traces, layout({showlegend: false, margin: {l: 40, r: 12, t: 15, b: 40}, dragmode: 'pan',
      uirevision: neighbors,
      xaxis: {title: {text: 'UMAP 1', font: {size: 12, color: COLORS.muted}}, showgrid: false, showticklabels: false, zeroline: false},
      yaxis: {title: {text: 'UMAP 2', font: {size: 12, color: COLORS.muted}}, showgrid: false, showticklabels: false, zeroline: false},
    }));
    if (revision !== styleRevision) return;
    clickHandler('style-map', (event) => {
      const id = event.points[0]?.customdata?.[0];
      if (playersById.has(id)) { state.selectedPlayer = id; renderStyles(); }
    });
  }

  async function renderPositions() {
    const labels = {DF: 'Defenders', MF: 'Midfielders', FW: 'Forwards'};
    $('position-legend').innerHTML = Object.entries(styleNames).map(([key, name]) => `<span class="legend-item"><span class="legend-swatch" style="background:${STYLE_COLORS[Number(key)]}"></span>${escape(name)}</span>`).join('');
    const traces = Object.entries(styleNames).map(([key, name]) => ({
      type: 'bar', orientation: 'h', name, x: D.position_styles.map((p) => p[key]),
      y: D.position_styles.map((p) => labels[p.position]), marker: {color: STYLE_COLORS[Number(key)]},
      customdata: D.position_styles.map((p) => p.position),
      hovertemplate: `%{y}<br>${escape(name)}: %{x:.1f}%<extra></extra>`,
    }));
    await plot('position-chart', traces, layout({barmode: 'stack', bargap: .45, showlegend: false,
      margin: {l: 88, r: 10, t: 8, b: 40},
      xaxis: {range: [0, 100], ticksuffix: '%', dtick: 25, gridcolor: COLORS.grid, tickfont: {color: COLORS.muted, size: 12}},
      yaxis: {autorange: 'reversed', showgrid: false, tickfont: {color: COLORS.muted, size: 12}},
    }));
    clickHandler('position-chart', (event) => {
      $('position-filter').value = event.points[0].customdata;
      renderStyles();
      $('style-map').scrollIntoView({behavior: 'instant', block: 'center'});
    });
  }

  function downloadVisiblePlayers() {
    if (!state.filteredPlayers.length) return;
    const fields = ['source_row', 'Player', 'Squad', 'Comp', 'Pos', 'Min', 'style', ...D.features.map((f) => f.key)];
    const cell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const visible = filteredPlayers();
    const csv = '\ufeff' + [fields.map(cell).join(','), ...visible.map((p) => fields.map((f) => cell(p[f])).join(','))].join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], {type: 'text/csv;charset=utf-8'}));
    const link = document.createElement('a');
    link.href = url; link.download = 'football-visible-players.csv';
    document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    notify(`Downloaded ${num(visible.length)} player records`);
  }

  function caseValue(stat) {
    return stat.unit === 'minutes' ? num(stat.value) : stat.value.toFixed(2);
  }

  function renderCases() {
    const search = normalize($('case-search').value.trim());
    const theme = $('case-theme').value;
    const cases = (D.case_studies || []).filter((c) => (!search || normalize(`${c.name} ${c.club}`).includes(search))
      && (theme === 'all' || theme === c.theme));
    $('case-count').textContent = `${cases.length} of ${casesById.size} case studies`;
    $('empty-cases').hidden = cases.length !== 0;
    $('case-grid').innerHTML = cases.map((c) => {
      const player = playersById.get(c.source_row);
      return `<article class="case-card"><div><span class="case-avatar" aria-hidden="true"><svg class="icon"><use href="#icon-jersey"/></svg></span><h3>${escape(c.name)}</h3><p>${escape(c.club)} · ${escape(player.Pos)}</p></div><div class="case-subject"><p class="case-topic">${escape(c.title)}</p><p>${escape(c.theme)}</p></div><button class="button quiet" data-case-id="${escape(c.id)}" aria-label="Read case study: ${escape(c.name)}">Read case</button></article>`;
    }).join('');
  }

  async function renderCaseComparison() {
    const c = casesById.get(currentCase);
    if (!c) return;
    const other = casesById.get($('case-compare').value) || casesById.get(c.compare_with);
    const player = playersById.get(c.source_row);
    const comparison = playersById.get(other.source_row);
    const features = c.highlights.filter((s) => s.key !== 'Min').slice(0, 2);
    $('case-contrast-title').textContent = `${c.name} & ${other.name}`;
    const contrasts = features.map((s) => `${s.label.toLowerCase()} rates of ${Number(player[s.key]).toFixed(2)} and ${Number(comparison[s.key]).toFixed(2)} per 90`);
    const cluster = player.cluster === comparison.cluster
      ? 'They share a style cluster, but their individual rates are not identical.'
      : `They belong to different style groups: ${player.style.toLowerCase()} and ${comparison.style.toLowerCase()}.`;
    $('case-contrast').textContent = `In the order shown, these players record ${contrasts.join(' and ')}. ${cluster}`;
    $('case-exposure').textContent = `Recorded exposure: ${num(player.Min)} minutes for ${c.name}, ${num(comparison.Min)} for ${other.name}. Rates come from the same snapshot; smaller samples can be noisier.`;
    const values = [player, comparison].flatMap((p) => D.features.map((f) => p[`z_${f.key}`]));
    const traces = [player, comparison].map((p, index) => ({type: 'bar', orientation: 'h', name: p.Player,
      x: D.features.map((f) => p[`z_${f.key}`]), y: D.features.map((f) => f.label),
      marker: {color: index === 0 ? COLORS.accent : '#91b1d1'},
      customdata: D.features.map((f) => p[f.key]),
      hovertemplate: '%{y}<br>%{customdata:.2f} per 90<br>%{x:.2f} standard deviations<extra>%{fullData.name}</extra>',
    }));
    await plot('case-profile-chart', traces, layout({barmode: 'group', bargap: .22, bargroupgap: .1,
      margin: {l: 110, r: 12, t: 56, b: 37},
      xaxis: {range: [Math.min(-1.5, ...values) - .15, Math.max(2, ...values) + .3], gridcolor: COLORS.grid,
        zeroline: true, zerolinecolor: '#7a9480', tickfont: {size: 11, color: COLORS.muted},
        title: {text: 'Standard deviations from cohort mean', font: {size: 11, color: COLORS.muted}}},
      yaxis: {autorange: 'reversed', showgrid: false, fixedrange: true, tickfont: {size: 11, color: COLORS.muted}},
      legend: {orientation: 'h', x: 0, y: 1.23, font: {size: 11, color: COLORS.muted}},
    }));
  }

  function openCase(id) {
    const c = casesById.get(id);
    if (!c) return;
    currentCase = id;
    const player = playersById.get(c.source_row);
    $('case-dialog-theme').textContent = c.theme;
    $('case-title').textContent = c.name;
    $('case-dialog-club').textContent = `${c.club} · ${LEAGUES[player.Comp]} · recorded position: ${player.Pos}`;
    $('case-story-title').textContent = c.title;
    $('case-narrative').textContent = c.body;
    $('case-style').textContent = player.style;
    $('case-style').style.color = STYLE_COLORS[player.cluster];
    $('case-key-stats').innerHTML = c.highlights.map((s) => `<div class="case-stat"><strong>${caseValue(s)}</strong><span>${escape(s.label)}${s.unit === 'minutes' ? '' : ' per 90'}</span><small>${s.percentile == null ? 'Style-source exposure' : `Cohort percentile: ${s.percentile.toFixed(0)} / 100`}</small></div>`).join('');
    $('case-compare').replaceChildren(...D.case_studies.filter((s) => s.id !== id).map((s) => new Option(`${s.name} · ${s.club}`, s.id)));
    $('case-compare').value = c.compare_with;
    $('case-advanced-note').textContent = `Separate 2026/27 WhoScored collection (${D.meta.advanced_collection}); ${num(c.advanced_minutes)} matched minutes. These variables do not enter the ten-feature style clustering. Percentages remain percentages.`;
    $('case-advanced-stats').innerHTML = c.advanced.map((s) => `<div class="case-stat"><strong>${s.value.toFixed(2)}${s.unit === '%' ? '%' : ''}</strong><span>${escape(s.label)}${s.unit === '%' ? '' : ' /90'}</span></div>`).join('');
    $('case-label-note').textContent = `Recorded valid labels: ${c.official_positions.join(', ')}. First-listed: ${c.official_positions[0]}. Core 12 → advanced 23 tests added predictors; advanced 23 → tuned 23 tests parameter selection.`;
    const names = {linear: 'Linear family', logistic: 'Logistic', neural: 'Neural'};
    $('case-prediction-table').querySelector('tbody').innerHTML = c.predictions.map((row) => `<tr><th scope="row">${names[row.model]}</th>${['baseline', 'advanced', 'tuned'].map((arm) => {
      const p = row[arm];
      return `<td><span class="case-prediction ${p.correct ? 'prediction-match' : 'prediction-miss'}">${escape(p.label)} · ${p.correct ? 'match' : 'mismatch'}</span></td>`;
    }).join('')}</tr>`).join('');
    const dialog = $('case-dialog');
    if (!dialog.open) dialog.showModal();
    document.body.classList.add('dialog-open');
    dialog.scrollTop = 0;
    renderCaseComparison();
  }

  function initCases() {
    renderCases();
    $('case-grid').addEventListener('click', (event) => {
      const button = event.target.closest('[data-case-id]');
      if (!button) return;
      const hash = `#case/${button.dataset.caseId}`;
      if (location.hash === hash) openCase(button.dataset.caseId);
      else location.hash = hash;
    });
    $('case-search').addEventListener('input', renderCases);
    $('case-theme').addEventListener('change', renderCases);
    $('case-compare').addEventListener('change', renderCaseComparison);
    const dialog = $('case-dialog');
    $('close-case').addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => {
      document.body.classList.remove('dialog-open');
      if (location.hash.startsWith('#case/')) history.replaceState(null, '', '#cases');
    });
    dialog.addEventListener('click', (event) => {
      const r = dialog.getBoundingClientRect();
      if (event.target === dialog && (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom)) dialog.close();
    });
    $('case-open-map').addEventListener('click', () => {
      const c = casesById.get(currentCase);
      state.selectedPlayer = c.source_row;
      $('player-search').value = ''; $('league-filter').value = 'all'; $('position-filter').value = 'all';
      $('style-filter').value = 'all'; $('minutes-filter').value = '180'; $('map-layout').value = '30';
      dialog.close();
      location.hash = 'styles';
      requestAnimationFrame(() => $('style-map').scrollIntoView({block: 'center'}));
    });
  }

  function switchView(view) {
    const caseId = view.startsWith('case/') ? view.slice(5) : null;
    if (caseId) view = 'cases';
    const tuningRequested = view === 'tuning';
    if (tuningRequested) view = 'models';
    if (!['models', 'runtime', 'styles', 'cases'].includes(view)) view = 'models';
    state.view = view;
    for (const tab of document.querySelectorAll('[data-view]')) {
      const active = tab.dataset.view === view;
      tab.setAttribute('aria-selected', String(active)); tab.tabIndex = active ? 0 : -1;
      $(`panel-${tab.dataset.view}`).hidden = !active;
    }
    if (view === 'models') {
      renderModels();
      const ready = renderTuning();
      if (tuningRequested && D.tuning) ready.then(() => $('tuning-section').scrollIntoView({block: 'start'}));
    }
    if (view === 'runtime') renderRuntime();
    if (view === 'styles') { renderStyles(); renderPositions(); }
    if (view === 'cases') { renderCases(); if (caseId) openCase(caseId); }
  }

  function initMethods() {
    const dialog = $('methods-dialog');
    const open = () => { dialog.showModal(); document.body.classList.add('dialog-open'); };
    $('open-methods').addEventListener('click', open);
    document.querySelectorAll('[data-open-methods]').forEach((b) => b.addEventListener('click', open));
    $('close-methods').addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => document.body.classList.remove('dialog-open'));
    dialog.addEventListener('click', (event) => {
      const rect = dialog.getBoundingClientRect();
      if (event.target === dialog && (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom)) dialog.close();
    });
    const counts = D.cohort.primary_class_counts;
    $('methods-class-balance').textContent = `First-listed classes: DF ${counts.DF}, MF ${counts.MF}, FW ${counts.FW}. Midfielders are the largest class (${pct(counts.MF / D.cohort.comparison_records)}). No class balancing was added; this comparison changes the predictor set. Alternative-label training weights are a separate issue, described in each model's configuration.`;
    const statuses = D.cohort.match_status_counts;
    $('methods-exclusions').textContent = D.reconciliation
      ? `Of ${num(D.cohort.old_notebook_eligible)} originally eligible records, ${num(D.reconciliation.recovered_records)} were recovered through reviewed aliases and corroborating identity evidence. ${num(statuses.baseline_advanced_exposure_mismatch || 0)} Roma/Parma records still have inconsistent baseline/advanced exposure; ${num(statuses.fewer_than_270_current_minutes || 0)} are just below the exact 270-minute cutoff. Country discrepancies remain flagged and are not model predictors. All fixed-model and nested-search comparisons use the same ${num(D.cohort.comparison_records)} retained records. Enlarging the cohort changes fold membership, so its scores are not a paired accuracy improvement over the older cohort.`
      : `Of ${num(D.cohort.old_notebook_eligible)} originally eligible records, ${statuses.unmatched_identity} were unmatched, ${statuses.nationality_conflict} had a nationality conflict, ${statuses.current_source_exposure_mismatch} had inconsistent current exposure, and ${statuses.fewer_than_270_current_minutes} had fewer than 270 current minutes. Both model arms use the same included records.`;
    $('methods-dates').textContent = `Kaggle snapshot: ${D.meta.raw_snapshot}. Advanced WhoScored collection: ${D.meta.advanced_collection}. Runtime benchmark: ${D.meta.benchmark_date}. Source and artifact SHA-256 hashes are included in the display-data download.`;
  }

  function init() {
    initCohort(); initStyleControls(); initMethods(); initCases();
    document.querySelectorAll('[data-view]').forEach((button) => button.addEventListener('click', () => {
      if (location.hash === `#${button.dataset.view}`) switchView(button.dataset.view);
      else location.hash = button.dataset.view;
    }));
    document.querySelector('.tabs').addEventListener('keydown', (event) => {
      const tabs = [...document.querySelectorAll('[data-view]')];
      const current = tabs.indexOf(document.activeElement);
      if (current < 0 || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      const index = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (current + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
      tabs[index].focus(); tabs[index].click();
    });
    window.addEventListener('hashchange', () => switchView(location.hash.slice(1)));
    $('model-select').addEventListener('change', renderModels);
    $('model-metric').addEventListener('change', renderModels);
    $('tuning-model').addEventListener('change', renderTuning);
    $('tuning-metric').addEventListener('change', renderTuning);
    document.querySelectorAll('[data-evaluation]').forEach((button) => button.addEventListener('click', () => {
      state.evaluation = button.dataset.evaluation;
      document.querySelectorAll('[data-evaluation]').forEach((b) => b.setAttribute('aria-pressed', String(b === button)));
      renderModels();
    }));
    for (const id of ['runtime-metric', 'runtime-time', 'runtime-cap']) $(id).addEventListener('change', renderRuntime);
    $('runtime-inspect').addEventListener('change', () => {
      const row = D.benchmark.rows.find((r) => benchmarkId(r) === $('runtime-inspect').value);
      if (row) benchmarkDetail(row);
    });
    for (const id of ['league-filter', 'position-filter', 'style-filter', 'map-color', 'map-layout']) $(id).addEventListener('change', renderStyles);
    $('minutes-filter').addEventListener('input', renderStyles);
    let searchTimer;
    $('player-search').addEventListener('input', () => { clearTimeout(searchTimer); searchTimer = setTimeout(renderStyles, 120); });
    $('reset-filters').addEventListener('click', () => {
      $('player-search').value = ''; $('league-filter').value = 'all'; $('position-filter').value = 'all'; $('style-filter').value = 'all';
      $('minutes-filter').value = '180'; $('map-color').value = 'style'; $('map-layout').value = '30'; renderStyles();
    });
    $('player-list').addEventListener('click', (event) => {
      const button = event.target.closest('[data-player-id]');
      if (button) { state.selectedPlayer = Number(button.dataset.playerId); renderStyles(); }
    });
    $('download-players').addEventListener('click', downloadVisiblePlayers);
    switchView(location.hash.slice(1) || 'models');
    document.documentElement.dataset.ready = 'true';
  }

  init();
})();
