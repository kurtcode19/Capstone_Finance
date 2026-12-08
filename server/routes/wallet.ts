import { Router } from "express";
import type { Client, Row, Transaction } from "@libsql/client";
import {
  addDays,
  addMonths,
  differenceInCalendarDays,
  format,
  isValid,
  parseISO,
} from "date-fns";
import { ensureDefaultWalletsForUser, getDb } from "../db.js";
import { requireAuth, type AuthenticatedRequest } from "../auth.js";
import {
  fromCentavos,
  getTodayInManila,
  isValidDateStr,
  parsePagination,
  parsePositiveId,
  roundMoney,
  toCentavos,
  VALID_WALLETS,
} from "../validators.js";

export const walletRouter = Router();
walletRouter.use(requireAuth);

const VALID_ICON_KEYS = new Set([
  "cash",
  "gcash",
  "maya",
  "gotyme",
  "seabank",
  "bpi",
  "bdo",
  "shopeepay",
  "bank",
  "beep",
  "coinjar",
  "card",
  "scholarship",
]);

const VALID_COLOR_KEYS = new Set([
  "emerald",
  "sky",
  "teal",
  "indigo",
  "amber",
  "rose",
  "violet",
  "orange",
  "cyan",
  "slate",
]);

export interface UserWalletRecord {
  id: number;
  slug: string | null;
  name: string;
  kind: "cash" | "gcash" | "maya" | "bank";
  icon_key: string;
  color_key: string;
  is_archived: boolean;
  sort_order: number;
  balance: number;
}

export interface GroupObligation {
  groupId: number;
  groupName: string;
  role: "treasurer" | "member";
  splitMode: "equal_goal" | "fixed_periodic";
  targetShare: number;
  verifiedPaid: number;
  pendingPaid: number;
  remaining: number;
}

export async function getUserWalletsWithBalances(
  userId: number,
  includeArchived = false,
  options?: {
    executor?: Client | Transaction;
    prefetchedTxRows?: Row[];
    skipEnsureDefaults?: boolean;
  }
): Promise<{
  wallets: UserWalletRecord[];
  walletBreakdown: Record<string, number>;
}> {
  const executor = options?.executor ?? getDb();
  if (!options?.skipEnsureDefaults && !options?.executor) {
    await ensureDefaultWalletsForUser(userId, getDb());
  }

  const [walletsRes, txRows, transferRes] = await Promise.all([
    executor.execute({
      sql: `
        SELECT id, slug, name, kind, icon_key, color_key, is_archived, sort_order
        FROM user_wallets
        WHERE user_id = ?
        ORDER BY is_archived ASC, sort_order ASC, id ASC
      `,
      args: [userId],
    }),
    options?.prefetchedTxRows
      ? Promise.resolve(options.prefetchedTxRows)
      : executor
          .execute({
            sql: "SELECT type, amount, wallet, wallet_id FROM personal_transactions WHERE user_id = ?",
            args: [userId],
          })
          .then((r) => r.rows),
    executor.execute({
      sql: "SELECT from_wallet, to_wallet, from_wallet_id, to_wallet_id, amount FROM wallet_transfers WHERE user_id = ?",
      args: [userId],
    }),
  ]);

  const byId = new Map<number, number>();
  const slugToId = new Map<string, number>();
  const kindToId = new Map<string, number>();

  for (const w of walletsRes.rows) {
    const id = Number(w.id);
    byId.set(id, 0);
    if (w.slug) slugToId.set(String(w.slug).toLowerCase(), id);
    const kind = String(w.kind).toLowerCase();
    if (!kindToId.has(kind)) kindToId.set(kind, id);
  }

  const walletKindCents: Record<string, number> = {
    cash: 0,
    gcash: 0,
    maya: 0,
    bank: 0,
  };

  for (const t of txRows) {
    const cents = toCentavos(Number(t.amount));
    const sign = String(t.type) === "allowance" ? 1 : -1;
    const kind = String(t.wallet || "cash").toLowerCase();
    walletKindCents[kind] = (walletKindCents[kind] || 0) + sign * cents;

    const wid =
      t.wallet_id !== null
        ? Number(t.wallet_id)
        : slugToId.get(kind) ?? kindToId.get(kind) ?? null;
    if (wid !== null && byId.has(wid)) {
      byId.set(wid, (byId.get(wid) || 0) + sign * cents);
    }
  }

  for (const tr of transferRes.rows) {
    const cents = toCentavos(Number(tr.amount));
    const fromKind = String(tr.from_wallet || "cash").toLowerCase();
    const toKind = String(tr.to_wallet || "cash").toLowerCase();
    walletKindCents[fromKind] = (walletKindCents[fromKind] || 0) - cents;
    walletKindCents[toKind] = (walletKindCents[toKind] || 0) + cents;

    const fromId =
      tr.from_wallet_id !== null
        ? Number(tr.from_wallet_id)
        : slugToId.get(fromKind) ?? kindToId.get(fromKind) ?? null;
    const toId =
      tr.to_wallet_id !== null
        ? Number(tr.to_wallet_id)
        : slugToId.get(toKind) ?? kindToId.get(toKind) ?? null;

    if (fromId !== null && byId.has(fromId)) {
      byId.set(fromId, (byId.get(fromId) || 0) - cents);
    }
    if (toId !== null && byId.has(toId)) {
      byId.set(toId, (byId.get(toId) || 0) + cents);
    }
  }

  const wallets: UserWalletRecord[] = [];
  for (const w of walletsRes.rows) {
    const archived = Boolean(Number(w.is_archived || 0));
    if (!includeArchived && archived) continue;
    const id = Number(w.id);
    wallets.push({
      id,
      slug: w.slug === null ? null : String(w.slug),
      name: String(w.name),
      kind: String(w.kind || "cash") as "cash" | "gcash" | "maya" | "bank",
      icon_key: String(w.icon_key || "cash"),
      color_key: String(w.color_key || "emerald"),
      is_archived: archived,
      sort_order: Number(w.sort_order || 0),
      balance: fromCentavos(byId.get(id) || 0),
    });
  }

  const walletBreakdown: Record<string, number> = {};
  for (const [k, cents] of Object.entries(walletKindCents)) {
    walletBreakdown[k] = fromCentavos(cents);
  }

  return { wallets, walletBreakdown };
}

export async function resolveUserWallet(
  userId: number,
  walletIdInput: unknown,
  walletHintInput: unknown
): Promise<{
  id: number;
  name: string;
  kind: "cash" | "gcash" | "maya" | "bank";
  icon_key: string;
  color_key: string;
} | null> {
  const db = getDb();
  await ensureDefaultWalletsForUser(userId, db);

  const parsedId = parsePositiveId(walletIdInput);
  if (parsedId) {
    const res = await db.execute({
      sql: "SELECT id, name, kind, icon_key, color_key FROM user_wallets WHERE id = ? AND user_id = ? LIMIT 1",
      args: [parsedId, userId],
    });
    if (res.rows.length > 0) {
      const r = res.rows[0];
      return {
        id: Number(r.id),
        name: String(r.name),
        kind: String(r.kind) as "cash" | "gcash" | "maya" | "bank",
        icon_key: String(r.icon_key),
        color_key: String(r.color_key),
      };
    }
    return null;
  }

  const hint =
    typeof walletHintInput === "string"
      ? walletHintInput.trim().toLowerCase()
      : "";

  const allRes = await db.execute({
    sql: "SELECT id, slug, name, kind, icon_key, color_key, is_archived FROM user_wallets WHERE user_id = ? ORDER BY is_archived ASC, sort_order ASC, id ASC",
    args: [userId],
  });
  if (allRes.rows.length === 0) return null;

  if (hint) {
    const match =
      allRes.rows.find(
        (r) =>
          (r.slug && String(r.slug).toLowerCase() === hint) ||
          String(r.name).toLowerCase() === hint
      ) ||
      allRes.rows.find(
        (r) =>
          String(r.icon_key).toLowerCase() === hint ||
          String(r.name).toLowerCase().includes(hint)
      ) ||
      allRes.rows.find((r) => String(r.kind).toLowerCase() === hint);

    if (match) {
      return {
        id: Number(match.id),
        name: String(match.name),
        kind: String(match.kind) as "cash" | "gcash" | "maya" | "bank",
        icon_key: String(match.icon_key),
        color_key: String(match.color_key),
      };
    }

    if (!VALID_WALLETS.has(hint)) {
      return null;
    }
  }

  const first = allRes.rows[0];
  return {
    id: Number(first.id),
    name: String(first.name),
    kind: String(first.kind) as "cash" | "gcash" | "maya" | "bank",
    icon_key: String(first.icon_key),
    color_key: String(first.color_key),
  };
}

export async function computeUserObligations(
  userId: number
): Promise<GroupObligation[]> {
  const db = getDb();
  const result = await db.execute({
    sql: `
      SELECT
        gm.id AS member_id,
        gm.group_id,
        gm.role,
        g.name AS group_name,
        g.funding_goal,
        g.split_mode,
        g.periodic_due_amount,
        (SELECT COUNT(*) FROM group_members gm2 WHERE gm2.group_id = gm.group_id) AS member_count,
        COALESCE(SUM(CASE WHEN gt.type = 'contribution' AND gt.status = 'verified' THEN gt.amount ELSE 0 END), 0) AS verified_paid,
        COALESCE(SUM(CASE WHEN gt.type = 'contribution' AND gt.status = 'pending' THEN gt.amount ELSE 0 END), 0) AS pending_paid
      FROM group_members gm
      JOIN groups g ON g.id = gm.group_id
      LEFT JOIN group_transactions gt
        ON gt.group_id = gm.group_id
        AND gt.member_id = gm.id
        AND gt.type = 'contribution'
      WHERE gm.user_id = ?
      GROUP BY gm.id, gm.group_id, gm.role, g.name, g.funding_goal, g.split_mode, g.periodic_due_amount
      ORDER BY g.name ASC
    `,
    args: [userId],
  });

  return result.rows.map((row) => {
    const memberCount = Math.max(1, Number(row.member_count || 1));
    const splitMode = String(row.split_mode || "equal_goal") as
      | "equal_goal"
      | "fixed_periodic";
    const fundingGoal = Number(row.funding_goal || 0);
    const periodicDue = Number(row.periodic_due_amount || 0);

    const targetShareCents = toCentavos(
      splitMode === "fixed_periodic" ? periodicDue : fundingGoal / memberCount
    );
    const verifiedPaidCents = toCentavos(Number(row.verified_paid || 0));
    const pendingPaidCents = toCentavos(Number(row.pending_paid || 0));
    const remainingCents = Math.max(
      0,
      targetShareCents - (verifiedPaidCents + pendingPaidCents)
    );

    return {
      groupId: Number(row.group_id),
      groupName: String(row.group_name),
      role: String(row.role) as "treasurer" | "member",
      splitMode,
      targetShare: fromCentavos(targetShareCents),
      verifiedPaid: fromCentavos(verifiedPaidCents),
      pendingPaid: fromCentavos(pendingPaidCents),
      remaining: fromCentavos(remainingCents),
    };
  });
}

// --- Custom Wallets CRUD + 1-Tap Reconcile ---
walletRouter.get("/wallets", async (req: AuthenticatedRequest, res) => {
  try {
    const includeArchived = req.query.includeArchived === "1";
    const { wallets } = await getUserWalletsWithBalances(
      req.user!.id,
      includeArchived
    );
    res.json(wallets);
  } catch (err: unknown) {
    console.error("Fetch wallets error:", err);
    res.status(500).json({ error: "Failed to load wallets." });
  }
});

walletRouter.post("/wallets", async (req: AuthenticatedRequest, res) => {
  const userId = req.user!.id;
  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  const kind =
    typeof req.body?.kind === "string" &&
    VALID_WALLETS.has(req.body.kind.toLowerCase())
      ? (req.body.kind.toLowerCase() as "cash" | "gcash" | "maya" | "bank")
      : "bank";
  const iconKey =
    typeof req.body?.icon_key === "string" &&
    VALID_ICON_KEYS.has(req.body.icon_key.toLowerCase())
      ? req.body.icon_key.toLowerCase()
      : kind;
  const colorKey =
    typeof req.body?.color_key === "string" &&
    VALID_COLOR_KEYS.has(req.body.color_key.toLowerCase())
      ? req.body.color_key.toLowerCase()
      : "indigo";
  const initialBalance =
    req.body?.initial_balance !== undefined && req.body?.initial_balance !== ""
      ? roundMoney(Number(req.body.initial_balance))
      : 0;

  if (!name || name.length > 40) {
    return res
      .status(400)
      .json({ error: "Wallet name must be 1 to 40 characters." });
  }
  if (!Number.isFinite(initialBalance) || initialBalance < 0) {
    return res
      .status(400)
      .json({ error: "Starting balance cannot be negative." });
  }

  try {
    const db = getDb();
    await ensureDefaultWalletsForUser(userId, db);

    const countRes = await db.execute({
      sql: "SELECT COUNT(*) AS cnt, COALESCE(MAX(sort_order), 0) AS max_sort FROM user_wallets WHERE user_id = ? AND is_archived = 0",
      args: [userId],
    });
    if (Number(countRes.rows[0]?.cnt || 0) >= 20) {
      return res.status(400).json({
        error: "You can have up to 20 active wallets. Archive an unused one first.",
      });
    }
    const nextSort = Number(countRes.rows[0]?.max_sort || 0) + 1;

    const tx = await db.transaction("write");
    try {
      const inserted = await tx.execute({
        sql: `
          INSERT INTO user_wallets (user_id, slug, name, kind, icon_key, color_key, is_archived, sort_order)
          VALUES (?, NULL, ?, ?, ?, ?, 0, ?)
          RETURNING id, slug, name, kind, icon_key, color_key, is_archived, sort_order
        `,
        args: [userId, name, kind, iconKey, colorKey, nextSort],
      });
      const r = inserted.rows[0];
      const walletId = Number(r.id);

      if (initialBalance > 0) {
        await tx.execute({
          sql: `
            INSERT INTO personal_transactions (user_id, type, amount, category, wallet, wallet_id, date, note)
            VALUES (?, 'allowance', ?, 'Opening Balance', ?, ?, ?, ?)
          `,
          args: [
            userId,
            initialBalance,
            kind,
            walletId,
            getTodayInManila(),
            `Opening balance for ${name}`,
          ],
        });
      }

      await tx.commit();
      res.status(201).json({
        id: walletId,
        slug: null,
        name: String(r.name),
        kind: String(r.kind),
        icon_key: String(r.icon_key),
        color_key: String(r.color_key),
        is_archived: false,
        sort_order: Number(r.sort_order),
        balance: initialBalance,
      });
    } catch (innerErr) {
      await tx.rollback();
      throw innerErr;
    }
  } catch (err: unknown) {
    console.error("Create wallet error:", err);
    res.status(500).json({ error: "Failed to create wallet." });
  }
});

walletRouter.patch("/wallets/:id", async (req: AuthenticatedRequest, res) => {
  const walletId = parsePositiveId(req.params.id);
  if (!walletId) return res.status(400).json({ error: "Invalid wallet ID." });

  try {
    const db = getDb();
    const existingRes = await db.execute({
      sql: "SELECT id, name, kind, icon_key, color_key, is_archived FROM user_wallets WHERE id = ? AND user_id = ?",
      args: [walletId, req.user!.id],
    });
    if (existingRes.rows.length === 0) {
      return res.status(404).json({ error: "Wallet not found." });
    }
    const cur = existingRes.rows[0];

    const name =
      typeof req.body?.name === "string" && req.body.name.trim()
        ? req.body.name.trim().slice(0, 40)
        : String(cur.name);
    const kind =
      typeof req.body?.kind === "string" &&
      VALID_WALLETS.has(req.body.kind.toLowerCase())
        ? req.body.kind.toLowerCase()
        : String(cur.kind);
    const iconKey =
      typeof req.body?.icon_key === "string" &&
      VALID_ICON_KEYS.has(req.body.icon_key.toLowerCase())
        ? req.body.icon_key.toLowerCase()
        : String(cur.icon_key);
    const colorKey =
      typeof req.body?.color_key === "string" &&
      VALID_COLOR_KEYS.has(req.body.color_key.toLowerCase())
        ? req.body.color_key.toLowerCase()
        : String(cur.color_key);
    const isArchived =
      req.body?.is_archived !== undefined
        ? req.body.is_archived
          ? 1
          : 0
        : Number(cur.is_archived || 0);

    if (isArchived === 1 && Number(cur.is_archived || 0) === 0) {
      const activeCnt = await db.execute({
        sql: "SELECT COUNT(*) AS cnt FROM user_wallets WHERE user_id = ? AND is_archived = 0",
        args: [req.user!.id],
      });
      if (Number(activeCnt.rows[0]?.cnt || 0) <= 1) {
        return res
          .status(400)
          .json({ error: "Keep at least one active wallet." });
      }
    }

    const updated = await db.execute({
      sql: `
        UPDATE user_wallets
        SET name = ?, kind = ?, icon_key = ?, color_key = ?, is_archived = ?
        WHERE id = ? AND user_id = ?
        RETURNING id, slug, name, kind, icon_key, color_key, is_archived, sort_order
      `,
      args: [name, kind, iconKey, colorKey, isArchived, walletId, req.user!.id],
    });
    const r = updated.rows[0];
    res.json({
      id: Number(r.id),
      slug: r.slug === null ? null : String(r.slug),
      name: String(r.name),
      kind: String(r.kind),
      icon_key: String(r.icon_key),
      color_key: String(r.color_key),
      is_archived: Boolean(Number(r.is_archived || 0)),
      sort_order: Number(r.sort_order || 0),
    });
  } catch (err: unknown) {
    console.error("Update wallet error:", err);
    res.status(500).json({ error: "Failed to update wallet." });
  }
});

walletRouter.delete("/wallets/:id", async (req: AuthenticatedRequest, res) => {
  const walletId = parsePositiveId(req.params.id);
  if (!walletId) return res.status(400).json({ error: "Invalid wallet ID." });

  try {
    const db = getDb();
    const activeCnt = await db.execute({
      sql: "SELECT COUNT(*) AS cnt FROM user_wallets WHERE user_id = ? AND is_archived = 0",
      args: [req.user!.id],
    });
    const targetRes = await db.execute({
      sql: "SELECT is_archived FROM user_wallets WHERE id = ? AND user_id = ?",
      args: [walletId, req.user!.id],
    });
    if (targetRes.rows.length === 0) {
      return res.status(404).json({ error: "Wallet not found." });
    }
    if (
      Number(targetRes.rows[0].is_archived || 0) === 0 &&
      Number(activeCnt.rows[0]?.cnt || 0) <= 1
    ) {
      return res
        .status(400)
        .json({ error: "You must keep at least one active wallet." });
    }

    const usageRes = await db.execute({
      sql: `
        SELECT
          (SELECT COUNT(*) FROM personal_transactions WHERE user_id = ? AND wallet_id = ?) +
          (SELECT COUNT(*) FROM wallet_transfers WHERE user_id = ? AND (from_wallet_id = ? OR to_wallet_id = ?)) AS cnt
      `,
      args: [req.user!.id, walletId, req.user!.id, walletId, walletId],
    });

    if (Number(usageRes.rows[0]?.cnt || 0) > 0) {
      // Preserve historical ledger references by archiving instead of hard deleting
      await db.execute({
        sql: "UPDATE user_wallets SET is_archived = 1 WHERE id = ? AND user_id = ?",
        args: [walletId, req.user!.id],
      });
      return res.json({ success: true, archived: true });
    }

    await db.execute({
      sql: "DELETE FROM user_wallets WHERE id = ? AND user_id = ?",
      args: [walletId, req.user!.id],
    });
    res.json({ success: true, archived: false });
  } catch (err: unknown) {
    console.error("Delete wallet error:", err);
    res.status(500).json({ error: "Failed to remove wallet." });
  }
});

// 1-Tap Balance Sync (Reconcile real balance with tracked balance)
walletRouter.post(
  "/wallets/:id/reconcile",
  async (req: AuthenticatedRequest, res) => {
    const walletId = parsePositiveId(req.params.id);
    if (!walletId) return res.status(400).json({ error: "Invalid wallet ID." });

    const targetBalance = roundMoney(Number(req.body?.targetBalance));
    const note =
      typeof req.body?.note === "string" && req.body.note.trim()
        ? req.body.note.trim().slice(0, 200)
        : "Balance sync adjustment";

    if (!Number.isFinite(targetBalance)) {
      return res
        .status(400)
        .json({ error: "Please enter a valid target balance." });
    }

    try {
      const db = getDb();
      await ensureDefaultWalletsForUser(req.user!.id, db);
      const tx = await db.transaction("write");
      try {
        const { wallets } = await getUserWalletsWithBalances(req.user!.id, true, {
          executor: tx,
          skipEnsureDefaults: true,
        });
        const target = wallets.find((w) => w.id === walletId);
        if (!target) {
          await tx.rollback();
          return res.status(404).json({ error: "Wallet not found." });
        }

        const currentCents = toCentavos(target.balance);
        const targetCents = toCentavos(targetBalance);
        const deltaCents = targetCents - currentCents;

        if (deltaCents === 0) {
          await tx.commit();
          return res.json({
            adjusted: false,
            delta: 0,
            newBalance: fromCentavos(currentCents),
          });
        }

        const type = deltaCents > 0 ? "allowance" : "expense";
        const amount = fromCentavos(Math.abs(deltaCents));

        await tx.execute({
          sql: `
            INSERT INTO personal_transactions (user_id, type, amount, category, wallet, wallet_id, date, note)
            VALUES (?, ?, ?, 'Balance Sync', ?, ?, ?, ?)
          `,
          args: [
            req.user!.id,
            type,
            amount,
            target.kind,
            target.id,
            getTodayInManila(),
            note,
          ],
        });

        await tx.commit();
        res.status(201).json({
          adjusted: true,
          delta: fromCentavos(deltaCents),
          newBalance: fromCentavos(targetCents),
        });
      } catch (innerErr) {
        await tx.rollback();
        throw innerErr;
      }
    } catch (err: unknown) {
      console.error("Reconcile wallet error:", err);
      res.status(500).json({ error: "Failed to sync wallet balance." });
    }
  }
);

walletRouter.get("/summary", async (req: AuthenticatedRequest, res) => {
  const userId = req.user!.id;
  try {
    const db = getDb();
    await ensureDefaultWalletsForUser(userId, db);

    const [userRes, txRes, goalsRes, obligations] = await Promise.all([
      db.execute({
        sql: "SELECT allowance_amount, allowance_cycle, next_allowance_date FROM users WHERE id = ?",
        args: [userId],
      }),
      db.execute({
        sql: "SELECT type, amount, category, date, wallet, wallet_id FROM personal_transactions WHERE user_id = ?",
        args: [userId],
      }),
      db.execute({
        sql: "SELECT COALESCE(SUM(saved_amount), 0) AS total_saved FROM savings_goals WHERE user_id = ?",
        args: [userId],
      }),
      computeUserObligations(userId),
    ]);

    const walletState = await getUserWalletsWithBalances(userId, false, {
      prefetchedTxRows: txRes.rows,
      skipEnsureDefaults: true,
    });

    let totalInflowCents = 0;
    let totalOutflowCents = 0;
    const categoryCents: Record<string, number> = {};
    const dailySpendCents = new Map<string, { label: string; cents: number }>();

    for (const t of txRes.rows) {
      const cents = toCentavos(Number(t.amount));
      const type = String(t.type);

      if (type === "allowance") {
        totalInflowCents += cents;
      } else {
        totalOutflowCents += cents;
        const cat = String(t.category || "Personal");
        categoryCents[cat] = (categoryCents[cat] || 0) + cents;

        const dateStr = String(t.date || "");
        const parsed = dateStr ? parseISO(dateStr) : null;
        if (parsed && isValid(parsed)) {
          const iso = format(parsed, "yyyy-MM-dd");
          const label = format(parsed, "MMM dd");
          const prev = dailySpendCents.get(iso);
          dailySpendCents.set(iso, {
            label,
            cents: (prev?.cents || 0) + cents,
          });
        }
      }
    }

    const totalInflow = fromCentavos(totalInflowCents);
    const totalOutflow = fromCentavos(totalOutflowCents);
    const personalBalanceCents = totalInflowCents - totalOutflowCents;
    const ringFencedSavingsCents = toCentavos(
      Number(goalsRes.rows[0]?.total_saved || 0)
    );
    const pendingGroupObligationsCents = obligations.reduce(
      (s, o) => s + toCentavos(o.remaining),
      0
    );

    const personalBalance = fromCentavos(personalBalanceCents);
    const ringFencedSavings = fromCentavos(ringFencedSavingsCents);
    const pendingGroupObligations = fromCentavos(pendingGroupObligationsCents);

    const userRow = userRes.rows[0];
    const nextAllowanceDate = userRow?.next_allowance_date
      ? String(userRow.next_allowance_date)
      : null;

    let daysUntilNextAllowance = 7;
    let isAllowanceOverdue = false;
    if (nextAllowanceDate && isValidDateStr(nextAllowanceDate)) {
      const today = parseISO(getTodayInManila());
      const diff = differenceInCalendarDays(parseISO(nextAllowanceDate), today);
      if (diff <= 0) {
        isAllowanceOverdue = diff < 0;
        daysUntilNextAllowance = 1;
      } else {
        daysUntilNextAllowance = diff;
      }
    }

    const freeCashCents =
      personalBalanceCents -
      ringFencedSavingsCents -
      pendingGroupObligationsCents;
    const dailySafeToSpend = Math.max(
      0,
      fromCentavos(Math.round(freeCashCents / Math.max(1, daysUntilNextAllowance)))
    );

    const categoryBreakdown = Object.entries(categoryCents)
      .map(([category, cents]) => ({ category, amount: fromCentavos(cents) }))
      .sort((a, b) => b.amount - a.amount);

    const dailySpendTrend = [...dailySpendCents.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-14)
      .map(([, v]) => ({ date: v.label, amount: fromCentavos(v.cents) }));

    res.json({
      personalBalance,
      totalInflow,
      totalOutflow,
      walletBreakdown: walletState.walletBreakdown,
      wallets: walletState.wallets,
      ringFencedSavings,
      pendingGroupObligations,
      daysUntilNextAllowance,
      isAllowanceOverdue,
      nextAllowanceDate,
      allowanceAmount: Number(userRow?.allowance_amount || 0),
      allowanceCycle: String(userRow?.allowance_cycle || "weekly"),
      dailySafeToSpend,
      categoryBreakdown,
      dailySpendTrend,
      obligations,
    });
  } catch (err: unknown) {
    console.error("Wallet summary error:", err);
    res.status(500).json({ error: "Failed to load wallet summary." });
  }
});

walletRouter.get("/obligations", async (req: AuthenticatedRequest, res) => {
  try {
    const obligations = await computeUserObligations(req.user!.id);
    res.json(obligations);
  } catch (err: unknown) {
    console.error("Wallet obligations error:", err);
    res.status(500).json({ error: "Failed to load shared fund obligations." });
  }
});

walletRouter.get("/transactions", async (req: AuthenticatedRequest, res) => {
  try {
    const db = getDb();
    const { limit, offset } = parsePagination(
      req.query as Record<string, unknown>
    );
    const limitClause = limit !== null ? " LIMIT ? OFFSET ?" : "";
    const args: (number | string)[] = [req.user!.id];
    if (limit !== null) {
      args.push(limit, offset);
    }

    const result = await db.execute({
      sql: `
        SELECT
          pt.id,
          pt.user_id,
          pt.type,
          pt.amount,
          pt.category,
          pt.wallet,
          pt.wallet_id,
          uw.name AS wallet_name,
          uw.icon_key AS wallet_icon,
          uw.color_key AS wallet_color,
          pt.linked_group_id,
          pt.linked_group_tx_id,
          g.name AS linked_group_name,
          pt.date,
          pt.note
        FROM personal_transactions pt
        LEFT JOIN user_wallets uw ON uw.id = pt.wallet_id
        LEFT JOIN groups g ON g.id = pt.linked_group_id
        WHERE pt.user_id = ?
        ORDER BY pt.date DESC, pt.id DESC${limitClause}
      `,
      args,
    });

    const items = result.rows.map((r) => ({
      id: Number(r.id),
      type: String(r.type) as "allowance" | "expense" | "group_transfer",
      amount: Number(r.amount),
      category: String(r.category),
      wallet: String(r.wallet) as "cash" | "gcash" | "maya" | "bank",
      wallet_id: r.wallet_id === null ? null : Number(r.wallet_id),
      wallet_name: r.wallet_name === null ? null : String(r.wallet_name),
      wallet_icon: r.wallet_icon === null ? null : String(r.wallet_icon),
      wallet_color: r.wallet_color === null ? null : String(r.wallet_color),
      linked_group_id:
        r.linked_group_id === null ? null : Number(r.linked_group_id),
      linked_group_tx_id:
        r.linked_group_tx_id === null ? null : Number(r.linked_group_tx_id),
      linked_group_name:
        r.linked_group_name === null ? null : String(r.linked_group_name),
      date: String(r.date),
      note: String(r.note || ""),
    }));

    res.json(items);
  } catch (err: unknown) {
    console.error("Fetch personal transactions error:", err);
    res.status(500).json({ error: "Failed to load personal transactions." });
  }
});

walletRouter.post("/transactions", async (req: AuthenticatedRequest, res) => {
  const type = req.body?.type;
  const amount = roundMoney(Number(req.body?.amount));
  const category =
    typeof req.body?.category === "string" && req.body.category.trim()
      ? req.body.category.trim().slice(0, 80)
      : type === "allowance"
        ? "Allowance"
        : "Personal";
  const date = typeof req.body?.date === "string" ? req.body.date.trim() : "";
  const note =
    typeof req.body?.note === "string" ? req.body.note.trim().slice(0, 300) : "";

  if (type !== "allowance" && type !== "expense") {
    return res
      .status(400)
      .json({ error: "Type must be 'allowance' or 'expense'." });
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    return res.status(400).json({ error: "Amount must be a positive number." });
  }
  if (!isValidDateStr(date)) {
    return res
      .status(400)
      .json({ error: "Date must be in YYYY-MM-DD format." });
  }

  try {
    const resolved = await resolveUserWallet(
      req.user!.id,
      req.body?.wallet_id,
      req.body?.wallet ?? "cash"
    );
    if (!resolved) {
      return res.status(400).json({ error: "Please select a valid wallet." });
    }

    const db = getDb();
    const inserted = await db.execute({
      sql: `
        INSERT INTO personal_transactions (user_id, type, amount, category, wallet, wallet_id, date, note)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        RETURNING id, type, amount, category, wallet, wallet_id, linked_group_id, linked_group_tx_id, date, note
      `,
      args: [
        req.user!.id,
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
      id: Number(r.id),
      type: String(r.type),
      amount: Number(r.amount),
      category: String(r.category),
      wallet: String(r.wallet),
      wallet_id: Number(r.wallet_id),
      wallet_name: resolved.name,
      wallet_icon: resolved.icon_key,
      wallet_color: resolved.color_key,
      linked_group_id: null,
      linked_group_tx_id: null,
      linked_group_name: null,
      date: String(r.date),
      note: String(r.note || ""),
    });
  } catch (err: unknown) {
    console.error("Create personal tx error:", err);
    res.status(500).json({ error: "Failed to record transaction." });
  }
});

// Bulk import (from Smart Receipt Paste / CSV upload)
walletRouter.post(
  "/transactions/bulk",
  async (req: AuthenticatedRequest, res) => {
    const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
    if (rawItems.length === 0) {
      return res.status(400).json({ error: "No transactions to import." });
    }
    if (rawItems.length > 100) {
      return res
        .status(400)
        .json({ error: "Import up to 100 transactions per batch." });
    }

    try {
      const db = getDb();
      await ensureDefaultWalletsForUser(req.user!.id, db);
      const userWalletsRes = await db.execute({
        sql: "SELECT id, slug, name, kind, icon_key, color_key, is_archived FROM user_wallets WHERE user_id = ? ORDER BY is_archived ASC, sort_order ASC, id ASC",
        args: [req.user!.id],
      });
      const userWallets = userWalletsRes.rows.map((r) => ({
        id: Number(r.id),
        slug: r.slug === null ? null : String(r.slug).toLowerCase(),
        name: String(r.name),
        nameLower: String(r.name).toLowerCase(),
        kind: String(r.kind) as "cash" | "gcash" | "maya" | "bank",
        iconLower: String(r.icon_key).toLowerCase(),
      }));
      const walletById = new Map(userWallets.map((w) => [w.id, w]));

      const matchWalletInMemory = (walletIdInput: unknown, walletHintInput: unknown) => {
        const parsedId = parsePositiveId(walletIdInput);
        if (parsedId) return walletById.get(parsedId) ?? null;
        const hint =
          typeof walletHintInput === "string"
            ? walletHintInput.trim().toLowerCase()
            : "";
        if (hint) {
          const found =
            userWallets.find((w) => w.slug === hint || w.nameLower === hint) ||
            userWallets.find((w) => w.iconLower === hint || w.nameLower.includes(hint)) ||
            userWallets.find((w) => w.kind === hint);
          if (found) return found;
          if (!VALID_WALLETS.has(hint)) return null;
        }
        return userWallets[0] ?? null;
      };

      const prepared: {
        type: "allowance" | "expense";
        amount: number;
        category: string;
        kind: "cash" | "gcash" | "maya" | "bank";
        walletId: number;
        date: string;
        note: string;
      }[] = [];

      for (const item of rawItems) {
        const type = item?.type === "allowance" ? "allowance" : "expense";
        const amount = roundMoney(Number(item?.amount));
        const date =
          typeof item?.date === "string" && isValidDateStr(item.date.trim())
            ? item.date.trim()
            : getTodayInManila();
        const category =
          typeof item?.category === "string" && item.category.trim()
            ? item.category.trim().slice(0, 80)
            : type === "allowance"
              ? "Allowance"
              : "Personal";
        const note =
          typeof item?.note === "string"
            ? item.note.trim().slice(0, 300)
            : "";

        if (!Number.isFinite(amount) || amount <= 0) continue;

        const resolved = matchWalletInMemory(
          item?.wallet_id,
          item?.wallet ?? "cash"
        );
        if (!resolved) continue;

        prepared.push({
          type,
          amount,
          category,
          kind: resolved.kind,
          walletId: resolved.id,
          date,
          note,
        });
      }

      if (prepared.length === 0) {
        return res
          .status(400)
          .json({ error: "No valid transactions found to import." });
      }

      await db.batch(
        prepared.map((p) => ({
          sql: `
            INSERT INTO personal_transactions (user_id, type, amount, category, wallet, wallet_id, date, note)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          `,
          args: [
            req.user!.id,
            p.type,
            p.amount,
            p.category,
            p.kind,
            p.walletId,
            p.date,
            p.note,
          ],
        })),
        "write"
      );
      res.status(201).json({ imported: prepared.length });
    } catch (err: unknown) {
      console.error("Bulk import error:", err);
      res.status(500).json({ error: "Failed to import transactions." });
    }
  }
);

walletRouter.patch(
  "/transactions/:id",
  async (req: AuthenticatedRequest, res) => {
    const id = parsePositiveId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid transaction ID." });

    const type = req.body?.type;
    const amount = roundMoney(Number(req.body?.amount));
    const category =
      typeof req.body?.category === "string" && req.body.category.trim()
        ? req.body.category.trim().slice(0, 80)
        : "Personal";
    const date = typeof req.body?.date === "string" ? req.body.date.trim() : "";
    const note =
      typeof req.body?.note === "string"
        ? req.body.note.trim().slice(0, 300)
        : "";

    if (
      type !== "allowance" &&
      type !== "expense" &&
      type !== "group_transfer"
    ) {
      return res.status(400).json({ error: "Invalid transaction type." });
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      return res
        .status(400)
        .json({ error: "Amount must be a positive number." });
    }
    if (!isValidDateStr(date)) {
      return res
        .status(400)
        .json({ error: "Date must be in YYYY-MM-DD format." });
    }

    try {
      const resolved = await resolveUserWallet(
        req.user!.id,
        req.body?.wallet_id,
        req.body?.wallet ?? "cash"
      );
      if (!resolved) {
        return res.status(400).json({ error: "Invalid wallet." });
      }

      const db = getDb();
      const existingRes = await db.execute({
        sql: "SELECT type, linked_group_tx_id FROM personal_transactions WHERE id = ? AND user_id = ?",
        args: [id, req.user!.id],
      });
      if (existingRes.rows.length === 0) {
        return res.status(404).json({ error: "Transaction not found." });
      }

      const existingType = String(existingRes.rows[0].type);
      const linkedGroupTxId =
        existingRes.rows[0].linked_group_tx_id === null
          ? null
          : Number(existingRes.rows[0].linked_group_tx_id);

      if (existingType === "group_transfer") {
        if (type !== "group_transfer") {
          return res.status(400).json({
            error: "Shared fund transfers cannot be converted to another type.",
          });
        }

        if (linkedGroupTxId !== null) {
          const tx = await db.transaction("write");
          try {
            const linkedRes = await tx.execute({
              sql: "SELECT status FROM group_transactions WHERE id = ?",
              args: [linkedGroupTxId],
            });
            if (linkedRes.rows.length > 0) {
              if (String(linkedRes.rows[0].status) !== "pending") {
                await tx.rollback();
                return res.status(403).json({
                  error:
                    "Verified shared fund transfers cannot be edited from your personal wallet. Ask the treasurer to edit it in the shared ledger.",
                });
              }
              const gUpdated = await tx.execute({
                sql: `
                  UPDATE group_transactions
                  SET amount = ?, date = ?, description = ?
                  WHERE id = ? AND status = 'pending'
                `,
                args: [
                  amount,
                  date,
                  note || `Contribution via ${resolved.name}`,
                  linkedGroupTxId,
                ],
              });
              if ((gUpdated.rowsAffected ?? 0) === 0) {
                await tx.rollback();
                return res.status(403).json({
                  error:
                    "This transfer was verified concurrently and cannot be edited from your personal wallet.",
                });
              }
            }

            const updated = await tx.execute({
              sql: `
                UPDATE personal_transactions
                SET amount = ?, wallet = ?, wallet_id = ?, date = ?, note = ?
                WHERE id = ? AND user_id = ?
                RETURNING id, type, amount, category, wallet, wallet_id, linked_group_id, linked_group_tx_id, date, note
              `,
              args: [
                amount,
                resolved.kind,
                resolved.id,
                date,
                note,
                id,
                req.user!.id,
              ],
            });
            await tx.commit();
            const r = updated.rows[0];
            return res.json({
              id: Number(r.id),
              type: String(r.type),
              amount: Number(r.amount),
              category: String(r.category),
              wallet: String(r.wallet),
              wallet_id: Number(r.wallet_id),
              wallet_name: resolved.name,
              wallet_icon: resolved.icon_key,
              wallet_color: resolved.color_key,
              linked_group_id:
                r.linked_group_id === null ? null : Number(r.linked_group_id),
              linked_group_tx_id:
                r.linked_group_tx_id === null
                  ? null
                  : Number(r.linked_group_tx_id),
              date: String(r.date),
              note: String(r.note || ""),
            });
          } catch (innerErr) {
            await tx.rollback();
            throw innerErr;
          }
        }
      } else if (type === "group_transfer") {
        return res.status(400).json({
          error: "Use 'Pay fund' to create a linked shared fund transfer.",
        });
      }

      const updated = await db.execute({
        sql: `
          UPDATE personal_transactions
          SET type = ?, amount = ?, category = ?, wallet = ?, wallet_id = ?, date = ?, note = ?
          WHERE id = ? AND user_id = ?
          RETURNING id, type, amount, category, wallet, wallet_id, linked_group_id, linked_group_tx_id, date, note
        `,
        args: [
          type,
          amount,
          category,
          resolved.kind,
          resolved.id,
          date,
          note,
          id,
          req.user!.id,
        ],
      });
      if (updated.rows.length === 0) {
        return res.status(404).json({ error: "Transaction not found." });
      }
      const r = updated.rows[0];
      res.json({
        id: Number(r.id),
        type: String(r.type),
        amount: Number(r.amount),
        category: String(r.category),
        wallet: String(r.wallet),
        wallet_id: Number(r.wallet_id),
        wallet_name: resolved.name,
        wallet_icon: resolved.icon_key,
        wallet_color: resolved.color_key,
        linked_group_id:
          r.linked_group_id === null ? null : Number(r.linked_group_id),
        linked_group_tx_id:
          r.linked_group_tx_id === null ? null : Number(r.linked_group_tx_id),
        date: String(r.date),
        note: String(r.note || ""),
      });
    } catch (err: unknown) {
      console.error("Update personal tx error:", err);
      res.status(500).json({ error: "Failed to update transaction." });
    }
  }
);

walletRouter.delete(
  "/transactions/:id",
  async (req: AuthenticatedRequest, res) => {
    const id = parsePositiveId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid transaction ID." });

    try {
      const db = getDb();
      const existingRes = await db.execute({
        sql: "SELECT type, linked_group_tx_id FROM personal_transactions WHERE id = ? AND user_id = ?",
        args: [id, req.user!.id],
      });
      if (existingRes.rows.length === 0) {
        return res.status(404).json({ error: "Transaction not found." });
      }

      const linkedGroupTxId =
        existingRes.rows[0].linked_group_tx_id === null
          ? null
          : Number(existingRes.rows[0].linked_group_tx_id);

      if (linkedGroupTxId !== null) {
        const tx = await db.transaction("write");
        try {
          const linkedRes = await tx.execute({
            sql: "SELECT status FROM group_transactions WHERE id = ?",
            args: [linkedGroupTxId],
          });
          if (
            linkedRes.rows.length > 0 &&
            String(linkedRes.rows[0].status) !== "pending"
          ) {
            await tx.rollback();
            return res.status(403).json({
              error:
                "Verified shared fund transfers cannot be deleted from your personal wallet. Ask the treasurer to remove it in the shared ledger.",
            });
          }

          await tx.execute({
            sql: "DELETE FROM personal_transactions WHERE id = ? AND user_id = ?",
            args: [id, req.user!.id],
          });

          if (linkedRes.rows.length > 0) {
            const gDel = await tx.execute({
              sql: "DELETE FROM group_transactions WHERE id = ? AND status = 'pending'",
              args: [linkedGroupTxId],
            });
            if ((gDel.rowsAffected ?? 0) === 0) {
              await tx.rollback();
              return res.status(403).json({
                error:
                  "This transfer was verified concurrently and cannot be deleted from your personal wallet.",
              });
            }
          }

          await tx.commit();
          return res.json({ success: true });
        } catch (innerErr) {
          await tx.rollback();
          throw innerErr;
        }
      }

      const result = await db.execute({
        sql: "DELETE FROM personal_transactions WHERE id = ? AND user_id = ?",
        args: [id, req.user!.id],
      });
      if ((result.rowsAffected ?? 0) === 0) {
        return res.status(404).json({ error: "Transaction not found." });
      }
      res.json({ success: true });
    } catch (err: unknown) {
      console.error("Delete personal tx error:", err);
      res.status(500).json({ error: "Failed to delete transaction." });
    }
  }
);

walletRouter.post(
  "/quick-allowance",
  async (req: AuthenticatedRequest, res) => {
    const userId = req.user!.id;

    try {
      const resolved = await resolveUserWallet(
        userId,
        req.body?.wallet_id,
        req.body?.wallet ?? "cash"
      );
      if (!resolved) {
        return res.status(400).json({ error: "Invalid wallet." });
      }

      const db = getDb();
      const userRes = await db.execute({
        sql: "SELECT allowance_amount, allowance_cycle FROM users WHERE id = ?",
        args: [userId],
      });
      if (userRes.rows.length === 0) {
        return res.status(404).json({ error: "User not found." });
      }

      const configuredAmount = Number(userRes.rows[0].allowance_amount || 0);
      const amount = roundMoney(
        req.body?.amount ? Number(req.body.amount) : configuredAmount
      );
      const cycle = String(userRes.rows[0].allowance_cycle || "weekly");

      if (!Number.isFinite(amount) || amount <= 0) {
        return res.status(400).json({
          error: "Set your recurring allowance amount in Pockets & Goals first.",
        });
      }

      const dateStr = getTodayInManila();
      const todayDate = parseISO(dateStr);
      const nextDate =
        cycle === "monthly"
          ? format(addMonths(todayDate, 1), "yyyy-MM-dd")
          : cycle === "biweekly"
            ? format(addDays(todayDate, 14), "yyyy-MM-dd")
            : format(addDays(todayDate, 7), "yyyy-MM-dd");

      const note =
        typeof req.body?.note === "string" && req.body.note.trim()
          ? req.body.note.trim().slice(0, 300)
          : `${cycle.charAt(0).toUpperCase() + cycle.slice(1)} allowance`;

      const tx = await db.transaction("write");
      try {
        const inserted = await tx.execute({
          sql: `
            INSERT INTO personal_transactions (user_id, type, amount, category, wallet, wallet_id, date, note)
            VALUES (?, 'allowance', ?, 'Allowance', ?, ?, ?, ?)
            RETURNING id, type, amount, category, wallet, wallet_id, date, note
          `,
          args: [userId, amount, resolved.kind, resolved.id, dateStr, note],
        });

        await tx.execute({
          sql: "UPDATE users SET next_allowance_date = ? WHERE id = ?",
          args: [nextDate, userId],
        });

        await tx.commit();
        const r = inserted.rows[0];
        res.status(201).json({
          transaction: {
            id: Number(r.id),
            type: String(r.type),
            amount: Number(r.amount),
            category: String(r.category),
            wallet: String(r.wallet),
            wallet_id: Number(r.wallet_id),
            wallet_name: resolved.name,
            date: String(r.date),
            note: String(r.note || ""),
          },
          nextAllowanceDate: nextDate,
        });
      } catch (innerErr) {
        await tx.rollback();
        throw innerErr;
      }
    } catch (err: unknown) {
      console.error("Quick allowance error:", err);
      res.status(500).json({ error: "Failed to log allowance." });
    }
  }
);

// --- Wallet-to-Wallet Transfers ---
walletRouter.get("/transfers", async (req: AuthenticatedRequest, res) => {
  try {
    const db = getDb();
    const result = await db.execute({
      sql: `
        SELECT
          wt.id,
          wt.from_wallet,
          wt.to_wallet,
          wt.from_wallet_id,
          wt.to_wallet_id,
          fw.name AS from_wallet_name,
          tw.name AS to_wallet_name,
          wt.amount,
          wt.date,
          wt.note
        FROM wallet_transfers wt
        LEFT JOIN user_wallets fw ON fw.id = wt.from_wallet_id
        LEFT JOIN user_wallets tw ON tw.id = wt.to_wallet_id
        WHERE wt.user_id = ?
        ORDER BY wt.date DESC, wt.id DESC
      `,
      args: [req.user!.id],
    });
    res.json(
      result.rows.map((r) => ({
        id: Number(r.id),
        from_wallet: String(r.from_wallet) as "cash" | "gcash" | "maya" | "bank",
        to_wallet: String(r.to_wallet) as "cash" | "gcash" | "maya" | "bank",
        from_wallet_id:
          r.from_wallet_id === null ? null : Number(r.from_wallet_id),
        to_wallet_id: r.to_wallet_id === null ? null : Number(r.to_wallet_id),
        from_wallet_name:
          r.from_wallet_name === null
            ? String(r.from_wallet).toUpperCase()
            : String(r.from_wallet_name),
        to_wallet_name:
          r.to_wallet_name === null
            ? String(r.to_wallet).toUpperCase()
            : String(r.to_wallet_name),
        amount: Number(r.amount),
        date: String(r.date),
        note: String(r.note || ""),
      }))
    );
  } catch (err: unknown) {
    console.error("Fetch wallet transfers error:", err);
    res.status(500).json({ error: "Failed to load wallet transfers." });
  }
});

walletRouter.post("/transfers", async (req: AuthenticatedRequest, res) => {
  const amount = roundMoney(Number(req.body?.amount));
  const date =
    typeof req.body?.date === "string" && req.body.date.trim()
      ? req.body.date.trim()
      : getTodayInManila();
  const note =
    typeof req.body?.note === "string" ? req.body.note.trim().slice(0, 300) : "";

  if (!Number.isFinite(amount) || amount <= 0) {
    return res.status(400).json({ error: "Amount must be a positive number." });
  }
  if (!isValidDateStr(date)) {
    return res
      .status(400)
      .json({ error: "Date must be in YYYY-MM-DD format." });
  }

  try {
    const [fromResolved, toResolved] = await Promise.all([
      resolveUserWallet(
        req.user!.id,
        req.body?.from_wallet_id,
        req.body?.from_wallet
      ),
      resolveUserWallet(
        req.user!.id,
        req.body?.to_wallet_id,
        req.body?.to_wallet
      ),
    ]);

    if (!fromResolved || !toResolved) {
      return res
        .status(400)
        .json({ error: "Source and destination wallets must be valid." });
    }
    if (fromResolved.id === toResolved.id) {
      return res.status(400).json({
        error: "Choose two different wallets to transfer between.",
      });
    }

    const db = getDb();
    const inserted = await db.execute({
      sql: `
        INSERT INTO wallet_transfers
          (user_id, from_wallet, to_wallet, from_wallet_id, to_wallet_id, amount, date, note)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        RETURNING id, from_wallet, to_wallet, from_wallet_id, to_wallet_id, amount, date, note
      `,
      args: [
        req.user!.id,
        fromResolved.kind,
        toResolved.kind,
        fromResolved.id,
        toResolved.id,
        amount,
        date,
        note,
      ],
    });
    const r = inserted.rows[0];
    res.status(201).json({
      id: Number(r.id),
      from_wallet: String(r.from_wallet),
      to_wallet: String(r.to_wallet),
      from_wallet_id: Number(r.from_wallet_id),
      to_wallet_id: Number(r.to_wallet_id),
      from_wallet_name: fromResolved.name,
      to_wallet_name: toResolved.name,
      amount: Number(r.amount),
      date: String(r.date),
      note: String(r.note || ""),
    });
  } catch (err: unknown) {
    console.error("Create wallet transfer error:", err);
    res.status(500).json({ error: "Failed to move funds between wallets." });
  }
});

walletRouter.delete("/transfers/:id", async (req: AuthenticatedRequest, res) => {
  const id = parsePositiveId(req.params.id);
  if (!id) return res.status(400).json({ error: "Invalid transfer ID." });

  try {
    const db = getDb();
    const result = await db.execute({
      sql: "DELETE FROM wallet_transfers WHERE id = ? AND user_id = ?",
      args: [id, req.user!.id],
    });
    if ((result.rowsAffected ?? 0) === 0) {
      return res.status(404).json({ error: "Transfer not found." });
    }
    res.json({ success: true });
  } catch (err: unknown) {
    console.error("Delete wallet transfer error:", err);
    res.status(500).json({ error: "Failed to delete transfer." });
  }
});

// --- Savings Goals ---
walletRouter.get("/savings-goals", async (req: AuthenticatedRequest, res) => {
  try {
    const db = getDb();
    const result = await db.execute({
      sql: "SELECT id, title, target_amount, saved_amount, deadline FROM savings_goals WHERE user_id = ? ORDER BY id ASC",
      args: [req.user!.id],
    });
    res.json(
      result.rows.map((r) => ({
        id: Number(r.id),
        title: String(r.title),
        target_amount: Number(r.target_amount),
        saved_amount: Number(r.saved_amount || 0),
        deadline: r.deadline === null ? null : String(r.deadline),
      }))
    );
  } catch (err: unknown) {
    console.error("Fetch savings goals error:", err);
    res.status(500).json({ error: "Failed to load savings goals." });
  }
});

walletRouter.post("/savings-goals", async (req: AuthenticatedRequest, res) => {
  const title =
    typeof req.body?.title === "string" ? req.body.title.trim() : "";
  const targetAmount = roundMoney(Number(req.body?.target_amount));
  const savedAmount = roundMoney(Number(req.body?.saved_amount || 0));
  const deadline =
    typeof req.body?.deadline === "string" && req.body.deadline.trim()
      ? req.body.deadline.trim()
      : null;

  if (!title || title.length > 100) {
    return res
      .status(400)
      .json({ error: "Goal title must be 1 to 100 characters." });
  }
  if (!Number.isFinite(targetAmount) || targetAmount <= 0) {
    return res.status(400).json({ error: "Target amount must be positive." });
  }
  if (!Number.isFinite(savedAmount) || savedAmount < 0) {
    return res.status(400).json({ error: "Saved amount cannot be negative." });
  }
  if (deadline && !isValidDateStr(deadline)) {
    return res
      .status(400)
      .json({ error: "Deadline must be in YYYY-MM-DD format." });
  }

  try {
    const db = getDb();
    const result = await db.execute({
      sql: `
        INSERT INTO savings_goals (user_id, title, target_amount, saved_amount, deadline)
        VALUES (?, ?, ?, ?, ?)
        RETURNING id, title, target_amount, saved_amount, deadline
      `,
      args: [req.user!.id, title, targetAmount, savedAmount, deadline],
    });
    const r = result.rows[0];
    res.status(201).json({
      id: Number(r.id),
      title: String(r.title),
      target_amount: Number(r.target_amount),
      saved_amount: Number(r.saved_amount || 0),
      deadline: r.deadline === null ? null : String(r.deadline),
    });
  } catch (err: unknown) {
    console.error("Create savings goal error:", err);
    res.status(500).json({ error: "Failed to create savings goal." });
  }
});

walletRouter.patch(
  "/savings-goals/:id",
  async (req: AuthenticatedRequest, res) => {
    const id = parsePositiveId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid goal ID." });

    const title =
      typeof req.body?.title === "string" ? req.body.title.trim() : "";
    const targetAmount = roundMoney(Number(req.body?.target_amount));
    const savedAmount = roundMoney(Number(req.body?.saved_amount));
    const deadline =
      typeof req.body?.deadline === "string" && req.body.deadline.trim()
        ? req.body.deadline.trim()
        : null;

    if (!title || title.length > 100) {
      return res
        .status(400)
        .json({ error: "Goal title must be 1 to 100 characters." });
    }
    if (!Number.isFinite(targetAmount) || targetAmount <= 0) {
      return res
        .status(400)
        .json({ error: "Target amount must be positive." });
    }
    if (!Number.isFinite(savedAmount) || savedAmount < 0) {
      return res
        .status(400)
        .json({ error: "Saved amount cannot be negative." });
    }
    if (deadline && !isValidDateStr(deadline)) {
      return res
        .status(400)
        .json({ error: "Deadline must be in YYYY-MM-DD format." });
    }

    try {
      const db = getDb();
      const result = await db.execute({
        sql: `
          UPDATE savings_goals
          SET title = ?, target_amount = ?, saved_amount = ?, deadline = ?
          WHERE id = ? AND user_id = ?
          RETURNING id, title, target_amount, saved_amount, deadline
        `,
        args: [title, targetAmount, savedAmount, deadline, id, req.user!.id],
      });
      if (result.rows.length === 0) {
        return res.status(404).json({ error: "Savings goal not found." });
      }
      const r = result.rows[0];
      res.json({
        id: Number(r.id),
        title: String(r.title),
        target_amount: Number(r.target_amount),
        saved_amount: Number(r.saved_amount || 0),
        deadline: r.deadline === null ? null : String(r.deadline),
      });
    } catch (err: unknown) {
      console.error("Update savings goal error:", err);
      res.status(500).json({ error: "Failed to update savings goal." });
    }
  }
);

walletRouter.delete(
  "/savings-goals/:id",
  async (req: AuthenticatedRequest, res) => {
    const id = parsePositiveId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid goal ID." });

    try {
      const db = getDb();
      const result = await db.execute({
        sql: "DELETE FROM savings_goals WHERE id = ? AND user_id = ?",
        args: [id, req.user!.id],
      });
      if ((result.rowsAffected ?? 0) === 0) {
        return res.status(404).json({ error: "Savings goal not found." });
      }
      res.json({ success: true });
    } catch (err: unknown) {
      console.error("Delete savings goal error:", err);
      res.status(500).json({ error: "Failed to delete savings goal." });
    }
  }
);

// --- Atomic Cross-Ledger Contribution Transfer ---
walletRouter.post(
  "/contribute-to-group",
  async (req: AuthenticatedRequest, res) => {
    const userId = req.user!.id;
    const groupId = parsePositiveId(req.body?.groupId);
    const amount = roundMoney(Number(req.body?.amount));
    const date =
      typeof req.body?.date === "string" && req.body.date.trim()
        ? req.body.date.trim()
        : getTodayInManila();
    const proofRef =
      typeof req.body?.proofRef === "string" && req.body.proofRef.trim()
        ? req.body.proofRef.trim().slice(0, 120)
        : null;
    const note =
      typeof req.body?.note === "string"
        ? req.body.note.trim().slice(0, 300)
        : "";

    if (!groupId) {
      return res
        .status(400)
        .json({ error: "Please select a valid shared fund." });
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      return res
        .status(400)
        .json({ error: "Amount must be a positive number." });
    }
    if (!isValidDateStr(date)) {
      return res
        .status(400)
        .json({ error: "Date must be in YYYY-MM-DD format." });
    }

    try {
      const resolved = await resolveUserWallet(
        userId,
        req.body?.wallet_id,
        req.body?.wallet ?? "gcash"
      );
      if (!resolved) {
        return res.status(400).json({ error: "Invalid payment wallet." });
      }

      const db = getDb();
      const memberRes = await db.execute({
        sql: `
          SELECT gm.id AS member_id, gm.role, g.name AS group_name
          FROM group_members gm
          JOIN groups g ON g.id = gm.group_id
          WHERE gm.group_id = ? AND gm.user_id = ?
        `,
        args: [groupId, userId],
      });

      if (memberRes.rows.length === 0) {
        return res
          .status(403)
          .json({ error: "You are not a member of this shared fund." });
      }

      const memberId = Number(memberRes.rows[0].member_id);
      const role = String(memberRes.rows[0].role);
      const groupName = String(memberRes.rows[0].group_name);
      const status = role === "treasurer" ? "verified" : "pending";
      const personalNote = note || `Contribution to ${groupName}`;
      const groupDesc = note || `Contribution via ${resolved.name}`;

      const tx = await db.transaction("write");
      try {
        const groupInsert = await tx.execute({
          sql: `
            INSERT INTO group_transactions
              (group_id, member_id, type, amount, category, status, proof_ref, date, description, created_by_user_id)
            VALUES (?, ?, 'contribution', ?, 'Weekly Share', ?, ?, ?, ?, ?)
            RETURNING id, status
          `,
          args: [
            groupId,
            memberId,
            amount,
            status,
            proofRef,
            date,
            groupDesc,
            userId,
          ],
        });
        const groupTxId = Number(groupInsert.rows[0].id);

        const personalInsert = await tx.execute({
          sql: `
            INSERT INTO personal_transactions
              (user_id, type, amount, category, wallet, wallet_id, linked_group_id, linked_group_tx_id, date, note)
            VALUES (?, 'group_transfer', ?, 'Shared Fund', ?, ?, ?, ?, ?, ?)
            RETURNING id
          `,
          args: [
            userId,
            amount,
            resolved.kind,
            resolved.id,
            groupId,
            groupTxId,
            date,
            personalNote,
          ],
        });

        await tx.commit();

        res.status(201).json({
          personalTransactionId: Number(personalInsert.rows[0].id),
          groupTransactionId: groupTxId,
          status,
          groupName,
        });
      } catch (innerErr) {
        await tx.rollback();
        throw innerErr;
      }
    } catch (err: unknown) {
      console.error("Cross-ledger transfer error:", err);
      res
        .status(500)
        .json({ error: "Failed to complete shared fund transfer." });
    }
  }
);
