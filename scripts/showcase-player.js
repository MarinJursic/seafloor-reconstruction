const main = document.querySelector("main"),
  canvas = document.querySelector("#film"),
  video = document.querySelector("video");
const play = document.querySelector("#play"),
  full = document.querySelector("#full");
const preference = matchMedia("(prefers-reduced-motion: reduce)");
const duration = 12000;
let playing = !preference.matches,
  elapsed = playing ? 0 : 8200,
  previous = 0,
  frameId = 0,
  scene,
  fallback = false,
  hideTimer;
function reflect() {
  play.setAttribute(
    "aria-label",
    playing ? "Pause animation" : "Play animation",
  );
  document.querySelector("#pauseIcon").toggleAttribute("hidden", !playing);
  document.querySelector("#playIcon").toggleAttribute("hidden", playing);
}
function showControls() {
  main.toggleAttribute("data-controls", true);
  clearTimeout(hideTimer);
  hideTimer = setTimeout(() => main.removeAttribute("data-controls"), 1900);
}
function paint() {
  scene?.render(elapsed / duration);
}
function tick(now) {
  if (!playing || fallback || document.hidden) return;
  if (previous === 0) previous = now;
  if (now - previous >= 1000 / 30) {
    elapsed = (elapsed + now - previous) % duration;
    previous = now;
    paint();
  }
  frameId = requestAnimationFrame(tick);
}
function syncPlayback() {
  cancelAnimationFrame(frameId);
  previous = 0;
  reflect();
  if (fallback) {
    if (playing && !document.hidden)
      video.play().catch(() => {
        playing = false;
        reflect();
      });
    else video.pause();
  } else if (scene && playing && !document.hidden) {
    frameId = requestAnimationFrame(tick);
  }
}
function useVideo() {
  if (fallback) return;
  fallback = true;
  cancelAnimationFrame(frameId);
  canvas.hidden = true;
  video.hidden = false;
  video.addEventListener(
    "loadedmetadata",
    () => {
      video.currentTime = elapsed / 1000;
      syncPlayback();
    },
    { once: true },
  );
  video.src = video.dataset.source;
  video.load();
}
function size() {
  if (!scene || fallback) return;
  const w = main.clientWidth,
    h = main.clientHeight;
  const scale = Math.min(devicePixelRatio, 1.5, 1920 / Math.max(w, h));
  scene.resize(
    Math.max(1, Math.round(w * scale)),
    Math.max(1, Math.round(h * scale)),
  );
  paint();
}
function toggle() {
  playing = !playing;
  syncPlayback();
  showControls();
}
async function toggleFull() {
  const status = document.querySelector("#status");
  status.textContent = "";
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await main.requestFullscreen();
  } catch {
    status.textContent =
      "Browser full screen is unavailable. The scene fills this window.";
    showControls();
  }
}
play.onclick = toggle;
full.onclick = toggleFull;
full.hidden = !document.fullscreenEnabled;
document.addEventListener("fullscreenchange", () =>
  full.setAttribute(
    "aria-label",
    document.fullscreenElement ? "Exit full screen" : "Enter full screen",
  ),
);
main.addEventListener("pointermove", showControls);
main.addEventListener("pointerdown", showControls);
main.addEventListener("pointerleave", () =>
  main.removeAttribute("data-controls"),
);
main.addEventListener("focusin", showControls);
addEventListener("keydown", (e) => {
  if (e.repeat || e.ctrlKey || e.altKey || e.metaKey) return;
  if (e.code === "Space" && !e.target.closest("button")) {
    e.preventDefault();
    toggle();
  } else if (e.key.toLowerCase() === "f" && !full.hidden) {
    e.preventDefault();
    toggleFull();
  }
});
preference.addEventListener("change", () => {
  if (preference.matches) {
    playing = false;
    syncPlayback();
  }
});
document.addEventListener("visibilitychange", syncPlayback);
addEventListener("resize", size);
reflect();
canvas.addEventListener("webglcontextlost", useVideo, { once: true });
import("./showcase.js")
  .then((module) => {
    scene = module;
    size();
    syncPlayback();
  })
  .catch(useVideo);
