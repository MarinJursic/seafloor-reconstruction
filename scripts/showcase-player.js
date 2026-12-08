import { contourReplayTime, durationSeconds } from "./showcase-config.js";
import { create } from "./showcase.js";

const viewer = document.querySelector("main");
const canvas = document.querySelector("#film");
const movie = document.querySelector("#movie");
const play = document.querySelector("#toggle");
const position = document.querySelector("#position");
const full = document.querySelector("#full");
const status = document.querySelector("#status");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
document.querySelector("#save").href = movie.dataset.src;

let scene, hideTimer;
let t = reduced.matches ? 1 : 0;
let playing = !reduced.matches;
let previous = 0,
  frame = 0;
let fallback = false;

function controls() {
  viewer.setAttribute("data-controls", "");
  clearTimeout(hideTimer);
  hideTimer = setTimeout(() => viewer.removeAttribute("data-controls"), 1600);
}
function display() {
  position.value = Math.round(t * 1000);
  position.setAttribute(
    "aria-valuetext",
    `${(t * durationSeconds).toFixed(1)} seconds of ${durationSeconds}`,
  );
  scene?.render(t);
}
function reflect() {
  play.setAttribute(
    "aria-label",
    playing ? "Pause animation" : "Play animation",
  );
  document
    .querySelector("#togglePath")
    .setAttribute("d", playing ? "M8 5v14m8-14v14" : "M7 4l13 8-13 8z");
}
function tick(now) {
  if (scene && previous)
    t = (t + (now - previous) / (durationSeconds * 1000)) % 1;
  if (fallback && movie.readyState >= 2) t = movie.currentTime / movie.duration;
  display();
  previous = now;
  frame = requestAnimationFrame(tick);
}
function syncPlayback() {
  cancelAnimationFrame(frame);
  previous = 0;
  reflect();
  if (!playing || document.hidden) {
    movie.pause();
    return;
  }
  if (fallback && movie.readyState >= 1) {
    movie.play().catch((error) => {
      if (error.name === "AbortError") return;
      playing = false;
      syncPlayback();
    });
  }
  frame = requestAnimationFrame(tick);
}
function seek(value, resume = false) {
  t = value;
  playing = resume;
  if (fallback && movie.readyState >= 1)
    movie.currentTime = Math.min(movie.duration - 1 / 60, t * movie.duration);
  display();
  syncPlayback();
}
function toggle() {
  if (!playing && t >= 0.9999) seek(0, true);
  else {
    playing = !playing;
    syncPlayback();
  }
  controls();
}
function useVideo() {
  if (fallback) return;
  fallback = true;
  scene = null;
  canvas.hidden = true;
  movie.hidden = false;
  movie.loop = true;
  movie.addEventListener("loadedmetadata", () => seek(t, playing), {
    once: true,
  });
  movie.src = movie.dataset.src;
  movie.load();
}
function size() {
  if (!scene) return;
  const w = viewer.clientWidth,
    h = viewer.clientHeight;
  const scale = Math.min(devicePixelRatio || 1, 1.65, 2240 / Math.max(w, h));
  scene.resize(
    Math.max(1, Math.round(w * scale)),
    Math.max(1, Math.round(h * scale)),
  );
  display();
}
async function toggleFull() {
  try {
    status.textContent = "";
    if (document.fullscreenElement) await document.exitFullscreen();
    else await viewer.requestFullscreen();
  } catch {
    status.textContent =
      "Browser full screen is unavailable. The scene fills this window.";
  }
  controls();
}
play.onclick = toggle;
position.oninput = () => {
  seek(Number(position.value) / 1000);
  controls();
};
full.onclick = toggleFull;
full.hidden = !document.fullscreenEnabled;
document.addEventListener("fullscreenchange", () =>
  full.setAttribute(
    "aria-label",
    document.fullscreenElement ? "Exit full screen" : "Enter full screen",
  ),
);
for (const event of ["pointermove", "pointerdown", "focusin"])
  viewer.addEventListener(event, controls);
document.addEventListener("keydown", (event) => {
  if (event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.code === "Home" || event.code === "End")
    seek(event.code === "End" ? 1 : 0);
  else if (event.key.toLowerCase() === "c") seek(contourReplayTime, true);
  else if (event.key.toLowerCase() === "f" && !full.hidden) toggleFull();
  else if (event.code === "Space" && !event.target.closest("button,a,input"))
    toggle();
  else return;
  event.preventDefault();
  controls();
});
canvas.addEventListener("webglcontextlost", useVideo, { once: true });
addEventListener("resize", size);
document.addEventListener("visibilitychange", syncPlayback);
reduced.addEventListener("change", () => {
  if (reduced.matches) seek(1);
});
try {
  scene = create(canvas);
  size();
  canvas.hidden = false;
  movie.hidden = true;
} catch {
  useVideo();
}
display();
syncPlayback();
