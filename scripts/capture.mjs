import { chromium } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || undefined,
  args: ["--enable-unsafe-swiftshader"],
});
const ctx = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  deviceScaleFactor: 1.5,
  reducedMotion: "reduce",
});
try {
  const page = await ctx.newPage();
  await page.goto(pathToFileURL(resolve("dist/index.html")).href);
  await page.locator(".web").waitFor();
  await page.evaluate(() => document.fonts.ready);
  if (await page.locator('[data-view="3d"]').isDisabled())
    throw Error("Screenshot capture requires WebGL.");
  await mkdir("outputs", { recursive: true });
  await page.screenshot({ path: "outputs/01-survey.png", fullPage: true });
  await page.getByLabel("Withheld strip width").selectOption("320");
  await page.locator('[data-layer="error"]').click();
  await page.getByRole("button", { name: "Inspect gap" }).click();
  await page.getByRole("slider").focus();
  for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowRight");
  await page.locator("#profile-title").click();
  await page.mouse.move(1, 1);
  await page.screenshot({ path: "outputs/02-gap-error.png", fullPage: true });
  await page.setViewportSize({ width: 1440, height: 1560 });
  await page.getByRole("button", { name: "Study results" }).click();
  await page
    .locator("#transfer-study")
    .screenshot({ path: "outputs/05-transfer-study.png" });
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await page.locator('[data-layer="mask"]').click();
  await page.evaluate(() => scrollTo(0, 0));
  await page.mouse.move(1, 1);
  await page.screenshot({ path: "outputs/03-mobile.png", fullPage: true });
} finally {
  await browser.close();
}
