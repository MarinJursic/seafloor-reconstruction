import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import "./build.mjs";
const port = Number(process.env.PORT || 4379);
const routes = new Map([
  ["/", "index.html"],
  ["/index.html", "index.html"],
  ["/showcase", "monterey-showcase.html"],
  ["/monterey-showcase.html", "monterey-showcase.html"],
]);

createServer(async (req, res) => {
  const route = req.url?.split("?")[0];
  const file = routes.get(route);
  if (!file) {
    res.writeHead(404).end();
    return;
  }
  res.writeHead(200, {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(await readFile(`dist/${file}`));
}).listen(port, "127.0.0.1", () =>
  console.log(`Explorer at http://127.0.0.1:${port}/`),
);
