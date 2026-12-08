import { openStudy } from "./study.js";
import { TerrainView } from "./terrain.js";
import { Profile } from "./profile.js";
import { icon, mark } from "./icons.js";
import {
  report,
  layers,
  widths,
  depthRange,
  surface,
  cols,
  rows,
  profileColumn,
  spacing,
  fmt,
} from "./data.js";
const $ = (s) => document.querySelector(s),
  $$ = (s) => [...document.querySelectorAll(s)];
const source =
  "https://cmgds.marine.usgs.gov/data/csmp/MontereyCanyon/metadata/BathymetryB_5m_MontereyCanyon_metadata.html";
const state = {
  layer: "survey",
  method: "learned",
  width: 160,
  ve: 2,
  view: "3d",
  row: 112,
  focus: false,
  band: 1,
};
const [lon, lat] = report.windows.test.centerLonLat;
const srcLink = `<a href="${source}" target="_blank" rel="noreferrer">USGS DS 781 ${icon("arrow", 13)}</a>`;
const noteLink =
  '<button type="button" class="link-button" data-notes>Method &amp; source ' +
  icon("arrow", 13) +
  "</button>";
const button = (attr, label, content) =>
  `<button type="button" ${attr} aria-label="${label}" title="${label}">${content}</button>`;
const seg = (key, v, label) =>
  `<button data-${key}="${v}" type="button">${label}</button>`;
$("#app").innerHTML = `
<header class="topbar"><div class="brand">${mark}<span>Seafloor <b>Gaps Explorer</b></span></div>
<nav aria-label="Workspace"><button id="explorer-nav" class="active-nav" aria-current="page">${icon("layers")} Explorer</button><button data-notes>${icon("book")} Field notes</button></nav>
<div class="source-top">${srcLink}</div></header>
<main id="workspace" tabindex="-1">
<section class="map" aria-labelledby="map-title">
<div class="map-heading"><p class="eyebrow"><span class="live-dot"></span>North Pacific / California margin</p><h1 id="map-title">Monterey Canyon</h1>
<p class="location">How well can we predict depth across a missing survey strip?</p></div>
<div class="view-switch segmentation" role="group" aria-label="Map projection">${seg("view", "3d", icon("terrain") + "3D terrain")}${seg("view", "flat", icon("plane") + "Flat map")}</div>
<div class="viewport" tabindex="0" role="group" aria-label="Monterey Canyon terrain. In 3D, drag or use arrow keys to orbit. Plus and minus zoom. R resets."><canvas class="web" aria-hidden="true"></canvas><canvas class="flat" hidden aria-hidden="true"></canvas><span class="pin pin-a" aria-hidden="true">A</span><span class="pin pin-b" aria-hidden="true">B</span><i class="cursor" aria-hidden="true"></i></div>
<div class="map-tools"><div class="compass" aria-label="Grid north"><span>N</span><svg class="north-arrow" viewBox="0 0 24 30" aria-hidden="true"><path d="M12 2 17 20 12 16z" fill="#d2dde4"/><path d="M12 2 7 20 12 16z" fill="#748a9c"/></svg></div>
<div class="zoom-tools">${button('id="zoom-in"', "Zoom in", icon("plus"))}${button('id="zoom-out"', "Zoom out", icon("minus"))}${button('id="reset"', "Reset camera", icon("reset"))}</div></div>
<div class="map-legend"><div class="small mono" id="legend-title">Depth below NAVD88</div><div class="ramp"></div><div class="ramp-ticks mono"></div><span class="prediction-key" hidden>Amber edges mark predictions</span></div>
<div class="vertical"><label for="ve">Vertical scale</label><select id="ve" aria-label="Vertical exaggeration"><option value="1">1×</option><option value="2" selected>2×</option><option value="3">3×</option></select></div>
<div class="map-footer"><span>${icon("locate", 13)} <span class="mono">${lat.toFixed(3)}° N &nbsp; ${Math.abs(lon).toFixed(3)}° W</span></span><span class="extent-label mono">4.8 × 4.8 km</span><span class="gesture">${icon("orbit", 15)} <span>Drag to orbit</span></span></div>
</section>
<aside class="inspector" aria-label="Layer and experiment controls">
<section class="inside layers"><div class="section-title"><h2>Map layers</h2>${icon("layers", 17)}</div>
<div class="layer-list" role="group" aria-label="Terrain layer">${layers.map(([id, title, sub]) => `<button data-layer="${id}" type="button"><canvas class="thumb" width="116" height="76" aria-hidden="true"></canvas><span class="layer-text"><b>${title}</b><small>${sub}</small></span><span class="radio-dot"></span></button>`).join("")}</div>
</section>
<section class="inside experiment"><div class="section-title"><h2>Experiment</h2>${icon("sliders", 17)}</div>
<div class="control"><span id="gap-label">Withheld strip width</span><div class="segmentation width-seg" role="group" aria-labelledby="gap-label">${widths.map((v) => seg("width", v, v + " m")).join("")}</div></div>
<label class="control" for="method">Reconstruction method<select id="method"><option value="learned">Ridge regression</option><option value="linear">Linear interpolation</option></select></label>
</section>
<section class="inside results"><div class="section-title"><h2>Holdout error</h2><button class="info" data-notes aria-label="Read evaluation method">${icon("info", 16)}</button></div>
<div class="metrics"><div><span class="field-label">Mean absolute</span><strong id="mae"></strong></div><div><span class="field-label">Steep terrain</span><strong id="steep"></strong></div></div>
<p class="stat-note"></p><div class="research-links">${noteLink}<button type="button" class="link-button" id="open-study">Transfer study ${icon("arrow", 13)}</button></div>
</section>
</aside>
<section class="profile" aria-labelledby="profile-title"><div class="profile-head"><div class="profile-name"><span class="ab">A—B</span><h2 id="profile-title">Depth profile</h2></div>
<div class="segmentation profile-seg" role="group" aria-label="Profile extent">${seg("focus", "full", "Full transect")}${seg("focus", "gap", "Inspect gap")}</div></div>
<div class="chart-meta"><span class="unit mono">Depth (m)</span><span class="chart-key"><i class="gap-key"></i>Withheld strip <i class="ref-key"></i>Reference grid <i class="pred-key"></i>Reconstruction</span></div>
<div class="chart" role="slider" tabindex="0" aria-label="Depth profile sample, north to south"><svg aria-hidden="true"></svg></div>
<div class="readouts" aria-label="Profile sample"><span>From A <b id="at"></b></span><span>Reference <b id="ref"></b></span><span>Reconstructed <b id="pred"></b></span></div>
</section></main>
<footer class="statusbar"><span><i></i> Retrospective experiment</span><span>USGS / MBARI <em>·</em> 20 m analysis grid <em>·</em> NAVD88</span></footer>
<dialog id="notes" aria-labelledby="notes-title"><div class="notes-bar"><span class="eyebrow">Seafloor Gaps Explorer</span><button aria-label="Close field notes" id="close">${icon("close", 18)}</button></div><div class="notes-body">
<h2 id="notes-title">Field notes</h2><p class="lede">How much seafloor relief can we recover when an entire strip of survey data is hidden?</p>
<h3>Survey reference</h3><p>MBARI mapped Monterey Canyon with multibeam sonar in 1998. USGS gridded the soundings at 5 m. We averaged four by four source cells to produce each 20 m cell. Depth is positive down from NAVD88. The 4.8 × 4.8 km test patch contains 57,600 reference cells.</p>
<p>The published grid may include interpolation from the original processing. We compare against this gridded reference. Individual soundings and vessel tracks are unavailable in the extract.</p>
<h3>Reconstruction test</h3><p>Three east–west strips are removed together in each width scenario. Linear interpolation joins their visible banks. Ridge regression learns a correction from the slopes on both banks. Both methods use only visible depths at inference.</p>
<p>Model fitting used an eastern window. A separate central window selected the slope stencil and regularization. The western window shown here was scored last. Unused 320 m buffers separate the windows.</p>
<h3>Final holdout results</h3><p>Mean absolute depth error in meters. Steep cells have a reference slope of at least 20°. The three widths reuse the same strip centers.</p>
<div class="table-wrap"><table><thead><tr><th scope="col">Gap</th><th scope="col">Cells</th><th scope="col">Linear</th><th scope="col">Ridge</th><th scope="col">Steep¹</th></tr></thead><tbody>${widths
  .map((w) => {
    const v = report.results[w].test;
    return `<tr><th scope="row">${w} m</th><td>${fmt(v.learned.count)}</td><td>${v.linear.mae.toFixed(2)}</td><td>${v.learned.mae.toFixed(2)}</td><td>${v.learned.steepMae.toFixed(2)}</td></tr>`;
  })
  .join(
    "",
  )}</tbody></table></div><p class="footnote">¹ Ridge MAE on steep cells. The inspector reports steep MAE for either method.</p>
<p>At 320 m, the worst individual ridge error was ${report.results[320].test.learned.maxError.toFixed(2)} m, compared with ${report.results[320].test.linear.maxError.toFixed(2)} m for linear interpolation. The lower average conceals larger local misses.</p><p>Nearby cells share terrain structure. Scores describe these three artificial strips in one canyon patch. They do not measure absolute sounding accuracy or establish performance at other sites.</p>
<h3>Reading the map</h3><p>A is the north end of the profile. We chose this transect after scoring to show the largest local miss at 320 m. Amber shading on the profile marks withheld cells. The error layer colors only those strips and shows the visible banks in muted relief. Its shape follows the selected reconstruction. Its color scale saturates at 25 m. Drag or use arrow keys on the terrain to orbit. Use the profile’s arrow keys to step 20 m or Page Up and Page Down to step 200 m.</p>
<h3>Data credit</h3><p>Dartnell, Ritchie, Finlayson and Kvitek (2015), BathymetryB [5m], edition 1.0, USGS Data Series 781. MBARI acquisition, USGS processing. Credit also to the California State University Monterey Bay Seafloor Mapping Lab. CC0 1.0. Research use only. ${srcLink}</p>
</div></dialog>`;
document.querySelector("#open-study").onclick = openStudy;
const view = new TerrainView($(".viewport"), state, refresh);
const profile = new Profile($(".chart"), state, selectRow);
let data;
function refresh() {
  data = surface(state.width, state.method);
  if (state.focus) {
    const [a, b] = data.bands[state.band];
    state.row = Math.max(a - 3, Math.min(b + 2, state.row));
  }
  for (const key of ["layer", "view", "width", "focus"])
    $$("[data-" + key + "]").forEach((el) => {
      const v =
        key === "focus" ? (state.focus ? "gap" : "full") : String(state[key]);
      el.setAttribute("aria-pressed", el.dataset[key] === v ? "true" : "false");
    });
  $('[data-view="3d"]').disabled = !view.renderer;
  $("#ve").disabled = state.view === "flat";
  $(".vertical").hidden = state.view === "flat";
  $(".gesture span").textContent =
    state.view === "flat" ? "Grid north up" : "Drag to orbit";
  $(".viewport").dataset.projection = state.view;
  $("#method").value = state.method;
  const stats = report.results[state.width].test[state.method];
  $("#mae").innerHTML = stats.mae.toFixed(2) + "<small> m</small>";
  $("#steep").innerHTML = stats.steepMae.toFixed(2) + "<small> m</small>";
  $(".stat-note").textContent =
    fmt(stats.count) +
    " withheld cells · " +
    fmt(stats.steepCount) +
    " at ≥20°";
  $(".prediction-key").hidden = state.layer !== "recon";
  const err = state.layer === "error";
  $("#legend-title").textContent = err
    ? "Absolute error (m)"
    : "Depth below NAVD88 (m)";
  $(".ramp").classList.toggle("heat", err);
  $(".ramp-ticks").innerHTML = (
    err
      ? ["0", "12.5", "≥25"]
      : [
          fmt(depthRange[0]),
          fmt((depthRange[0] + depthRange[1]) / 2),
          fmt(depthRange[1]),
        ]
  )
    .map((v) => "<span>" + v + "</span>")
    .join("");
  view.setData(data);
  profile.data = data;
  profile.draw();
  readout();
  thumbnails();
}
function readout() {
  const i = state.row * cols + profileColumn;
  $("#at").textContent = fmt(state.row * spacing) + " m";
  $("#ref").textContent = fmt(data.depth[i], 1) + " m";
  $("#pred").textContent = data.mask[state.row]
    ? fmt(data.pred[i], 1) + " m"
    : "Visible cell";
}
function selectRow(row) {
  state.row = row;
  if (!state.focus)
    state.band = data.bands.reduce(
      (best, [a, b], i, all) =>
        Math.abs(row - (a + b - 1) / 2) <
        Math.abs(row - (all[best][0] + all[best][1] - 1) / 2)
          ? i
          : best,
      0,
    );
  readout();
  profile.cursor();
  view.draw();
}
function thumbnails() {
  $$(".thumb").forEach((canvas) => {
    const id = canvas.closest("button").dataset.layer,
      ctx = canvas.getContext("2d");
    const w = canvas.width,
      h = canvas.height,
      image = ctx.createImageData(w, h);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const r = Math.floor((y / h) * rows),
          c = Math.floor((x / w) * cols),
          i = r * cols + c,
          z = id === "recon" ? data.pred[i] : data.depth[i];
        const slope = (z - data.depth[Math.max(0, r - 1) * cols + c]) / spacing;
        let v = Math.max(
          0.15,
          Math.min(
            1,
            (1 - (z - depthRange[0]) / (depthRange[1] - depthRange[0])) * 0.65 +
              0.27 -
              slope * 0.33,
          ),
        );
        if (id === "mask" && data.mask[r]) v = 0.07;
        let rgb = [v * 166 + 14, v * 185 + 22, v * 197 + 29];
        if (id === "error")
          rgb = data.mask[r]
            ? [167 + Math.min(72, data.error[i] * 6), 144, 92]
            : rgb.map((v) => v * 0.6);
        image.data.set([...rgb, 255], 4 * (y * w + x));
      }
    ctx.putImageData(image, 0, 0);
  });
}
for (const key of ["layer", "view", "width", "focus"])
  $$("[data-" + key + "]").forEach((el) =>
    el.addEventListener("click", () => {
      const v = el.dataset[key];
      if (key === "focus") {
        if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
          $(".chart").animate([{ opacity: 0.55 }, { opacity: 1 }], {
            duration: 190,
          });
        state.focus = v === "gap";
        if (state.focus)
          state.row = Math.floor(
            data.bands[state.band].reduce((a, b) => a + b) / 2,
          );
      } else state[key] = key === "width" ? Number(v) : v;
      refresh();
    }),
  );
$("#method").addEventListener("change", (e) => {
  state.method = e.target.value;
  refresh();
});
$("#ve").addEventListener("change", (e) => {
  state.ve = Number(e.target.value);
  refresh();
});
$("#zoom-in").onclick = () => view.magnify(1);
$("#zoom-out").onclick = () => view.magnify(-1);
$("#reset").onclick = () => view.reset();
$$("[data-notes]").forEach(
  (el) => (el.onclick = () => $("#notes").showModal()),
);
$("#close").onclick = () => $("#notes").close();
$("#notes").addEventListener("click", (e) => {
  if (e.target === $("#notes")) {
    const b = e.target.getBoundingClientRect();
    if (
      e.clientX < b.left ||
      e.clientX > b.right ||
      e.clientY < b.top ||
      e.clientY > b.bottom
    )
      e.target.close();
  }
});
$("#explorer-nav").onclick = () => $(".viewport").focus();
refresh();
