import express from "express";
import { createServer as createViteServer } from "vite";
import Database from "better-sqlite3";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const db = new Database("finance.db");

// Initialize database
db.exec(`
  CREATE TABLE IF NOT EXISTS members (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE
  );

  CREATE TABLE IF NOT EXISTS transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    member_id INTEGER,
    type TEXT NOT NULL CHECK(type IN ('contribution', 'expense')),
    amount REAL NOT NULL,
    category TEXT NOT NULL,
    date TEXT NOT NULL,
    description TEXT,
    FOREIGN KEY (member_id) REFERENCES members(id)
  );
`);

// Seed initial members if empty
const memberCount = db.prepare("SELECT COUNT(*) as count FROM members").get() as { count: number };
if (memberCount.count === 0) {
  const insertMember = db.prepare("INSERT INTO members (name) VALUES (?)");
  ["Member 1", "Member 2", "Member 3"].forEach(name => insertMember.run(name));
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // API Routes
  app.get("/api/members", (req, res) => {
    const members = db.prepare("SELECT * FROM members").all();
    res.json(members);
  });

  app.post("/api/members", (req, res) => {
    const { name } = req.body;
    try {
      const info = db.prepare("INSERT INTO members (name) VALUES (?)").run(name);
      res.json({ id: info.lastInsertRowid, name });
    } catch (err) {
      res.status(400).json({ error: "Member already exists" });
    }
  });

  app.delete("/api/members/:id", (req, res) => {
    const { id } = req.params;
    console.log(`Deleting member ID: ${id}`);
    try {
      const deleteMember = db.transaction(() => {
        db.prepare("UPDATE transactions SET member_id = NULL WHERE member_id = ?").run(id);
        db.prepare("DELETE FROM members WHERE id = ?").run(id);
      });
      deleteMember();
      res.json({ success: true });
    } catch (err) {
      console.error("Delete member error:", err);
      res.status(500).json({ error: "Failed to delete member" });
    }
  });

  app.get("/api/transactions", (req, res) => {
    const transactions = db.prepare(`
      SELECT t.*, m.name as member_name 
      FROM transactions t 
      LEFT JOIN members m ON t.member_id = m.id 
      ORDER BY date DESC
    `).all();
    res.json(transactions);
  });

  app.post("/api/transactions", (req, res) => {
    const { member_id, type, amount, category, date, description } = req.body;
    const info = db.prepare(`
      INSERT INTO transactions (member_id, type, amount, category, date, description)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(member_id || null, type, amount, category, date, description);
    res.json({ id: info.lastInsertRowid, ...req.body });
  });

  app.delete("/api/transactions/:id", (req, res) => {
    const { id } = req.params;
    console.log(`Deleting transaction ID: ${id}`);
    try {
      db.prepare("DELETE FROM transactions WHERE id = ?").run(id);
      res.json({ success: true });
    } catch (err) {
      console.error("Delete transaction error:", err);
      res.status(500).json({ error: "Failed to delete transaction" });
    }
  });

  app.get("/api/stats", (req, res) => {
    const totalContributions = db.prepare("SELECT SUM(amount) as total FROM transactions WHERE type = 'contribution'").get() as { total: number };
    const totalExpenses = db.prepare("SELECT SUM(amount) as total FROM transactions WHERE type = 'expense'").get() as { total: number };
    const memberStats = db.prepare(`
      SELECT m.name, SUM(t.amount) as total_contribution
      FROM members m
      LEFT JOIN transactions t ON m.id = t.member_id AND t.type = 'contribution'
      GROUP BY m.id
    `).all();

    res.json({
      totalContributions: totalContributions.total || 0,
      totalExpenses: totalExpenses.total || 0,
      balance: (totalContributions.total || 0) - (totalExpenses.total || 0),
      memberStats
    });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, "dist")));
    app.get("*", (req, res) => {
      res.sendFile(path.join(__dirname, "dist", "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
