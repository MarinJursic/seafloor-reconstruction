"""Rebuild the three small, projected research windows from USGS DS 781."""
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import tempfile
import zipfile

import numpy as np
from pyproj import Transformer
import rasterio
from rasterio.windows import Window

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / "work/cache"
DATA = ROOT / "analysis/data"
URL = "https://cmgds.marine.usgs.gov/data/csmp/MontereyCanyon/data/BathymetryB_5m_MontereyCanyon.zip"
SHA256 = "7e785252eadee91f80a3f11c8e7b24a69842beb039367bbfd015ac642a0f2855"
MEMBER = "BathymetryB_5m_MontereyCanyon/BathymetryB_5m_MontereyCanyon.tif"
# (column offset, row offset, width, height), on the original 5 m grid.
WINDOWS = {"train": (1904, 1120, 960, 960), "validation": (1424, 1120, 416, 960),
           "test": (400, 1120, 960, 960)}


def acquire():
    CACHE.mkdir(parents=True, exist_ok=True)
    DATA.mkdir(parents=True, exist_ok=True)
    archive = CACHE / "source.zip"
    if not archive.exists():
        with tempfile.TemporaryDirectory(dir=CACHE) as download:
            temp = Path(download) / "survey.zip"
            subprocess.run(["curl", "--fail", "--location", "--retry", "3", "--silent",
                            "--show-error", "--output", str(temp), URL], check=True)
            if hashlib.sha256(temp.read_bytes()).hexdigest() != SHA256:
                raise ValueError("Downloaded archive does not match the pinned USGS release.")
            temp.replace(archive)
    if hashlib.sha256(archive.read_bytes()).hexdigest() != SHA256:
        raise ValueError(f"USGS archive hash mismatch. Inspect or replace {archive}.")
    to_geo = Transformer.from_crs(26910, 4326, always_xy=True)
    manifest = {}
    with zipfile.ZipFile(archive) as source, source.open(MEMBER) as tif:
        with (CACHE / "survey.tif").open("wb") as out:
            shutil.copyfileobj(tif, out)
    with rasterio.open(CACHE / "survey.tif") as survey:
        assert survey.crs.to_epsg() == 26910 and survey.res == (5, 5)
        for name, spec in WINDOWS.items():
            window = Window(*spec)
            tile = survey.read(1, window=window, masked=True)
            assert not np.ma.getmaskarray(tile).any() and np.all(tile < 0)
            h, w = tile.shape
            # Non-overlapping block means of 16 source pixels. Store positive depths in cm.
            depth = -tile.data.astype(np.float64).reshape(h // 4, 4, w // 4, 4).mean(axis=(1, 3))
            cm = np.rint(100 * depth).astype("<i4")
            np.save(DATA / f"{name}.npy", cm, allow_pickle=False)
            west, south, east, north = survey.window_bounds(window)
            manifest[name] = dict(window=spec, bounds=[west, south, east, north],
                                  centerLonLat=to_geo.transform((east + west)/2, (north + south)/2),
                                  shape=cm.shape, sourceCells=tile.size, cells=cm.size,
                                  sha256=hashlib.sha256(cm.tobytes()).hexdigest())
    (DATA / "windows.json").write_text(json.dumps(manifest, indent=2) + "\n")


if __name__ == "__main__":
    acquire()
