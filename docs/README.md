# Football Role Explorer

## Open the published website

**[Open Football Role Explorer](https://zaiddib1.github.io/AI_Football_Project/)**

The default view is **Position models**. Use the tabs for feature importance,
accuracy and time, player styles, and player stories; the tuning results are linked
from the position-model view. No installation or account is needed.

Direct links: [parameter tuning](https://zaiddib1.github.io/AI_Football_Project/#tuning),
[player styles](https://zaiddib1.github.io/AI_Football_Project/#styles), and
[player stories](https://zaiddib1.github.io/AI_Football_Project/#cases).

## View locally or offline

Download and extract the repository using **Code → Download ZIP** on GitHub, or
clone it. Open **`docs/index.html`** in a browser and keep the entire `docs/` folder
together. Plotly, display data, styles and images are bundled locally; viewing the
site does not require Python or rerunning the models.

For an optional local server, run this from the repository root:

```sh
python3 -m http.server 8000 --directory docs
```

Open **[http://localhost:8000/](http://localhost:8000/)** and stop the server with
**Ctrl+C** when finished. No project dependencies are needed for this command.

## Explore the results

The **[visual edition](visual.html)** adds locally bundled football photography and original
icons. It includes the same analyses and all 15 player stories. Its entry point and frontend
snapshot are separate so concurrent main-layout edits do not remove the visual preview.
Rebuild it after main-page changes with `python scripts/build_visual_page.py` from the repository root.

- **Position models:** select a model, accuracy definition and evaluation split;
  see large accuracy figures, added correct predictions and error reduction.
  Open scoring details for definitions and examples. Expand the class-balance section for position-level results
  and corrected/new mismatches. The tuning section explains its scores separately.
- **Accuracy & time:** compare eight measured configurations and inspect their timing/convergence.
- **Feature importance:** switch between linear/logistic coefficient heatmaps and
  held-out neural permutation importance, for fixed and tuned configurations.
  PNG/PDF figures and CSV evidence are available directly from the view.
- **Player styles:** defaults to the new WhoScored fit (21 statistics, 1,542 records).
  Search/filter the UMAP, inspect event profiles and compare styles within positions.
  A flow diagram shows how the same records regroup from 10 to 21 statistics.
  Use **Clustering data** to switch to the preserved original CSV study, or open
  [the new map directly](whoscored-styles.html). Player-story map links select their original snapshot.
- **Player stories:** filter fifteen player records, compare event profiles and open a player on the map.

Model configurations open in wide sections below the charts, with grouped settings,
plain-language explanations, neural layer diagrams and a separate exact-values appendix.
The fixed comparison and the final configuration selected by tuning are labelled separately.
Exact comparison results remain available in expandable sections.
All charts, controls and downloads work without a network connection.

The methods dialog explains sample sizes, units, target definitions and limitations.
CSV/JSON downloads contain the evidence behind the page. The page does not fit models.

The position views now use the **1,243-record reconciled cohort**: all three fixed
model families, both feature sets, the runtime benchmark and the nested parameter
search are rebuilt together. The 154 recovered records include reviewed name
aliases and country-metadata discrepancies retained as flags. Twenty-three
Roma/Parma records remain excluded for inconsistent source exposure; two minute
threshold edge cases remain outside the exact 270-minute cohort. The optional
1,245-record rounding sensitivity is not used in the displayed model results.
The style maps retain their separate cohorts.

## Edit the presentation

- `index.html`: headings, navigation and static copy.
- `app.js`: chart labels and summaries driven by saved results.
- `model-interpretation.js`: takeaway numbers and scoring explanations.
- `presentation.css`: larger charts, figures and the presentation layout.
- `feature-importance.js`, `.css`: the importance charts and model/version controls.
- `whoscored-styles.html`, `.js`, `.css`: the style map and feature-change flow.

The main views prioritize charts and short takeaways. Scoring, preprocessing,
source reconciliation and diagnostics open through disclosures or Methods & data.
After frontend edits, rebuild both derived pages without fitting models:

```sh
python scripts/build_visual_page.py
python scripts/build_style_page.py
```

To regenerate feature importance from the saved model experiment:

```sh
python scripts/analyze_feature_importance.py
python scripts/export_feature_importance.py
python scripts/build_visual_page.py
python -m unittest discover -s tests -p test_feature_importance.py
```

The analysis reads existing full-data linear/logistic weights. Neural importance
reconstructs the saved outer-fold fits and checks every unperturbed probability
against archived predictions before shuffling each feature 20 times within its
held-out fold. The tuned neural view describes the nested selection procedure;
its fold configurations can differ from the final full-data network. No search
or feature selection is repeated. Original results, pipelines and notebooks are
checksum-verified as unchanged. `results/feature_importance/latest.json` selects
the completed analysis. `--resume <analysis-directory>` reuses verified checkpoints
when code, dependencies, inputs and settings are identical.

## Refresh the display data

From the repository root, after reproducing the saved results:

```sh
python -m pip install -r requirements/site.txt
python scripts/run_reconciled_position_models.py --jobs 4
python scripts/build_site_data.py
python scripts/build_visual_page.py
python scripts/update_whoscored_styles.py --exports-only
python -m unittest discover -s tests -p test_static_site.py
python -m unittest discover -s tests -p 'test_whoscored_style*.py'
```

The exporter verifies source hashes, benchmark/model agreement and player-profile alignment.
`results/position_experiments/latest.json` selects one completed model/search/benchmark
bundle for every position view and download. An incomplete training run cannot
activate itself. Earlier 1,089-record results remain in `results/position_models/`
and `results/hyperparameter_search/`; the new runs use distinct directories with
the `_reconciled` suffix. Resume an interrupted new search with
`python scripts/run_reconciled_position_models.py --jobs 4 --resume <dated-search-directory>`.
It also regenerates interpretation counts from saved predictions, without fitting models.
Refresh only those explanations with `python scripts/build_model_interpretation.py`.
Browser tests require Google Chrome. Plotly.js is bundled locally with its MIT license.

## GitHub Pages and presentation links

For branch-based GitHub Pages hosting, select **Settings → Pages → Deploy from a
branch → main → /docs → Save**. For Actions-based hosting, publish the contents
of `docs/` with `index.html` at the artifact root. The current published address is
**[Football Role Explorer](https://zaiddib1.github.io/AI_Football_Project/)**;
`/docs/` is the source folder and is omitted from the public URL.
Check the deployment status in GitHub and use **Visit site** after it succeeds.

Links work under a project subpath. Use `#models`, `#importance`, `#runtime` or
`#styles` at the end of the URL to start a slide demonstration on a particular view.
Use `#tuning` to jump to the parameter-search results, `#cases` to open player stories,
or `#case/pedri` to open a specific player record.

Photographs are bundled locally with [source credits](assets/photos/README.md); the SVG
icons are original artwork. The cases keep the November 2 style snapshot separate from
the later WhoScored collection. CSV/JSON case downloads preserve the exact record identities.
