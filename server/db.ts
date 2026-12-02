import { createClient, type Client } from "@libsql/client";
import fs from "fs";
import path from "path";

let dbClient: Client | null = null;
let initialized = false;

export function getDatabaseUrl(): string {
  const url = process.env.TURSO_DATABASE_URL?.trim();
  if (url) return url;

  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "TURSO_DATABASE_URL is required in production. Set TURSO_DATABASE_URL and TURSO_AUTH_TOKEN in your Render environment variables."
    );
  }

  // Zero-config local SQLite file for development
  const dataDir = path.resolve(process.cwd(), "data");
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  return `file:${path.join(dataDir, "local.db")}`;
}

export function getDb(): Client {
  if (!dbClient) {
    const url = getDatabaseUrl();
    const authToken = process.env.TURSO_AUTH_TOKEN?.trim() || undefined;
    dbClient = createClient({ url, authToken });
  }
  return dbClient;
}

export async function initDb(): Promise<void> {
  if (initialized) return;
  const db = getDb();

  await db.executeMultiple(`
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS members (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE COLLATE NOCASE,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      member_id INTEGER REFERENCES members(id) ON DELETE SET NULL,
      type TEXT NOT NULL CHECK(type IN ('contribution', 'expense')),
      amount REAL NOT NULL CHECK(amount > 0),
      category TEXT NOT NULL,
      date TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      created_by_email TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions(date DESC);
    CREATE INDEX IF NOT EXISTS idx_transactions_member_id ON transactions(member_id);

    CREATE TABLE IF NOT EXISTS projected_expenses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      link TEXT NOT NULL DEFAULT '',
      price REAL NOT NULL CHECK(price >= 0),
      quantity INTEGER NOT NULL DEFAULT 1 CHECK(quantity >= 1),
      purchased INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    INSERT OR IGNORE INTO settings (key, value) VALUES ('monthly_goal', '50000');
  `);

  // Safe additive migrations for existing databases
  const projInfo = await db.execute("PRAGMA table_info(projected_expenses)");
  const projCols = new Set(projInfo.rows.map((r) => String(r.name)));
  if (!projCols.has("quantity")) {
    await db.execute(
      "ALTER TABLE projected_expenses ADD COLUMN quantity INTEGER NOT NULL DEFAULT 1"
    );
  }
  if (!projCols.has("purchased")) {
    await db.execute(
      "ALTER TABLE projected_expenses ADD COLUMN purchased INTEGER NOT NULL DEFAULT 0"
    );
  }

  initialized = true;
}

export async function checkDbHealth(): Promise<boolean> {
  try {
    const db = getDb();
    await db.execute("SELECT 1");
    return true;
  } catch {
    return false;
  }
}
