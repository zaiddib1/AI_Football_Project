/* Explain the actual fixed and final selected settings without changing models. */
(() => {
  'use strict';
  const D=window.FOOTBALL_DATA, C=window.FOOTBALL_MODEL_INTERPRETATION?.configurations;
  const $=id=>document.getElementById(id);
  if (!C || $('fixed-configuration-guide')) return;
  const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const number=value=>Number(value).toLocaleString('en-GB',{maximumSignificantDigits:6});
  const parameterNames={
    'Hidden layers':'hidden_layer_sizes','Activation':'activation','Optimizer':'solver',
    'Initial learning rate':'learning_rate_init','Batch size':'batch_size','Training limit':'max_iter',
    'Loss patience':'n_iter_no_change, tol','Validation early stopping':'early_stopping',
    'Random seed':'random_state','Intercept':'fit_intercept','Coefficient constraint':'positive',
    'Penalty type':'l1_ratio','Penalty strength':'C','Iteration limit':'max_iter','Convergence tolerance':'tol'
  };
  const setting=(name,value,meaning,parameter=parameterNames[name])=>`<div class="configuration-setting"><dt>${esc(name)}${parameter?` (<code>${esc(parameter)}</code>)`:''}<strong>${esc(value)}</strong></dt><dd>${esc(meaning)}</dd></div>`;
  const group=(title,rows)=>`<article class="configuration-group"><h4>${esc(title)}</h4><dl>${rows.join('')}</dl></article>`;
  const estimatorNames={LinearRegression:'Ordinary least squares',Ridge:'Ridge regression',MultiTaskElasticNet:'Multi-task elastic net',LogisticRegression:'Logistic regression',MLPClassifier:'Neural network'};

  function promote(listId,phase,title) {
    const list=$(listId);if (!list) return;
    const details=list.closest('details'), grid=details.closest('.model-grid');
    details.classList.add('configuration-guide');details.id=`${phase}-configuration-guide`;
    const summary=details.querySelector('summary');
    summary.innerHTML=`<span>${esc(title)}</span><span class="configuration-selected" id="${phase}-configuration-label"></span>`;
    const original=[...details.children].filter(e=>e!==summary);
    const guide=document.createElement('div');guide.className='configuration-content';guide.id=`${phase}-configuration-content`;
    const exact=document.createElement('details');exact.className='configuration-exact';
    const label=document.createElement('summary');label.textContent='Exact software settings';
    const pre=document.createElement('pre');pre.id=`${phase}-configuration-json`;
    exact.append(label,pre,...original);details.append(guide,exact);
    const jump=document.createElement('button');jump.className='text-link configuration-jump';
    jump.textContent=phase==='fixed'?'Read model configuration':'Read final configuration';
    jump.setAttribute('aria-controls',details.id);
    jump.addEventListener('click',()=>{details.open=true;details.scrollIntoView({block:'start'});summary.focus({preventScroll:true});});
    list.closest('.model-detail')?.append(jump);
    // The original detail is now inside the exact-values appendix; place the
    // whole guide below its chart instead of squeezing it into the sidebar.
    grid.after(details);
  }

  function render(phase) {
    const kind=$(phase==='fixed'?'model-select':'tuning-model').value;
    const cfg=C[phase==='fixed'?'fixed':'tuned'][kind];if (!cfg) return;
    const p=cfg.parameters, final=phase==='tuned', regression=kind==='linear';
    const label=estimatorNames[cfg.estimator] || cfg.estimator;
    $(`${phase}-configuration-label`).textContent=`${label} · ${final?'Selected on all records':'Fixed comparison settings'}`;
    const modelSummary=regression
      ? `${label} fits three numerical targets for DF, MF and FW. Each position score is a weighted sum of the player's statistics.`
      : kind==='logistic'
        ? 'Logistic regression learns a weighted combination of statistics for each position, then turns the three scores into class probabilities.'
        : 'The neural network passes statistics through hidden layers that can learn nonlinear combinations of events before producing three position probabilities.';
    const scope=final
      ? `This is the configuration selected using grouped search on all ${D.cohort.comparison_records.toLocaleString('en-GB')} records and then refitted. The outer-CV score evaluates the selection procedure; its five folds can select different settings.`
      : `These settings stay the same in the ${D.meta.baseline_features}-predictor baseline and ${D.meta.advanced_features}-predictor advanced arm. The comparison above changes the input statistics while holding the model settings fixed.`;
    const groups=[];
    let architecture='';
    if (kind==='neural') {
      const layers=p.hidden_layer_sizes;
      const stochastic=p.solver!=='lbfgs';
      const optimizers={adam:['Adam','Adapts gradient update sizes using recent first and second moments.'],
        sgd:['SGD','Updates weights with stochastic gradients, optionally using momentum and an adaptive learning-rate schedule.'],
        lbfgs:['L-BFGS','Uses a quasi-Newton optimizer on the complete training set; minibatches and stochastic learning-rate settings are not used.']};
      const optimizer=optimizers[p.solver] || [p.solver,'Optimizes the network weights.'];
      architecture=`<div class="configuration-architecture" role="img" aria-label="${esc(`${final?D.meta.advanced_features:`${D.meta.baseline_features} or ${D.meta.advanced_features}`} inputs, hidden layers ${layers.join(' then ')}, 3 position outputs`)}">${[
        [final?D.meta.advanced_features:`${D.meta.baseline_features} / ${D.meta.advanced_features}`,'input statistics'],
        ...layers.map((n,i)=>[n,`hidden layer ${i+1}`]),[3,'DF · MF · FW']
      ].map(([n,text])=>`<div aria-hidden="true"><b>${n}</b><span>${text}</span></div>`).join('')}</div>`;
      const activations={relu:['ReLU','Adds nonlinearity by retaining positive signals and setting negative signals to zero.'],
        logistic:['Sigmoid','Maps hidden-layer signals to values between 0 and 1. This activation does not turn the network into logistic regression.'],
        tanh:['Tanh','Maps hidden-layer signals to values between −1 and 1, allowing nonlinear feature combinations.']};
      const activation=activations[p.activation] || [p.activation,'Controls how a hidden neuron transforms its input.'];
      groups.push(group('Network structure',[
        setting('Hidden layers',layers.join(' then '),`${layers.length} hidden ${layers.length===1?'layer':'layers'}: ${layers.map((n,i)=>`${number(n)} neurons in layer ${i+1}`).join('; ')}. This controls the network's capacity.`),
        setting('Activation',activation[0],activation[1])
      ]));
      groups.push(group('Learning and regularization',[
        setting('Weight penalty',`α = ${number(p.alpha)}`,'An L2 penalty discourages large weights. Higher α strengthens shrinkage within this model family.','alpha'),
        setting('Optimizer',optimizer[0],optimizer[1]),
        ...(stochastic?[setting('Initial learning rate',number(p.learning_rate_init),'Sets the starting scale of weight updates; larger values can change convergence speed and stability.')]:[]),
        ...(p.solver==='sgd'?[
          setting('Learning-rate schedule',p.learning_rate,'Constant keeps the starting rate; adaptive reduces it after insufficient training-loss improvement.','learning_rate'),
          setting('Momentum',number(p.momentum),'Carries information from previous gradient updates; zero disables momentum.','momentum'),
          setting('Nesterov momentum',p.nesterovs_momentum?'On':'Off','A look-ahead momentum update, active only when momentum is positive.','nesterovs_momentum')]:[])
      ]));
      groups.push(group('Training and stopping',[
        ...(stochastic?[setting('Batch size',p.batch_size==='auto'?'Automatic · up to 200':number(p.batch_size),'How many training examples contribute to a weight update.')]:[]),
        setting('Training limit',`${number(p.max_iter)} ${stochastic?'epochs':'iterations'} maximum`,stochastic?'One epoch is a pass through the training examples. Convergence can stop training earlier.':'L-BFGS stops at convergence or its optimization limit; these iterations are not stochastic training epochs.'),
        ...(stochastic?[setting('Loss patience',`${p.n_iter_no_change} epochs · tolerance ${p.tol}`,'Training can stop when loss fails to improve enough for this many epochs, even with validation early stopping disabled.')]:[
          setting('Function-call limit',number(p.max_fun),'L-BFGS also has a separate maximum number of loss-function evaluations.','max_fun')]),
        setting('Validation early stopping',stochastic?(p.early_stopping?'On':'Off'):'Not used by L-BFGS','An internal random validation split would break player grouping after label expansion, so this study does not use that split.'),
        setting('Random seed',String(p.random_state),'Controls initialization and training randomness for repeatability; one seed does not show variability across runs.')
      ]));
    } else {
      groups.push(group('Model structure',[
        setting('Estimator',label,regression?'Fits three position-share targets using linear relationships.':'Fits a classifier for the three position labels.'),
        setting('Intercept',p.fit_intercept?'Included':'Disabled','Allows a learned baseline offset in the position scores.'),
        ...(regression?[setting('Coefficient constraint',p.positive?'Nonnegative':'Positive and negative allowed','Controls signs of learned feature weights. This is separate from clipping negative output scores after prediction.')]:[])
      ]));
      const rows=[];
      if (cfg.estimator==='LinearRegression') rows.push(setting('Weight penalty','None','Ordinary least squares minimizes squared target errors without an additional shrinkage penalty.'));
      else if (regression) {
        rows.push(setting('Weight penalty',`α = ${number(p.alpha)}`,cfg.estimator==='Ridge'?'Ridge adds an L2 penalty. Larger α shrinks coefficients more strongly; this selected estimator differs from the fixed ordinary least-squares model.':'Controls shrinkage of the linear coefficients.','alpha'));
        if (cfg.estimator==='MultiTaskElasticNet') rows.push(setting('L1 / L2 mix',number(p.l1_ratio),'Controls the balance between joint sparse coefficients and L2 shrinkage.','l1_ratio'));
      }
      else {
        const ratio=p.l1_ratio;
        rows.push(setting('Penalty type',ratio===0?'L2':ratio===1?'L1':`L1 / L2 mix · ${number(ratio)}`,
          ratio===0?'Discourages large coefficients by penalizing squared weights.':ratio===1?'Can shrink some coefficients to zero.':'The mixing ratio blends L1 and L2 penalties; 0 means pure L2 and 1 means pure L1.'));
        rows.push(setting('Penalty strength',`C = ${number(p.C)}`,p.C==='Infinity'?'Infinite C selects an unpenalized fit.':'C is inverse regularization strength: smaller C means a stronger penalty on the coefficients.'));
        rows.push(setting('Class weights',p.class_weight || 'None',p.class_weight==='balanced'?'Additional inverse-frequency class weights multiply the alternative-label sample weights.':'No additional class-frequency weights are applied.','class_weight'));
      }
      groups.push(group('Regularization',rows));
      groups.push(group('Fitting the model',[
        setting('Solver',cfg.estimator==='MultiTaskElasticNet'?'Coordinate descent':p.solver || 'Least-squares solve',cfg.estimator==='MultiTaskElasticNet'?'Jointly shrinks the three output coefficient vectors using multi-task coordinate descent.':p.solver==='saga'?'SAGA supports mixed L1/L2 penalties. The solver changes how the chosen objective is optimized.':p.solver==='lbfgs'?`L-BFGS iteratively optimizes the ${regression?'regression':'classifier'} objective.`:p.solver==='svd'?'A direct singular-value-decomposition solve; an iteration budget is not used for this selected solver.':'Solves the linear least-squares problem without the classifier or neural training-epoch loop.',p.solver?'solver':null),
        ...(!regression?[setting('Iteration limit',`${number(p.max_iter)} maximum`,'An optimization cap, rather than a promise to use every iteration. Convergence can stop the solver earlier.'),
          setting('Convergence tolerance',String(p.tol),'Controls when the solver considers its optimization sufficiently converged.')]:[]),
        ...(regression && (cfg.estimator==='MultiTaskElasticNet' || p.solver==='lbfgs')?[
          setting('Iteration limit',`${number(p.max_iter)} maximum`,'Bounds the iterative regression solver; a direct SVD fit does not use this limit.'),
          setting('Convergence tolerance',String(p.tol),'Controls the iterative solver stopping condition.')]:[])
      ]));
    }
    const labels=regression
      ? 'One training record retains fractional targets: MF,FW becomes DF = 0, MF = 0.5, FW = 0.5. Both supplied roles contribute without duplicating the record.'
      : kind==='logistic'
        ? `A record labelled MF,FW is expanded into two training examples, each weighted 0.5. Its total sample weight stays 1 before any optional class weights. Class balancing is a separate setting; it is ${p.class_weight==='balanced'?'enabled':'disabled'} here.`
        : 'A record labelled MF,FW becomes two training examples without half-weighting. Dual-position records therefore have greater training influence than single-position records in this setup.';
    const output=regression
      ? 'After prediction, negative role scores are clipped to zero and the scores are normalized. If all three are zero, equal shares are used. These shares are not calibrated probabilities; the highest score supplies the predicted label.'
      : 'The highest DF/MF/FW class probability supplies the predicted label. The page reports agreement with recorded labels; individual probability calibration is not evaluated here.';
    const documentation=cfg.estimator==='MLPClassifier'?'neural_network.MLPClassifier':`linear_model.${cfg.estimator}`;
    $(`${phase}-configuration-content`).innerHTML=`<p class="configuration-intro">${esc(modelSummary)}</p><p class="configuration-scope">${esc(scope)}</p>${architecture}
      <div class="configuration-groups">${groups.join('')}</div>
      <div class="configuration-context"><article><h4>Players with more than one position</h4><p>${esc(labels)}</p></article><article><h4>From output to a predicted position</h4><p>${esc(output)}</p></article></div>
      <details class="configuration-preprocessing"><summary>Shared preprocessing and evaluation</summary><p>Missing numerical values use training-fold medians. StandardScaler then centers and scales each feature using training-fold values. This makes event rates comparable for penalties and optimization. Each validation prediction uses a pipeline fitted without that player's group.</p><p>Only declared numerical predictors enter the model. Names, player IDs and position columns are excluded. Counts use per-90 rates; pass completion remains a percentage. Parameter effects are evaluated as a configuration, so a gain cannot be attributed to one setting alone.</p></details>
      <p class="configuration-source">Settings verified against scikit-learn ${esc(C.sklearn_version)} and the experiment constructors. <a href="https://scikit-learn.org/stable/modules/generated/sklearn.${documentation}.html" target="_blank" rel="noreferrer">Estimator reference</a>${final?' · <a href="downloads/hyperparameter-selected-configurations.csv" download>Selections by outer fold</a>':''}</p>`;
    $(`${phase}-configuration-json`).textContent=JSON.stringify({estimator:cfg.estimator,...(cfg.selected?{selected_parameters:cfg.selected}:{}),effective_parameters:p},null,2);
  }
  promote('model-parameters','fixed','Model configuration');
  if ($('tuning-config') && C.tuned) promote('tuning-config','tuned','Final model configuration');
  new MutationObserver(()=>render('fixed')).observe($('model-parameters'),{childList:true});
  if ($('tuning-config')) new MutationObserver(()=>render('tuned')).observe($('tuning-config'),{childList:true});
  render('fixed');if ($('tuning-config')) render('tuned');
})();
