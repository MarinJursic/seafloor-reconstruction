import report from "../public/data/transfer.json";
import { icon } from "./icons.js";

const sites = { hueneme: "Hueneme Canyon", halfmoon: "Half Moon Bay" };
const options = (values) =>
  Object.entries(values)
    .map(([value, name]) => `<option value="${value}">${name}</option>`)
    .join("");
const meters = (v) => (v == null ? "—" : v.toFixed(2));
let dialog;

function render() {
  const get = (s) => dialog.querySelector(s);
  const key = ["#study-site", "#study-axis", "#study-width"]
    .map((id) => get(id).value)
    .join("-");
  const scenario = report.scenarios[key];
  const example = report.examples[key];
  const metric = scenario.metrics.ensemble;
  const interval = scenario.intervals["0.9"];
  get("#study-mae").textContent = meters(metric.mae) + " m";
  get("#study-coverage").textContent =
    (100 * interval.coverage).toFixed(1) + "%";
  get("#study-count").textContent =
    scenario.tiles +
    (scenario.tiles === 1 ? " tile" : " tiles") +
    " · " +
    scenario.n.toLocaleString("en-US") +
    " withheld cells · " +
    scenario.steepN.toLocaleString("en-US") +
    " at ≥20°";
  get("tbody").innerHTML = Object.entries(report.methods)
    .map(
      ([m, name]) =>
        `<tr${m === "ensemble" ? ' class="selected-method"' : ""}><th scope="row">${name}</th><td>${meters(scenario.metrics[m].mae)}</td><td>${meters(scenario.metrics[m].steepMAE)}</td><td>${meters(scenario.metrics[m].maximum)}</td></tr>`,
    )
    .join("");
  const [a, b] = example.bands[0];
  const indices = Array.from({ length: b - a + 6 }, (_, i) => a - 3 + i);
  const ref = example.reference,
    mean = example.predictions.ensemble,
    baseline = example.predictions.pchip;
  const lo = Math.min(
    ...indices.flatMap((i) => [
      mean[i] - example.half90[i],
      ref[i],
      baseline[i],
    ]),
  );
  const hi = Math.max(
    ...indices.flatMap((i) => [
      mean[i] + example.half90[i],
      ref[i],
      baseline[i],
    ]),
  );
  const x = (i) => 45 + ((i - indices[0]) * 470) / (indices.length - 1);
  const y = (z) => 19 + ((z - lo) * 107) / Math.max(hi - lo, 0.01);
  const points = (seq, fn) =>
    seq.map((i) => x(i).toFixed(2) + "," + y(fn(i)).toFixed(2)).join(" ");
  const band =
    points(indices, (i) => mean[i] - example.half90[i]) +
    " " +
    points(indices.slice().reverse(), (i) => mean[i] + example.half90[i]);
  get("svg.section-plot").innerHTML = `
    <rect x="${(x(a) + x(a - 1)) / 2}" y="12" width="${x(b) - x(a)}" height="122" fill="#ffffff0a"/>
    <path d="M45 19H515 M45 126H515" stroke="#3c505d" stroke-dasharray="3 4"/>
    <polygon points="${band}" fill="#d9aa5940"/>
    <polyline points="${points(indices, (i) => ref[i])}" fill="none" stroke="#ecf1f5" stroke-width="2.1"/>
    <polyline points="${points(indices, (i) => baseline[i])}" fill="none" stroke="#a9bdcd" stroke-width="1.8" stroke-dasharray="4 3"/>
    <polyline points="${points(indices, (i) => mean[i])}" fill="none" stroke="#f0bd73" stroke-width="2"/>
    <line id="study-cursor" y1="12" y2="134" stroke="#f1ca8c" stroke-dasharray="2 4"/><g fill="#c1ced8" font-size="12"><text x="0" y="23">${lo.toFixed(1)}</text><text x="0" y="130">${hi.toFixed(1)}</text>
    <text x="45" y="153">${indices[0] * 20} m</text><text x="515" y="153" text-anchor="end">${indices.at(-1) * 20} m</text></g>`;
  get("#study-caption").textContent =
    `First sampled tile, first strip, center transect. Depth increases downward. The shaded interval has a mean width of ${meters(interval.meanWidth)} m across all withheld cells in this scenario.`;
  const sample = get("#study-sample");
  sample.min = a;
  sample.max = b - 1;
  sample.value = Math.floor((a + b - 1) / 2);
  function showSample() {
    const i = Number(sample.value);
    for (const attr of ["x1", "x2"])
      get("#study-cursor").setAttribute(attr, x(i));
    get("#study-reading").textContent =
      `${20 * i} m along section · reference ${meters(ref[i])} m · ensemble ${meters(mean[i])} m · 90% interval ${meters(mean[i] - example.half90[i])}–${meters(mean[i] + example.half90[i])} m`;
    sample.setAttribute("aria-valuetext", get("#study-reading").textContent);
  }
  sample.oninput = showSample;
  showSample();
}

export function openStudy() {
  if (!dialog) {
    dialog = document.createElement("dialog");
    dialog.id = "transfer-study";
    dialog.setAttribute("aria-labelledby", "study-title");
    dialog.innerHTML = `<div class="notes-bar"><span class="eyebrow">External evaluation</span><button aria-label="Close transfer study">${icon("close", 18)}</button></div>
    <div class="notes-body"><h2 id="study-title">Transfer study</h2><p class="lede">Can a model trained in Monterey reconstruct a missing strip on a different survey?</p>
    <div class="study-controls"><label>Survey<select id="study-site" aria-label="Survey">${options(sites)}</select></label>
    <label>Strip direction<select id="study-axis" aria-label="Strip direction">${options({ EW: "East–west", NS: "North–south" })}</select></label>
    <label>Gap width<select id="study-width" aria-label="Gap width">${options({ 80: "80 m", 160: "160 m", 320: "320 m" })}</select></label></div>
    <div class="study-stats"><div><span>Ensemble depth MAE</span><strong id="study-mae"></strong></div><div><span>90% interval coverage</span><strong id="study-coverage"></strong></div></div>
    <p id="study-count"></p><h3>Across the first gap</h3><div class="study-axis-label">Depth (m)</div><div class="study-key"><span>Reference</span><span>PCHIP</span><span>Ensemble &amp; 90% interval</span></div>
    <svg class="section-plot" viewBox="0 0 530 160" role="img" aria-label="Reference depth, PCHIP, ensemble and 90 percent interval along the first withheld strip"></svg>
    <label class="sample-label" for="study-sample">Inspect withheld sample</label><input id="study-sample" type="range" step="1"><output id="study-reading" for="study-sample"></output>
    <p id="study-caption"></p><h3>Method comparison</h3>
    <table><caption class="sample-label">Depth errors in meters. Steep terrain has a reference slope ≥20°. A dash means no qualifying cells.</caption><thead><tr><th scope="col">Method</th><th scope="col">MAE</th><th scope="col">Steep MAE</th><th scope="col">Max.</th></tr></thead><tbody></tbody></table>
    <p>Each site receives equal weight in the primary comparison. Six complete tiles qualified at Hueneme and one at Half Moon Bay. Prediction intervals were calibrated on four separate Monterey tiles.</p>
    </div>`;
    document.body.append(dialog);
    dialog.querySelector(".notes-bar button").onclick = () => dialog.close();
    for (const select of dialog.querySelectorAll("select"))
      select.onchange = render;
    dialog.querySelector("#study-width").value = "320";
    render();
  }
  dialog.showModal();
}
