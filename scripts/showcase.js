import { surface } from "../src/data.js";
import { TerrainView } from "../src/terrain.js";

// Render the same Monterey patch, 320 m mask and ridge predictions as the explorer.
const data = surface(320, "learned");
const state = { layer: "survey", view: "3d", ve: 2, row: 112 };
const view = new TerrainView(document.querySelector("main"), state, () => {});
const film = document.querySelector("#film");
const ctx = film.getContext("2d", { alpha: false });
const stills = new Map();
const background = "#f6f7f5";

function renderLayer(layer) {
  if (stills.has(layer)) return stills.get(layer);
  if (!view.renderer || state.view !== "3d")
    throw Error("Showcase requires WebGL.");
  if (state.layer === layer && view.data) {
    view.draw();
  } else {
    state.layer = layer;
    view.setData(data);
  }
  const still = new OffscreenCanvas(film.width, film.height);
  const paint = still.getContext("2d", { alpha: false });
  paint.fillStyle = background;
  paint.fillRect(0, 0, still.width, still.height);
  paint.drawImage(view.web, 0, 0);
  stills.set(layer, still);
  return still;
}

export function frame({ az, pitch, layer, next, progress, transition }) {
  if (view.az !== az || view.pitch !== pitch) {
    stills.clear();
    view.az = az;
    view.pitch = pitch;
  }
  ctx.drawImage(renderLayer(layer), 0, 0);
  if (next && progress > 0) {
    ctx.save();
    if (transition === "wipe") {
      ctx.beginPath();
      ctx.rect(0, 0, film.width * progress, film.height);
      ctx.clip();
    } else {
      ctx.globalAlpha = progress;
    }
    ctx.drawImage(renderLayer(next), 0, 0);
    ctx.restore();
  }
  return film.toDataURL("image/png").split(",")[1];
}
