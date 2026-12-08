# Seafloor Reconstruction

How much of a canyon can you recover when a strip of its depth map is missing? This explorer hides strips from a USGS survey grid, predicts their depths, and measures the error in meters.

<a href="https://github.com/MarinJursic/seafloor-reconstruction/releases/latest/download/monterey-showcase.html">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" type="image/webp" srcset="outputs/walkthrough-poster.webp">
    <source media="(max-width: 640px)" type="image/avif" srcset="outputs/walkthrough-mobile.avif">
    <source type="image/avif" srcset="outputs/walkthrough.avif">
    <img width="960" height="540" src="outputs/walkthrough.webp" alt="Parallel depth profiles cross a missing strip in Monterey Canyon. An amber line connects four points at 1,025 m and closes around a depression before the reconstructed surface fills in.">
  </picture>
</a>

[Full-screen showcase (HTML)](https://github.com/MarinJursic/seafloor-reconstruction/releases/latest/download/monterey-showcase.html) · [Download the offline explorer](https://github.com/MarinJursic/seafloor-reconstruction/releases/latest/download/seafloor-gaps-explorer.html) · [Download the film](https://github.com/MarinJursic/seafloor-reconstruction/releases/latest/download/walkthrough.mp4)

In the film, four points on neighboring profiles share a predicted depth of **1,025 m**. The amber line follows that depth until it closes. Press **C** in the showcase to replay the close-up.

## Try it

Open the downloaded HTML file in a browser. In **Gaps**, three strips disappear from the terrain and the depth profile. Switch to **Prediction** to see the filled strips in amber. **Error** shows where the estimate missed. Choose **Inspect gap** and move along the profile to read both depths at the same point.

The Monterey view compares ridge regression with linear interpolation. **Study results** opens a separate experiment that compares eight methods on two other surveys.

## What the results show

The model trained in Monterey had the lowest average depth error on both external surveys. Each number below is a mean absolute error in meters. Smaller is better. The last column gives the two sites equal weight.

| Method | Hueneme Canyon · 6 tiles | Half Moon Bay · 1 tile | Average |
|---|---:|---:|---:|
| Straight-line interpolation | 1.313 | 0.169 | 0.741 |
| Shape-preserving cubic (PCHIP) | 1.018 | 0.170 | 0.594 |
| Universal kriging | 0.994 | 0.163 | 0.578 |
| **Neural ensemble** | **0.902** | **0.158** | **0.530** |

That is **0.064 m less error than PCHIP**, about 6 cm or 10.8%. Wider gaps were harder. The ensemble averaged **0.254 m** error across 80 m gaps, **0.442 m** across 160 m gaps, and **0.894 m** across 320 m gaps. Its largest single miss was **37.30 m**.

Only one Half Moon Bay tile had enough complete survey coverage to qualify. The seven tiles tell us how the models performed on these two maps. The surveys had already been processed into grids, so the scores measure agreement with those grids. Their accuracy relative to the actual seafloor is a separate question.

## How it works

~~~text
Monterey survey
  |-- eastern patch   --> fit models using artificial gaps
  |-- central patch   --> choose settings and stopping points
  '-- separate tiles  --> calibrate prediction intervals

New survey grid --> hide two strips --> visible banks --> predict depths
                         |                                    |
                         '-- save hidden reference depths ----+--> score error
~~~

The external tests used two strip directions and three widths. The test surveys supplied no training or calibration examples. The nominal 90% intervals covered 95.1% of withheld cells at Hueneme and 95.7% at Half Moon Bay. [Full study, equations and results](docs/transfer-study.md) · [Protocol recorded before scoring](docs/transfer-protocol.md)

## Run locally

Use Node 22 or later. Open [localhost:4379](http://127.0.0.1:4379) after starting the server.

~~~sh
npm ci
npm run dev
~~~

To verify the numbers, Python can score the included grids and checkpoint offline after the dependencies are installed. [Setup, training and verification commands](docs/reproduce.md)

## Sources

- **Monterey Canyon.** MBARI collected the multibeam survey in 1998. USGS published the 5 m grid. The explorer averages it into 20 m cells. [USGS Monterey metadata](https://cmgds.marine.usgs.gov/data/csmp/MontereyCanyon/metadata/BathymetryB_5m_MontereyCanyon_metadata.html)
- **Hueneme Canyon.** The USGS product combines multibeam surveys and nearshore lidar. [USGS Hueneme metadata](https://pubs.usgs.gov/ds/781/HuenemeCanyon/metadata/Bathymetry_HuenemeCanyon_metadata_faq.html)
- **Half Moon Bay.** The offshore grid comes from California State University Monterey Bay and USGS survey work. [USGS Half Moon Bay metadata](https://cmgds.marine.usgs.gov/catalog/pcmsc/SeriesReports/DS_DDS/DS_781/HalfMoonBay/Bathymetry_OffshoreHalfMoonBay_metadata.faq.html)

For retrospective research. The source products exclude navigational use. Development and analysis used Codex. [Dataset credits and rights](docs/monterey-study.md#source-and-rights) · [Design references](docs/layout-review.md) · [Citation](CITATION.cff)
