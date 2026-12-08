# Reproduce the results

Use Node 22+ and Python 3.9–3.12. The repository includes the analysis grids and trained weights. Install the dependencies once.

~~~sh
npm ci
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r analysis/requirements.txt
~~~

## Score the models

~~~sh
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 VECLIB_MAXIMUM_THREADS=1
python -m analysis.transfer.study evaluate
python -m analysis.transfer.figure
~~~

Evaluation writes scores for each tile and scenario to analysis/transfer/artifacts and updates the numbers shown in Study results. To train the networks again, run the fit stage before evaluation. Floating-point results may vary across machines.

~~~sh
python -m analysis.transfer.study fit
python -m analysis.transfer.study evaluate
~~~

The original Monterey terrain and its two model choices use a separate evaluated experiment. Run python analysis/experiment.py to regenerate them. To start from the publisher archives, run python analysis/acquire.py followed by python -m analysis.transfer.data. Each download is checked against its recorded hash. [Window manifest](../analysis/transfer/data/manifest.json) · [Original Monterey experiment](monterey-study.md)

## Verify the app

~~~sh
python -m unittest discover -s analysis -p 'test_*.py' -v
npm test
npm run build
npx playwright install chromium
npm run test:ui
~~~

Open dist/index.html directly to use the offline build. To use an installed Google Chrome, set CHROME_CHANNEL=chrome before the browser commands.

## Capture and package

~~~sh
npm run capture
npm run record
python scripts/package_release.py
~~~

Recording uses FFmpeg with libx264, libwebp, libwebp_anim and libaom-av1, and an AVIF muxer that supports animation (tested with FFmpeg 7.1). Set FFMPEG to its executable path if needed. The 18-second, 1080p film samples the stored Monterey ridge predictions at 30 frames per second. It starts at column 156, then draws parallel profiles across the middle 320 m strip. Silver follows visible survey-grid depths. Amber follows the reconstruction. The camera uses 2× vertical exaggeration.

The README loads a 24 fps animated AVIF at 960 px wide on desktop or 576 px on phones. It also includes a WebP animation for browsers without AVIF support and a still image for reduced motion. All versions use the same 18-second reconstruction.

The contour paths come from intersecting the same display triangles with horizontal depth planes every 25 m. At 1,025 m the featured path crosses two neighboring profiles twice each and closes around a depression. The animation shows the geometry of the stored prediction. After regenerating the Monterey terrain, run `python scripts/extract_contours.py` before rebuilding the showcase and recording the film.

Open dist/monterey-showcase.html or visit /showcase on the local server. Press Space to pause, C to replay the contour close-up, or F for full screen. Home and End inspect the first and final frames. Reduced motion opens on the completed terrain. An embedded MP4 supports browsers without WebGL. Packaging writes both standalone HTML files, the ZIP and SHA-256 checksums to outputs.
