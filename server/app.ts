import express, { type Request, type Response, type NextFunction } from "express";
import cookieParser from "cookie-parser";
import {
  checkDbHealth,
  ensureDefaultWalletsForUser,
  generateWebhookToken,
  getDb,
  initDb,
} from "./db.js";
import {
  hashPassword,
  verifyPassword,
  verifyDummyPassword,
  setAuthCookie,
  clearAuthCookie,
  requireAuth,
  verifyAuthToken,
  createRateLimiter,
  AUTH_COOKIE_NAME,
  MAX_PASSWORD_LENGTH,
  type AuthenticatedRequest,
} from "./auth.js";
import {
  EMAIL_REGEX,
  getTodayInManila,
  isValidDateStr,
  roundMoney,
  VALID_CYCLES,
} from "./validators.js";
import { parseReceiptText } from "./services/receiptParser.js";
import { resolveUserWallet, walletRouter } from "./routes/wallet.js";
import { groupsRouter } from "./routes/groups.js";

async function fetchUserProfile(userId: number) {
  const db = getDb();
  const res = await db.execute({
    sql: "SELECT id, email, name, allowance_amount, allowance_cycle, next_allowance_date, token_version FROM users WHERE id = ?",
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
    token_version: Number(r.token_version ?? 1),
  };
}

function toPublicUser(profile: NonNullable<Awaited<ReturnType<typeof fetchUserProfile>>>) {
  const { token_version: _tv, ...publicUser } = profile;
  return publicUser;
}

function securityHeaders(_req: Request, res: Response, next: NextFunction): void {
  const isProd = process.env.NODE_ENV === "production";
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=()"
  );
  res.setHeader(
    "Content-Security-Policy",
    isProd
      ? "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'"
      : "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob:; connect-src 'self' ws: wss: http: https:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'"
  );
  if (isProd) {
    res.setHeader(
      "Strict-Transport-Security",
      "max-age=31536000; includeSubDomains"
    );
  }
  next();
}

function verifySameOriginOnMutations(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  if (
    req.method === "GET" ||
    req.method === "HEAD" ||
    req.method === "OPTIONS"
  ) {
    next();
    return;
  }

  const origin = req.get("origin");
  if (!origin) {
    next();
    return;
  }

  const expectedHost = (
    req.get("x-forwarded-host") ||
    req.get("host") ||
    ""
  )
    .split(",")[0]
    .trim()
    .toLowerCase();

  try {
    const parsedOrigin = new URL(origin);
    if (expectedHost && parsedOrigin.host.toLowerCase() !== expectedHost) {
      res.status(403).json({ error: "Cross-origin request rejected." });
      return;
    }
  } catch {
    res.status(403).json({ error: "Invalid request origin." });
    return;
  }

  next();
}

export function createApp() {
  const app = express();

  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  app.use(securityHeaders);
  app.use(express.json({ limit: "256kb" }));
  app.use(cookieParser());
  app.use("/api", verifySameOriginOnMutations);

  // Instant 0-DB keep-alive / uptime endpoint
  app.get("/api/ping", (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json({ status: "ok", timestamp: new Date().toISOString() });
  });

  // Ensure DB schema is initialized lazily once per cold process (instant no-op if already migrated)
  app.use("/api", async (_req, res, next) => {
    try {
      await initDb();
      next();
    } catch (err) {
      console.error("Database init error:", err);
      res.status(503).json({ error: "Database unavailable." });
    }
  });

  // Health check (verifies DB connectivity)
  app.get("/api/health", async (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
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

  const authRateLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 30,
    message: "Too many authentication attempts. Please try again shortly.",
  });

  // --- Auth & Profile Routes ---
  app.get("/api/auth/me", async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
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
      if (!profile || profile.token_version !== authUser.tokenVersion) {
        clearAuthCookie(res);
        return res.json({ user: null });
      }
      res.json({ user: toPublicUser(profile) });
    } catch {
      res.status(500).json({ error: "Failed to load user session." });
    }
  });

  app.post("/api/auth/register", authRateLimiter, async (req, res) => {
    const rawEmail =
      typeof req.body?.email === "string"
        ? req.body.email.trim().toLowerCase()
        : "";
    const password =
      typeof req.body?.password === "string" ? req.body.password : "";
    const rawName =
      typeof req.body?.name === "string" && req.body.name.trim()
        ? req.body.name.trim().slice(0, 80)
        : rawEmail.split("@")[0];

    if (!EMAIL_REGEX.test(rawEmail) || rawEmail.length > 254) {
      return res
        .status(400)
        .json({ error: "Please enter a valid email address." });
    }
    if (password.length < 8) {
      return res
        .status(400)
        .json({ error: "Password must be at least 8 characters." });
    }
    if (password.length > MAX_PASSWORD_LENGTH) {
      return res.status(400).json({
        error: `Password cannot exceed ${MAX_PASSWORD_LENGTH} characters.`,
      });
    }

    try {
      const db = getDb();
      const existing = await db.execute({
        sql: "SELECT id FROM users WHERE email = ?",
        args: [rawEmail],
      });
      if (existing.rows.length > 0) {
        return res
          .status(409)
          .json({ error: "An account with this email already exists." });
      }

      const passwordHash = await hashPassword(password);
      const inserted = await db.execute({
        sql: "INSERT INTO users (email, name, password_hash) VALUES (?, ?, ?) RETURNING id, email",
        args: [rawEmail, rawName, passwordHash],
      });

      const userId = Number(inserted.rows[0].id);
      await ensureDefaultWalletsForUser(userId, db);
      setAuthCookie(res, { id: userId, email: rawEmail, tokenVersion: 1 });
      const profile = await fetchUserProfile(userId);
      res.status(201).json({ user: profile ? toPublicUser(profile) : null });
    } catch (err: unknown) {
      const msg = String((err as Error)?.message || "");
      if (msg.toLowerCase().includes("unique")) {
        return res
          .status(409)
          .json({ error: "An account with this email already exists." });
      }
      console.error("Register error:", err);
      res.status(500).json({ error: "Failed to create account." });
    }
  });

  app.post("/api/auth/login", authRateLimiter, async (req, res) => {
    const rawEmail =
      typeof req.body?.email === "string"
        ? req.body.email.trim().toLowerCase()
        : "";
    const password =
      typeof req.body?.password === "string" ? req.body.password : "";

    if (!rawEmail || !password) {
      return res
        .status(400)
        .json({ error: "Email and password are required." });
    }
    if (password.length > MAX_PASSWORD_LENGTH) {
      return res.status(401).json({ error: "Invalid email or password." });
    }

    try {
      const db = getDb();
      const result = await db.execute({
        sql: "SELECT id, email, password_hash, token_version FROM users WHERE email = ?",
        args: [rawEmail],
      });

      if (result.rows.length === 0) {
        // Equalize timing to prevent email enumeration
        await verifyDummyPassword(password);
        return res.status(401).json({ error: "Invalid email or password." });
      }

      const row = result.rows[0];
      const valid = await verifyPassword(password, String(row.password_hash));
      if (!valid) {
        return res.status(401).json({ error: "Invalid email or password." });
      }

      const userId = Number(row.id);
      const tokenVersion = Number(row.token_version ?? 1);
      setAuthCookie(res, { id: userId, email: String(row.email), tokenVersion });
      const profile = await fetchUserProfile(userId);
      res.json({ user: profile ? toPublicUser(profile) : null });
    } catch (err: unknown) {
      console.error("Login error:", err);
      res.status(500).json({ error: "Failed to sign in." });
    }
  });

  app.post("/api/auth/logout", (_req, res) => {
    clearAuthCookie(res);
    res.json({ success: true });
  });

  app.post(
    "/api/auth/logout-all",
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      try {
        const db = getDb();
        await db.execute({
          sql: "UPDATE users SET token_version = COALESCE(token_version, 1) + 1 WHERE id = ?",
          args: [req.user!.id],
        });
        clearAuthCookie(res);
        res.json({ success: true });
      } catch (err: unknown) {
        console.error("Logout all error:", err);
        res.status(500).json({ error: "Failed to sign out all devices." });
      }
    }
  );

  app.post(
    "/api/auth/change-password",
    requireAuth,
    authRateLimiter,
    async (req: AuthenticatedRequest, res) => {
      const currentPassword =
        typeof req.body?.currentPassword === "string"
          ? req.body.currentPassword
          : "";
      const newPassword =
        typeof req.body?.newPassword === "string" ? req.body.newPassword : "";

      if (!currentPassword || !newPassword) {
        return res
          .status(400)
          .json({ error: "Current and new passwords are required." });
      }
      if (newPassword.length < 8) {
        return res
          .status(400)
          .json({ error: "New password must be at least 8 characters." });
      }
      if (newPassword.length > MAX_PASSWORD_LENGTH) {
        return res.status(400).json({
          error: `Password cannot exceed ${MAX_PASSWORD_LENGTH} characters.`,
        });
      }
      if (currentPassword === newPassword) {
        return res.status(400).json({
          error: "New password must be different from your current password.",
        });
      }

      try {
        const db = getDb();
        const userRes = await db.execute({
          sql: "SELECT id, email, password_hash, token_version FROM users WHERE id = ?",
          args: [req.user!.id],
        });
        if (userRes.rows.length === 0) {
          return res.status(404).json({ error: "User not found." });
        }

        const row = userRes.rows[0];
        const valid = await verifyPassword(
          currentPassword,
          String(row.password_hash)
        );
        if (!valid) {
          return res
            .status(401)
            .json({ error: "Current password is incorrect." });
        }

        const newHash = await hashPassword(newPassword);
        const nextVersion = Number(row.token_version ?? 1) + 1;
        await db.execute({
          sql: "UPDATE users SET password_hash = ?, token_version = ? WHERE id = ?",
          args: [newHash, nextVersion, req.user!.id],
        });

        setAuthCookie(res, {
          id: req.user!.id,
          email: String(row.email),
          tokenVersion: nextVersion,
        });
        res.json({ success: true });
      } catch (err: unknown) {
        console.error("Change password error:", err);
        res.status(500).json({ error: "Failed to update password." });
      }
    }
  );

  app.patch(
    "/api/auth/profile",
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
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
            ? roundMoney(Number(req.body.allowance_amount))
            : cur.allowance_amount;
        const allowanceCycle =
          typeof req.body?.allowance_cycle === "string" &&
          VALID_CYCLES.has(req.body.allowance_cycle)
            ? req.body.allowance_cycle
            : cur.allowance_cycle;
        const nextAllowanceDate =
          req.body?.next_allowance_date === null ||
          req.body?.next_allowance_date === ""
            ? null
            : typeof req.body?.next_allowance_date === "string"
              ? req.body.next_allowance_date.trim()
              : cur.next_allowance_date;

        if (!Number.isFinite(allowanceAmount) || allowanceAmount < 0) {
          return res
            .status(400)
            .json({ error: "Allowance amount must be zero or positive." });
        }
        if (nextAllowanceDate && !isValidDateStr(nextAllowanceDate)) {
          return res
            .status(400)
            .json({ error: "Next allowance date must be YYYY-MM-DD." });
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
        res.json({ user: updated ? toPublicUser(updated) : null });
      } catch (err: unknown) {
        console.error("Update profile error:", err);
        res.status(500).json({ error: "Failed to update profile." });
      }
    }
  );

  // --- Auto-Capture Webhook Token Management & Ingest ---
  app.get(
    "/api/auth/webhook-token",
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      res.setHeader("Cache-Control", "no-store");
      try {
        const db = getDb();
        const rowRes = await db.execute({
          sql: "SELECT webhook_token FROM users WHERE id = ?",
          args: [req.user!.id],
        });
        if (rowRes.rows.length === 0) {
          return res.status(404).json({ error: "User not found." });
        }
        let token = rowRes.rows[0].webhook_token
          ? String(rowRes.rows[0].webhook_token)
          : "";
        if (!token) {
          token = generateWebhookToken();
          await db.execute({
            sql: "UPDATE users SET webhook_token = ? WHERE id = ?",
            args: [token, req.user!.id],
          });
        }
        res.json({ token });
      } catch (err: unknown) {
        console.error("Get webhook token error:", err);
        res.status(500).json({ error: "Failed to load auto-capture link." });
      }
    }
  );

  app.post(
    "/api/auth/webhook-token/rotate",
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      res.setHeader("Cache-Control", "no-store");
      try {
        const db = getDb();
        const token = generateWebhookToken();
        await db.execute({
          sql: "UPDATE users SET webhook_token = ? WHERE id = ?",
          args: [token, req.user!.id],
        });
        res.json({ token });
      } catch (err: unknown) {
        console.error("Rotate webhook token error:", err);
        res.status(500).json({ error: "Failed to rotate auto-capture link." });
      }
    }
  );

  const ingestRateLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 60,
    message: "Too many auto-capture requests. Try again shortly.",
  });

  const handleWebhookIngest = async (req: Request, res: Response) => {
    const authHeader = req.get("authorization") || "";
    const bearerToken = authHeader.toLowerCase().startsWith("bearer ")
      ? authHeader.slice(7).trim()
      : "";
    const headerToken = (req.get("x-finez-token") || "").trim();
    const pathToken =
      typeof req.params.token === "string" ? req.params.token.trim() : "";
    const token = bearerToken || headerToken || pathToken;

    if (!token || token.length < 24) {
      return res.status(401).json({ error: "Invalid auto-capture token." });
    }

    try {
      const db = getDb();
      const userRes = await db.execute({
        sql: "SELECT id FROM users WHERE webhook_token = ? LIMIT 1",
        args: [token],
      });
      if (userRes.rows.length === 0) {
        return res.status(401).json({ error: "Invalid auto-capture token." });
      }
      const userId = Number(userRes.rows[0].id);

      const rawText =
        typeof req.body?.text === "string" ? req.body.text.trim() : "";
      const parsed = rawText ? parseReceiptText(rawText) : null;

      const type =
        req.body?.type === "allowance" || req.body?.type === "expense"
          ? req.body.type
          : parsed?.type || "expense";
      const amount =
        req.body?.amount !== undefined && req.body?.amount !== ""
          ? roundMoney(Number(req.body.amount))
          : parsed?.amount || 0;
      const date =
        typeof req.body?.date === "string" && isValidDateStr(req.body.date.trim())
          ? req.body.date.trim()
          : parsed?.date || getTodayInManila();
      const category =
        typeof req.body?.category === "string" && req.body.category.trim()
          ? req.body.category.trim().slice(0, 80)
          : parsed?.category || (type === "allowance" ? "Allowance" : "Personal");
      const note =
        typeof req.body?.note === "string" && req.body.note.trim()
          ? req.body.note.trim().slice(0, 300)
          : parsed?.note || "Auto-captured transaction";

      if (!Number.isFinite(amount) || amount <= 0) {
        return res.status(400).json({
          error:
            "Could not detect a positive peso amount. Include 'amount' or a receipt message with PHP/₱.",
        });
      }

      const walletHint =
        typeof req.body?.wallet === "string" && req.body.wallet.trim()
          ? req.body.wallet.trim()
          : parsed?.walletHint || undefined;

      const resolved =
        (await resolveUserWallet(userId, req.body?.wallet_id, walletHint)) ||
        (await resolveUserWallet(userId, null, "cash"));

      if (!resolved) {
        return res.status(400).json({ error: "No active wallet available." });
      }

      const inserted = await db.execute({
        sql: `
          INSERT INTO personal_transactions (user_id, type, amount, category, wallet, wallet_id, date, note)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          RETURNING id, type, amount, category, wallet, wallet_id, date, note
        `,
        args: [
          userId,
          type,
          amount,
          category,
          resolved.kind,
          resolved.id,
          date,
          note,
        ],
      });
      const r = inserted.rows[0];
      res.status(201).json({
        success: true,
        walletName: resolved.name,
        transaction: {
          id: Number(r.id),
          type: String(r.type),
          amount: Number(r.amount),
          category: String(r.category),
          wallet: String(r.wallet),
          wallet_id: Number(r.wallet_id),
          date: String(r.date),
          note: String(r.note || ""),
        },
      });
    } catch (err: unknown) {
      console.error("Webhook ingest error:", err);
      res.status(500).json({ error: "Failed to ingest transaction." });
    }
  };

  // Preferred header-authenticated webhook (Authorization: Bearer <token> or X-FinEz-Token)
  app.post("/api/wallet/ingest", ingestRateLimiter, handleWebhookIngest);
  // Legacy URL-token endpoint preserved for existing automations
  app.post("/api/wallet/ingest/:token", ingestRateLimiter, handleWebhookIngest);

  // --- Feature Routers ---
  app.use("/api/wallet", walletRouter);
  app.use("/api/groups", groupsRouter);

  // Return clean JSON 404 for unknown API routes instead of SPA HTML
  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "API endpoint not found." });
  });

  return app;
}
