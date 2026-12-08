import { chromium } from "@playwright/test";
import { once } from "node:events";
import { spawn, execFileSync } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const ffmpeg = process.env.FFMPEG || "ffmpeg";
execFileSync(ffmpeg, ["-version"], { stdio: "ignore" });
const video = "outputs/walkthrough.mp4";
const fps = 24;
await mkdir("outputs", { recursive: true });
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL,
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 800 },
    reducedMotion: "reduce",
  });
  await page.goto(pathToFileURL(resolve("dist/index.html")).href);
  await page.evaluate(() => document.fonts.ready);
  if (await page.locator('[data-view="3d"]').isDisabled())
    throw Error("The walkthrough requires WebGL.");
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
      "20",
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
  async function frame(count = 1) {
    const png = await page.screenshot();
    for (let i = 0; i < count; i++)
      if (!encoder.stdin.write(png)) await once(encoder.stdin, "drain");
  }
  async function layer(name) {
    await page.locator('[data-layer="' + name + '"]').click();
    await page.mouse.move(1, 1);
  }
  try {
    await layer("survey");
    await page.getByLabel("Withheld strip width").selectOption("320");
    await frame(35);
    const stage = await page.locator(".viewport").boundingBox();
    const x = stage.x + stage.width * 0.6,
      y = stage.y + stage.height * 0.58;
    await page.mouse.move(x, y);
    await page.mouse.down();
    for (let i = 1; i <= 38; i++) {
      const progress = (1 - Math.cos((Math.PI * i) / 38)) / 2;
      await page.mouse.move(x + 58 * progress, y + 14 * progress);
      await frame();
    }
    await page.mouse.up();
    await frame(17);
    await layer("mask");
    await frame(48);
    await layer("recon");
    await frame(48);
    await page.getByRole("button", { name: "Inspect gap" }).click();
    await frame(24);
    const profile = page.getByRole("slider");
    await profile.focus();
    for (let i = 0; i < 3; i++) {
      await page.keyboard.press("ArrowRight");
      await frame(7);
    }
    await layer("error");
    await frame(70);
  } finally {
    encoder.stdin.end();
  }
  const [code] = await done;
  if (code) throw Error("Video encoding failed with status " + code);
} finally {
  await browser.close();
}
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
    "fps=8,scale=768:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=112:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4",
    "-loop",
    "0",
    "outputs/walkthrough.gif",
  ],
  { stdio: "inherit" },
);
