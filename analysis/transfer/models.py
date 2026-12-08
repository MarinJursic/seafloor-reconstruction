"""Deterministic bank estimators and geometry shared with the nonlinear models."""

from functools import lru_cache

import numpy as np


def side_features(visible, start, stop):
    """Slope-minus-chord and along-bank contrasts, all expressed in meters."""
    lo, hi = start - 1, stop
    span = hi - lo
    north, south = visible[lo], visible[hi]
    chord = (south - north) / span
    edge = []
    for k in (1, 3, 6):
        edge.extend(
            [
                span * ((north - visible[lo - k]) / k - chord),
                span * ((visible[hi + k] - south) / k - chord),
            ]
        )

    # Linear padding preserves a tilted plane at the two ends of each bank.
    def shift(a, offset):
        index = np.arange(len(a)) + offset
        return (
            a[np.clip(index, 0, len(a) - 1)]
            + np.minimum(index, 0) * (a[1] - a[0])
            + np.maximum(index - len(a) + 1, 0) * (a[-1] - a[-2])
        )

    along = []
    for k in (1, 3):
        for bank in (north, south):
            along.append(span * (shift(bank, k) - 2 * bank + shift(bank, -k)) / (k * k))
        along.append(span * (shift(chord, k) - shift(chord, -k)) / (2 * k))
    contrasts = np.column_stack(edge + along)
    if not np.isfinite(contrasts).all():
        raise ValueError("A feature touched a hidden or invalid cell.")
    return contrasts


def geometry(visible, start, stop):
    north, south = visible[start - 1], visible[stop]
    t = np.arange(1, stop - start + 1)[:, None] / (stop - start + 1)
    chord = (1 - t) * north + t * south
    features = side_features(visible, start, stop)
    return t, chord, features


def ridge_design(t, f):
    basis = np.concatenate([t * (1 - t) ** 2, -(t**2) * (1 - t)], axis=1)
    return basis[:, None, [0, 1, 0, 1, 0, 1]] * f[None, :, :6]


def monotone_tangent(bank_slope, middle_slope, span):
    # Fritsch–Butland weighted harmonic mean for adjacent intervals 1 and span.
    same = bank_slope * middle_slope > 0
    out = np.zeros_like(middle_slope)
    w1, w2 = 2 * span + 1, span + 2
    out[same] = (w1 + w2) / (w1 / bank_slope[same] + w2 / middle_slope[same])
    return out


def classical(visible, start, stop, weights):
    t, chord, f = geometry(visible, start, stop)
    X = ridge_design(t, f)
    span = stop - start + 1
    mid = (visible[stop] - visible[start - 1]) / span
    a = monotone_tangent(visible[start - 1] - visible[start - 2], mid, span) - mid
    b = monotone_tangent(visible[stop + 1] - visible[stop], mid, span) - mid
    return {
        "linear": chord,
        "hermite": chord + X[..., :2].sum(axis=-1),
        "pchip": chord + span * (t * (1 - t) ** 2 * a - t * t * (1 - t) * b),
        "ridge": chord + X @ weights,
    }


@lru_cache(maxsize=256)
def kriging_weights(width, across, along, offset):
    """Universal kriging on a fixed bank stencil. Exactly reproduce affine drift."""
    bank_rows = [-7, -3, -1, width, width + 2, width + 6]
    points = np.array([(r, c) for r in bank_rows for c in (-2, 0, 2)], dtype=float)
    targets = np.column_stack([np.arange(width), np.full(width, offset)])

    def cov(a, b):
        diff = (a[:, None, :] - b[None, :, :]) * 20 / np.array([across, along])
        u = np.sqrt(3 * np.square(diff).sum(axis=-1))
        return (1 + u) * np.exp(-u)

    F = np.column_stack((np.ones(len(points)), points))
    drift = np.column_stack((np.ones(width), targets))
    C = cov(points, points) + 1e-6 * np.eye(len(points))
    system = np.block([[C, F], [F.T, np.zeros((3, 3))]])
    rhs = np.vstack([cov(points, targets), drift.T])
    return np.linalg.solve(system, rhs)[: len(points)].T


def krige(visible, start, stop, lengths):
    width, n = stop - start, visible.shape[1]
    cols = np.arange(n)
    anchors = np.clip(cols, 2, n - 3)
    offsets = cols - anchors
    rows = np.array([start - 7, start - 3, start - 1, stop, stop + 2, stop + 6])
    values = np.stack([visible[r, anchors + c] for r in rows for c in (-2, 0, 2)])
    if not np.isfinite(values).all():
        raise ValueError("Kriging stencil touched a hidden cell")
    pred = np.empty((width, n))
    for off in np.unique(offsets):
        sel = offsets == off
        pred[:, sel] = kriging_weights(width, *lengths, int(off)) @ values[:, sel]
    return pred
