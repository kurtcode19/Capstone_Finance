import express from "express";
import cookieParser from "cookie-parser";
import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";
import { startOfWeek, startOfMonth, format, parseISO, isValid } from "date-fns";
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

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function isSafeHttpUrl(raw: string): boolean {
  if (!raw) return true;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function parsePositiveId(raw: string): number | null {
  const id = Number(raw);
  return Number.isInteger(id) && id > 0 ? id : null;
}

async function startServer() {
  await initDb();

  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  // Render runs behind a reverse proxy; required for secure cookies & accurate IPs
  app.set("trust proxy", 1);

  app.use(express.json({ limit: "1mb" }));
  app.use(cookieParser());

  // Health check for Render and uptime monitors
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

  // --- Auth Routes ---
  app.get("/api/auth/me", (req, res) => {
    const token = req.cookies?.[AUTH_COOKIE_NAME];
    if (!token || typeof token !== "string") {
      return res.json({ user: null });
    }
    const user = verifyAuthToken(token);
    if (!user) {
      clearAuthCookie(res);
      return res.json({ user: null });
    }
    res.json({ user });
  });

  app.post("/api/auth/register", async (req, res) => {
    const rawEmail = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const password = typeof req.body?.password === "string" ? req.body.password : "";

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
        sql: "INSERT INTO users (email, password_hash) VALUES (?, ?) RETURNING id, email",
        args: [rawEmail, passwordHash],
      });

      const row = inserted.rows[0];
      const user = { id: Number(row.id), email: String(row.email) };
      setAuthCookie(res, user);
      res.status(201).json({ user });
    } catch (err: any) {
      console.error("Register error:", err);
      res.status(500).json({ error: "Failed to create account." });
    }
  });

  app.post("/api/auth/login", async (req, res) => {
    const rawEmail = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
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

      const user = { id: Number(row.id), email: String(row.email) };
      setAuthCookie(res, user);
      res.json({ user });
    } catch (err: any) {
      console.error("Login error:", err);
      res.status(500).json({ error: "Failed to sign in." });
    }
  });

  app.post("/api/auth/logout", (_req, res) => {
    clearAuthCookie(res);
    res.json({ success: true });
  });

  // --- Protected API Routes ---
  app.get("/api/members", requireAuth, async (_req, res) => {
    try {
      const db = getDb();
      const result = await db.execute("SELECT id, name FROM members ORDER BY name ASC");
      const members = result.rows.map((r) => ({
        id: Number(r.id),
        name: String(r.name),
      }));
      res.json(members);
    } catch (err: any) {
      console.error("Fetch members error:", err);
      res.status(500).json({ error: "Failed to load members." });
    }
  });

  app.post("/api/members", requireAuth, async (req, res) => {
    const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
    if (!name || name.length > 100) {
      return res.status(400).json({ error: "Member name must be between 1 and 100 characters." });
    }

    try {
      const db = getDb();
      const result = await db.execute({
        sql: "INSERT INTO members (name) VALUES (?) RETURNING id, name",
        args: [name],
      });
      const row = result.rows[0];
      res.status(201).json({ id: Number(row.id), name: String(row.name) });
    } catch (err: any) {
      if (String(err?.message || "").toLowerCase().includes("unique")) {
        return res.status(409).json({ error: "A member with that name already exists." });
      }
      console.error("Add member error:", err);
      res.status(500).json({ error: "Failed to add member." });
    }
  });

  app.put("/api/members/:id", requireAuth, async (req, res) => {
    const id = parsePositiveId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid member ID." });
    const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
    if (!name || name.length > 100) {
      return res.status(400).json({ error: "Member name must be between 1 and 100 characters." });
    }

    try {
      const db = getDb();
      const result = await db.execute({
        sql: "UPDATE members SET name = ? WHERE id = ? RETURNING id, name",
        args: [name, id],
      });
      if (result.rows.length === 0) {
        return res.status(404).json({ error: "Member not found." });
      }
      const row = result.rows[0];
      res.json({ id: Number(row.id), name: String(row.name) });
    } catch (err: any) {
      if (String(err?.message || "").toLowerCase().includes("unique")) {
        return res.status(409).json({ error: "A member with that name already exists." });
      }
      console.error("Update member error:", err);
      res.status(500).json({ error: "Failed to update member." });
    }
  });

  app.delete("/api/members/:id", requireAuth, async (req, res) => {
    const id = parsePositiveId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid member ID." });

    try {
      const db = getDb();
      await db.execute({
        sql: "UPDATE transactions SET member_id = NULL WHERE member_id = ?",
        args: [id],
      });
      await db.execute({
        sql: "DELETE FROM members WHERE id = ?",
        args: [id],
      });
      res.json({ success: true });
    } catch (err: any) {
      console.error("Delete member error:", err);
      res.status(500).json({ error: "Failed to delete member." });
    }
  });

  app.get("/api/transactions", requireAuth, async (_req, res) => {
    try {
      const db = getDb();
      const result = await db.execute(`
        SELECT
          t.id,
          t.member_id,
          m.name AS member_name,
          t.type,
          t.amount,
          t.category,
          t.date,
          t.description,
          t.created_by_email
        FROM transactions t
        LEFT JOIN members m ON m.id = t.member_id
        ORDER BY t.date DESC, t.id DESC
      `);

      const transactions = result.rows.map((r) => ({
        id: Number(r.id),
        member_id: r.member_id === null ? null : Number(r.member_id),
        member_name: r.member_name === null ? null : String(r.member_name),
        type: String(r.type) as "contribution" | "expense",
        amount: Number(r.amount),
        category: String(r.category),
        date: String(r.date),
        description: String(r.description || ""),
        created_by_email: r.created_by_email === null ? null : String(r.created_by_email),
      }));

      res.json(transactions);
    } catch (err: any) {
      console.error("Fetch transactions error:", err);
      res.status(500).json({ error: "Failed to load transactions." });
    }
  });

  app.post("/api/transactions", requireAuth, async (req: AuthenticatedRequest, res) => {
    const type = req.body?.type;
    const amount = Number(req.body?.amount);
    const rawMemberId = req.body?.member_id;
    const memberId =
      rawMemberId === null || rawMemberId === undefined || rawMemberId === ""
        ? null
        : Number(rawMemberId);
    const category =
      typeof req.body?.category === "string" && req.body.category.trim()
        ? req.body.category.trim().slice(0, 100)
        : type === "contribution"
          ? "Weekly Contribution"
          : "General Expense";
    const date = typeof req.body?.date === "string" ? req.body.date.trim() : "";
    const description =
      typeof req.body?.description === "string" ? req.body.description.trim().slice(0, 300) : "";

    if (type !== "contribution" && type !== "expense") {
      return res.status(400).json({ error: "Transaction type must be 'contribution' or 'expense'." });
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({ error: "Amount must be a positive number." });
    }
    if (!DATE_REGEX.test(date) || !isValid(parseISO(date))) {
      return res.status(400).json({ error: "Date must be in YYYY-MM-DD format." });
    }
    if (memberId !== null && (!Number.isInteger(memberId) || memberId <= 0)) {
      return res.status(400).json({ error: "Invalid member ID." });
    }

    try {
      const db = getDb();
      const createdByEmail = req.user?.email || null;
      const result = await db.execute({
        sql: `
          INSERT INTO transactions (member_id, type, amount, category, date, description, created_by_email)
          VALUES (?, ?, ?, ?, ?, ?, ?)
          RETURNING id, member_id, type, amount, category, date, description, created_by_email
        `,
        args: [memberId, type, amount, category, date, description, createdByEmail],
      });

      const r = result.rows[0];
      res.status(201).json({
        id: Number(r.id),
        member_id: r.member_id === null ? null : Number(r.member_id),
        type: String(r.type),
        amount: Number(r.amount),
        category: String(r.category),
        date: String(r.date),
        description: String(r.description || ""),
        created_by_email: r.created_by_email === null ? null : String(r.created_by_email),
      });
    } catch (err: any) {
      console.error("Add transaction error:", err);
      res.status(500).json({ error: "Failed to record transaction." });
    }
  });

  app.put("/api/transactions/:id", requireAuth, async (req, res) => {
    const id = parsePositiveId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid transaction ID." });

    const type = req.body?.type;
    const amount = Number(req.body?.amount);
    const rawMemberId = req.body?.member_id;
    const memberId =
      rawMemberId === null || rawMemberId === undefined || rawMemberId === ""
        ? null
        : Number(rawMemberId);
    const category =
      typeof req.body?.category === "string" && req.body.category.trim()
        ? req.body.category.trim().slice(0, 100)
        : type === "contribution"
          ? "Weekly Contribution"
          : "General Expense";
    const date = typeof req.body?.date === "string" ? req.body.date.trim() : "";
    const description =
      typeof req.body?.description === "string" ? req.body.description.trim().slice(0, 300) : "";

    if (type !== "contribution" && type !== "expense") {
      return res.status(400).json({ error: "Transaction type must be 'contribution' or 'expense'." });
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({ error: "Amount must be a positive number." });
    }
    if (!DATE_REGEX.test(date) || !isValid(parseISO(date))) {
      return res.status(400).json({ error: "Date must be in YYYY-MM-DD format." });
    }
    if (memberId !== null && (!Number.isInteger(memberId) || memberId <= 0)) {
      return res.status(400).json({ error: "Invalid member ID." });
    }

    try {
      const db = getDb();
      const result = await db.execute({
        sql: `
          UPDATE transactions
          SET member_id = ?, type = ?, amount = ?, category = ?, date = ?, description = ?
          WHERE id = ?
          RETURNING id, member_id, type, amount, category, date, description, created_by_email
        `,
        args: [
          type === "contribution" ? memberId : null,
          type,
          amount,
          category,
          date,
          description,
          id,
        ],
      });
      if (result.rows.length === 0) {
        return res.status(404).json({ error: "Transaction not found." });
      }
      const r = result.rows[0];
      res.json({
        id: Number(r.id),
        member_id: r.member_id === null ? null : Number(r.member_id),
        type: String(r.type),
        amount: Number(r.amount),
        category: String(r.category),
        date: String(r.date),
        description: String(r.description || ""),
        created_by_email: r.created_by_email === null ? null : String(r.created_by_email),
      });
    } catch (err: any) {
      console.error("Update transaction error:", err);
      res.status(500).json({ error: "Failed to update transaction." });
    }
  });

  app.delete("/api/transactions/:id", requireAuth, async (req, res) => {
    const id = parsePositiveId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid transaction ID." });

    try {
      const db = getDb();
      await db.execute({
        sql: "DELETE FROM transactions WHERE id = ?",
        args: [id],
      });
      res.json({ success: true });
    } catch (err: any) {
      console.error("Delete transaction error:", err);
      res.status(500).json({ error: "Failed to delete transaction." });
    }
  });

  app.get("/api/projected-expenses", requireAuth, async (_req, res) => {
    try {
      const db = getDb();
      const result = await db.execute(
        "SELECT id, name, link, price, quantity, purchased FROM projected_expenses ORDER BY purchased ASC, id ASC"
      );
      const items = result.rows.map((r) => ({
        id: Number(r.id),
        name: String(r.name),
        link: String(r.link || ""),
        price: Number(r.price),
        quantity: Number(r.quantity || 1),
        purchased: Boolean(Number(r.purchased || 0)),
      }));
      res.json(items);
    } catch (err: any) {
      console.error("Fetch projected expenses error:", err);
      res.status(500).json({ error: "Failed to load projected expenses." });
    }
  });

  app.post("/api/projected-expenses", requireAuth, async (req, res) => {
    const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
    const link = typeof req.body?.link === "string" ? req.body.link.trim() : "";
    const price = Number(req.body?.price);
    const quantity = req.body?.quantity === undefined ? 1 : Number(req.body.quantity);

    if (!name || name.length > 150) {
      return res.status(400).json({ error: "Component name must be between 1 and 150 characters." });
    }
    if (!Number.isFinite(price) || price < 0) {
      return res.status(400).json({ error: "Price must be a valid non-negative number." });
    }
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 9999) {
      return res.status(400).json({ error: "Quantity must be a positive whole number." });
    }
    if (!isSafeHttpUrl(link)) {
      return res.status(400).json({ error: "Reference link must start with http:// or https://." });
    }

    try {
      const db = getDb();
      const result = await db.execute({
        sql: "INSERT INTO projected_expenses (name, link, price, quantity, purchased) VALUES (?, ?, ?, ?, 0) RETURNING id, name, link, price, quantity, purchased",
        args: [name, link, price, quantity],
      });
      const r = result.rows[0];
      res.status(201).json({
        id: Number(r.id),
        name: String(r.name),
        link: String(r.link || ""),
        price: Number(r.price),
        quantity: Number(r.quantity || 1),
        purchased: Boolean(Number(r.purchased || 0)),
      });
    } catch (err: any) {
      console.error("Add projected expense error:", err);
      res.status(500).json({ error: "Failed to add projected expense." });
    }
  });

  app.put("/api/projected-expenses/:id", requireAuth, async (req, res) => {
    const id = parsePositiveId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid component ID." });

    const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
    const link = typeof req.body?.link === "string" ? req.body.link.trim() : "";
    const price = Number(req.body?.price);
    const quantity = req.body?.quantity === undefined ? 1 : Number(req.body.quantity);
    const purchased = req.body?.purchased ? 1 : 0;

    if (!name || name.length > 150) {
      return res.status(400).json({ error: "Component name must be between 1 and 150 characters." });
    }
    if (!Number.isFinite(price) || price < 0) {
      return res.status(400).json({ error: "Price must be a valid non-negative number." });
    }
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 9999) {
      return res.status(400).json({ error: "Quantity must be a positive whole number." });
    }
    if (!isSafeHttpUrl(link)) {
      return res.status(400).json({ error: "Reference link must start with http:// or https://." });
    }

    try {
      const db = getDb();
      const result = await db.execute({
        sql: `
          UPDATE projected_expenses
          SET name = ?, link = ?, price = ?, quantity = ?, purchased = ?
          WHERE id = ?
          RETURNING id, name, link, price, quantity, purchased
        `,
        args: [name, link, price, quantity, purchased, id],
      });
      if (result.rows.length === 0) {
        return res.status(404).json({ error: "Component not found." });
      }
      const r = result.rows[0];
      res.json({
        id: Number(r.id),
        name: String(r.name),
        link: String(r.link || ""),
        price: Number(r.price),
        quantity: Number(r.quantity || 1),
        purchased: Boolean(Number(r.purchased || 0)),
      });
    } catch (err: any) {
      console.error("Update projected expense error:", err);
      res.status(500).json({ error: "Failed to update component." });
    }
  });

  app.post("/api/projected-expenses/:id/purchase", requireAuth, async (req: AuthenticatedRequest, res) => {
    const id = parsePositiveId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid component ID." });
    const recordAsExpense = req.body?.recordAsExpense !== false;

    try {
      const db = getDb();
      const existing = await db.execute({
        sql: "SELECT id, name, link, price, quantity, purchased FROM projected_expenses WHERE id = ?",
        args: [id],
      });
      if (existing.rows.length === 0) {
        return res.status(404).json({ error: "Component not found." });
      }
      const item = existing.rows[0];
      const qty = Number(item.quantity || 1);
      const totalCost = Number(item.price) * qty;

      await db.execute({
        sql: "UPDATE projected_expenses SET purchased = 1 WHERE id = ?",
        args: [id],
      });

      if (recordAsExpense && totalCost > 0) {
        const today = format(new Date(), "yyyy-MM-dd");
        const desc = qty > 1 ? `${String(item.name)} (x${qty})` : String(item.name);
        await db.execute({
          sql: `
            INSERT INTO transactions (member_id, type, amount, category, date, description, created_by_email)
            VALUES (NULL, 'expense', ?, 'Hardware & Components', ?, ?, ?)
          `,
          args: [totalCost, today, desc, req.user?.email || null],
        });
      }

      res.json({ success: true });
    } catch (err: any) {
      console.error("Purchase projected expense error:", err);
      res.status(500).json({ error: "Failed to mark component as purchased." });
    }
  });

  app.delete("/api/projected-expenses/:id", requireAuth, async (req, res) => {
    const id = parsePositiveId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid component ID." });

    try {
      const db = getDb();
      await db.execute({
        sql: "DELETE FROM projected_expenses WHERE id = ?",
        args: [id],
      });
      res.json({ success: true });
    } catch (err: any) {
      console.error("Delete projected expense error:", err);
      res.status(500).json({ error: "Failed to delete projected expense." });
    }
  });

  app.put("/api/settings/monthly-goal", requireAuth, async (req, res) => {
    const goal = Number(req.body?.monthlyGoal);
    if (!Number.isFinite(goal) || goal <= 0) {
      return res.status(400).json({ error: "Goal must be a positive number." });
    }

    try {
      const db = getDb();
      await db.execute({
        sql: "INSERT INTO settings (key, value) VALUES ('monthly_goal', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        args: [String(goal)],
      });
      res.json({ monthlyGoal: goal });
    } catch (err: any) {
      console.error("Update monthly goal error:", err);
      res.status(500).json({ error: "Failed to update goal." });
    }
  });

  app.get("/api/stats", requireAuth, async (_req, res) => {
    try {
      const db = getDb();
      const [txRes, membersRes, goalRes] = await Promise.all([
        db.execute(`
          SELECT t.type, t.amount, t.member_id, t.category, t.date, m.name AS member_name
          FROM transactions t
          LEFT JOIN members m ON m.id = t.member_id
        `),
        db.execute("SELECT id, name FROM members ORDER BY name ASC"),
        db.execute("SELECT value FROM settings WHERE key = 'monthly_goal'"),
      ]);

      let totalContributions = 0;
      let totalExpenses = 0;
      const memberStatsMap: Record<string, number> = {};
      const expenseCategoryMap: Record<string, number> = {};

      // Use ISO keys so multi-year dates never collide and sorting is O(n log n)
      const dailyTrendMap = new Map<string, { label: string; amount: number }>();
      const weeklyTrendMap = new Map<string, { label: string; amount: number }>();
      const monthlyTrendMap = new Map<string, { label: string; amount: number }>();
      const memberDailyMap = new Map<string, { label: string; members: Record<string, number> }>();

      for (const m of membersRes.rows) {
        memberStatsMap[String(m.name)] = 0;
      }

      for (const t of txRes.rows) {
        const amount = Number(t.amount);
        const type = String(t.type);

        if (type === "contribution") {
          totalContributions += amount;
          const memberName = t.member_name ? String(t.member_name) : "Unknown";
          memberStatsMap[memberName] = (memberStatsMap[memberName] || 0) + amount;

          const dateStr = t.date ? String(t.date) : "";
          const dateObj = dateStr ? parseISO(dateStr) : null;
          if (dateObj && isValid(dateObj)) {
            const isoDay = format(dateObj, "yyyy-MM-dd");
            const dayLabel = format(dateObj, "MMM dd");
            const prevDay = dailyTrendMap.get(isoDay);
            dailyTrendMap.set(isoDay, {
              label: dayLabel,
              amount: (prevDay?.amount || 0) + amount,
            });

            const weekStart = startOfWeek(dateObj, { weekStartsOn: 1 });
            const isoWeek = format(weekStart, "yyyy-MM-dd");
            const weekLabel = format(weekStart, "MMM dd");
            const prevWeek = weeklyTrendMap.get(isoWeek);
            weeklyTrendMap.set(isoWeek, {
              label: weekLabel,
              amount: (prevWeek?.amount || 0) + amount,
            });

            const monthStart = startOfMonth(dateObj);
            const isoMonth = format(monthStart, "yyyy-MM");
            const monthLabel = format(monthStart, "MMM yyyy");
            const prevMonth = monthlyTrendMap.get(isoMonth);
            monthlyTrendMap.set(isoMonth, {
              label: monthLabel,
              amount: (prevMonth?.amount || 0) + amount,
            });

            const existingMemberDay = memberDailyMap.get(isoDay) || {
              label: dayLabel,
              members: {},
            };
            existingMemberDay.members[memberName] =
              (existingMemberDay.members[memberName] || 0) + amount;
            memberDailyMap.set(isoDay, existingMemberDay);
          }
        } else {
          totalExpenses += amount;
          const cat = t.category ? String(t.category) : "General Expense";
          expenseCategoryMap[cat] = (expenseCategoryMap[cat] || 0) + amount;
        }
      }

      const memberStats = Object.entries(memberStatsMap).map(([name, total_contribution]) => ({
        name,
        total_contribution,
      }));

      const categoryBreakdown = Object.entries(expenseCategoryMap)
        .map(([category, amount]) => ({ category, amount }))
        .sort((a, b) => b.amount - a.amount);

      const dailyTrend = [...dailyTrendMap.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([, v]) => ({ date: v.label, amount: v.amount }));

      const weeklyTrend = [...weeklyTrendMap.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([, v]) => ({ week: v.label, amount: v.amount }));

      const monthlyTrend = [...monthlyTrendMap.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([, v]) => ({ month: v.label, amount: v.amount }));

      const memberDailyStats = [...memberDailyMap.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([, v]) => ({ date: v.label, ...v.members }));

      const monthlyGoal =
        goalRes.rows.length > 0 ? Number(goalRes.rows[0].value) || 50000 : 50000;

      res.json({
        totalContributions,
        totalExpenses,
        balance: totalContributions - totalExpenses,
        memberStats,
        categoryBreakdown,
        dailyTrend,
        weeklyTrend,
        monthlyTrend,
        memberDailyStats,
        monthlyGoal,
      });
    } catch (err: any) {
      console.error("Stats error:", err);
      res.status(500).json({ error: "Failed to compute stats." });
    }
  });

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
