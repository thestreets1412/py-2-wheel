import { fileURLToPath } from "node:url";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { defineConfig } from "vite";

const currentVersion = readFileSync(new URL("./terms-version.txt", import.meta.url), "utf8").trim();
const versions = readdirSync(new URL("./terms/", import.meta.url), { withFileTypes: true })
  .filter(entry => entry.isDirectory() && existsSync(new URL(`./terms/${entry.name}/index.html`, import.meta.url)))
  .map(entry => entry.name);
if (!versions.includes(currentVersion)) throw new Error(`Missing terms directory for ${currentVersion}`);

function serveCurrentTerms(server) {
  server.middlewares.use((req, res, next) => {
    const match = /^\/terms(?:\/(th))?\/?$/.exec(req.url?.split("?")[0] ?? "");
    if (!match || !["GET", "HEAD"].includes(req.method)) return next();
    res.writeHead(302, { Location: `/terms/${currentVersion}/${match[1] ? "th/" : ""}`, "Cache-Control": "no-store" });
    res.end();
  });
}

export default defineConfig({
  appType: "mpa",
  plugins: [{ name: "current-terms", configureServer: serveCurrentTerms, configurePreviewServer: serveCurrentTerms }],
  build: {
    rollupOptions: {
      input: [
        fileURLToPath(new URL("./index.html", import.meta.url)),
        fileURLToPath(new URL("./guides/typed-python-to-windows-wheel/index.html", import.meta.url)),
        ...versions.flatMap(version => ["index.html", "th/index.html"].map(file =>
          fileURLToPath(new URL(`./terms/${version}/${file}`, import.meta.url)))),
      ],
    },
  },
});
