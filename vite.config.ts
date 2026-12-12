import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

import fs from "node:fs";
import path from "node:path";
import { computeSongSnapshotHash } from "./src/data/snapshotHash";

function pwaPrecachePlugin() {
  return {
    name: "pwa-precache",
    apply: "build" as const,
    writeBundle(options: { dir?: string }, bundle: Record<string, unknown>) {
      const assetPaths = Object.keys(bundle)
        .filter(
          (file) =>
            file.startsWith("assets/") &&
            (file.endsWith(".js") || file.endsWith(".css"))
        )
        .map((file) => `./${file}`);

      const mainJsChunk = Object.keys(bundle).find(
        (file) => file.startsWith("assets/index-") && file.endsWith(".js")
      );
      const hashMatch = mainJsChunk
        ? mainJsChunk.match(/assets\/index-([a-zA-Z0-9_-]+)\.js/)
        : null;
      const buildHash = hashMatch ? hashMatch[1] : Date.now().toString(36);

      const swDistPath = path.resolve(options.dir || "dist", "sw.js");
      if (fs.existsSync(swDistPath)) {
        let swContent = fs.readFileSync(swDistPath, "utf-8");
        swContent = swContent.replace(
          "/* __VITE_ASSETS_INJECTION__ */",
          assetPaths.map((p) => `  ${JSON.stringify(p)},`).join("\n")
        );
        swContent = swContent.replace(
          /const CACHE_NAME = ["'][^"']+["'];\s*\/\* __CACHE_NAME_INJECTION__ \*\//,
          `const CACHE_NAME = "higedan-ojigen-${buildHash}";`
        );
        fs.writeFileSync(swDistPath, swContent, "utf-8");
      }
    },
  };
}

export default defineConfig({
  base: "./",
  server: {
    watch: {
      ignored: ["**/public/data/**", "**/public/songs.json"],
    },
  },
  plugins: [
    react(),
    tailwindcss(),
    pwaPrecachePlugin(),
    {
      name: "save-song-data-api",
      configureServer(server) {
        server.middlewares.use("/api/save-song-data", (req, res) => {
          if (req.method === "POST") {
            let body = "";
            req.on("data", (chunk) => {
              body += chunk;
            });
            req.on("end", () => {
              try {
                const { songId, lyrics, lockedLines, ouenPoints, expectedHash } = JSON.parse(body);
                if (!songId || !Array.isArray(lyrics)) {
                  res.statusCode = 400;
                  res.end(JSON.stringify({ error: "Invalid payload" }));
                  return;
                }
                const filePath = path.resolve(__dirname, `public/data/${songId}.json`);
                if (!fs.existsSync(filePath)) {
                  res.statusCode = 404;
                  res.end(JSON.stringify({ error: "File not found" }));
                  return;
                }
                const content = JSON.parse(fs.readFileSync(filePath, "utf-8"));
                if (typeof expectedHash === "string" && expectedHash.length > 0) {
                  const diskHash = computeSongSnapshotHash(
                    Array.isArray(content.lyrics) ? content.lyrics : [],
                    Array.isArray(content.lockedLines) ? content.lockedLines : [],
                    Array.isArray(content.ouenPoints) ? content.ouenPoints : [],
                  );
                  if (diskHash !== expectedHash) {
                    res.statusCode = 409;
                    res.setHeader("Content-Type", "application/json");
                    res.end(
                      JSON.stringify({
                        error: "檔案已被外部修改，為避免覆寫最新進度已取消儲存，請重新整理頁面。",
                      }),
                    );
                    return;
                  }
                }
                content.lyrics = lyrics;
                if (Array.isArray(lockedLines)) {
                  content.lockedLines = lockedLines;
                }
                if (Array.isArray(ouenPoints)) {
                  content.ouenPoints = ouenPoints;
                }
                fs.writeFileSync(filePath, JSON.stringify(content, null, 2), "utf-8");
                const nextHash = computeSongSnapshotHash(
                  content.lyrics,
                  Array.isArray(content.lockedLines) ? content.lockedLines : [],
                  Array.isArray(content.ouenPoints) ? content.ouenPoints : [],
                );
                res.statusCode = 200;
                res.setHeader("Content-Type", "application/json");
                res.end(JSON.stringify({ success: true, hash: nextHash }));
              } catch (err) {
                res.statusCode = 500;
                res.end(JSON.stringify({ error: String(err) }));
              }
            });
          } else {
            res.statusCode = 405;
            res.end();
          }
        });
        server.middlewares.use("/api/save-songs-order", (req, res) => {
          if (req.method === "POST") {
            let body = "";
            req.on("data", (chunk) => {
              body += chunk;
            });
            req.on("end", () => {
              try {
                const { order } = JSON.parse(body) as { order?: unknown };
                if (!Array.isArray(order) || !order.every((id) => typeof id === "string")) {
                  res.statusCode = 400;
                  res.end(JSON.stringify({ error: "Invalid payload" }));
                  return;
                }
                const songsPath = path.resolve(__dirname, "public/songs.json");
                const content = JSON.parse(fs.readFileSync(songsPath, "utf-8")) as {
                  songs?: Array<{ id: string }>;
                };
                const existing = Array.isArray(content.songs) ? content.songs : [];
                const byId = new Map(existing.map((s) => [s.id, s]));
                if (
                  order.length !== existing.length ||
                  new Set(order).size !== order.length ||
                  order.some((id) => !byId.has(id))
                ) {
                  res.statusCode = 400;
                  res.end(JSON.stringify({ error: "Song order does not match current songs.json" }));
                  return;
                }
                content.songs = order.map((id) => byId.get(id)!);
                fs.writeFileSync(songsPath, JSON.stringify(content, null, 2) + "\n", "utf-8");
                res.statusCode = 200;
                res.setHeader("Content-Type", "application/json");
                res.end(JSON.stringify({ success: true }));
              } catch (err) {
                res.statusCode = 500;
                res.end(JSON.stringify({ error: String(err) }));
              }
            });
          } else {
            res.statusCode = 405;
            res.end();
          }
        });
      },
    },
  ],
  test: {
    environment: "node",
    include: ["src/**/*.test.{ts,tsx}"],
    setupFiles: ["src/test/setup.ts"],
  },
});