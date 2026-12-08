import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (name) =>
  JSON.parse(
    readFileSync(new URL("../public/data/" + name + ".json", import.meta.url)),
  );
const grid = read("terrain"),
  stats = read("results");
const { rows, cols, reference } = grid;
const referenceAt = (r, c) => reference[r * cols + c] / 100;
const nearly = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, `${a} vs ${b}`);
test("complete test surface has one integer depth in centimeters per cell", () => {
  assert.equal(reference.length, rows * cols);
  assert.equal(reference.length, stats.windows.test.cells);
  assert.ok(reference.every((n) => Number.isSafeInteger(n) && n > 0));
});
for (const [width, gap] of Object.entries(grid.gaps))
  for (const model of ["linear", "learned"]) {
    test(`${width} m ${model} metrics match the exact explorer arrays`, () => {
      let p = 0,
        all = 0,
        steep = 0,
        totalSteep = 0,
        maximum = 0;
      for (const [a, b] of gap.bands) {
        assert.equal((b - a) * stats.spacing, Number(width));
        for (let r = a; r < b; r++)
          for (let c = 0; c < cols; c++) {
            const d = Math.abs(referenceAt(r, c) - gap[model][p++] / 100);
            all += d;
            maximum = Math.max(maximum, d);
            const west = Math.max(0, c - 1),
              east = Math.min(cols - 1, c + 1);
            const dx =
              (referenceAt(r, east) - referenceAt(r, west)) /
              ((east - west) * stats.spacing);
            const dy =
              (referenceAt(r + 1, c) - referenceAt(r - 1, c)) /
              (2 * stats.spacing);
            if (
              (Math.atan(Math.hypot(dx, dy)) * 180) / Math.PI >=
              stats.steepDegrees
            ) {
              steep += d;
              totalSteep++;
            }
          }
      }
      const score = stats.results[width].test[model];
      assert.equal(p, gap[model].length);
      assert.equal(p, score.count);
      assert.equal(totalSteep, score.steepCount);
      nearly(all / p, score.mae);
      nearly(steep / totalSteep, score.steepMae);
      nearly(maximum, score.maxError);
    });
  }
test("candidate selected using the validation score", () => {
  assert.equal(
    stats.selected.meanValidationMAE,
    Math.min(...stats.candidates.map((c) => c.meanValidationMAE)),
  );
  Object.keys(grid.gaps).forEach((w, i) =>
    nearly(
      stats.selected.validationByWidth[i],
      stats.results[w].validation.learned.mae,
    ),
  );
});
