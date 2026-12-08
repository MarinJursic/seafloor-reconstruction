"""Train on eastern strips, select on central strips, then score western strips."""
import json
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "analysis/data"
PUBLIC = ROOT / "public/data"
WIDTHS = (4, 8, 16)
CENTERS = (44, 112, 185)
SPACING = 20
STEEP_DEGREES = 20
STENCILS = ((1,), (1, 3), (1, 3, 6))
PENALTIES = (0.001, 0.05, 0.5)


def strips(width, centers=CENTERS):
    return [(c - width // 2, c + width // 2) for c in centers]


def mask_grid(grid, bands):
    visible = np.array(grid, dtype=float, copy=True)
    for start, stop in bands:
        visible[start:stop] = np.nan
    return visible


def design(visible, start, stop, stencil):
    """Endpoint chords and Hermite derivative terms computed only on exposed banks."""
    north, south = start - 1, stop
    span = south - north
    t = np.arange(1, span)[:, None] / span
    chord = (visible[south] - visible[north]) / span
    linear = visible[north] + t * span * chord
    features = []
    for step in stencil:
        d0 = (visible[north] - visible[north - step]) / step
        d1 = (visible[south + step] - visible[south]) / step
        features.extend([span * t * (1-t)**2 * (d0-chord),
                         span * t**2 * (t-1) * (d1-chord)])
    X = np.stack(features, axis=-1)
    if not np.isfinite(X).all():
        raise ValueError("A feature stencil overlaps withheld cells.")
    return linear, X


def fit(train, width, stencil, penalty):
    # Each pseudo-gap is an independent example, with its own masked input.
    terms, targets = [], []
    for center in range(20, len(train)-20, 7):
        (start, stop), = strips(width, (center,))
        visible = mask_grid(train, [(start, stop)])
        linear, X = design(visible, start, stop, stencil)
        terms.append(X.reshape(-1, X.shape[-1]))
        targets.append((train[start:stop]-linear).ravel())
    X, y = np.concatenate(terms), np.concatenate(targets)
    scale = np.maximum(np.sqrt((X**2).mean(axis=0)), 1e-8)
    X = X/scale
    beta = np.linalg.solve(X.T @ X/len(y) + penalty*np.eye(X.shape[1]), X.T @ y/len(y))
    return beta/scale


def predict(grid, width, stencil, weights):
    bands = strips(width)
    visible = mask_grid(grid, bands)
    linear, learned = [], []
    for start, stop in bands:
        base, X = design(visible, start, stop, stencil)
        # Score the centimeter-quantized predictions delivered by the explorer.
        linear.append(np.rint(base*100).astype(int))
        learned.append(np.rint((base + X @ weights)*100).astype(int))
    return np.concatenate(linear), np.concatenate(learned)


def band_cells(grid, width):
    return np.concatenate([grid[a:b] for a, b in strips(width)])


def metrics(grid, prediction, width):
    target = band_cells(grid, width)
    error = np.abs(prediction/100 - target)
    dy, dx = np.gradient(grid, SPACING)
    steep = band_cells(np.hypot(dx, dy) >= np.tan(np.deg2rad(STEEP_DEGREES)), width)
    return dict(mae=float(error.mean()), steepMae=float(error[steep].mean()),
                count=error.size, steepCount=int(steep.sum()),
                stripMae=error.reshape(len(CENTERS), -1).mean(axis=1).tolist(),
                maxError=float(error.max()))


def load(split):
    return np.load(DATA / f"{split}.npy", allow_pickle=False).astype(float)/100


def experiment():
    train, val = load("train"), load("validation")
    candidates = []
    for stencil in STENCILS:
        for penalty in PENALTIES:
            scores, weights = [], {}
            for width in WIDTHS:
                beta = fit(train, width, stencil, penalty)
                _, pred = predict(val, width, stencil, beta)
                scores.append(float(np.abs(pred/100-band_cells(val, width)).mean()))
                weights[width] = beta.tolist()
            candidates.append(dict(stencil=stencil, penalty=penalty, meanValidationMAE=np.mean(scores),
                                   validationByWidth=scores, weights=weights))
    best = min(candidates, key=lambda x: x["meanValidationMAE"])
    test = load("test")
    results, surfaces = {}, {}
    for width in WIDTHS:
        case, layer = {}, {}
        for name, region in [("validation", val), ("test", test)]:
            p = predict(region, width, best["stencil"], np.array(best["weights"][width]))
            case[name] = {m: metrics(region, pred, width) for m, pred in zip(("linear", "learned"), p)}
            if name == "test":
                layer = dict(bands=strips(width), linear=p[0].ravel().tolist(), learned=p[1].ravel().tolist())
        results[width*SPACING] = case
        surfaces[width*SPACING] = layer
    windows = json.loads((DATA / "windows.json").read_text())
    report = dict(spacing=SPACING, steepDegrees=STEEP_DEGREES, selected=best, candidates=candidates,
                  windows=windows, results=results)
    PUBLIC.mkdir(parents=True, exist_ok=True)
    (PUBLIC / "results.json").write_text(json.dumps(report, indent=2) + "\n")
    payload = dict(rows=test.shape[0], cols=test.shape[1], reference=np.rint(test*100).astype(int).ravel().tolist(),
                   gaps=surfaces)
    (PUBLIC / "terrain.json").write_text(json.dumps(payload, separators=(",", ":"))+"\n")
    print("Selected", best["stencil"], best["penalty"])
    for width, case in results.items():
        print(width, {m: (round(v["mae"], 3), round(v["steepMae"], 3), v["count"], v["steepCount"])
                      for m,v in case["test"].items()})


if __name__ == "__main__":
    experiment()
