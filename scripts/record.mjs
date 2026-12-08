import { chromium } from "@playwright/test";
import { build } from "esbuild";
import { once } from "node:events";
import { spawn, execFileSync } from "node:child_process";
import { mkdir, mkdtemp, rename, rm } from "node:fs/promises";
import { join } from "node:path";

const ffmpeg = process.env.FFMPEG || "ffmpeg";
execFileSync(ffmpeg, ["-version"], { stdio: "ignore" });
const width = 1280,
  height = 720,
  fps = 24;
const front = [0.59, 0.53],
  left = [0.8, 0.59],
  side = [1.01, 0.64];
// Holds and camera moves use a single layer. A wipe edits between two genuine
// renders at the same camera pose, never between intermediate predicted depths.
const shots = [
  { frames: 28, layer: "survey", pose: front, end: left },
  { frames: 20, layer: "survey", next: "mask", pose: left, transition: "wipe" },
  { frames: 23, layer: "mask", pose: left },
  { frames: 43, layer: "mask", next: "recon", pose: left, transition: "wipe" },
  { frames: 14, layer: "recon", pose: left },
  { frames: 34, layer: "recon", pose: left, end: side },
  { frames: 18, layer: "recon", next: "error", pose: side, transition: "fade" },
  { frames: 27, layer: "error", pose: side },
  {
    frames: 18,
    layer: "error",
    next: "survey",
    pose: side,
    transition: "fade",
  },
  { frames: 39, layer: "survey", pose: side, end: front },
];
const bundle = await build({
  entryPoints: ["scripts/showcase.js"],
  bundle: true,
  minify: true,
  format: "iife",
  globalName: "showcase",
  write: false,
});
await mkdir("outputs", { recursive: true });
const scratch = await mkdtemp(join("outputs", ".showcase-"));
const video = join(scratch, "walkthrough.mp4");
const preview = join(scratch, "walkthrough.gif");
const still = join(scratch, "showcase-still.png");
let browser;
try {
  browser = await chromium.launch({
    channel: process.env.CHROME_CHANNEL,
    args: ["--enable-unsafe-swiftshader"],
  });
  const page = await browser.newPage({
    viewport: { width, height },
    deviceScaleFactor: 1,
  });
  await page.setContent(`<style>body{margin:0}main{position:absolute;inset:0;visibility:hidden}</style>
    <main><canvas class="web"></canvas><canvas class="flat" hidden></canvas></main>
    <canvas id="film" width="${width}" height="${height}"></canvas>`);
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  const encoder = spawn(
    ffmpeg,
    [
      "-hide_banner",
      "-loglevel",
      "error",
      "-y",
      "-f",
      "image2pipe",
      "-framerate",
      String(fps),
      "-i",
      "pipe:0",
      "-an",
      "-c:v",
      "libx264",
      "-crf",
      "18",
      "-preset",
      "medium",
      "-pix_fmt",
      "yuv420p",
      "-movflags",
      "+faststart",
      video,
    ],
    { stdio: ["pipe", "ignore", "inherit"] },
  );
  const done = once(encoder, "close");
  try {
    for (const shot of shots) {
      let png;
      for (let n = 0; n < shot.frames; n++) {
        if (!png || shot.end || shot.next) {
          const t = (1 - Math.cos((Math.PI * n) / (shot.frames - 1))) / 2;
          const [az, pitch] = shot.pose.map((start, k) =>
            shot.end ? start + (shot.end[k] - start) * t : start,
          );
          const frame = {
            az,
            pitch,
            layer: shot.layer,
            next: shot.next,
            transition: shot.transition,
            progress: t,
          };
          png = Buffer.from(
            await page.evaluate((p) => window.showcase.frame(p), frame),
            "base64",
          );
        }
        if (!encoder.stdin.write(png)) await once(encoder.stdin, "drain");
      }
    }
  } finally {
    encoder.stdin.end();
  }
  const [code] = await done;
  if (code !== 0) throw Error(`Showcase encoder exited with status ${code}`);
  execFileSync(
    ffmpeg,
    [
      "-hide_banner",
      "-loglevel",
      "error",
      "-y",
      "-i",
      video,
      "-vf",
      "fps=12,scale=768:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=144[p];[b][p]paletteuse=dither=bayer:bayer_scale=4",
      "-loop",
      "0",
      preview,
    ],
    { stdio: "inherit" },
  );
  execFileSync(
    ffmpeg,
    [
      "-hide_banner",
      "-loglevel",
      "error",
      "-y",
      "-ss",
      "5.25",
      "-i",
      video,
      "-frames:v",
      "1",
      "-update",
      "1",
      still,
    ],
    { stdio: "inherit" },
  );
  await rename(video, "outputs/walkthrough.mp4");
  await rename(preview, "outputs/walkthrough.gif");
  await rename(still, "outputs/showcase-still.png");
} finally {
  await browser?.close();
  await rm(scratch, { recursive: true, force: true });
}
