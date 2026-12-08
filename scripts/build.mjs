import { buildShowcase } from "./build-showcase.mjs";
import { build } from "esbuild";
import { mkdir, readFile, writeFile } from "node:fs/promises";
const packed = await build({
  entryPoints: ["src/app.js"],
  bundle: true,
  format: "iife",
  target: "es2020",
  minify: true,
  write: false,
  legalComments: "inline",
});
const read = (path) => readFile(path, "utf8");
let css = await read("src/styles.css");
for (const [label, path] of Object.entries({
  GEIST:
    "node_modules/@fontsource-variable/geist/files/geist-latin-wght-normal.woff2",
  PLEX: "node_modules/@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff2",
})) {
  css = css.replace(
    label + "_URL",
    "data:font/woff2;base64," + (await readFile(path)).toString("base64"),
  );
}
let html = (await read("index.html"))
  .replace("/*APP_STYLE*/", () => css)
  .replace("/*APP_SCRIPT*/", () =>
    packed.outputFiles[0].text.replace(/<\/script/gi, "<\\/script"),
  );
const licenses = (
  await Promise.all(
    ["three", "@fontsource-variable/geist", "@fontsource/ibm-plex-mono"].map(
      async (name) =>
        name + "\n" + (await read("node_modules/" + name + "/LICENSE")),
    ),
  )
).join("\n");
html = html.replace(
  "</html>",
  () =>
    '<script type="application/json" id="third-party-licenses">' +
    JSON.stringify(licenses).replaceAll("<", "\\u003c") +
    "</script></html>",
);
await mkdir("dist", { recursive: true });
await writeFile("dist/index.html", html);

await buildShowcase();
