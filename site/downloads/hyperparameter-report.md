# Broad WhoScored parameter search

All three model families were searched on the same 1,243 matched player–club
records (1,242 players) and 23 predictors. Nested CV measures the
selection procedure; broader tuning is not guaranteed to improve a strong fixed model.

## Accuracy on outer test folds

| Model | Fixed advanced | Nested tuned | Change (percentage points) |
| --- | ---: | ---: | ---: |
| Linear family | 88.74% | 88.90% | +0.16 |
| Logistic regression | 89.94% | 89.70% | -0.24 |
| Neural network | 85.60% | 89.54% | +3.94 |

The neural procedure improved in **5 of five outer folds**, using adam, sgd
among its outer-fold winners. Its any-listed result differs from the fixed logistic model by 5 correct records. These data do not establish a clear model ranking. The final full-data neural selection can choose a
different optimizer from those outer folds; it must not inherit their test score as though
it were evaluated independently.

These are pooled predictions from five outer folds. Each outer fold selects parameters
using three inner folds drawn only from that outer training set. Players are grouped at
both levels, and both arms use the fixed comparison's outer folds on this same cohort.
The fixed arm reproduced that cohort's saved advanced scores and out-of-fold predictions.
No outer test score chooses parameters. Expanding the cohort changes fold membership;
these are not a paired accuracy comparison with the earlier 1,089-record experiment.
Exact ties use the declared candidate order, with the fixed configuration first.

| Tuned model | First-listed accuracy | Single-position accuracy | Primary macro F1 | Primary balanced accuracy |
| --- | ---: | ---: | ---: | ---: |
| Linear family | 82.46% | 86.51% | 0.810 | 79.17% |
| Logistic regression | 83.11% | 87.59% | 0.822 | 81.40% |
| Neural network | 83.43% | 87.29% | 0.826 | 82.37% |

The selection objective is any-listed accuracy, matching the original experiment.
First-listed, single-position, macro F1 and balanced accuracy give stricter or imbalance-aware
views; they are not separate optimization objectives. Multi-position players have more
valid answers under any-listed scoring. There are only five outer folds, with one model seed.

## Search coverage

**328 unique configurations; 5,904 inner-validation pipeline fits.**
Each configuration is evaluated in five outer-training searches and one full-data search.
There were 0 failed candidate evaluations and 330 convergence warnings
across inner fits. Warnings and failed configurations remain in the raw evidence.

- **Linear family — 128 configurations:** ordinary least-squares intercept and
  nonnegative-coefficient options; Ridge alpha from 1e-6 to 1e6, intercept and positivity;
  multi-task elastic-net alpha from 1e-5 to 10, L1 ratios 0.1/0.5/0.9/1, and intercept.
  Ridge and elastic net are distinct regularized alternatives, not extra OLS parameters.
- **Logistic — 103 configurations:** C from 0.001 to 1,000; L2/L1/elastic-net
  regularization, supported lbfgs/saga solvers, unpenalized fits, intercept, and optional balanced
  class weights. Most candidates allow 3,000 iterations; the exact fixed 2,000-cap reference is included.
- **Neural — 97 configurations:** the exact fixed reference plus 32 seeded
  sampled configurations per optimizer (Adam, SGD, L-BFGS). Eight architectures span one to
  three layers and widths 16–128; activations are ReLU/tanh/logistic; alpha spans 1e-6 to 1.
  Stochastic solvers vary batch size and learning rate; SGD also varies momentum and schedule.
  All use at most 1,500 iterations. The exact ranges and actual draws are in `candidates.json`.

Early stopping is disabled because the MLP's internal random split would break player grouping
after alternative-label expansion. Linear targets remain fractional position shares. Logistic
training weights each expanded label by 1/number of labels; neural labels retain the earlier
unweighted expansion. These training policies are fixed throughout the comparison.

## Execution cost

| Model | Parameter-search wall time | Fixed full-data fit | Selected full-data fit |
| --- | ---: | ---: | ---: |
| Linear family | 35.8 s | 5.08 ms | 4.41 ms |
| Logistic regression | 137.3 s | 12.27 ms | 47.83 ms |
| Neural network | 1009.8 s | 1128.34 ms | 9911.56 ms |

Search time includes all five nested selections and final full-data selection, with
4 candidate workers and one numerical-library thread per worker.
Full-data fitting uses all 1,243 records with one numerical-library thread;
values are medians of three fresh fits. Final fitting time excludes parameter selection.
Outer-fold refit and prediction times are also in `summary.csv` and each model's
`refit_timings.csv`. Candidate times occur concurrently and must not be summed as wall time.
These measurements are from Apple M5, Python 3.14.7.

## Final configurations for fitting all available data

- **Linear family:** `{"alpha": 0.01, "estimator": "multitask_elastic_net", "fit_intercept": true, "l1_ratio": 1.0}`
- **Logistic regression:** `{"C": 0.1, "class_weight": null, "estimator": "logistic", "fit_intercept": true, "l1_ratio": 0.5, "max_iter": 3000, "solver": "saga"}`
- **Neural network:** `{"activation": "logistic", "alpha": 5.105466286629376e-06, "batch_size": 32, "estimator": "mlp", "hidden_layer_sizes": [64, 32], "learning_rate": "adaptive", "learning_rate_init": 0.08390644655999822, "max_iter": 1500, "momentum": 0.0, "n_iter_no_change": 20, "nesterovs_momentum": false, "solver": "sgd"}`

These configurations were selected with a separate three-fold grouped search on all records.
Their best inner scores are selection scores, **not new test accuracy**. The nested score above
evaluates a procedure that may choose different settings in each outer fold; it is not an
independent test score for the single final pipeline. Final pipelines are saved in each
model's `selected_pipeline.joblib` with feature order and versions in `manifest.json`.
Each pipeline also has `model_metadata.json` with its output contract, class order
**DF, MF, FW**, and checksum. Linear predictions require clipping and normalization;
`position_hyperparameter_search.predict_scores` applies the recorded postprocessing.

## Data and interpretation

This search keeps the matched 270-minute experiment, not the separate 180-minute style cohort.
All predictors are the existing reconciled WhoScored statistics and age. IDs, positions,
names, league and club remain metadata. No source rows, notebook cells or previous results
were changed by the search. Imputation and scaling are fitted inside every training fold.
Counts remain per 90, percentages remain percentages, and no extra feature selection is used.
There is no match-date column to parse; birth year stays excluded because age is available.

The earlier holdout has already been examined and overlaps CV, so it is not presented as
a fresh final test. Searches are broad rather than exhaustive. Fixed features, earlier
cohort decisions, a single initialization seed and one season limit broader claims.

## Evidence and reproduction

- `model_comparison.csv`: fixed versus nested metrics, costs and final selected configurations.
- `all_outer_fold_scores.csv` and each model's `out_of_fold_predictions.csv`: actual test-fold evidence.
- `all_candidate_scores.csv`: every candidate's inner selection scores; these are not test scores.
- `selected_configurations.csv`: winners in each outer fold and full-data selection.
- `split_manifest.json`: row memberships and groups; no player crosses a train/test split.
- `manifest.json`: input/code hashes, versions, timing settings and original-file preservation.
- Each model's `full_data_leaderboard.csv`: ranked full-data selection scores, for inspection only.

From the repository root: `python scripts/run_reconciled_position_models.py --jobs 4`.
An interrupted run can resume with `--resume results/hyperparameter_search_reconciled/20261130T150226Z` while code,
dependencies and protected inputs are identical. Checkpoints retain completed candidates.

Method reference: [scikit-learn nested cross-validation](https://scikit-learn.org/stable/auto_examples/model_selection/plot_nested_cross_validation_iris.html).
