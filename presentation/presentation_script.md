# Football Role Explorer Presentation Script

**Target length:** 20 minutes, including website interactions.

**Preparation:** Open `site/visual.html#models` and begin on the **Position models** tab. Use the updated WhoScored dataset on the **Player styles** tab. The script distinguishes the position-model cohort from the separate style cohort and the older player-story snapshot.

## 0:00–0:45 | Opening

**On screen:** Position models.

> “I’ll walk through how we assembled the data, what the additional statistics contribute, and how three models performed. Then we’ll switch from predicting broad positions to exploring playing styles, look closely at Erling Haaland’s profile, and finish with a player story that shows both the value and the limits of these analyses.”

## 0:45–3:00 | Dataset and Added Features

**On screen:** Position models. Point out the cohort details and the feature comparison.

> “The site brings together two related but distinct experiments. For position prediction, we start with an older dataset for its position labels and eligibility rules, then match records to current WhoScored statistics. We require player and club identity to match and check that competition and playing-time records agree.”

> “That gives us 1,089 matched player–club records, representing 1,088 unique players. Records must meet the original appearance eligibility and have at least 270 current minutes. The labels are Defender, Midfielder, and Forward; 188 records have more than one listed position.”

> “The model comparison uses the same matched records and evaluation folds for both feature sets. The baseline has 12 predictors: 11 event rates plus age. The expanded set has 23 predictors, adding 11 WhoScored statistics.”

> “Those additions cover key passes, passing volume and accuracy, pass completion, long balls, successful dribbles, aerial duels won, clearances, blocks, dispossessions and poor controls. Count statistics are converted to per-90 rates; pass completion remains a percentage. The source doesn’t provide expected goals or expected assists.”

> “The important data detail is that the older file supplies labels and eligibility, not the model’s performance statistics. Both predictor sets use reconciled current statistics. IDs, names, clubs and position labels aren’t predictors. Preprocessing is fitted within each training fold, and folds are grouped by player so the same player doesn’t appear in both training and validation.”

## 3:00–4:45 | Linear Regression

**On screen:** Select **Linear regression**. Open its model configuration.

> “The linear model treats position as three separate numerical targets: DF, MF and FW. A record labelled MF and FW contributes half to each of those two targets rather than being duplicated. The model learns a linear score for each position.”

> “This is ordinary least squares: it has no regularization penalty in the fixed comparison. After prediction, negative scores are clipped and the remaining scores are normalized into shares. Those shares are not calibrated probabilities; the highest score gives the predicted position.”

> “The fixed comparison doesn’t tune the model’s settings. The separate search later explores regularized alternatives too, including Ridge and multi-task elastic net.”

**Talking point:** A comparatively simple model provides a useful baseline for both predictive performance and runtime.

## 4:45–6:30 | Logistic Regression

**On screen:** Select **Logistic regression**. Open its configuration.

> “Logistic regression estimates scores for the three positions and converts them into class probabilities. For a player with two listed positions, the training examples are weighted so the record’s total weight remains one.”

> “The fixed model uses L2 regularization, with C set to one, the L-BFGS solver, and a maximum of 2,000 iterations. Class weighting is disabled. `C` controls regularization strength: a smaller value applies a stronger penalty.”

> “We keep these settings fixed when comparing 12 predictors with 23. That way, the paired comparison tests the added feature bundle rather than changing the model at the same time.”

**Talking point:** Logistic regression is the strongest fixed model by the default accuracy measure, and its configuration is relatively straightforward to interpret.

## 6:30–8:15 | Neural Network

**On screen:** Select **Neural network**. Open its configuration.

> “The neural network can learn nonlinear combinations of the event statistics. The fixed network has two hidden layers, with 32 and 16 units, ReLU activation, and the Adam optimizer. It uses an L2 weight penalty of 0.01, a learning rate of 0.001, and a maximum of 1,500 iterations. We fix the random seed so the run is reproducible.”

> “Early stopping is a way to stop training when performance on a validation sample stops improving, rather than keep using the full iteration budget. We turn that feature off here because the neural network makes its own random validation split. Our evaluation is grouped by player, so a player’s records must stay together; after multi-position labels are expanded, that random split could put examples from the same player on both sides. That would weaken the player-grouped design.”

> “There’s another difference in how multi-position players are represented. Logistic regression gives each expanded label a fractional weight, so a player with two listed positions has the same total training weight as a single-position player. The fixed neural network uses the expanded examples without fractional weights, so a two-position record contributes two training examples. Keep that in mind when comparing the models: they handle those records differently.”

> “The site also measures a 500-iteration cap so we can see whether allowing more training changes accuracy enough to justify the extra time.”

**Talking point:** A more complex model is not automatically a better model; we’ll compare its measured results and cost in a moment.

## 8:15–11:15 | Accuracy, Runtime, and Tuning

**On screen:** Click **Accuracy & time**. Keep the default accuracy measure and total evaluation time visible.

> “The default score is ‘any listed position’: a prediction counts as correct if it matches any official label. That matters because 188 records have multiple valid labels. The controls also let us use first-listed position or single-position players, which are stricter but have different denominators.”

Walk through the advanced-feature results:

| Fixed model | Baseline accuracy | With added features | Median evaluation time |
| --- | ---: | ---: | ---: |
| Linear regression | 78.1% | 88.9% | 0.038 s |
| Logistic regression | 79.8% | 89.8% | 0.080 s |
| Neural network, 1,500 cap | 75.0% | 86.9% | 4.47 s |

> “With the expanded features, logistic regression reaches 89.8%, the highest fixed-model result. Linear regression is close at 88.9% and has the shortest evaluation time. The neural network reaches about 86.9% at the 1,500 cap, but takes roughly 4.5 seconds for the measured evaluation, compared with hundredths of a second for the other two.”

> “For the neural network, increasing the cap from 500 to 1,500 changes advanced accuracy only slightly, from about 86.8% to 86.9%. With baseline features, the higher cap actually scores lower. More iterations didn’t reliably mean better accuracy.”

> “These are local measurements on an Apple M5, using one numerical-library thread and the median of three repeats. The evaluation time covers five cross-validation fits and one group-holdout fit. It’s a comparison on this machine and dataset, not a universal speed guarantee.”

**On screen:** Scroll to **Hyperparameter tuning**.

> “This section is a different experiment: all candidates use the 23 predictors. Three inner folds choose settings, and five outer folds evaluate the selection process. The search covered 328 configurations across the three model families.”

> “The nested results are 88.6% for the linear family, 89.8% for logistic regression, and 89.9% for the neural network. That small neural-network lead is about one additional correct record over logistic regression, so I wouldn’t present it as a dependable winner.”

> “The broad search itself took about 14 seconds for the linear family, 53 seconds for logistic regression, and 429 seconds for the neural network. Those are search costs, not the time to fit one final model. The selected full-data settings also aren’t new test results: the outer-fold scores evaluate the selection procedure, and different folds can choose different settings.”

## 11:15–14:15 | Player Styles and Clustering

**On screen:** Click **Player styles**. Leave the updated WhoScored collection selected.

> “Now we’re looking at a different experiment and a different population. The updated style map contains 1,542 outfield player–club records, representing 1,540 players, with at least 180 minutes. It uses 21 event statistics: ten core event rates plus the eleven additional statistics we just discussed.”

> “Unlike the position models, this clustering doesn’t use position labels to create the groups. We median-impute and standardize the statistics, then use K-means to form five clusters. The model uses 30 initializations and a fixed random seed. We name each group by looking at its average event profile afterward.”

Introduce the groups as the audience sees the map or descriptions:

> “The five groups are aerial and clearance specialists; creative dribblers and crossers; high-volume passers; shot-focused profiles; and ball-winning generalists.”

> “The names summarize statistical patterns, not positions or player quality. For example, the aerial-and-clearance group tends to have more clearances, blocks, aerial duels and long balls. High-volume passers stand out for passing activity and completion. Shot-focused profiles tend to show more shots, shots on target and goals.”

Demonstrate the controls:

> “We can search for a player, filter by league, position, style or minutes, and change the map color between style and official position. Selecting a point opens its event profile. The chart shows how the player’s statistics compare with the cohort, not how good the player is.”

> “The UMAP axes are only display coordinates; they don’t correspond to football dimensions. The clustering happens in the standardized statistics, and changing a filter or layout doesn’t refit it.”

If time allows, briefly show **Original CSV** in the clustering-data selector:

> “The original map is preserved for comparison, but it’s a separate snapshot and cohort. We shouldn’t treat changes between the two as a direct, controlled test of the added features.”

## 14:15–16:30 | Haaland’s Profile

**On screen:** Return to updated WhoScored data. Search for **Erling Haaland** and select his point.

> “Here’s Haaland in the updated style map: 980 minutes in the saved data, assigned to the shot-focused profiles group.”

Read a few values from the profile:

> “His rates are about 3.86 shots, 1.74 shots on target and 0.83 goals per 90. He has no recorded crosses in this snapshot. He averages about 12.4 passes per 90, with 64.4% pass completion, and about 2.11 aerial duels won per 90.”

> “This gives us a reason to understand the assignment: his shot and scoring activity is prominent in the full event profile, while his passing profile is very different from a high-volume passer. The cluster assignment uses all 21 standardized statistics together; it isn’t triggered by one stat or by his position label.”

> “This is a descriptive grouping of recorded events, not a ranking of players. It also doesn’t say that every player in the same cluster plays the same role.”

## 16:30–19:15 | Player Story: Pedri

**On screen:** Click **Player stories**. Search or filter to **Pedri**, then open the case.

> “To finish with a case, I’ve chosen Pedri because it demonstrates a feature blind spot. The earlier style profile described him as ‘low-event,’ but that label only reflects the statistics included in that version of the style model.”

Point to the profile comparison and additional statistics:

> “The later WhoScored record shows about 83.5 passes per 90, 91.3% pass completion and 2.34 key passes per 90. Those passing details weren’t part of the earlier ten-statistic style model. So ‘low-event’ should not be read as ‘low quality’; it tells us what that particular feature set could and couldn’t see.”

If showing the predictions table:

> “The case also connects to the position experiment. Pedri’s recorded position is MF. In the saved predictions, the linear and logistic baseline versions predicted DF, while their advanced-feature versions predicted MF. That’s a concrete example of the added statistics changing a model’s output for one record.”

> “This is an illustration, not proof that the added features always fix a prediction. And the case’s style profile and position prediction come from different saved snapshots, so I keep those pieces of evidence distinct.”

**Optional interaction:** Compare Pedri with Vitinha in the case-study chart, then use **Find this player on the map** if you have time.

## 19:15–20:00 | Closing

> “The overall takeaway is that the added statistics substantially improved the fixed position-model results on this matched cohort. Logistic regression had the best fixed accuracy, linear regression was fastest, and the neural network required much more time without a clear fixed-model advantage. The style map adds a different perspective: event-based groups can reveal variation within broad position labels, but they remain descriptive and depend on the features and cohort.”

> “The Methods & data panel and the downloads provide the cohort rules, definitions and underlying saved results. The site displays precomputed analyses; it isn’t fitting models live.”

## Presenter Note

When switching between the updated map and player stories, mention that they use different snapshots and populations. For Haaland, the updated map calls his group **Shot-focused profiles**; an older story card uses the older snapshot’s label, **High-volume shooters**.