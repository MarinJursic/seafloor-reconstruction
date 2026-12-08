"""Contract tests. The plane and poisoned strips are test fixtures only."""
import hashlib
import unittest
import numpy as np
from experiment import DATA, WIDTHS, SPACING, load, strips, predict, fit, metrics
import json


class ExperimentContracts(unittest.TestCase):
    def test_published_windows(self):
        manifest = json.loads((DATA / "windows.json").read_text())
        for name, info in manifest.items():
            raw = np.load(DATA / (name + ".npy"), allow_pickle=False)
            self.assertEqual(hashlib.sha256(raw.tobytes()).hexdigest(), info["sha256"])
            self.assertEqual(raw.size * 16, info["sourceCells"])
        for left, right in [("test", "validation"), ("validation", "train")]:
            self.assertEqual(manifest[right]["bounds"][0] - manifest[left]["bounds"][2], 320)

    def test_hidden_depths_cannot_change_predictions(self):
        train, test = load("train"), load("test")
        for width in WIDTHS:
            beta = fit(train, width, (1, 3, 6), 0.05)
            expected = predict(test, width, (1, 3, 6), beta)
            poisoned = test.copy()
            for a, b in strips(width):
                poisoned[a:b] = 100000 * np.arange(b-a)[:, None]
            actual = predict(poisoned, width, (1, 3, 6), beta)
            for before, after in zip(expected, actual):
                np.testing.assert_array_equal(before, after)

    def test_interpolation_on_an_inclined_plane(self):
        # Synthetic plane with a slope above the steep evaluation threshold.
        r, c = np.indices((240, 14))
        plane = 500 + r * SPACING + c
        for width in WIDTHS:
            for pred in predict(plane, width, (1,), np.array([0.3, 0.7])):
                scores = metrics(plane, pred, width)
                self.assertEqual(scores["mae"], 0)
                self.assertEqual(scores["steepCount"], plane.shape[1] * 3 * width)


if __name__ == "__main__":
    unittest.main()
