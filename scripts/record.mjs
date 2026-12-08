import { durationSeconds } from "./showcase-config.js";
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
  fps = 30;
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
    `<style>*{margin:0}</style><canvas id="film" width="${width * 1.2}" height="${height * 1.2}"></canvas>`,
  );
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  await page.evaluate(() => {
    window.filmScene = window.showcase.create(document.querySelector("#film"));
  });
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
      "17",
      "-preset",
      "fast",
      "-vf",
      `scale=${width}:${height}:flags=lanczos:in_range=full:out_range=tv:out_color_matrix=bt709`,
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
    const frames = fps * durationSeconds;
    for (let i = 0; i < frames; i++) {
      const image = await page.evaluate(
        (t) => {
          window.filmScene.render(t);
          return document
            .querySelector("#film")
            .toDataURL("image/jpeg", 0.98)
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
      "fps=15,scale=704:396:flags=lanczos",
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
      "17.8",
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
  const animatedProfiles = [
    ["walkthrough.avif", 960],
    ["walkthrough-mobile.avif", 576],
  ];
  for (const [filename, pixelWidth] of animatedProfiles) {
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
        `fps=24,scale=${pixelWidth}:-2:flags=lanczos`,
        "-an",
        "-c:v",
        "libaom-av1",
        "-cpu-used",
        "6",
        "-row-mt",
        "1",
        "-threads",
        "4",
        "-crf",
        "28",
        "-b:v",
        "0",
        "-g",
        "48",
        "-pix_fmt",
        "yuv420p",
        "-loop",
        "0",
        "-f",
        "avif",
        join(scratch, filename),
      ],
      { stdio: "inherit" },
    );
  }
  const poster = join(scratch, "walkthrough-poster.webp");
  execFileSync(
    ffmpeg,
    [
      "-hide_banner",
      "-loglevel",
      "error",
      "-y",
      "-i",
      still,
      "-vf",
      "scale=960:-2:flags=lanczos",
      "-frames:v",
      "1",
      "-c:v",
      "libwebp",
      "-quality",
      "80",
      "-compression_level",
      "6",
      poster,
    ],
    { stdio: "inherit" },
  );
  for (const [filename] of animatedProfiles) {
    await rename(join(scratch, filename), join("outputs", filename));
  }
  await rename(poster, "outputs/walkthrough-poster.webp");
  await rename(video, "outputs/walkthrough.mp4");
  await rename(preview, "outputs/walkthrough.webp");
  await rename(still, "outputs/showcase-still.png");
} finally {
  await browser?.close();
  await rm(scratch, { recursive: true, force: true });
}

await buildShowcase();
