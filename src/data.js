import terrain from "../public/data/terrain.json";
import report from "../public/data/results.json";
export { terrain, report };
export const { rows, cols } = terrain;
export const spacing = report.spacing;
export const profileColumn = 155;
export const widths = Object.keys(terrain.gaps).map(Number);
export const extent = (rows - 1) * spacing;
export const depthRange = terrain.reference.reduce(
  ([min, max], v) => [Math.min(min, v / 100), Math.max(max, v / 100)],
  [Infinity, -Infinity],
);
export const layers = [
  ["survey", "Survey surface", "Gridded reference"],
  ["mask", "Withheld strips", "Visible model input"],
  ["recon", "Reconstruction", "Predicted gap depths"],
  ["error", "Absolute error", "Scored within strips"],
];
export function surface(width, method) {
  const gap = terrain.gaps[width];
  const depth = Float64Array.from(terrain.reference, (v) => v / 100);
  const pred = depth.slice(),
    error = new Float32Array(depth.length),
    mask = new Uint8Array(rows);
  let p = 0;
  for (const [a, b] of gap.bands)
    for (let r = a; r < b; r++) {
      mask[r] = 1;
      for (let c = 0; c < cols; c++, p++) {
        const i = r * cols + c;
        pred[i] = gap[method][p] / 100;
        error[i] = Math.abs(gap[method][p] - terrain.reference[i]) / 100;
      }
    }
  return { depth, pred, error, mask, bands: gap.bands };
}
export const fmt = (n, d = 0) =>
  n.toLocaleString("en-US", {
    minimumFractionDigits: d,
    maximumFractionDigits: d,
  });
