"""Fit, freeze, calibrate, then evaluate the published transfer protocol."""

import argparse
import csv
import json
from pathlib import Path

import numpy as np

from . import network
from .data import (
    AXES,
    DATA,
    HERE,
    OUT,
    ROOT,
    SITES,
    WIDTHS,
    bands,
    digest,
    grid,
    tiles,
    visible_grid,
    write_json,
)
from .models import classical, geometry, krige, ridge_design

ART = HERE / "artifacts"
LEVELS = (0.50, 0.80, 0.90, 0.95)
METHODS = {
    "linear": "Linear",
    "hermite": "Cubic Hermite",
    "pchip": "PCHIP",
    "ridge": "Ridge regression",
    "kriging": "Universal kriging",
    "single": "Single network",
    "bank": "Bank-only ensemble",
    "ensemble": "2D residual ensemble",
}
PRIMARY = "ensemble"


def training_examples(z, training):
    rng = np.random.default_rng(20261208)
    examples = []
    for axis in AXES:
        oriented = z if axis == "EW" else z.T
        for width in WIDTHS:
            if training:
                cases = [
                    [(i, i + width)] for i in range(10, len(oriented) - width - 8, 7)
                ]
            else:
                cases = [bands(len(oriented), width)]
            for gaps in cases:
                visible = visible_grid(oriented, gaps)
                for a, b in gaps:
                    t, chord, f = geometry(visible, a, b)
                    target = (oriented[a:b] - chord).ravel()
                    # Uniform subsampling within each pseudo-gap bounds CPU and memory.
                    idx = (
                        rng.choice(len(target), min(256, len(target)), replace=False)
                        if training
                        else np.arange(len(target))
                    )
                    examples.append((width, t, chord, f, target, idx))
    return examples


def net_data(examples, spatial):
    rows = []
    for _, t, chord, f, target, idx in examples:
        arrays = network.design(t, chord, f, spatial)
        rows.append([a[idx] for a in (*arrays, target)])
    return tuple(np.concatenate(group) for group in zip(*rows))


def fit_ridge(train, val):
    fitted, trace = {}, []
    for w in WIDTHS:

        def xy(examples):
            pairs = [
                (ridge_design(t, f).reshape(-1, 6)[idx], y[idx])
                for width, t, _, f, y, idx in examples
                if width == w
            ]
            return tuple(np.concatenate(group) for group in zip(*pairs))

        X, y = xy(train)
        V, vy = xy(val)
        scale = np.maximum(1e-8, np.sqrt(np.mean(X * X, axis=0)))
        X = X / scale
        options = []
        for penalty in (0.001, 0.05, 0.5):
            beta = (
                np.linalg.solve(
                    X.T @ X / len(X) + penalty * np.eye(6), X.T @ y / len(y)
                )
                / scale
            )
            score = float(np.mean(np.abs(V @ beta - vy)))
            trace.append(dict(width=w * 20, penalty=penalty, validationMAE=score))
            options.append((score, penalty, beta))
        fitted[str(w)] = min(options, key=lambda o: o[0])[2].tolist()
    return fitted, trace


def fitted_arrays(model):
    return {
        k: [[np.array(a) for a in params] for params in seq]
        for k, seq in model["networks"].items()
    }


def infer(visible, a, b, model, arrays):
    w = b - a
    pred = classical(visible, a, b, np.array(model["ridge"][str(w)]))
    pred["kriging"] = krige(visible, a, b, model["krigingLengths"])
    t, chord, f = geometry(visible, a, b)
    for name in ("bank", "ensemble"):
        inputs = network.design(t, chord, f, name == "ensemble")
        members = [network.predict(p, *inputs, chord) for p in arrays[name]]
        means, scales = (np.stack(group) for group in zip(*members))
        pred[name] = means.mean(axis=0)
        if name == "ensemble":
            pred["single"] = means[0]
            # Mixture variance = mean conditional variance + variance of conditional means.
            sigma = np.sqrt((2 * scales**2).mean(axis=0) + means.var(axis=0))
    return pred, sigma


def cases(z):
    for axis in AXES:
        oriented = z if axis == "EW" else z.T
        for w in WIDTHS:
            gaps = bands(len(oriented), w)
            yield axis, w, oriented, gaps, visible_grid(oriented, gaps)


def fit():
    ART.mkdir(parents=True, exist_ok=True)
    train, val = training_examples(grid("train"), True), training_examples(
        grid("validation"), False
    )
    ridge, ridge_trace = fit_ridge(train, val)
    search = []
    for across in (40, 100, 240):
        for along in (40, 100, 240):
            err = [
                np.mean(
                    [
                        np.abs(krige(visible, a, b, (across, along)) - ref[a:b]).mean()
                        for a, b in gaps
                    ]
                )
                for _, _, ref, gaps, visible in cases(grid("validation"))
            ]
            search.append(
                dict(across=across, along=along, validationMAE=float(np.mean(err)))
            )
    selected = min(search, key=lambda s: s["validationMAE"])
    model = dict(
        ridge=ridge, krigingLengths=[selected["across"], selected["along"]], networks={}
    )
    trace = dict(ridge=ridge_trace, kriging=search, networks={})
    for name in ("bank", "ensemble"):
        tr = net_data(train, name == "ensemble")
        va = net_data(val, name == "ensemble")
        model["networks"][name], trace["networks"][name] = [], []
        for seed in network.SEEDS:
            params, diagnostics = network.fit(tr, va, seed)
            model["networks"][name].append([p.tolist() for p in params])
            trace["networks"][name].append(diagnostics)
            print(
                name,
                seed,
                "epoch",
                diagnostics["epoch"],
                "NLL",
                round(diagnostics["validationNLL"], 3),
                flush=True,
            )
    arrays = fitted_arrays(model)
    ratios = {}
    for z in tiles("calibration"):
        for axis, w, ref, gaps, visible in cases(z):
            key = f"{axis}-{w*20}"
            for a, b in gaps:
                pred, sigma = infer(visible, a, b, model, arrays)
                ratios.setdefault(key, []).append(
                    (np.abs(ref[a:b] - pred[PRIMARY]) / sigma).ravel()
                )
    model["quantiles"] = {}
    for key, seq in ratios.items():
        score = np.sort(np.concatenate(seq))
        model["quantiles"][key] = {
            str(q): float(
                score[min(len(score) - 1, int(np.ceil((len(score) + 1) * q)) - 1)]
            )
            for q in LEVELS
        }
    trace["samples"] = dict(
        train=len(tr[0]),
        validation=len(va[0]),
        calibrationPerScenario={k: sum(len(x) for x in v) for k, v in ratios.items()},
    )
    write_json(ART / "model.json", model)
    write_json(ART / "training.json", trace)
    print("Frozen model SHA-256", digest(ART / "model.json"), flush=True)


def score_surface(pred, ref, hidden, grad_reference):
    dy, dx = np.gradient(pred, 20)
    gy, gx = grad_reference
    dist = np.abs(pred - ref)
    err = dist[hidden]
    steep = hidden & (np.hypot(gx, gy) >= np.tan(np.deg2rad(20)))
    return dict(
        n=len(err),
        mae=float(err.mean()),
        rmse=float(np.sqrt((err**2).mean())),
        p95=float(np.quantile(err, 0.95)),
        maximum=float(err.max()),
        steepN=int(steep.sum()),
        steepMAE=float(dist[steep].mean()) if steep.any() else None,
        gradientError=float(np.hypot(dx - gx, dy - gy)[hidden].mean()),
    )


def interval_stats(ref, mean, half, level):
    error = np.abs(ref - mean)
    return dict(
        coverage=float((error <= half).mean()),
        meanWidth=float(2 * half.mean()),
        intervalScore=float(
            (2 * half + 2 / (1 - level) * np.maximum(error - half, 0)).mean()
        ),
    )


def tile_scores(z, site, tile, model, arrays, rows, intervals, examples):
    for axis, w, ref, gaps, visible in cases(z):
        surfaces = {name: visible.copy() for name in METHODS}
        sigma = np.zeros_like(visible)
        for a, b in gaps:
            pred, sd = infer(visible, a, b, model, arrays)
            sigma[a:b] = sd
            for name, p in pred.items():
                surfaces[name][a:b] = p
        hidden = np.isnan(visible)
        grad = np.gradient(ref, 20)
        case = dict(site=site, tile=tile, orientation=axis, width=w * 20)
        for name, p in surfaces.items():
            rows.append(
                dict(**case, method=name, **score_surface(p, ref, hidden, grad))
            )
        mean = surfaces[PRIMARY]
        q = model["quantiles"][f"{axis}-{w*20}"]
        for level in LEVELS:
            half = q[str(level)] * sigma[hidden]
            intervals.append(
                dict(
                    **case,
                    level=level,
                    **interval_stats(ref[hidden], mean[hidden], half, level),
                )
            )
        if tile == 0 and site in SITES:
            # One fixed section from the first deterministically selected tile.
            col = ref.shape[1] // 2
            examples[f"{site}-{axis}-{w*20}"] = dict(
                col=col,
                bands=gaps,
                reference=ref[:, col].round(2).tolist(),
                predictions={
                    k: p[:, col].round(2).tolist() for k, p in surfaces.items()
                },
                half90=(q["0.9"] * sigma[:, col]).round(2).tolist(),
            )


def csv_out(path, rows):
    with path.open("w", newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=rows[0].keys(), lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)


def aggregate(rows, intervals):
    out = {}
    for site in ("monterey", *SITES):
        for axis in AXES:
            for w in WIDTHS:
                subset = [
                    r
                    for r in rows
                    if (r["site"], r["orientation"], r["width"]) == (site, axis, w * 20)
                ]
                metrics = {}
                for name in METHODS:
                    method = [r for r in subset if r["method"] == name]
                    n = sum(r["n"] for r in method)
                    steep = sum(r["steepN"] for r in method)
                    metrics[name] = dict(
                        mae=np.mean([r["mae"] for r in method]),
                        rmse=np.sqrt(np.mean([r["rmse"] ** 2 for r in method])),
                        meanTileP95=np.mean([r["p95"] for r in method]),
                        maximum=max(r["maximum"] for r in method),
                        gradientError=np.mean([r["gradientError"] for r in method]),
                        steepMAE=(
                            sum((r["steepMAE"] or 0) * r["steepN"] for r in method)
                            / steep
                            if steep
                            else None
                        ),
                    )
                calibration = {}
                for q in LEVELS:
                    seq = [
                        r
                        for r in intervals
                        if (r["site"], r["orientation"], r["width"], r["level"])
                        == (site, axis, w * 20, q)
                    ]
                    calibration[str(q)] = {
                        key: np.mean([r[key] for r in seq])
                        for key in ("coverage", "meanWidth", "intervalScore")
                    }
                out[f"{site}-{axis}-{w*20}"] = dict(
                    n=n,
                    steepN=steep,
                    tiles=len(method),
                    metrics=metrics,
                    intervals=calibration,
                )
    return out


def paired(rows):
    by_site = {}
    for site in SITES:
        ids = sorted({r["tile"] for r in rows if r["site"] == site})
        by_site[site] = {
            m: [
                np.mean(
                    [
                        r["mae"]
                        for r in rows
                        if (r["site"], r["tile"], r["method"]) == (site, i, m)
                    ]
                )
                for i in ids
            ]
            for m in METHODS
        }
    macro = {
        m: float(np.mean([np.mean(v[m]) for v in by_site.values()])) for m in METHODS
    }
    rng = np.random.default_rng(20261208)
    replicas = []
    diffs = {}
    for site, v in by_site.items():
        d = np.array(v[PRIMARY]) - v["pchip"]
        diffs[site] = d.tolist()
        replicas.append(d[rng.integers(len(d), size=(5000, len(d)))].mean(axis=1))
    interval = np.quantile(np.mean(replicas, axis=0), [0.025, 0.975])
    return dict(
        macro=macro,
        bySite={
            s: {m: float(np.mean(a)) for m, a in v.items()} for s, v in by_site.items()
        },
        pairedDelta=macro[PRIMARY] - macro["pchip"],
        tileDeltas=diffs,
        pairedInterval=interval.tolist(),
    )


def evaluate():
    model = json.loads((ART / "model.json").read_text())
    arrays = fitted_arrays(model)
    rows, intervals, examples = [], [], {}
    for site in ("monterey", *SITES):
        source = [grid("test")] if site == "monterey" else tiles(site)
        for i, z in enumerate(source):
            tile_scores(z, site, i, model, arrays, rows, intervals, examples)
    csv_out(ART / "tile-metrics.csv", rows)
    csv_out(ART / "intervals.csv", intervals)
    report = dict(
        methods=METHODS,
        modelSHA256=digest(ART / "model.json"),
        summary=paired(rows),
        scenarios=aggregate(rows, intervals),
        examples=examples,
    )
    write_json(OUT / "transfer.json", report)
    print(json.dumps(report["summary"], indent=2))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("stage", choices=["fit", "evaluate"])
    args = parser.parse_args()
    (fit if args.stage == "fit" else evaluate)()
