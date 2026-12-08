import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";
import { createApp } from "./server/app.js";
import { initDb } from "./server/db.js";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = createApp();
  const PORT = Number(process.env.PORT) || 3000;

  // Dynamically load Vite only in development to keep production memory low
  if (process.env.NODE_ENV !== "production") {
    await initDb();
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    // Support running both from project root (tsx server.ts) and compiled dist/server.js
    const distPath =
      path.basename(__dirname) === "dist"
        ? __dirname
        : path.join(__dirname, "dist");

    // Immutable long-term cache for Vite content-hashed assets
    app.use(
      "/assets",
      express.static(path.join(distPath, "assets"), {
        maxAge: "1y",
        immutable: true,
      })
    );

    // Non-hashed root static files (manifest, icons)
    app.use(
      express.static(distPath, {
        index: false,
        maxAge: "1h",
      })
    );

    // Never cache index.html so deploys take effect immediately
    app.get("*", (_req, res) => {
      res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  const server = app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });

  // Graceful shutdown for zero-downtime deploys
  const shutdown = (signal: string) => {
    console.log(`[server] Received ${signal}, closing HTTP server...`);
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

startServer().catch((err) => {
  console.error("Fatal startup error:", err);
  process.exit(1);
});
