# Does a Monterey model transfer to other survey grids?

A depth grid can look smooth across a gap while missing a steep wall. This study asks how accurately visible survey banks constrain the missing depths, how much along-strip information helps, and how well uncertainties calibrated in one canyon travel to other terrain.

**Primary result.** A three-member residual ensemble lowered equal-site MAE from 0.594 m for PCHIP to 0.530 m across two external USGS products. The paired change was −0.064 m, or a 10.8% reduction. All seven sampled tiles favored the ensemble when averaged over their six scenarios. Six came from one product. [Protocol committed before scoring](https://github.com/MarinJursic/seafloor-reconstruction/blob/6c9b5b624d97853206e14c11197035523fbf61d7/docs/transfer-protocol.md)

![External MAE increases with width while observed coverage exceeds nominal levels](../outputs/04-transfer-results.png)

## Survey design

The source is a processed reference surface. Each target is a 20 m square mean of complete underwater cells from a published survey grid, rounded to the centimeter. Individual soundings can already have been filtered or interpolated during gridding. Controlled masks hide strips of that reference. The study measures grid reconstruction and supplies no independent measurement of true depth, acquisition error or navigational clearance.

| Role | Site | Selection |
|---|---|---|
| Fit | Eastern Monterey | 47,616 sampled cell targets from pseudo-gaps, with overlaps across scenarios |
| Select | Central Monterey | 19,264 targets, spatially separate from the fit window |
| Calibrate intervals | Four Monterey tiles | Four of 15 eligible windows, ≥320 m from the original three windows |
| Previously examined diagnostic | Western Monterey | v1 test patch, excluded from the v2 primary endpoint |
| External test | Hueneme Canyon | All six eligible 96 × 96 tiles, 2 m native grid |
| External test | Offshore Half Moon Bay | Only eligible 96 × 96 tile, 2 m native grid |

Each external tile covers 1.92 × 1.92 km. The fixed lattice contains a 320 m gap between neighboring windows. Eligible windows have complete negative elevation in the original product. Select the most central eligible tile, then iteratively the farthest from earlier choices. Eligibility excludes many coastal and partly mapped windows. Two strips are hidden together, at approximately 30% and 70% of the cross-strip axis. Six scenarios cross widths of 80, 160 and 320 m with east–west and north–south strips. Each external tile contributes 10,752 cell evaluations over overlapping scenarios. For the primary estimate, average within a tile and scenario, then equally over scenarios, tiles within site, and the two sites. Half Moon Bay receives half of the final weight. Spatial blocking matters because nearby depth errors share terrain structure. [Spatial validation guidance](https://doi.org/10.1111/ecog.02881) · [Window manifest, CRS, hashes and source URLs](../analysis/transfer/data/manifest.json)

## Interpolation and learned models

Let $t$ be fractional distance across a strip between the visible banks and $c(t)=(1-t)z_L+t z_R$ their linear chord. All predictors consume the same masked grid. The scores use withheld cells only.

- **Cubic Hermite** uses the first visible outward difference at each bank as the end derivative. **PCHIP** sets a derivative to zero when adjacent secants disagree in sign and otherwise uses their interval-length-weighted harmonic mean. This gives a shape-preserving cubic over the gap. **Ridge** learns six regularized coefficients for Hermite corrections, using bank differences at 1, 3 and 6 cells. The penalty is selected by width on central Monterey. [PCHIP algorithm](https://docs.scipy.org/doc/scipy/reference/generated/scipy.interpolate.PchipInterpolator.html)
- **Local universal kriging** uses 18 visible neighbors and an affine trend. For scaled horizontal displacement $r$, the Matérn-3/2 covariance is $(1+\sqrt{3}r)\exp(-\sqrt{3}r)$. The solver enforces $Cw+F\lambda=k$ and $F^Tw=f_*$, with $F=[1,x,y]$ and a diagonal nugget of 0.000001. The moment constraint reproduces planes, including edge stencils. Nine longitudinal/transverse length-scale pairs were compared on the validation window. Both selected lengths were 240 m, the top of the search grid. This comparison covers a local stencil and a finite hyperparameter search. [Covariance functions, Rasmussen and Williams](https://gaussianprocess.org/gpml/chapters/RW4.pdf)
- **Residual network** uses six bank slope contrasts, four along-bank second differences and two along-bank chord-slope differences. Let $A$ be their RMS amplitude and $e=t(1-t)$. The point estimate is $c(t)+e A f_\theta(x)$. The correction vanishes at both visible banks. All contrasts vanish on an affine plane, so the model reproduces a plane exactly regardless of weights. The features also remove constant vertical offsets. Inputs include normalized contrasts, position, log amplitude and gap width.
- Each **1,354-parameter network** has tanh layers of 32 and 24 units with separate location and scale outputs. The positive Laplace scale is $b=[0.15+e(1+A)]\exp(2\tanh(g_\theta(x)/2))$. Training minimizes $|y-\mu|/b+\log(2b)$ with explicitly implemented gradients, Adam, batch 384, learning rate 0.002, and 32 epochs. The three seeds selected epochs 24, 29 and 30 by validation likelihood. The bank-only ablation uses six contrasts, recomputes amplitude from those six, and keeps the training procedure fixed. The resulting input dimension accounts for its smaller parameter count of 1,162. [Deep ensembles](https://arxiv.org/abs/1612.01474) · [Gradients and training implementation](../analysis/transfer/network.py) · [Learning curves and model selection](../analysis/transfer/artifacts/training.json)

## External results

Depth MAE in meters. Site columns average the six fixed scenarios over tiles. The primary metric gives both sites equal weight.

| Method | Hueneme Canyon | Half Moon Bay | Equal-site MAE |
|---|---:|---:|---:|
| Linear | 1.313 | 0.169 | 0.741 |
| Cubic Hermite | 0.995 | 0.224 | 0.610 |
| PCHIP | 1.018 | 0.170 | 0.594 |
| Ridge | 0.981 | 0.191 | 0.586 |
| Universal kriging | 0.994 | 0.163 | 0.578 |
| Single residual network | 0.916 | 0.160 | 0.538 |
| Bank-only ensemble | 0.948 | 0.172 | 0.560 |
| **2D residual ensemble** | **0.902** | **0.158** | **0.530** |

Removing the along-strip features increased MAE by 0.030 m. Using one initialization increased it by 0.008 m. Relative to kriging, the ensemble gained 0.092 m at Hueneme and 0.005 m at Half Moon Bay. Improvements of centimeters measure agreement with the published, spatially averaged grid. The original source accuracy can be coarser.

| Gap width | Linear | PCHIP | Kriging | Ensemble |
|---|---:|---:|---:|---:|
| 80 m | 0.360 | 0.288 | 0.286 | 0.254 |
| 160 m | 0.636 | 0.506 | 0.468 | 0.442 |
| 320 m | 1.227 | 0.988 | 0.981 | 0.894 |

The two most difficult Hueneme scenarios had ensemble MAEs of 1.457 m and 1.678 m for 320 m east–west and north–south strips. On the ≥20° subset, errors increased to 8.86 m (935 cells) and 8.02 m (756 cells). The largest individual miss was 37.30 m. Half Moon Bay had zero steep withheld cells in every scenario. The maximum absolute error, mean tile 95th percentile, RMSE and gradient-vector error are retained for inspection. Gradient-vector error is the mean norm of the difference between depth gradients in m/m, evaluated after reinserting the predicted strips. [Per-tile scores](../analysis/transfer/artifacts/tile-metrics.csv)

## Uncertainty and strength of evidence

For three Laplace members, mixture variance is the mean of $2b_j^2$ plus the between-member variance of $\mu_j$. Four disjoint Monterey tiles calibrate the ratio $|y-\bar\mu|/\sigma$. For each axis, width and nominal level $p$, use order statistic $\lceil(n+1)p\rceil$, capped at $n$. Prediction intervals are $\bar\mu\pm q_p\sigma$. The 90% interval score is width plus 20 times distance outside the bounds. Smaller scores reward joint sharpness and coverage. [Proper scoring rules](https://doi.org/10.1198/016214506000001437)

| External site | Coverage of 90% interval | Mean width | Mean interval score |
|---|---:|---:|---:|
| Hueneme Canyon | 95.1% | 3.63 m | 5.91 m |
| Half Moon Bay | 95.7% | 0.99 m | 1.13 m |

The nominal intervals overcovered at both sites. Their widths differ substantially. Empirical calibration on correlated pixels provides no distribution-free coverage guarantee under geographic shift. The four evaluated levels, six scenarios and per-tile scores are available in the interval table. [Interval diagnostics](../analysis/transfer/artifacts/intervals.csv)

A 5,000-replicate paired bootstrap resampled whole tiles *within each site*, retaining every width and orientation together. The central 95% resampling range for ensemble minus PCHIP was **−0.131 to −0.019 m**. The Half Moon Bay term is fixed in every replicate because there is one tile there. This range describes sensitivity to the sampled Hueneme tiles conditional on the two sites. It cannot estimate between-survey variability for a broader coastline.

The frozen sampling rule returned seven tiles rather than the maximum of sixteen. All eligible external tiles were scored and the prespecified primary endpoint was retained. The transfer viewer always displays the first eligible selection, center transect and first strip. The original Monterey map retains its separately labeled, post-hoc worst-error transect. These comparisons concern straight artificial gaps and complete underwater windows. Natural gaps, unmapped terrain, sediment types and a larger set of independent campaigns remain untested.

## Data credit and reproducibility

Hueneme Canyon (Dartnell, Phillips, Ritchie, Kvitek and Johnson, 2012, edition 1.0) is a USGS composite of surveys including USGS and CSUMB multibeam and Fugro Pelagos/USACE nearshore lidar. Source type is unclassified at individual evaluation pixels. Half Moon Bay (Bretz, Kvitek, Dartnell and Phillips, 2014, edition 1.0) uses CSUMB/USGS survey data. Both external products are public-domain USGS products with attribution requested. The extract retains native raster grid axes. The Half Moon Bay TIFF declares EPSG:26910 while its descriptive metadata lists WGS84. Predictions use local 20 m distances; products are never spatially co-registered. Attribution and processing metadata accompany the arrays, with text encoding and line endings normalized. The source products exclude navigational use. [Hueneme publisher metadata](https://pubs.usgs.gov/ds/781/HuenemeCanyon/metadata/Bathymetry_HuenemeCanyon_metadata_faq.html) · [Half Moon Bay publisher metadata](https://cmgds.marine.usgs.gov/catalog/pcmsc/SeriesReports/DS_DDS/DS_781/HalfMoonBay/Bathymetry_OffshoreHalfMoonBay_metadata.faq.html) · [Archived metadata](../analysis/transfer/provenance)

The release includes the checkpoint, training traces, arrays, scenario scores, recorded source hashes and frozen protocol. A fresh copy can evaluate offline once dependencies are installed. Model fitting reads only Monterey training, validation and calibration arrays. Collection of external reference depths and the choice of eligible tiles did not use model predictions. The model digest identifies the shipped artifact; small numerical differences are possible across BLAS implementations during refitting. [Run and verify](../README.md#reproduce-the-study)
