import { buildShowcase } from "./build-showcase.mjs";
import { chromium } from "@playwright/test";
import { build } from "esbuild";
import { once } from "node:events";
import { spawn, execFileSync } from "node:child_process";
import { mkdir, mkdtemp, rename, rm } from "node:fs/promises";
import { join } from "node:path";

const ffmpeg = process.env.FFMPEG || "ffmpeg";
execFileSync(ffmpeg, ["-version"], { stdio: "ignore" });
const width = 1920,
  height = 1080,
  fps = 24,
  seconds = 12;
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
const preview = join(scratch, "walkthrough.webp");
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
  await page.setContent(
    `<style>*{margin:0}</style><canvas id="film" width="${width}" height="${height}"></canvas>`,
  );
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
      "-vf",
      "scale=in_range=full:out_range=tv:out_color_matrix=bt709",
      "-colorspace",
      "bt709",
      "-color_trc",
      "bt709",
      "-color_primaries",
      "bt709",
      "-color_range",
      "tv",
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
    const frames = fps * seconds;
    for (let i = 0; i < frames; i++) {
      const image = await page.evaluate(
        (t) => {
          window.showcase.render(t);
          return document
            .querySelector("#film")
            .toDataURL("image/jpeg", 0.97)
            .split(",")[1];
        },
        i / (frames - 1),
      );
      if (!encoder.stdin.write(Buffer.from(image, "base64")))
        await once(encoder.stdin, "drain");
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
      "fps=12,scale=704:396:flags=lanczos",
      "-c:v",
      "libwebp_anim",
      "-quality",
      "62",
      "-compression_level",
      "4",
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
      "8.2",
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
  await rename(preview, "outputs/walkthrough.webp");
  await rename(still, "outputs/showcase-still.png");
} finally {
  await browser?.close();
  await rm(scratch, { recursive: true, force: true });
}

await buildShowcase();
