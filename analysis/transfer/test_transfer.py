"""Numerical invariants, strict split checks and independent release accounting."""

import csv
import json
import unittest

import numpy as np

from analysis.transfer import network
from analysis.transfer.data import (
    DATA,
    SITES,
    OUT,
    bands,
    buffered,
    digest,
    tiles,
    visible_grid,
)
from analysis.transfer.models import kriging_weights, monotone_tangent
from analysis.transfer.study import ART, METHODS, fitted_arrays, infer, interval_stats


class TransferTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.m = json.loads((ART / "model.json").read_text())
        cls.params = fitted_arrays(cls.m)

    def test_exact_plane_and_affine_datum_shift(self):
        r, c = np.indices((96, 96))
        z = 55 + 0.5 * r - 0.25 * c
        gaps = bands(96, 16)
        a, b = gaps[0]
        for field in (z, z + np.sin(r / 8) * np.cos(c / 3)):
            v = visible_grid(field, gaps)
            p, sd = infer(v, a, b, self.m, self.params)
            shift, sd2 = infer(v + 300, a, b, self.m, self.params)
            self.assertTrue((sd > 0).all())
            np.testing.assert_allclose(sd, sd2, atol=1e-10)
            for name in METHODS:
                np.testing.assert_allclose(shift[name] - p[name], 300, atol=1e-9)
                if field is z:
                    np.testing.assert_allclose(p[name], z[a:b], atol=1e-9)

    def test_all_methods_ignore_hidden_depth_and_external_targets(self):
        ref = tiles("hueneme")[0]
        for oriented in (ref, ref.T):
            gaps = bands(len(ref), 16)
            poisoned = oriented.copy()
            for a, b in gaps:
                poisoned[a:b] = -99999
            for a, b in gaps:
                x, sd = infer(visible_grid(oriented, gaps), a, b, self.m, self.params)
                y, sd2 = infer(visible_grid(poisoned, gaps), a, b, self.m, self.params)
                np.testing.assert_array_equal(sd, sd2)
                for name in METHODS:
                    np.testing.assert_array_equal(x[name], y[name])

    def test_kriging_moment_constraints_including_tile_edges(self):
        w = 16
        points = np.array(
            [(r, c) for r in (-7, -3, -1, w, w + 2, w + 6) for c in (-2, 0, 2)]
        )
        for off in (-2, -1, 0, 1, 2):
            weights = kriging_weights(w, 240, 240, off)
            np.testing.assert_allclose(weights.sum(axis=1), 1, atol=1e-11)
            np.testing.assert_allclose(
                weights @ points,
                np.column_stack((np.arange(w), np.full(w, off))),
                atol=1e-11,
            )

    def test_pchip_sign_and_nonuniform_interval_weights(self):
        a = np.array([-2.0, 0, 2.0, 4.0])
        chord = np.array([3.0, 3.0, 3.0, 4.0])
        h = 9
        expected = [0, 0, (3 * h + 3) / ((2 * h + 1) / 2 + (h + 2) / 3), 4]
        np.testing.assert_allclose(monotone_tangent(a, chord, h), expected)

    def test_laplace_gradient_by_central_difference(self):
        rng = np.random.default_rng(77)
        x = rng.normal(size=(27, 5))
        y = rng.normal(size=27)
        data = (x, rng.uniform(0.3, 1.5, 27), rng.uniform(0.5, 2, 27), y)
        params = network.initialize(5, 11)
        _, grads = network.nll(params, data, True)
        for part, g in zip(params, grads):
            direction = rng.normal(size=part.shape)
            direction /= np.linalg.norm(direction)
            eps = 1e-5
            original = part.copy()
            part[:] = original + eps * direction
            plus = network.nll(params, data)
            part[:] = original - eps * direction
            minus = network.nll(params, data)
            part[:] = original
            self.assertAlmostEqual(
                (plus - minus) / (2 * eps), np.sum(g * direction), places=7
            )

    def test_ablation_and_endpoints(self):
        rng = np.random.default_rng(4)
        f = rng.normal(size=(15, 12))
        changed = f.copy()
        changed[:, 6:] += 50
        t = np.linspace(0, 1, 6)[:, None]
        chord = np.ones((6, 15))
        inp = network.design(t, chord, f, False)
        for original, altered in zip(inp, network.design(t, chord, changed, False)):
            np.testing.assert_equal(original, altered)
        for spatial, name in ((True, "ensemble"), (False, "bank")):
            pred, sd = network.predict(
                self.params[name][0], *network.design(t, chord, f, spatial), chord
            )
            np.testing.assert_array_equal(pred[[0, -1]], chord[[0, -1]])
            self.assertTrue((sd > 0).all())

    def test_scores_and_interval_score(self):
        r = json.loads((OUT / "transfer.json").read_text())
        self.assertEqual(digest(ART / "model.json"), r["modelSHA256"])
        with (ART / "tile-metrics.csv").open() as fp:
            rows = list(csv.DictReader(fp))
        with (ART / "intervals.csv").open() as fp:
            intervals = list(csv.DictReader(fp))
        self.assertEqual(len(rows), 384)
        self.assertEqual(len(intervals), 192)
        self.assertAlmostEqual(
            r["summary"]["macro"]["ensemble"], 0.5299779368299125, places=7
        )
        self.assertAlmostEqual(
            r["summary"]["pairedDelta"], -0.06412148567727394, places=7
        )
        np.testing.assert_allclose(
            r["summary"]["pairedInterval"], [-0.1309138561, -0.0190256766], atol=1e-7
        )
        for m in METHODS:
            site_means = [
                np.mean(
                    [
                        float(v["mae"])
                        for v in rows
                        if v["site"] == s and v["method"] == m
                    ]
                )
                for s in SITES
            ]
            self.assertAlmostEqual(
                np.mean(site_means), r["summary"]["macro"][m], places=10
            )
        for row in intervals:
            if row["level"] != "0.9" or row["site"] != "halfmoon":
                continue
            scenario = r["scenarios"][
                "-".join((row["site"], row["orientation"], row["width"]))
            ]
            self.assertEqual(
                float(row["coverage"]), scenario["intervals"]["0.9"]["coverage"]
            )
            self.assertEqual(scenario["steepN"], 0)
            self.assertIsNone(scenario["metrics"]["ensemble"]["steepMAE"])
        score = interval_stats(np.array([0.0, 3.0]), np.zeros(2), np.ones(2), 0.9)
        self.assertEqual(score["coverage"], 0.5)
        self.assertAlmostEqual(score["intervalScore"], 22)

    def test_tiles_are_separated_and_checksummed(self):
        manifest = json.loads((DATA / "manifest.json").read_text())
        original = json.loads((DATA.parents[1] / "data/windows.json").read_text())
        for s, n in (("calibration", 4), ("hueneme", 6), ("halfmoon", 1)):
            self.assertEqual(tiles(s).shape, (n, 96, 96))
            self.assertEqual(digest(DATA / (s + ".npy")), manifest[s]["sha256"])
            boxes = [w["bounds"] for w in manifest[s]["windows"]]
            for i, box in enumerate(boxes):
                self.assertTrue(buffered(box, boxes[:i]))
            if s == "calibration":
                for box in boxes:
                    self.assertTrue(
                        buffered(box, [v["bounds"] for v in original.values()])
                    )
