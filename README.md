# Football player roles and playing styles

Can match statistics predict a player's position, and what playing styles do those
labels hide? Football Role Explorer presents the model results, measured execution
times, feature importance and player-style maps in an interactive website.

## View the website

**[Open Football Role Explorer](https://zaiddib1.github.io/AI_Football_Project/)**

The website opens on **Position models**. No installation, Python environment or
account is needed to explore the published results.

| View | What to explore |
| --- | --- |
| [Position models](https://zaiddib1.github.io/AI_Football_Project/#models) | Compare models, scoring definitions and the effect of advanced statistics |
| [Hyperparameter tuning](https://zaiddib1.github.io/AI_Football_Project/#tuning) | Inspect parameter-search results, selected settings and computation costs |
| [Feature importance](https://zaiddib1.github.io/AI_Football_Project/#importance) | Examine coefficient heatmaps and held-out neural permutation importance |
| [Accuracy & time](https://zaiddib1.github.io/AI_Football_Project/#runtime) | Compare predictive performance with measured execution times |
| [Player styles](https://zaiddib1.github.io/AI_Football_Project/#styles) | Search the interactive UMAP and compare performance profiles within positions |
| [Player stories](https://zaiddib1.github.io/AI_Football_Project/#cases) | Explore 15 familiar players and their recorded statistics |

Also available: the [visual edition with football photography](https://zaiddib1.github.io/AI_Football_Project/visual.html)
and the [dedicated WhoScored style map](https://zaiddib1.github.io/AI_Football_Project/whoscored-styles.html).
**Methods & data** explains the populations, units and limitations; the download
links provide the evidence behind the charts. Viewing the site uses saved results
and does not retrain models or refresh the source data.

## View a downloaded copy

1. On this repository's GitHub page, select **Code → Download ZIP**, then extract it.
   You can also clone the repository.
2. Open **`docs/index.html`** from the extracted folder in a web browser.
3. Keep the entire `docs/` folder together: its JavaScript, styles, data, photographs
   and downloads are bundled locally, so the website also works offline.

Open `docs/visual.html` for the visual edition or `docs/whoscored-styles.html` for
the dedicated style map. See the [website guide](docs/README.md) for further details.

If you prefer a local web address, run this optional command from the repository root:

```sh
python3 -m http.server 8000 --directory docs
```

Then visit **[http://localhost:8000/](http://localhost:8000/)**. Stop the server with
**Ctrl+C**. This uses Python's built-in server and needs no project dependencies.

## Publish with GitHub Pages

The website is stored in **`docs/`** in the current GitHub layout.

1. Open the repository's **Settings → Pages**.
2. Under **Build and deployment**, choose **Deploy from a branch**.
3. Select the **main** branch and the **/docs** folder, then **Save**.
4. Once deployment succeeds, use **Visit site** in the Pages settings or open
   [Football Role Explorer](https://zaiddib1.github.io/AI_Football_Project/).

GitHub serves `docs/index.html` as the default homepage, so visitors do not need
to add `/docs/` or `/index.html` to the published URL. For an Actions-based deployment,
publish the contents of `docs/` with `index.html` at the artifact root.
After a website update is pushed, allow the Pages deployment to finish and refresh
the browser.

See [GitHub's publishing-source instructions](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).

## Analysis and slides

The [linear regression](position_linear_regression.ipynb),
[logistic regression](position_logistic_regression.ipynb),
[neural network](position_neural_network.ipynb) and
[playing-style clustering](player_style_clustering.ipynb) notebooks contain the
analysis. The [presentation script](presentation/presentation_script.md) accompanies
the website. Opening these notebooks is optional when viewing the results online.
