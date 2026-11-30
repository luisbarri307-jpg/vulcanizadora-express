import http from "node:http";
import {readFile,stat} from "node:fs/promises";
import {resolve,extname,sep} from "node:path";
import {fileURLToPath} from "node:url";
import {handler} from "./lib/workshop.mjs";
import {asistenteHandler} from "./lib/gemini-assistant.mjs";
const root=fileURLToPath(new URL(".",import.meta.url));
const port=Number(process.env.PORT||5190);
const origin=process.env.APP_ORIGIN||"http://127.0.0.1:"+port;
const dev = process.argv.includes("--dev");
const vite = dev
  ? await (
      await import("vite")
    ).createServer({ root, server: { middlewareMode: true } })
  : null;
const mime = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".png": "image/png",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".glb": "model/gltf-binary",
  ".woff2": "font/woff2",
};
http
  .createServer(async (req, res) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("X-Frame-Options", "DENY");
    const path = new URL(req.url, origin).pathname;
    if (path === "/api/asistente") {
      await asistenteHandler(req, res);
      return;
    }
    if (path.startsWith("/api/")) {
      await handler(req,res);
      return;
    }
    if (vite) {
      vite.middlewares(req, res);
      return;
    }
    try {
      const base = resolve(root, "dist");
      const file = resolve(
        base,
        "." + decodeURIComponent(path === "/" ? "/index.html" : path),
      );
      if (!file.startsWith(base + sep)) throw Error();
      if (!(await stat(file)).isFile()) throw Error();
      res.setHeader(
        "Content-Type",
        mime[extname(file)] || "application/octet-stream",
      );
      res.end(await readFile(file));
    } catch {
      res.statusCode = 404;
      res.end("No encontrado");
    }
  })
  .listen(port, "127.0.0.1", () => console.log("Taller Express: " + origin));
