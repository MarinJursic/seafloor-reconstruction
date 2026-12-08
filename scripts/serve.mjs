import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import "./build.mjs";
const port = Number(process.env.PORT || 4379);
createServer(async (req, res) => {
  if (!["/", "/index.html"].includes(req.url?.split("?")[0])) {
    res.writeHead(404).end();
    return;
  }
  res.writeHead(200, {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(await readFile("dist/index.html"));
}).listen(port, "127.0.0.1", () =>
  console.log(`Explorer at http://127.0.0.1:${port}/`),
);
