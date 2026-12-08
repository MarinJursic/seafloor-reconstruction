import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
const dataset = (name) =>
  JSON.parse(
    readFileSync(new URL("../public/data/" + name + ".json", import.meta.url)),
  );
const report = dataset("results"),
  grid = dataset("terrain");
test("all widths and methods report the published holdout scores", async ({
  page,
}) => {
  await page.goto("/");
  for (const w of Object.keys(grid.gaps)) {
    await page.getByLabel("Withheld strip width").selectOption(w);
    await page.getByRole("button", { name: "Prediction settings" }).click();
    for (const method of ["linear", "learned"]) {
      await page.getByLabel("Reconstruction method").selectOption(method);
      const scores = report.results[w].test[method];
      await expect(page.locator("#mae")).toHaveText(
        scores.mae.toFixed(2) + " m",
      );
      await expect(page.locator("#steep")).toHaveText(
        scores.steepMae.toFixed(2) + " m",
      );
      await expect(page.locator(".stat-note")).toContainText(
        scores.count.toLocaleString("en-US"),
      );
    }
    await page.keyboard.press("Escape");
  }
});
test("3D orbit, keyboard orbit, reset, vertical scale, layers, and flat view", async ({
  page,
}) => {
  const faults = [];
  page.on("pageerror", (e) => faults.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") faults.push(m.text());
  });
  await page.goto("/");
  await expect(page.locator(".web")).toBeVisible();
  const pin = page.locator(".pin-b"),
    stage = page.locator(".viewport");
  const original = await pin.getAttribute("style");
  await stage.focus();
  await page.keyboard.press("ArrowRight");
  await expect(pin).not.toHaveAttribute("style", original);
  await page.getByRole("button", { name: "Reset camera" }).click();
  await expect(pin).toHaveAttribute("style", original);
  const b = await stage.boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2 + 50, b.y + b.height / 2 + 15, {
    steps: 4,
  });
  await page.mouse.up();
  await expect(pin).not.toHaveAttribute("style", original);
  await page.getByRole("button", { name: "Reset camera" }).click();
  await page.getByRole("button", { name: "Zoom in" }).click();
  await expect(pin).not.toHaveAttribute("style", original);
  await page.getByRole("button", { name: "Reset camera" }).click();
  await page.getByRole("button", { name: "Prediction settings" }).click();
  await page.getByLabel("Vertical exaggeration").selectOption("3");
  await expect(pin).not.toHaveAttribute("style", original);
  await page.locator('[data-layer="mask"]').click();
  await expect(page.locator(".cursor")).toBeHidden();
  await expect(page.locator("#ref")).toHaveText("Withheld");
  await expect(page.getByRole("slider")).toHaveAttribute(
    "aria-valuetext",
    /withheld/,
  );
  await expect(page.locator("#pred")).toBeHidden();
  await page.locator('[data-layer="recon"]').click();
  await expect(page.locator("#layer-caption")).toContainText(
    "Predicted strips",
  );
  await page.locator('[data-layer="error"]').click();
  await expect(page.locator("#legend-title")).toHaveText("Absolute error (m)");
  await page.locator('[data-view="flat"]').click();
  await expect(page.locator(".flat")).toBeVisible();
  await expect(page.locator(".web")).toBeHidden();
  expect(faults).toEqual([]);
});
test("profile depth pairs, gap focus, keyboard movement, and notes", async ({
  page,
}) => {
  await page.goto("/");
  const row = 112,
    c = 155,
    gap = grid.gaps[160],
    p =
      (gap.bands[0][1] - gap.bands[0][0] + row - gap.bands[1][0]) * grid.cols +
      c;
  const depth = (cm) =>
    (cm / 100).toLocaleString("en-US", {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    }) + " m";
  await expect(page.locator("#ref")).toHaveText(
    depth(grid.reference[row * grid.cols + c]),
  );
  await expect(page.locator("#pred")).toHaveText(depth(gap.learned[p]));
  await page.getByRole("button", { name: "Inspect gap" }).click();
  const slider = page.getByRole("slider");
  await slider.focus();
  await page.keyboard.press("ArrowRight");
  await expect(slider).toHaveAttribute("aria-valuenow", "113");
  await expect(page.locator("#pred")).toHaveText(
    depth(gap.learned[p + grid.cols]),
  );
  await page.keyboard.press("Home");
  await expect(page.locator("#pred")).toHaveText("Visible cell");
  const trigger = page.getByRole("button", {
    name: "Field notes",
    exact: true,
  });
  await trigger.click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.locator("tbody tr")).toHaveCount(3);
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
});
test("mobile, tablet and intermediate layouts fit and retain all controls", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  for (const [width, height] of [
    [320, 740],
    [390, 844],
    [768, 1024],
    [820, 1180],
    [1024, 768],
  ]) {
    await page.setViewportSize({ width, height });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
    if (width <= 600) {
      for (const layer of await page.locator(".layer-switch button").all()) {
        const bounds = await layer.boundingBox();
        expect(bounds.width).toBeGreaterThanOrEqual(44);
        expect(bounds.height).toBeGreaterThanOrEqual(44);
      }
    }
    await page.locator('[data-layer="mask"]').click();
    await expect(page.locator('[data-layer="mask"]')).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await page.locator('[data-view="flat"]').click();
    await expect(page.locator(".flat")).toBeVisible();
    await page.locator('[data-view="3d"]').click();
  }
});
test("offline file opens and remains usable without WebGL", async ({
  browser,
}) => {
  const ctx = await browser.newContext({ offline: true });
  await ctx.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      if (type.startsWith("webgl")) return null;
      return original.call(this, type, ...args);
    };
  });
  const page = await ctx.newPage();
  await page.goto(pathToFileURL(resolve("dist/index.html")).href);
  await expect(page.locator(".flat")).toBeVisible();
  await expect(page.locator('[data-view="3d"]')).toBeDisabled();
  await page.locator('[data-layer="mask"]').click();
  const alpha = await page.locator("canvas.flat").evaluate((el) => {
    const ctx = el.getContext("2d"),
      cx = el.width / 2,
      s = Math.min(el.width * 0.9, el.height * 0.9);
    const y = (row) => (el.height - s) / 2 + (s * (row + 0.5)) / 240;
    return [44, 70].map(
      (row) =>
        ctx.getImageData(Math.round(cx - 17), Math.round(y(row)), 1, 1).data[3],
    );
  });
  expect(alpha).toEqual([0, 255]);
  await ctx.close();
});
test("desktop, phone, and field notes pass automated WCAG A/AA checks", async ({
  page,
}) => {
  const { default: AxeBuilder } = await import("@axe-core/playwright");
  await page.goto("/");
  for (const [w, notes] of [
    [1440, false],
    [390, false],
    [390, true],
  ]) {
    await page.setViewportSize({ width: w, height: 900 });
    if (notes)
      await page
        .getByRole("button", { name: "Field notes", exact: true })
        .click();
    const result = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(result.violations.map((v) => v.id)).toEqual([]);
  }
});
test("context loss switches a live terrain view to the flat map", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator(".web")).toBeVisible();
  await page
    .locator(".web")
    .evaluate((canvas) =>
      canvas
        .getContext("webgl2")
        .getExtension("WEBGL_lose_context")
        .loseContext(),
    );
  await expect(page.locator(".flat")).toBeVisible();
  await expect(page.locator('[data-view="3d"]')).toBeDisabled();
  await page.locator('[data-layer="error"]').click();
  await expect(page.locator("#legend-title")).toHaveText("Absolute error (m)");
});

test("external controls match the frozen survey scores and accessible profile", async ({
  page,
}) => {
  const { default: AxeBuilder } = await import("@axe-core/playwright");
  const study = dataset("transfer");
  await page.goto("/");
  const trigger = page.getByRole("button", { name: "Study results" });
  await trigger.click();
  const panel = page.getByRole("dialog", { name: "Transfer study" });
  for (const site of ["hueneme", "halfmoon"]) {
    await panel.getByLabel("Survey", { exact: true }).selectOption(site);
    for (const axis of ["EW", "NS"]) {
      await panel.getByLabel("Strip direction").selectOption(axis);
      for (const width of ["80", "160", "320"]) {
        await panel.getByLabel("Gap width").selectOption(width);
        const key = [site, axis, width].join("-");
        const scenario = study.scenarios[key];
        await expect(panel.locator("#study-mae")).toHaveText(
          scenario.metrics.ensemble.mae.toFixed(2) + " m",
        );
        await expect(panel.locator("#study-coverage")).toHaveText(
          (100 * scenario.intervals["0.9"].coverage).toFixed(1) + "%",
        );
        await expect(panel.locator("tbody tr")).toHaveCount(8);
        const slider = panel.getByRole("slider");
        await slider.focus();
        await page.keyboard.press("Home");
        const index = study.examples[key].bands[0][0];
        await expect(panel.locator("output")).toContainText(
          "reference " + study.examples[key].reference[index].toFixed(2) + " m",
        );
      }
    }
  }
  await page.setViewportSize({ width: 320, height: 760 });
  expect(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
  const audit = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(audit.violations.map((v) => v.id)).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
});

test("full-bleed showcase frames desktop and portrait, pauses and handles browser full screen", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/showcase");
  const canvas = page.locator("#film");
  for (const [w, h] of [
    [1280, 720],
    [390, 844],
  ]) {
    await page.setViewportSize({ width: w, height: h });
    await expect
      .poll(() => canvas.evaluate((c) => [c.width, c.height]))
      .toEqual([w, h]);
    expect(await canvas.boundingBox()).toEqual({
      x: 0,
      y: 0,
      width: w,
      height: h,
    });
    expect(await page.locator("body").innerText()).toBe("");
  }
  const capture = () => canvas.evaluate((c) => c.toDataURL());
  await expect(
    page.getByRole("slider", { name: "Animation position" }),
  ).toHaveValue("1000");
  await page.keyboard.press("c");
  await expect
    .poll(() => page.locator("#position").inputValue().then(Number))
    .toBeGreaterThanOrEqual(410);
  await expect(
    page.getByRole("button", { name: "Pause animation" }),
  ).toBeAttached();
  await page.keyboard.press("End");
  const paused = await capture();
  await page.keyboard.press("Space");
  await expect(
    page.getByRole("button", { name: "Pause animation" }),
  ).toBeAttached();
  await expect.poll(async () => (await capture()) !== paused).toBe(true);
  await page.keyboard.press("Space");
  await expect(
    page.getByRole("button", { name: "Play animation" }),
  ).toBeAttached();
  await page.keyboard.press("f");
  await expect
    .poll(() =>
      page.evaluate(() =>
        Boolean(
          document.fullscreenElement ||
          document.querySelector("#status").textContent,
        ),
      ),
    )
    .toBe(true);
  if (await page.evaluate(() => Boolean(document.fullscreenElement))) {
    await expect(
      page.getByRole("button", { name: "Exit full screen" }),
    ).toBeAttached();
    await page.keyboard.press("f");
    await expect
      .poll(() => page.evaluate(() => Boolean(document.fullscreenElement)))
      .toBe(false);
  } else {
    await expect(page.getByRole("status")).toContainText(
      "scene fills this window",
    );
    expect(await canvas.boundingBox()).toEqual({
      x: 0,
      y: 0,
      width: 390,
      height: 844,
    });
  }
});
test("showcase plays the embedded film offline without WebGL", async ({
  browser,
}) => {
  const ctx = await browser.newContext({
    offline: true,
    reducedMotion: "reduce",
  });
  try {
    await ctx.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...args) {
        return type.startsWith("webgl") ? null : get.call(this, type, ...args);
      };
    });
    const page = await ctx.newPage();
    await page.goto(pathToFileURL(resolve("dist/monterey-showcase.html")).href);
    const video = page.locator("video");
    await expect(video).toBeVisible();
    await expect
      .poll(() =>
        video.evaluate((v) => [
          v.duration,
          v.paused,
          v.videoWidth,
          v.videoHeight,
        ]),
      )
      .toEqual([18, true, 1920, 1080]);
    await expect
      .poll(() => video.evaluate((v) => v.currentTime))
      .toBeGreaterThan(17.9);
    await page.keyboard.press("c");
    await expect
      .poll(() => video.evaluate((v) => v.currentTime))
      .toBeLessThan(12);
    await page.keyboard.press("End");
    await page.keyboard.press("Space");
    await expect.poll(() => video.evaluate((v) => v.paused)).toBe(false);
  } finally {
    await ctx.close();
  }
});
