import { createClient, type Client } from "@libsql/client";
import crypto from "crypto";
import fs from "fs";
import path from "path";

const SCHEMA_VERSION = 4;

let dbClient: Client | null = null;
let initPromise: Promise<void> | null = null;

const INVITE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export const DEFAULT_USER_WALLETS = [
  { slug: "cash", name: "Cash", kind: "cash", icon_key: "cash", color_key: "emerald", sort_order: 0 },
  { slug: "gcash", name: "GCash", kind: "gcash", icon_key: "gcash", color_key: "sky", sort_order: 1 },
  { slug: "maya", name: "Maya", kind: "maya", icon_key: "maya", color_key: "teal", sort_order: 2 },
  { slug: "bank", name: "Bank", kind: "bank", icon_key: "bank", color_key: "indigo", sort_order: 3 },
] as const;

export function generateInviteCode(length = 6): string {
  const bytes = crypto.randomBytes(length);
  let code = "";
  for (let i = 0; i < length; i++) {
    code += INVITE_ALPHABET[bytes[i] % INVITE_ALPHABET.length];
  }
  return code;
}

export function generateWebhookToken(): string {
  return crypto.randomBytes(24).toString("hex");
}

export function getDatabaseUrl(): string {
  const url = process.env.TURSO_DATABASE_URL?.trim();
  if (url) return url;

  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "TURSO_DATABASE_URL is required in production. Set TURSO_DATABASE_URL and TURSO_AUTH_TOKEN in your environment variables."
    );
  }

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

export function resetDbForTests(): void {
  if (dbClient) {
    dbClient.close();
    dbClient = null;
  }
  initPromise = null;
}

export async function ensureDefaultWalletsForUser(
  userId: number,
  db: Client = getDb()
): Promise<void> {
  const existing = await db.execute({
    sql: "SELECT COUNT(*) AS cnt FROM user_wallets WHERE user_id = ?",
    args: [userId],
  });
  if (Number(existing.rows[0]?.cnt || 0) > 0) return;

  for (const w of DEFAULT_USER_WALLETS) {
    await db.execute({
      sql: `
        INSERT OR IGNORE INTO user_wallets (user_id, slug, name, kind, icon_key, color_key, is_archived, sort_order)
        VALUES (?, ?, ?, ?, ?, ?, 0, ?)
      `,
      args: [userId, w.slug, w.name, w.kind, w.icon_key, w.color_key, w.sort_order],
    });
  }
}

async function migrateLegacyData(db: Client): Promise<void> {
  const groupsCount = await db.execute("SELECT COUNT(*) AS cnt FROM groups");
  if (Number(groupsCount.rows[0]?.cnt || 0) > 0) return;

  const tablesRes = await db.execute(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('members', 'transactions', 'projected_expenses', 'settings')"
  );
  const legacyTables = new Set(tablesRes.rows.map((r) => String(r.name)));
  if (!legacyTables.has("members") && !legacyTables.has("transactions")) return;

  const usersRes = await db.execute(
    "SELECT id, email, name FROM users ORDER BY id ASC LIMIT 1"
  );
  if (usersRes.rows.length === 0) return;

  const ownerId = Number(usersRes.rows[0].id);
  const ownerName =
    String(usersRes.rows[0].name || "").trim() ||
    String(usersRes.rows[0].email).split("@")[0];

  const legacyMembers = legacyTables.has("members")
    ? (await db.execute("SELECT id, name, created_at FROM members ORDER BY id ASC")).rows
    : [];
  const legacyTx = legacyTables.has("transactions")
    ? (await db.execute("SELECT * FROM transactions ORDER BY id ASC")).rows
    : [];
  const legacyBom = legacyTables.has("projected_expenses")
    ? (await db.execute("SELECT * FROM projected_expenses ORDER BY id ASC")).rows
    : [];

  if (legacyMembers.length === 0 && legacyTx.length === 0 && legacyBom.length === 0) {
    return;
  }

  let fundingGoal = 50000;
  if (legacyTables.has("settings")) {
    const goalRes = await db.execute("SELECT value FROM settings WHERE key = 'monthly_goal'");
    if (goalRes.rows.length > 0) {
      fundingGoal = Number(goalRes.rows[0].value) || 50000;
    }
  }

  const inviteCode = generateInviteCode();
  const groupRes = await db.execute({
    sql: `
      INSERT INTO groups (name, invite_code, funding_goal, split_mode, periodic_due_amount, created_by)
      VALUES ('Shared Fund', ?, ?, 'equal_goal', 0, ?)
      RETURNING id
    `,
    args: [inviteCode, fundingGoal, ownerId],
  });
  const groupId = Number(groupRes.rows[0].id);

  const memberIdMap = new Map<number, number>();
  let ownerAdded = false;

  for (const m of legacyMembers) {
    const mName = String(m.name);
    const isOwnerMatch = !ownerAdded && mName.toLowerCase() === ownerName.toLowerCase();
    const inserted = await db.execute({
      sql: `
        INSERT INTO group_members (group_id, user_id, display_name, role)
        VALUES (?, ?, ?, ?)
        RETURNING id
      `,
      args: [groupId, isOwnerMatch ? ownerId : null, mName, isOwnerMatch ? "treasurer" : "member"],
    });
    memberIdMap.set(Number(m.id), Number(inserted.rows[0].id));
    if (isOwnerMatch) ownerAdded = true;
  }

  if (!ownerAdded) {
    await db.execute({
      sql: `
        INSERT INTO group_members (group_id, user_id, display_name, role)
        VALUES (?, ?, ?, 'treasurer')
      `,
      args: [groupId, ownerId, ownerName],
    });
  }

  for (const t of legacyTx) {
    const oldMemberId = t.member_id === null ? null : Number(t.member_id);
    const newMemberId = oldMemberId !== null ? memberIdMap.get(oldMemberId) ?? null : null;
    await db.execute({
      sql: `
        INSERT INTO group_transactions
          (group_id, member_id, type, amount, category, status, proof_ref, date, description, created_by_user_id)
        VALUES (?, ?, ?, ?, ?, 'verified', NULL, ?, ?, ?)
      `,
      args: [
        groupId,
        newMemberId,
        String(t.type),
        Number(t.amount),
        String(t.category || "General"),
        String(t.date),
        String(t.description || ""),
        ownerId,
      ],
    });
  }

  for (const b of legacyBom) {
    await db.execute({
      sql: `
        INSERT INTO group_projected_expenses (group_id, name, link, price, quantity, purchased)
        VALUES (?, ?, ?, ?, ?, ?)
      `,
      args: [
        groupId,
        String(b.name),
        String(b.link || ""),
        Number(b.price),
        Number(b.quantity || 1),
        Number(b.purchased || 0),
      ],
    });
  }

  console.log(
    `[db] Migrated legacy data into default group #${groupId} (${legacyMembers.length} members, ${legacyTx.length} tx, ${legacyBom.length} planned items).`
  );
}

async function runMigrations(): Promise<void> {
  const db = getDb();

  // Fast path: 1 lightweight query when schema is already at current version
  try {
    const meta = await db.execute(
      "SELECT version FROM _schema_meta WHERE id = 1"
    );
    if (meta.rows.length > 0 && Number(meta.rows[0].version) >= SCHEMA_VERSION) {
      return;
    }
  } catch {
    // Table does not exist yet — run full setup
  }

  await db.executeMultiple(`
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS _schema_meta (
      id INTEGER PRIMARY KEY CHECK(id = 1),
      version INTEGER NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      name TEXT NOT NULL DEFAULT '',
      password_hash TEXT NOT NULL,
      allowance_amount REAL NOT NULL DEFAULT 0,
      allowance_cycle TEXT NOT NULL DEFAULT 'weekly',
      next_allowance_date TEXT,
      token_version INTEGER NOT NULL DEFAULT 1,
      webhook_token TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS user_wallets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      slug TEXT,
      name TEXT NOT NULL,
      kind TEXT NOT NULL DEFAULT 'cash' CHECK(kind IN ('cash', 'gcash', 'maya', 'bank')),
      icon_key TEXT NOT NULL DEFAULT 'cash',
      color_key TEXT NOT NULL DEFAULT 'emerald',
      is_archived INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_user_wallets_user_id ON user_wallets(user_id);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_user_wallets_user_slug
      ON user_wallets(user_id, slug) WHERE slug IS NOT NULL;

    CREATE TABLE IF NOT EXISTS groups (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      invite_code TEXT NOT NULL UNIQUE,
      funding_goal REAL NOT NULL DEFAULT 0,
      split_mode TEXT NOT NULL DEFAULT 'equal_goal' CHECK(split_mode IN ('equal_goal', 'fixed_periodic')),
      periodic_due_amount REAL NOT NULL DEFAULT 0,
      created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS group_members (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      group_id INTEGER NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      display_name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'member' CHECK(role IN ('treasurer', 'member')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_group_members_group_id ON group_members(group_id);
    CREATE INDEX IF NOT EXISTS idx_group_members_user_id ON group_members(user_id);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_group_members_unique_user
      ON group_members(group_id, user_id) WHERE user_id IS NOT NULL;

    CREATE TABLE IF NOT EXISTS group_transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      group_id INTEGER NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
      member_id INTEGER REFERENCES group_members(id) ON DELETE SET NULL,
      type TEXT NOT NULL CHECK(type IN ('contribution', 'expense')),
      amount REAL NOT NULL CHECK(amount > 0),
      category TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'verified' CHECK(status IN ('verified', 'pending')),
      proof_ref TEXT,
      date TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      created_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_group_tx_group_date ON group_transactions(group_id, date DESC);
    CREATE INDEX IF NOT EXISTS idx_group_tx_member ON group_transactions(member_id);

    CREATE TABLE IF NOT EXISTS group_projected_expenses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      group_id INTEGER NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      link TEXT NOT NULL DEFAULT '',
      price REAL NOT NULL CHECK(price >= 0),
      quantity INTEGER NOT NULL DEFAULT 1 CHECK(quantity >= 1),
      purchased INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_group_bom_group_id ON group_projected_expenses(group_id);

    CREATE TABLE IF NOT EXISTS personal_transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      type TEXT NOT NULL CHECK(type IN ('allowance', 'expense', 'group_transfer')),
      amount REAL NOT NULL CHECK(amount > 0),
      category TEXT NOT NULL,
      wallet TEXT NOT NULL DEFAULT 'cash' CHECK(wallet IN ('cash', 'gcash', 'maya', 'bank')),
      wallet_id INTEGER REFERENCES user_wallets(id) ON DELETE SET NULL,
      linked_group_id INTEGER REFERENCES groups(id) ON DELETE SET NULL,
      linked_group_tx_id INTEGER REFERENCES group_transactions(id) ON DELETE SET NULL,
      date TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_personal_tx_user_date ON personal_transactions(user_id, date DESC);
    CREATE INDEX IF NOT EXISTS idx_personal_tx_linked_group_tx ON personal_transactions(linked_group_tx_id);

    CREATE TABLE IF NOT EXISTS wallet_transfers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      from_wallet TEXT NOT NULL CHECK(from_wallet IN ('cash', 'gcash', 'maya', 'bank')),
      to_wallet TEXT NOT NULL CHECK(to_wallet IN ('cash', 'gcash', 'maya', 'bank')),
      from_wallet_id INTEGER REFERENCES user_wallets(id) ON DELETE SET NULL,
      to_wallet_id INTEGER REFERENCES user_wallets(id) ON DELETE SET NULL,
      amount REAL NOT NULL CHECK(amount > 0),
      date TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_wallet_transfers_user_date ON wallet_transfers(user_id, date DESC);

    CREATE TABLE IF NOT EXISTS savings_goals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      target_amount REAL NOT NULL CHECK(target_amount > 0),
      saved_amount REAL NOT NULL DEFAULT 0 CHECK(saved_amount >= 0),
      deadline TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_savings_goals_user_id ON savings_goals(user_id);
  `);

  // Safe additive column migrations for existing tables
  const userInfo = await db.execute("PRAGMA table_info(users)");
  const userCols = new Set(userInfo.rows.map((r) => String(r.name)));
  if (!userCols.has("name")) {
    await db.execute("ALTER TABLE users ADD COLUMN name TEXT NOT NULL DEFAULT ''");
  }
  if (!userCols.has("allowance_amount")) {
    await db.execute("ALTER TABLE users ADD COLUMN allowance_amount REAL NOT NULL DEFAULT 0");
  }
  if (!userCols.has("allowance_cycle")) {
    await db.execute("ALTER TABLE users ADD COLUMN allowance_cycle TEXT NOT NULL DEFAULT 'weekly'");
  }
  if (!userCols.has("next_allowance_date")) {
    await db.execute("ALTER TABLE users ADD COLUMN next_allowance_date TEXT");
  }
  if (!userCols.has("token_version")) {
    await db.execute("ALTER TABLE users ADD COLUMN token_version INTEGER NOT NULL DEFAULT 1");
  }
  if (!userCols.has("webhook_token")) {
    await db.execute("ALTER TABLE users ADD COLUMN webhook_token TEXT");
  }
  await db.execute(
    "CREATE UNIQUE INDEX IF NOT EXISTS idx_users_webhook_token ON users(webhook_token) WHERE webhook_token IS NOT NULL"
  );

  const ptInfo = await db.execute("PRAGMA table_info(personal_transactions)");
  const ptCols = new Set(ptInfo.rows.map((r) => String(r.name)));
  if (!ptCols.has("wallet_id")) {
    await db.execute(
      "ALTER TABLE personal_transactions ADD COLUMN wallet_id INTEGER REFERENCES user_wallets(id) ON DELETE SET NULL"
    );
  }
  await db.execute(
    "CREATE INDEX IF NOT EXISTS idx_personal_tx_wallet_id ON personal_transactions(wallet_id)"
  );

  const wtInfo = await db.execute("PRAGMA table_info(wallet_transfers)");
  const wtCols = new Set(wtInfo.rows.map((r) => String(r.name)));
  if (!wtCols.has("from_wallet_id")) {
    await db.execute(
      "ALTER TABLE wallet_transfers ADD COLUMN from_wallet_id INTEGER REFERENCES user_wallets(id) ON DELETE SET NULL"
    );
  }
  if (!wtCols.has("to_wallet_id")) {
    await db.execute(
      "ALTER TABLE wallet_transfers ADD COLUMN to_wallet_id INTEGER REFERENCES user_wallets(id) ON DELETE SET NULL"
    );
  }

  await db.execute(`
    UPDATE users
    SET name = substr(email, 1, instr(email, '@') - 1)
    WHERE name = '' AND instr(email, '@') > 1
  `);

  // Seed default 4 wallets for existing users and backfill wallet_id references safely
  const allUsers = await db.execute("SELECT id FROM users");
  for (const row of allUsers.rows) {
    await ensureDefaultWalletsForUser(Number(row.id), db);
  }

  await db.execute(`
    UPDATE personal_transactions
    SET wallet_id = (
      SELECT uw.id FROM user_wallets uw
      WHERE uw.user_id = personal_transactions.user_id
        AND uw.slug = personal_transactions.wallet
      LIMIT 1
    )
    WHERE wallet_id IS NULL
  `);

  await db.execute(`
    UPDATE wallet_transfers
    SET
      from_wallet_id = COALESCE(from_wallet_id, (
        SELECT uw.id FROM user_wallets uw
        WHERE uw.user_id = wallet_transfers.user_id
          AND uw.slug = wallet_transfers.from_wallet
        LIMIT 1
      )),
      to_wallet_id = COALESCE(to_wallet_id, (
        SELECT uw.id FROM user_wallets uw
        WHERE uw.user_id = wallet_transfers.user_id
          AND uw.slug = wallet_transfers.to_wallet
        LIMIT 1
      ))
    WHERE from_wallet_id IS NULL OR to_wallet_id IS NULL
  `);

  await migrateLegacyData(db);

  await db.execute({
    sql: `
      INSERT INTO _schema_meta (id, version, updated_at)
      VALUES (1, ?, datetime('now'))
      ON CONFLICT(id) DO UPDATE SET version = excluded.version, updated_at = excluded.updated_at
    `,
    args: [SCHEMA_VERSION],
  });
}

export async function initDb(): Promise<void> {
  if (process.env.SKIP_RUNTIME_MIGRATE === "1") return;
  if (!initPromise) {
    initPromise = runMigrations().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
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
