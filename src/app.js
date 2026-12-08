import { openStudy } from "./study.js";
import { TerrainView } from "./terrain.js";
import { Profile } from "./profile.js";
import { icon, mark } from "./icons.js";
import {
  report,
  widths,
  depthRange,
  surface,
  cols,
  profileColumn,
  spacing,
  fmt,
} from "./data.js";
const $ = (s) => document.querySelector(s),
  $$ = (s) => [...document.querySelectorAll(s)];
const source =
  "https://cmgds.marine.usgs.gov/data/csmp/MontereyCanyon/metadata/BathymetryB_5m_MontereyCanyon_metadata.html";
const state = {
  layer: "recon",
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
const button = (attr, label, content) =>
  `<button type="button" ${attr} aria-label="${label}" title="${label}">${content}</button>`;
const seg = (key, v, label) =>
  `<button data-${key}="${v}" type="button">${label}</button>`;
$("#app").innerHTML = `
<header class="topbar"><a class="brand" href="#workspace">${mark}<span>Seafloor Reconstruction</span></a>
<nav aria-label="Research"><button data-notes aria-label="Field notes">Field notes</button><button id="open-study">Study results ${icon("arrow", 14)}</button></nav></header>
<main id="workspace" tabindex="-1">
<section class="map" aria-labelledby="map-title">
<div class="scene">
<div class="map-heading"><p class="coordinates">${lat.toFixed(3)}° N &nbsp; ${Math.abs(lon).toFixed(3)}° W</p><h1 id="map-title">Monterey<br>Canyon</h1>
<p class="layer-caption" id="layer-caption"></p></div>
<div class="view-switch segmentation" role="group" aria-label="Map projection">${seg("view", "3d", "3D")}${seg("view", "flat", "Flat")}</div>
<div class="viewport" tabindex="0" role="group" aria-label="Monterey Canyon terrain. In 3D, drag or use arrow keys to orbit. Plus and minus zoom. R resets."><canvas class="web" aria-hidden="true"></canvas><canvas class="flat" hidden aria-hidden="true"></canvas><span class="pin pin-a" aria-hidden="true">A</span><span class="pin pin-b" aria-hidden="true">B</span><i class="cursor" aria-hidden="true"></i></div>
<div class="map-tools"><div class="compass" aria-label="Grid north">N<svg class="north-arrow" viewBox="0 0 16 22" aria-hidden="true"><path d="M8 1 13 18 8 14 3 18Z" fill="currentColor"/></svg></div>
${button('id="zoom-in"', "Zoom in", icon("plus"))}${button('id="zoom-out"', "Zoom out", icon("minus"))}${button('id="reset"', "Reset camera", icon("reset"))}</div>
<div class="map-legend"><span id="legend-title">Depth below NAVD88 (m)</span><div class="ramp"></div><div class="ramp-ticks"></div></div>
<p class="specimen-scale"><span>4.8 × 4.8 km</span> <span id="ve-readout"></span></p>
</div>
<div class="instrument">
<div class="layer-switch" role="group" aria-label="Terrain layer">${[
  ["survey", "Survey"],
  ["mask", "Gaps"],
  ["recon", "Prediction"],
  ["error", "Error"],
]
  .map(([key, title]) => seg("layer", key, title))
  .join("")}</div>
<div class="instrument-options"><label class="width-label">Gap <select id="gap" aria-label="Withheld strip width">${widths.map((v) => `<option value="${v}">${v} m</option>`).join("")}</select></label>
<button id="settings-toggle" popovertarget="settings" aria-label="Prediction settings" title="Prediction settings">${icon("sliders", 17)}</button></div>
</div>
<aside id="settings" popover aria-labelledby="settings-title"><div class="settings-head"><h2 id="settings-title">Prediction settings</h2><button popovertarget="settings" popovertargetaction="hide" aria-label="Close settings">${icon("close", 16)}</button></div>
<label for="method">Reconstruction method</label><select id="method"><option value="learned">Ridge regression</option><option value="linear">Linear interpolation</option></select>
<div class="vertical"><label for="ve">Vertical exaggeration</label><select id="ve"><option value="1">1×</option><option value="2" selected>2×</option><option value="3">3×</option></select></div>
<dl><div><dt>Mean absolute error</dt><dd id="mae"></dd></div><div><dt>Error on slopes ≥20°</dt><dd id="steep"></dd></div></dl><p class="stat-note"></p></aside>
</section>
<section class="profile" aria-labelledby="profile-title"><div class="profile-head"><div class="profile-name"><span class="section-mark">A—B</span><h2 id="profile-title">Depth profile</h2></div>
<div class="profile-seg" role="group" aria-label="Profile extent">${seg("focus", "full", "Full transect")}${seg("focus", "gap", "Inspect gap")}</div></div>
<div class="profile-body"><div class="readouts" aria-label="Profile sample"><span>Survey grid <b id="ref"></b></span><span>Prediction <b id="pred"></b></span><small>From A <b id="at"></b></small></div>
<div class="chart" role="slider" tabindex="0" aria-label="Depth profile sample, north to south"><svg aria-hidden="true"></svg></div></div></section></main>
<footer class="statusbar"><span>20 m survey grid · ${srcLink}</span><span class="gesture"><span>Drag to orbit</span></span></footer>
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
  )}</tbody></table></div><p class="footnote">¹ Ridge MAE on steep cells. Prediction settings reports steep MAE for either method.</p>
<p>At 320 m, the worst individual ridge error was ${report.results[320].test.learned.maxError.toFixed(2)} m, compared with ${report.results[320].test.linear.maxError.toFixed(2)} m for linear interpolation. The lower average conceals larger local misses.</p><p>Nearby cells share terrain structure. Scores describe these three artificial strips in one canyon patch. They do not measure absolute sounding accuracy or establish performance at other sites.</p>
<h3>Reading the map</h3><p>A is the north end of the profile. We chose this transect after scoring to show the largest local miss at 320 m. Amber shading on the profile marks the withheld strips. Gaps hides their survey depths. Prediction overlays the reconstruction on the survey curve. The error layer colors only those strips and shows the visible banks in muted relief. Its shape follows the selected reconstruction. Its color scale saturates at 25 m. Drag or use arrow keys on the terrain to orbit. Use the profile’s arrow keys to step 20 m or Page Up and Page Down to step 200 m.</p>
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
  for (const key of ["layer", "view", "focus"])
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
  $("#gap").value = state.width;
  $("#ve-readout").textContent =
    state.view === "flat" ? "Grid north up" : state.ve + "× vertical";
  const captions = {
    survey: "Survey-derived depth grid",
    mask: "Three " + state.width + " m strips withheld",
    recon:
      "Predicted strips · " +
      (state.method === "learned"
        ? "ridge regression"
        : "linear interpolation"),
    error: "Mean absolute error · " + stats.mae.toFixed(2) + " m",
  };
  $("#layer-caption").textContent = captions[state.layer];
  $(".scene").dataset.surface = state.layer;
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
}
function readout() {
  const i = state.row * cols + profileColumn;
  $("#at").textContent = fmt(state.row * spacing) + " m";
  $("#ref").textContent =
    state.layer === "mask" && data.mask[state.row]
      ? "Withheld"
      : fmt(data.depth[i], 1) + " m";
  $("#pred").parentElement.hidden = !["recon", "error"].includes(state.layer);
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
for (const key of ["layer", "view", "focus"])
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
      } else state[key] = v;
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
$("#gap").onchange = (e) => {
  state.width = Number(e.target.value);
  refresh();
};
const settings = $("#settings");
function positionSettings() {
  if (!settings.matches(":popover-open")) return;
  const rect = $("#settings-toggle").getBoundingClientRect();
  settings.style.right = Math.max(12, innerWidth - rect.right) + "px";
  const height = settings.offsetHeight;
  const top = rect.top >= height + 14 ? rect.top - height - 8 : rect.bottom + 8;
  settings.style.top =
    Math.max(8, Math.min(innerHeight - height - 8, top)) + "px";
}
settings.addEventListener("toggle", positionSettings);
window.addEventListener("resize", positionSettings);
window.addEventListener("scroll", positionSettings, { passive: true });
refresh();
