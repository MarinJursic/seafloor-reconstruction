"""Select tiles using positions and validity alone. Download only when rebuilding."""

import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import tempfile
import zipfile

import numpy as np
import rasterio
from rasterio.windows import Window

from analysis import acquire as legacy

ROOT = legacy.ROOT
HERE = Path(__file__).parent
DATA = HERE / "data"
OUT = ROOT / "public/data"
WIDTHS = (4, 8, 16)
AXES = ("EW", "NS")
TILE = 96
SITES = ("hueneme", "halfmoon")
PRODUCTS = {
    "calibration": ("MontereyCanyon", legacy.URL, legacy.SHA256, legacy.MEMBER, 4),
    "hueneme": (
        "HuenemeCanyon",
        "https://pubs.usgs.gov/ds/781/HuenemeCanyon/data/Bathymetry_HuenemeCanyon.zip",
        "23df1ce54f0fe40959b0aa4237efe239261ecdf9e0221a0677853b150f9e1ba5",
        "Bathymetry_HuenemeCanyon/Bathymetry_HuenemeCanyon.tif",
        8,
    ),
    "halfmoon": (
        "OffshoreHalfMoonBay",
        "https://pubs.usgs.gov/ds/781/OffshoreHalfMoonBay/data/Bathymetry_OffshoreHalfMoonBay.zip",
        "a795d1dc482a0c81d5a12d8680554b9f37acb64241864d4772906912bfa53d27",
        "Bathymetry_OffshoreHalfMoonBay.tif",
        8,
    ),
}


def digest(path):
    h = hashlib.sha256()
    with Path(path).open("rb") as file:
        for chunk in iter(lambda: file.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def write_json(path, value):
    Path(path).write_text(json.dumps(value, indent=2, allow_nan=False) + "\n")


def grid(split):
    return np.load(legacy.DATA / f"{split}.npy", allow_pickle=False) / 100


def tiles(site):
    return np.load(DATA / f"{site}.npy", allow_pickle=False) / 100


def bands(n, width):
    return [(int(f * n) - width // 2, int(f * n) + width // 2) for f in (0.30, 0.70)]


def visible_grid(z, gaps):
    visible = z.astype(float, copy=True)
    for start, stop in gaps:
        visible[start:stop] = np.nan
    return visible


def buffered(bounds, old):
    w, s, e, n = bounds
    return all(
        e + 320 <= west or north + 320 <= s or east + 320 <= w or n + 320 <= south
        for west, south, east, north in old
    )


def choose(candidates, raster_shape, side, count):
    center = (np.array(raster_shape) - side) / 2
    pts = np.array(candidates, dtype=float)
    first = np.square(pts - center).sum(axis=1).argmin()
    chosen = [first]
    while len(chosen) < min(count, len(pts)):
        distance = (
            np.square(pts[:, None] - pts[chosen][None, :]).sum(axis=2).min(axis=1)
        )
        chosen.append(distance.argmax())
    return [candidates[i] for i in chosen]


def acquire_tiles():
    legacy.CACHE.mkdir(parents=True, exist_ok=True)
    DATA.mkdir(parents=True, exist_ok=True)
    old = [
        v["bounds"]
        for v in json.loads((legacy.DATA / "windows.json").read_text()).values()
    ]
    manifest = {}
    for site, (area, url, expected, member, count) in PRODUCTS.items():
        archive = legacy.CACHE / (
            "source.zip" if site == "calibration" else area + ".zip"
        )
        with tempfile.TemporaryDirectory(dir=legacy.CACHE) as scratch:
            if not archive.exists():
                temp = Path(scratch) / "product.zip"
                subprocess.run(
                    ["curl", "-fLsS", "--retry", "3", "-o", str(temp), url], check=True
                )
                if digest(temp) != expected:
                    raise ValueError(
                        f"{area}: downloaded product revision differs from pinned archive"
                    )
                temp.replace(archive)
            if digest(archive) != expected:
                raise ValueError(f"{area}: cached checksum mismatch")
            tif = Path(scratch) / "product.tif"
            with zipfile.ZipFile(archive) as source, source.open(member) as f, tif.open(
                "wb"
            ) as target:
                shutil.copyfileobj(f, target)
            with rasterio.open(tif) as ds:
                factor = round(20 / ds.res[0])
                assert ds.res[0] == ds.res[1] and factor * ds.res[0] == 20
                side, step = TILE * factor, (TILE + 16) * factor
                candidates = []
                for r in range(0, ds.height - side + 1, step):
                    for c in range(0, ds.width - side + 1, step):
                        win = Window(c, r, side, side)
                        if site == "calibration" and not buffered(
                            ds.window_bounds(win), old
                        ):
                            continue
                        value = ds.read(1, window=win, masked=True)
                        if not np.ma.getmaskarray(value).any() and np.all(
                            value.data < 0
                        ):
                            candidates.append((r, c))
                if not candidates:
                    raise ValueError(f"No valid windows in {area}")
                arrays, windows = [], []
                for r, c in choose(candidates, ds.shape, side, count):
                    win = Window(c, r, side, side)
                    src = ds.read(1, window=win).astype(float)
                    depth = -src.reshape(TILE, factor, TILE, factor).mean(axis=(1, 3))
                    arrays.append(np.rint(100 * depth).astype("<i4"))
                    windows.append(
                        dict(
                            row=r,
                            col=c,
                            sourceSide=side,
                            bounds=list(ds.window_bounds(win)),
                        )
                    )
                path = DATA / f"{site}.npy"
                np.save(path, np.stack(arrays), allow_pickle=False)
                manifest[site] = dict(
                    product=area,
                    url=url,
                    archiveSha256=expected,
                    member=member,
                    crs=ds.crs.to_string(),
                    nativeSpacing=ds.res[0],
                    eligibleTiles=len(candidates),
                    windows=windows,
                    sha256=digest(path),
                )
    write_json(DATA / "manifest.json", manifest)


if __name__ == "__main__":
    acquire_tiles()
