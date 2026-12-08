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

Recording also requires FFmpeg with libx264 and GIF support. Set FFMPEG to its executable path if it is outside PATH. The recorder uses the explorer’s terrain renderer, 320 m strip mask and ridge predictions to make an 11-second film. Wipes reveal the survey, gaps and reconstruction at a fixed camera angle. A dissolve compares the reconstruction with its error map. The MP4 and the animated README preview contain only the terrain. Packaging writes the HTML, ZIP and SHA-256 checksums to outputs.
