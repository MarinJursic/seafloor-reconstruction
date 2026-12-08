import { build } from "esbuild";
import { mkdir, readFile, writeFile } from "node:fs/promises";
export async function buildShowcase() {
  const [bundle, template, movie, still, license] = await Promise.all([
    build({
      entryPoints: ["scripts/showcase-player.js"],
      bundle: true,
      format: "iife",
      target: "es2020",
      minify: true,
      write: false,
      legalComments: "inline",
    }),
    readFile("showcase.html", "utf8"),
    readFile("outputs/walkthrough.mp4"),
    readFile("outputs/showcase-still.png"),
    readFile("node_modules/three/LICENSE", "utf8"),
  ]);
  const html = template
    .replace("/*SHOWCASE_SCRIPT*/", () =>
      bundle.outputFiles[0].text.replace(/<\/script/gi, "<\\/script"),
    )
    .replace(
      "MOVIE_URL",
      () => `data:video/mp4;base64,${movie.toString("base64")}`,
    )
    .replace(
      "STILL_URL",
      () => `data:image/png;base64,${still.toString("base64")}`,
    )
    .replace(
      "</body>",
      () =>
        `<script type="application/json" id="third-party-licenses">${JSON.stringify(license)}</script></body>`,
    );
  await mkdir("dist", { recursive: true });
  await writeFile("dist/monterey-showcase.html", html);
}
