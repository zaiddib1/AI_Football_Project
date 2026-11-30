# Position exclusion reconciliation

Review date: 30 November 2026. The saved 21 November WhoScored captures and the original Kaggle CSV are the evidence; live statistics were not substituted into them.

Recovered **154 of 179 originally excluded records**. The separate reconciled table has **1,243 player–club records / 1,242 players**, retaining **98.03%** of the original 1,268 eligible rows. All 1,089 originally retained rows and their 23 numerical predictors are preserved.

## What caused the exclusions?

| original_status | originally_excluded | recovered | still_excluded |
| --- | --- | --- | --- |
| current_source_exposure_mismatch | 22 | 0 | 22 |
| fewer_than_270_current_minutes | 2 | 0 | 2 |
| nationality_conflict | 66 | 66 | 0 |
| unmatched_identity | 89 | 88 | 1 |

The old audit recorded only the first failing check. The new audit records every downstream blocker after resolving identity. A repaired name can therefore expose a genuine exposure mismatch; count recoveries from `recovered`, not from aliases reviewed.

## Coverage after reconciliation

| Comp | eligible | original_records | reconciled_records | still_excluded |
| --- | --- | --- | --- | --- |
| de Bundesliga | 215 | 183 | 215 | 0 |
| eng Premier League | 251 | 233 | 251 | 0 |
| es La Liga | 302 | 270 | 301 | 1 |
| fr Ligue 1 | 224 | 178 | 223 | 1 |
| it Serie A | 276 | 225 | 253 | 23 |

Remaining exclusions are concentrated in these clubs:

| Squad | eligible | original_records | reconciled_records | still_excluded |
| --- | --- | --- | --- | --- |
| Racing Sant | 13 | 11 | 12 | 1 |
| Lille | 12 | 10 | 11 | 1 |
| Parma | 13 | 3 | 4 | 9 |
| Roma | 16 | 2 | 2 | 14 |

The residual loss is therefore not random across clubs. This matters when interpreting any future model trained on the reconciled cohort.

### Names

`data/sources/position_identity_crosswalk.json` pins 89 reviewed aliases to exact WhoScored player/team/league identifiers. It covers abbreviations, partial full names, alternate given names and spelling/transliteration differences. Same club, league and an age difference no greater than one year remain required. Similarity scores are not acceptance criteria. Names alone do not decide between different people: José Luis Gayà maps to José Gayà, not the equally similar Pepelu; Raúl maps to Raúl García rather than the closer string match Raúl Moro; Souleymane Touré maps to Isaak Touré rather than Souleymane Faye.

Harder mappings have linked primary identity evidence in the crosswalk, including club/federation full names for Amar Ahmed Fatah, Julian Jeffrey Gaston Chabot, Youssef Enriquez Lekhedim, Daniel Namaso Loader, José David Romero and others. These references corroborate names only; source statistics and club membership still come from the frozen captures.

### Country metadata

The original 66 `nationality_conflict` cases include three missing Kaggle countries, which the old matcher converted to the string `nan`. In the remaining cases, country fields disagree even though name, club, league and age identify the same record. The new policy treats country as corroborating metadata rather than a universal identity veto, requiring age evidence when countries differ or are missing. Both source values and a conflict/missing flag are retained. This does not establish the legally correct citizenship, prove that every difference is dual nationality, or overwrite one provider with the other. Ángel Recio has no raw age, birth year or country. His identity is corroborated separately by the official LaLiga and Málaga profiles: date of birth 5 January 2003, giving age 23 at the frozen capture, consistent with WhoScored. That identity-only evidence is pinned in the crosswalk; missing raw values remain missing and live statistics are not imported.

### Exposure drift

All 23 resolved exposure mismatches involve Roma or Parma. Every baseline has exactly one more appearance than its advanced capture. The advanced Serie A capture ran at approximately 18:41–18:42 UTC and the baseline at 19:00–19:01 UTC on 21 November 2026. The pattern is consistent with a source refresh between collections; the cached files do not by themselves prove the underlying match event. Counts, timestamps and exact minute deltas are in `exposure_mismatches.csv`.

These rows remain excluded. Changing only a denominator or scaling counts would mix reporting periods. Recovering them requires a contemporaneous baseline/advanced source snapshot, or a new collection of both blocks followed by a separately versioned evaluation. Identity recovery also reveals a previously hidden exposure mismatch for Obite N'Dicka. José Romero, matched to David Romero, has matching 9-appearance/445-minute exposures and is recovered.

### Minute-threshold edge cases

| Player | raw_MP | raw_Min | raw_90s | baseline_MP | baseline_Min | advanced_Min |
| --- | --- | --- | --- | --- | --- | --- |
| Maxima Goffi | 4 | 271 | 3.0 | 4 | 269 | 269 |
| Gustavo Puerta | 3 | 267 | 3.0 | 3 | 268 | 268 |

Both WhoScored feature blocks agree for these two records. Their exclusions are caused by the exact 270-minute rule, with differences of just one or two minutes from the cutoff. The original Kaggle eligibility used an already rounded `90s >= 3` column, so a 267-minute row could pass that earlier filter. The primary reconciled dataset preserves exact current Min >=270. A clearly separate `comparison_dataset_rounding_sensitivity.csv` mirrors the old rounded-90s rule for the current source, adding these two rows for **1,245 records**. All identity and exposure-agreement checks remain in force. This is an alternative eligibility policy, not a correction to the primary cohort or an accuracy result.

## Selected players

| Player | WS_Player | original_status | final_status | baseline_MP | baseline_Min | advanced_MP | advanced_Min |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Gleison Bremer | Bremer | unmatched_identity | included | 11 | 990 | 11 | 990 |
| Emi Buendía | Emiliano Buendía | unmatched_identity | included | 10 | 648 | 10 | 648 |
| Paulo Dybala | Paulo Dybala | current_source_exposure_mismatch | baseline_advanced_exposure_mismatch | 7 | 558 | 6 | 496 |
| Amine Gouiri | Amine Gouiri | nationality_conflict | included | 10 | 856 | 10 | 856 |
| Pierre Højbjerg | Pierre-Emile Højbjerg | unmatched_identity | included | 8 | 714 | 8 | 714 |
| Obite N'Dicka | Evan Ndicka | unmatched_identity | baseline_advanced_exposure_mismatch | 10 | 762 | 9 | 728 |
| Raúl | Raúl García | unmatched_identity | included | 12 | 486 | 12 | 486 |
| Ángel Recio | Ángel Recio | nationality_conflict | included | 10 | 900 | 10 | 900 |
| Gio Reyna | Giovanni Reyna | unmatched_identity | included | 10 | 645 | 10 | 645 |
| Souleymane Touré | Isaak Touré | unmatched_identity | included | 5 | 429 | 5 | 429 |

## Deliverables and use

- `comparison_dataset_reconciled.csv`: enlarged model-ready table with provenance flags; predictor list remains exactly the original 12 + 11 features.
- `comparison_dataset_rounding_sensitivity.csv`: secondary cohort including the two minute-threshold edge cases under the explicitly different rounded-90s policy.
- `original_exclusions_reconciled.csv`: the complete 179-row review, including evidence and all remaining blockers.
- `remaining_exclusions.csv`: records that still fail validation.
- `candidate_review.csv`: nearest-name suggestions and rejected alternatives, explicitly separate from acceptance logic.
- `coverage_by_league.csv` and `coverage_by_club.csv`: original versus reconciled retention and residual selection effects.
- `exposure_mismatches.csv`: source identities, both exposures and capture timestamps.
- `full_reconciliation_audit.csv`: all 1,268 eligible records, including the original retained cohort.
- `manifest.json`: rules, counts, source/code hashes and preservation checks.

Run from the repository root: `python scripts/reconcile_position_exclusions.py`. Tests: `python -m unittest discover -s tests -p 'test_position_reconciliation.py' -v`.

The original 1,089-record model results, nested search and 23-page report describe the frozen cohort. This recovery changes the evaluated population, so those accuracy figures must not be assigned to the enlarged table. The current site now displays newly trained fixed models, grouped evaluation, runtime measurements and a complete nested search on the strict 1,243-record cohort; see model-comparison.csv and hyperparameter-report.md. The 1,245-record rounded-90s sensitivity is not used in those results. The only changed eligibility decision here is identity/corroboration handling; the old outfield/rounded-90s eligibility and current 270-minute requirement are preserved.

## Primary references for less obvious aliases

- Amar Ahmed → Amar Fatah: Amar Ahmed Fatah; [source 1](https://www.svenskfotboll.se/nyheter/landslag/2025/03/u21-truppforandring-mars/).
- Bachir Belloumi → Mohamed Belloumi: Mohamed El Bachir Belloumi; [source 1](https://www.faf.dz/wp-content/uploads/2020/10/Liste-U20-nov-2020.pdf).
- Jonny Castro → Jonny Otto: Jonny Castro Otto; [source 1](https://www.wolves.co.uk/news/mens-first-team/20180725-otto-joins-on-loan/).
- Julian Chabot → Jeff Chabot: Julian Jeffrey Gaston Chabot; [source 1](https://www.vfb.de/en/vfb/latest/news/professionals/2324/verpflichtung-jeff-chabot/).
- Abdoul Coulibaly → Karim Coulibaly: Abdoul Karim Coulibaly; [source 1](https://datencenter.dfb.de/datencenter/personen/abdoul-karim-coulibaly/spieler).
- Kouakou Gadou → Joane Gadou: Kouakou Joane Gadou; [source 1](https://www.cfa.com.cy/images/DownloadsGr/PRESS%20KIT_U17_2024_24_MAY.pdf).
- Youssef Lekhedim → Youssef Enriquez: Youssef Enriquez Lekhedim; [source 1](https://www.realmadrid.com/es-ES/futbol/cantera-masculina/juvenil-a/youssef-enriquez-lekhedim/).
- Danny Loader → Danny Namaso: Daniel Namaso Loader; [source 1](https://files.app.fcporto.pt/docs/38d0248e7362030dc456b45afd17916e.pdf).
- Obite N'Dicka → Evan Ndicka: Obite Evan Ndicka; [source 1](https://www.legaseriea.it/players/obite-evan-ndicka/index).
- Mahamadou Nagida → Aboubakar Nagida: Mahamadou Aboubakar Nagida; [source 1](https://www.staderennais.com/actualites/equipe-pro/mahamadou-nagida-prolonge-jusquen-2029), [source 2](https://theanalyst.com/players/3662/aboubakar-nagida).
- Oliver Nielsen → Oliver Provstgaard: Oliver Provstgaard Nielsen; [source 1](https://www.fordanmark.dk/holdene/u21-landsholdet/u21-landsholdet/?player=8065).
- Noel Nkili → Noël Aséko: Noel Aseko Nkili; [source 1](https://fcbayern.com/en/news/2026/03/noel-aseko-to-return-to-bayern).
- José Romero → David Romero: José David Romero; [source 1](https://www.clubtalleres.com.ar/mejora-y-extension-de-contrato-para-david-romero/).
- Souleymane Touré → Isaak Touré: Souleymane Isaak Touré; [source 1](https://theanalyst.com/players/4955/isaak-toure).
- Ángel Recio → Ángel Recio: Ángel Recio Gutiérrez; [source 1](https://www.laliga.com/jugador/angel-recio), [source 2](https://www.malagacf.com/jugadores/recio-1).
