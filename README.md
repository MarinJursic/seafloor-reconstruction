# Seafloor Gaps Explorer

How well can a model reconstruct a missing strip of seafloor survey data when the terrain changes? Explore the measured-survey reference in Monterey Canyon, inspect where a reconstruction misses a canyon wall, then test how a Monterey-trained model performs on two other USGS products.

**[Download the offline explorer and research bundle](https://github.com/MarinJursic/seafloor-gaps-explorer/releases/tag/v2.0.0)** · [Methods and results](docs/transfer-study.md) · [Frozen protocol](docs/transfer-protocol.md) · [Cite this software](CITATION.cff)

![Rotatable Monterey Canyon terrain with a depth profile and holdout errors](outputs/01-survey.png)

## What the experiment found

| External depth MAE | Hueneme Canyon · 6 tiles | Half Moon Bay · 1 tile | Equal-site average |
|---|---:|---:|---:|
| Linear interpolation | 1.313 m | 0.169 m | 0.741 m |
| Shape-preserving cubic (PCHIP) | 1.018 m | 0.170 m | 0.594 m |
| Local universal kriging | 0.994 m | 0.163 m | 0.578 m |
| **2D residual ensemble** | **0.902 m** | **0.158 m** | **0.530 m** |

The trained ensemble reduced equal-site MAE by **10.8% relative to PCHIP**. The paired change was −0.064 m, with a within-site tile bootstrap range of −0.131 to −0.019 m. Six of seven external tiles came from Hueneme. At 320 m gap width the worst Hueneme ensemble miss was **37.30 m**. The nominal 90% intervals covered 95.1% at Hueneme and 95.7% at Half Moon Bay. These are retrospective comparisons to processed survey grids, which may themselves contain interpolation. [All eight methods, ablations, error by slope and coverage](docs/transfer-study.md) · [Per-tile measurements](analysis/transfer/artifacts/tile-metrics.csv)

![Error increases with strip width and nominal intervals overcover in both test areas](outputs/04-transfer-results.png)

## Explore

Download the release ZIP, extract it, and open **seafloor-gaps-explorer.html**. Fonts, model outputs and terrain are embedded. The terrain supports keyboard orbit and a flat view. In **Inspect gap**, follow the reference and reconstruction sample by sample. Under **Holdout error → Transfer study**, choose an external survey, gap width and direction to see its eight methods and calibrated depth profile. [Monterey error detail](outputs/02-gap-error.png) · [Mobile workspace](outputs/03-mobile.png) · [Transfer study](outputs/05-transfer-study.png)

To run from source, use Node 22 or later.

~~~sh
npm ci
npm run dev
~~~

Open [localhost:4379](http://127.0.0.1:4379). Set PORT to choose another port. Run npm run build after edits or to create dist/index.html. The simple server builds at startup.

## Reproduce the study

The committed arrays and checkpoint support offline evaluation after dependency installation. Use Python 3.9–3.12.

~~~sh
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r analysis/requirements.txt
python -m analysis.transfer.study evaluate
python -m analysis.transfer.figure
python -m unittest discover -s analysis -p 'test_*.py' -v
npm test
npx playwright install chromium
npm run test:ui
~~~

To retrain the ensemble from the included Monterey subsets, run the following before evaluation. The fit includes validation, early stopping and interval calibration. Exact floating-point results can depend on BLAS and hardware.

~~~sh
OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1 python -m analysis.transfer.study fit
python -m analysis.transfer.study evaluate
~~~

To regenerate the source subsets, run python analysis/acquire.py and python -m analysis.transfer.data. Each command checks the upstream archive digest before reading any cells. Raw archives are cached in the ignored work/cache directory. Run python analysis/experiment.py to reproduce the original Monterey terrain and results. To capture the UI use npm run capture. To build the offline release use npm run build followed by python scripts/package_release.py. A locally installed Google Chrome can be used via CHROME_CHANNEL=chrome.

## Evidence and attribution

| Review question | Evidence |
|---|---|
| What was fixed before external scoring? | [Dated protocol commit](https://github.com/MarinJursic/seafloor-gaps-explorer/commit/6c9b5b624d97853206e14c11197035523fbf61d7) |
| What did the models learn? | [Network and gradients](analysis/transfer/network.py), [kriging and interpolation](analysis/transfer/models.py), [checkpoint and training traces](analysis/transfer/artifacts) |
| Can I recompute the claims? | [Evaluation code](analysis/transfer/study.py), [CSV scores and intervals](analysis/transfer/artifacts), [numerical tests](analysis/transfer/test_transfer.py) |
| Where did the data come from? | [Archive hashes, tile bounds and coordinate systems](analysis/transfer/data/manifest.json), [publisher metadata](analysis/transfer/provenance), [Monterey survey and rights](docs/monterey-study.md#source-and-rights) |
| Why does the interface look this way? | [Design references](docs/monterey-study.md#design-references), [layout review](docs/layout-review.md), [short case-study copy](outputs/research-summary.txt) |

Marin Jursic defined the project brief and application goals. Codex assisted with implementation, experiment execution, testing and documentation. This is an independent research-software case study. Source credit belongs to the USGS and its named survey partners, including MBARI and CSUMB. Data terms and third-party software notices are described in the study documentation and embedded in the offline build. The private project makes no separate public source-code license grant. The publisher excludes navigational use. [Monterey sources](docs/monterey-study.md#source-and-rights) · [External data credits](docs/transfer-study.md#data-credit-and-reproducibility) · [Release history](CHANGELOG.md)
