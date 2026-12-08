# Monterey Canyon workspace and original experiment

This page records the original Monterey experiment. The [current explorer guide](../README.md#try-it) describes the redesigned controls.

A retrospective bathymetry workspace for Monterey Canyon. Rotate a survey-derived depth grid, hide three continuous strips, and compare the reconstruction with the reference along one north–south transect.

![Monterey Canyon survey surface with depth profile and final holdout scores](../outputs/01-survey.png)

## Run

Use Node.js 22 or newer and npm. The application includes the survey subset, predictions, fonts and rendering code. Runtime requires no API key, map service or internet connection.

```sh
npm ci
npm run dev
```

Open [the local workspace](http://127.0.0.1:4379). Set `PORT` to change the port. The server builds on startup and serves the current build. After a source edit, run `npm run build` and refresh. To use the app offline, run `npm run build` and open `dist/index.html` directly in a modern browser.

## Read the terrain

- **Survey surface** shows the published bathymetry averaged to 20 m cells. Silver marks shallower depths. Depth is positive down in meters below NAVD88. The 3D contour interval is 20 m with stronger 100 m contours. The solid side walls mark the cut edge of the displayed tile.
- **Withheld strips** removes three east–west bands. They are experimental masks imposed on a complete grid. Their orientation and width do not reproduce the original vessel paths.
- **Reconstruction** keeps visible cells fixed and fills each gap with the selected estimator. Amber edges enclose the predictions.
- **Absolute error** colors the withheld cells by the absolute difference in meters. Visible terrain provides muted context. The surface follows the selected reconstruction. The color ramp saturates at 25 m. Full errors contribute to the metrics.
- **A–B** runs from grid north to south at test column 155, indexed from zero. The chart pairs the reference with the chosen reconstruction. Shaded bands indicate withheld intervals. Move the cursor along the chart or focus it and use the arrow keys to step 20 m. Page Up and Page Down step 200 m. Home and End reach the displayed bounds. **Inspect gap** magnifies the strip closest to the cursor.
- Drag the 3D terrain or focus it and use the arrow keys to orbit. Zoom with the buttons or the plus and minus keys. Press R to reset the camera. Vertical exaggeration is selectable at 1×, 2× and 3×. The flat map is grid-north-up, works without WebGL and retains the profile and numeric readout. Reduced-motion preferences are respected.

## Final holdout

Mean absolute error (MAE) against the gridded reference, in meters. Each row describes three parallel strips in the same western test window. The slope subset uses a fixed threshold of 20°.

| Strip width | Withheld cells | Linear MAE | Ridge MAE | Steep cells | Linear steep MAE | Ridge steep MAE |
|---:|---:|---:|---:|---:|---:|---:|
| 80 m | 2,880 | 2.05 | 1.80 | 1,052 | 2.95 | 2.68 |
| 160 m | 5,760 | 3.70 | 2.73 | 2,137 | 5.25 | 4.01 |
| 320 m | 11,520 | 8.51 | 5.78 | 4,160 | 11.58 | 8.09 |

Ridge regression lowered mean error at every tested width. On the widest gaps its largest single-cell error reached **107.81 m**. The baseline maximum was **64.24 m**. The displayed transect was chosen *after evaluation* to illustrate the ridge maximum. At 2,300 m along that transect, the reference is 983.45 m and the ridge estimate is 1,091.26 m.

The three strip centers are reused across widths. Adjacent errors are spatially correlated and the scenarios overlap. These are descriptive scores for one site, orientation and source product. The grid already incorporates survey processing and may contain interpolation. The comparison measures recovery of that grid. Research use only. The publisher excludes navigation use.

[Gap and error detail](../outputs/02-gap-error.png) · [Mobile mask view](../outputs/03-mobile.png) · [Reusable product and results summary](../outputs/research-summary.txt)

## Source and rights

Peter Dartnell, Andrew C. Ritchie, David P. Finlayson and Rikk G. Kvitek (2015), *BathymetryB [5m]—Monterey Canyon and Vicinity, California*, edition 1.0, USGS Data Series 781. MBARI collected the deeper-water multibeam survey in 1998. USGS extracted depths from archived survey lines, gridded the XYZ data at 5 m with Fledermaus, and clipped the grid to the map boundary. Credit USGS, MBARI and the California State University Monterey Bay Seafloor Mapping Lab. [USGS release](https://doi.org/10.5066/F7XD0ZQ4) · [USGS source metadata](https://cmgds.marine.usgs.gov/data/csmp/MontereyCanyon/metadata/BathymetryB_5m_MontereyCanyon_metadata.html) · [Survey map sheet](https://pubs.usgs.gov/of/2016/1072/ofr20161072_sheet1.pdf)

The source metadata marks this USGS product **CC0 1.0** and requests attribution. Its May 5, 2026 metadata revision records a hosting migration with unchanged data. The archived descriptive metadata is included with the derived windows. The terrain, thumbnails, profile and error map all come from these windows. The contour mark and control glyphs were drawn for this application. The UI screenshots are captures of the working product. [Publisher metadata copy](../analysis/source-metadata.txt) · [CC0 terms](https://creativecommons.org/publicdomain/zero/1.0/)

Three.js is MIT licensed. Geist and IBM Plex Mono use the SIL Open Font License 1.1. The standalone build embeds the license notices. The source credit applies to the dataset. This repository makes no separate public code license grant.

NOAA NCEI provides the broader archive context. This release uses the USGS grid identified above for every numerical comparison. GEBCO grid cells and Type Identifier values play no role in the experiment. [NCEI bathymetry](https://www.ncei.noaa.gov/products/bathymetry) · [NCEI viewer](https://www.ncei.noaa.gov/maps/bathymetry/) · [GEBCO 2026](https://www.gebco.net/data-products-gridded-bathymetry-data/gebco2026-grid)

## Acquisition and processing

Use Python 3.9–3.12 for the pinned scientific packages and curl for publisher downloads. A clean rebuild from the publisher downloads the 49,125,641-byte ZIP to the ignored `work/cache/` directory, verifies its SHA-256, reads one named TIFF and regenerates the three small windows. The experiment alone can run offline from the committed windows.

```sh
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r analysis/requirements.txt
python analysis/acquire.py
python analysis/experiment.py
npm run build
```

[Publisher ZIP](https://cmgds.marine.usgs.gov/data/csmp/MontereyCanyon/data/BathymetryB_5m_MontereyCanyon.zip) · SHA-256 `7e785252eadee91f80a3f11c8e7b24a69842beb039367bbfd015ac642a0f2855`. Acquired December 8, 2026. A changed archive stops acquisition for inspection.

The original raster is NAD83 / UTM zone 10N (EPSG:26910), with elevations in meters relative to NAVD88. The extract requires full source coverage. Each 20 × 20 m cell averages 16 distinct 5 m source cells and reverses the elevation sign. Depths are stored as integer centimeters for repeatable scoring. Storage precision does not establish survey accuracy. Coordinates shown in the UI give the approximate WGS84 center of the test patch. Grid edges enclose 4.8 km. The transect between outermost cell centers spans 4.78 km.

| Window | Original 5 m window (column, row, width, height) | Source cells | 20 m cells | Purpose |
|---|---|---:|---:|---|
| Eastern | 1904, 1120, 960, 960 | 921,600 | 57,600 | Fit model coefficients |
| Central | 1424, 1120, 416, 960 | 399,360 | 24,960 | Select model specification |
| Western | 400, 1120, 960, 960 | 921,600 | 57,600 | Final test and product display |

Unused 320 m east–west buffers separate the windows. The manifest records projected bounds, dimensions and hashes of the little-endian centimeter arrays. [Window manifest](../analysis/data/windows.json)

## Experiment

1. **Masking.** For validation and test, center the three full-width strips on rows 44, 112 and 185. For each width in 4, 8 and 16 cells, remove the half-open interval from center minus half-width to center plus half-width. Mask all three simultaneously before forming prediction features.
2. **Baseline.** For every column, interpolate linearly between the nearest visible northern and southern bank depths.
3. **Learned estimator.** Fit a small, width-specific ridge regression to the residual from that chord. Training examples use one artificial strip at a time in the eastern window, with 29 center positions spaced seven rows apart. The features are differences between visible bank slopes and chord slope, multiplied by cubic Hermite basis functions and the bank spacing. Scaling uses training root-mean-square features. Fitting penalizes squared coefficients and uses no intercept. The correction vanishes at the two visible banks.
4. **Selection.** Evaluate nine combinations of bank sampling offsets and regularization on the central window. Give each gap width equal weight when averaging validation MAEs. The selected model uses 1, 3 and 6 cells outside each bank and a penalty of 0.05, with six fitted weights per width. The original training weights are retained. Validation linear/ridge MAEs were 1.57/1.25, 2.90/2.33 and 5.91/4.58 m for 80, 160 and 320 m, respectively.
5. **Scoring.** Open the western test surface after selection. Round predictions to centimeters, then compute MAE over all hidden cell centers. Compute reference gradient magnitude with central differences, using one-sided differences at the window boundary. Reference slope only defines the steep scoring subset. It is never a predictor. Per-strip MAEs, maxima, validation candidates and fitted weights are in the results file.

[Experiment code](../analysis/experiment.py) · [Results and coefficients](../public/data/results.json) · [Exact displayed arrays](../public/data/terrain.json)

## Verification

```sh
npm test
.venv/bin/python -m unittest discover -s analysis -p 'test_*.py' -v
npx playwright install chromium
npm run test:ui
npm run capture
```

For an installed Google Chrome, set `CHROME_CHANNEL=chrome` on the last two commands. Browser tests start their own server on port 4387. Capture writes three PNGs to `outputs/`.

The numerical checks independently recompute all six final score pairs, steep counts and maxima from the browser payload. Python tests check spatial buffers, source-window hashes, exact planar interpolation and prediction invariance when all hidden test depths are replaced. Browser tests exercise layer and estimator changes, rotation, scaling, zoom, profile values, keyboard focus, mobile layouts, offline use, WebGL loss and automated WCAG 2.1 A/AA checks. Synthetic planes and poisoned values exist only in the tests.

## Design references

- The terrain stays visible alongside its controls, taking the map prominence from AP Transit. [AP Transit](https://www.awwwards.com/sites/ap-transit-nyc-subway-map)
- Switching from the full transect to one strip preserves map position and physical distance. FŪDO inspired that move between geographic scales. [FŪDO](https://www.awwwards.com/sites/fudo-climate-shapes-culture)
- A relief view and adjacent quantitative chart follow the pairing in Ashar Waseem’s terrain dashboard. Navy and silver carry depth, with amber reserved for selection, the transect, and reconstruction comparisons. [Geo Analytics](https://dribbble.com/shots/27835125-Geo-Analytics-Futuristic-Terrain-Intelligence-Dashboard)
- GMRT MapTool supplies the closest scientific interaction reference. The same A–B line identifies the section on the terrain and in the chart. All visual assets in this release are independently rendered. [GMRT MapTool](https://gmrt.org/GMRTMapTool/)

[Layout review and automated design-check findings](../docs/layout-review.md)
