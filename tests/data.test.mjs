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

test("showcase contours follow the stored reconstruction, including the four 1,025 m crossings", () => {
  const paths = read("showcase-contours");
  const gap = grid.gaps[320];
  const [start, end] = gap.bands[1];
  const [firstStart, firstEnd] = gap.bands[0];
  const offset = firstEnd - firstStart;
  function depth(row, col) {
    return row >= start && row < end
      ? gap.learned[(offset + row - start) * cols + col] / 100
      : referenceAt(row, col);
  }
  function triangleDepth(x, y) {
    const col = Math.min(Math.floor(x), cols - 2),
      row = Math.floor(y);
    const u = x - col,
      v = y - row;
    if (u + v <= 1)
      return (
        depth(row, col) * (1 - u - v) +
        depth(row, col + 1) * u +
        depth(row + 1, col) * v
      );
    return (
      depth(row + 1, col + 1) * (u + v - 1) +
      depth(row, col + 1) * (1 - v) +
      depth(row + 1, col) * (1 - u)
    );
  }
  for (const { level, points, closed } of paths) {
    assert.equal(level % 25, 0);
    if (closed) assert.deepEqual(points[0], points.at(-1));
    for (let i = 1; i < points.length; i++) {
      const [x, y] = points[i],
        [px, py] = points[i - 1];
      assert.ok(y >= start - 0.5 && y <= end - 0.5);
      assert.ok(Math.abs(triangleDepth(x, y) - level) < 1e-5);
      assert.ok(
        Math.abs(triangleDepth((px + x) / 2, (py + y) / 2) - level) < 1e-5,
      );
    }
  }
  const main = paths.find(
    (p) => p.closed && p.level === 1025 && p.points.some(([x]) => x === 156),
  );
  const intersections = main.points.slice(0, -1).filter(([x]) => x % 2 === 0);
  assert.deepEqual(intersections.map(([x]) => x).sort(), [154, 154, 156, 156]);
});
