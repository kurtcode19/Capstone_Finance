import express from "express";
import cookieParser from "cookie-parser";
import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";
import { getDb, initDb, checkDbHealth } from "./server/db.ts";
import {
  hashPassword,
  verifyPassword,
  setAuthCookie,
  clearAuthCookie,
  requireAuth,
  verifyAuthToken,
  AUTH_COOKIE_NAME,
  type AuthenticatedRequest,
} from "./server/auth.ts";
import { EMAIL_REGEX, isValidDateStr, VALID_CYCLES } from "./server/validators.ts";
import { walletRouter } from "./server/routes/wallet.ts";
import { groupsRouter } from "./server/routes/groups.ts";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function fetchUserProfile(userId: number) {
  const db = getDb();
  const res = await db.execute({
    sql: "SELECT id, email, name, allowance_amount, allowance_cycle, next_allowance_date FROM users WHERE id = ?",
    args: [userId],
  });
  if (res.rows.length === 0) return null;
  const r = res.rows[0];
  return {
    id: Number(r.id),
    email: String(r.email),
    name: String(r.name || "").trim() || String(r.email).split("@")[0],
    allowance_amount: Number(r.allowance_amount || 0),
    allowance_cycle: String(r.allowance_cycle || "weekly") as
      | "weekly"
      | "biweekly"
      | "monthly",
    next_allowance_date:
      r.next_allowance_date === null ? null : String(r.next_allowance_date),
  };
}

async function startServer() {
  await initDb();

  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.set("trust proxy", 1);
  app.use(express.json({ limit: "1mb" }));
  app.use(cookieParser());

  // Health check
  app.get("/api/health", async (_req, res) => {
    const dbOk = await checkDbHealth();
    if (!dbOk) {
      return res.status(503).json({
        status: "error",
        database: "disconnected",
        timestamp: new Date().toISOString(),
      });
    }
    res.json({
      status: "ok",
      database: "connected",
      timestamp: new Date().toISOString(),
    });
  });

  // --- Auth & Profile Routes ---
  app.get("/api/auth/me", async (req, res) => {
    const token = req.cookies?.[AUTH_COOKIE_NAME];
    if (!token || typeof token !== "string") {
      return res.json({ user: null });
    }
    const authUser = verifyAuthToken(token);
    if (!authUser) {
      clearAuthCookie(res);
      return res.json({ user: null });
    }
    try {
      const profile = await fetchUserProfile(authUser.id);
      if (!profile) {
        clearAuthCookie(res);
        return res.json({ user: null });
      }
      res.json({ user: profile });
    } catch {
      res.status(500).json({ error: "Failed to load user session." });
    }
  });

  app.post("/api/auth/register", async (req, res) => {
    const rawEmail =
      typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    const rawName =
      typeof req.body?.name === "string" && req.body.name.trim()
        ? req.body.name.trim().slice(0, 80)
        : rawEmail.split("@")[0];

    if (!EMAIL_REGEX.test(rawEmail)) {
      return res.status(400).json({ error: "Please enter a valid email address." });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: "Password must be at least 6 characters." });
    }

    try {
      const db = getDb();
      const existing = await db.execute({
        sql: "SELECT id FROM users WHERE email = ?",
        args: [rawEmail],
      });
      if (existing.rows.length > 0) {
        return res.status(409).json({ error: "An account with this email already exists." });
      }

      const passwordHash = hashPassword(password);
      const inserted = await db.execute({
        sql: "INSERT INTO users (email, name, password_hash) VALUES (?, ?, ?) RETURNING id, email",
        args: [rawEmail, rawName, passwordHash],
      });

      const userId = Number(inserted.rows[0].id);
      setAuthCookie(res, { id: userId, email: rawEmail });
      const profile = await fetchUserProfile(userId);
      res.status(201).json({ user: profile });
    } catch (err: any) {
      console.error("Register error:", err);
      res.status(500).json({ error: "Failed to create account." });
    }
  });

  app.post("/api/auth/login", async (req, res) => {
    const rawEmail =
      typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const password = typeof req.body?.password === "string" ? req.body.password : "";

    if (!rawEmail || !password) {
      return res.status(400).json({ error: "Email and password are required." });
    }

    try {
      const db = getDb();
      const result = await db.execute({
        sql: "SELECT id, email, password_hash FROM users WHERE email = ?",
        args: [rawEmail],
      });

      if (result.rows.length === 0) {
        return res.status(401).json({ error: "Invalid email or password." });
      }

      const row = result.rows[0];
      const valid = verifyPassword(password, String(row.password_hash));
      if (!valid) {
        return res.status(401).json({ error: "Invalid email or password." });
      }

      const userId = Number(row.id);
      setAuthCookie(res, { id: userId, email: String(row.email) });
      const profile = await fetchUserProfile(userId);
      res.json({ user: profile });
    } catch (err: any) {
      console.error("Login error:", err);
      res.status(500).json({ error: "Failed to sign in." });
    }
  });

  app.post("/api/auth/logout", (_req, res) => {
    clearAuthCookie(res);
    res.json({ success: true });
  });

  app.patch("/api/auth/profile", requireAuth, async (req: AuthenticatedRequest, res) => {
    const userId = req.user!.id;
    try {
      const cur = await fetchUserProfile(userId);
      if (!cur) return res.status(404).json({ error: "User not found." });

      const name =
        typeof req.body?.name === "string" && req.body.name.trim()
          ? req.body.name.trim().slice(0, 80)
          : cur.name;
      const allowanceAmount =
        req.body?.allowance_amount !== undefined
          ? Number(req.body.allowance_amount)
          : cur.allowance_amount;
      const allowanceCycle =
        typeof req.body?.allowance_cycle === "string" &&
        VALID_CYCLES.has(req.body.allowance_cycle)
          ? req.body.allowance_cycle
          : cur.allowance_cycle;
      const nextAllowanceDate =
        req.body?.next_allowance_date === null || req.body?.next_allowance_date === ""
          ? null
          : typeof req.body?.next_allowance_date === "string"
            ? req.body.next_allowance_date.trim()
            : cur.next_allowance_date;

      if (!Number.isFinite(allowanceAmount) || allowanceAmount < 0) {
        return res.status(400).json({ error: "Allowance amount must be zero or positive." });
      }
      if (nextAllowanceDate && !isValidDateStr(nextAllowanceDate)) {
        return res.status(400).json({ error: "Next allowance date must be YYYY-MM-DD." });
      }

      const db = getDb();
      await db.execute({
        sql: `
          UPDATE users
          SET name = ?, allowance_amount = ?, allowance_cycle = ?, next_allowance_date = ?
          WHERE id = ?
        `,
        args: [name, allowanceAmount, allowanceCycle, nextAllowanceDate, userId],
      });

      const updated = await fetchUserProfile(userId);
      res.json({ user: updated });
    } catch (err: any) {
      console.error("Update profile error:", err);
      res.status(500).json({ error: "Failed to update profile." });
    }
  });

  // --- Feature Routers ---
  app.use("/api/wallet", walletRouter);
  app.use("/api/groups", groupsRouter);

  // Dynamically load Vite only in development to keep Render production memory low
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, "dist");
    app.use(express.static(distPath, { maxAge: "1d" }));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Fatal startup error:", err);
  process.exit(1);
});
