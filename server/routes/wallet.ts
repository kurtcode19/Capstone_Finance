import { Router } from "express";
import {
  addDays,
  addMonths,
  differenceInCalendarDays,
  format,
  isValid,
  parseISO,
} from "date-fns";
import { getDb } from "../db.js";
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

export async function computeUserObligations(
  userId: number
): Promise<GroupObligation[]> {
  const db = getDb();
  // Single aggregated query — eliminates N+1 per-group queries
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

walletRouter.get("/summary", async (req: AuthenticatedRequest, res) => {
  const userId = req.user!.id;
  try {
    const db = getDb();
    const [userRes, txRes, transferRes, goalsRes, obligations] =
      await Promise.all([
        db.execute({
          sql: "SELECT allowance_amount, allowance_cycle, next_allowance_date FROM users WHERE id = ?",
          args: [userId],
        }),
        db.execute({
          sql: "SELECT type, amount, category, wallet, date FROM personal_transactions WHERE user_id = ?",
          args: [userId],
        }),
        db.execute({
          sql: "SELECT from_wallet, to_wallet, amount FROM wallet_transfers WHERE user_id = ?",
          args: [userId],
        }),
        db.execute({
          sql: "SELECT COALESCE(SUM(saved_amount), 0) AS total_saved FROM savings_goals WHERE user_id = ?",
          args: [userId],
        }),
        computeUserObligations(userId),
      ]);

    const walletCents: Record<string, number> = {
      cash: 0,
      gcash: 0,
      maya: 0,
      bank: 0,
    };

    let totalInflowCents = 0;
    let totalOutflowCents = 0;
    const categoryCents: Record<string, number> = {};
    const dailySpendCents = new Map<string, { label: string; cents: number }>();

    for (const t of txRes.rows) {
      const cents = toCentavos(Number(t.amount));
      const type = String(t.type);
      const wallet = String(t.wallet || "cash");

      if (type === "allowance") {
        totalInflowCents += cents;
        walletCents[wallet] = (walletCents[wallet] || 0) + cents;
      } else {
        totalOutflowCents += cents;
        walletCents[wallet] = (walletCents[wallet] || 0) - cents;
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

    // Apply internal wallet-to-wallet transfers (shifts pocket balances without distorting inflow/outflow)
    for (const tr of transferRes.rows) {
      const cents = toCentavos(Number(tr.amount));
      const fromW = String(tr.from_wallet);
      const toW = String(tr.to_wallet);
      walletCents[fromW] = (walletCents[fromW] || 0) - cents;
      walletCents[toW] = (walletCents[toW] || 0) + cents;
    }

    const totalInflow = fromCentavos(totalInflowCents);
    const totalOutflow = fromCentavos(totalOutflowCents);
    const walletBreakdown: Record<string, number> = {};
    for (const key of Object.keys(walletCents)) {
      walletBreakdown[key] = fromCentavos(walletCents[key]);
    }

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
      walletBreakdown,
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
    res.status(500).json({ error: "Failed to load group obligations." });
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
          pt.linked_group_id,
          pt.linked_group_tx_id,
          g.name AS linked_group_name,
          pt.date,
          pt.note
        FROM personal_transactions pt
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
  const wallet =
    typeof req.body?.wallet === "string"
      ? req.body.wallet.toLowerCase()
      : "cash";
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
  if (!VALID_WALLETS.has(wallet)) {
    return res
      .status(400)
      .json({ error: "Wallet must be cash, gcash, maya, or bank." });
  }
  if (!isValidDateStr(date)) {
    return res
      .status(400)
      .json({ error: "Date must be in YYYY-MM-DD format." });
  }

  try {
    const db = getDb();
    const inserted = await db.execute({
      sql: `
        INSERT INTO personal_transactions (user_id, type, amount, category, wallet, date, note)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        RETURNING id, type, amount, category, wallet, linked_group_id, linked_group_tx_id, date, note
      `,
      args: [req.user!.id, type, amount, category, wallet, date, note],
    });
    const r = inserted.rows[0];
    res.status(201).json({
      id: Number(r.id),
      type: String(r.type),
      amount: Number(r.amount),
      category: String(r.category),
      wallet: String(r.wallet),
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

walletRouter.patch(
  "/transactions/:id",
  async (req: AuthenticatedRequest, res) => {
    const id = parsePositiveId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid transaction ID." });

    const type = req.body?.type;
    const amount = roundMoney(Number(req.body?.amount));
    const wallet =
      typeof req.body?.wallet === "string"
        ? req.body.wallet.toLowerCase()
        : "cash";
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
    if (!VALID_WALLETS.has(wallet)) {
      return res.status(400).json({ error: "Invalid wallet." });
    }
    if (!isValidDateStr(date)) {
      return res
        .status(400)
        .json({ error: "Date must be in YYYY-MM-DD format." });
    }

    try {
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
            error: "Group transfers cannot be converted to another type.",
          });
        }

        if (linkedGroupTxId !== null) {
          const linkedRes = await db.execute({
            sql: "SELECT status FROM group_transactions WHERE id = ?",
            args: [linkedGroupTxId],
          });
          if (
            linkedRes.rows.length > 0 &&
            String(linkedRes.rows[0].status) === "verified"
          ) {
            return res.status(403).json({
              error:
                "Verified group transfers cannot be edited from your personal wallet. Ask the treasurer to edit it in the group ledger.",
            });
          }

          // Sync pending group transfer across both ledgers atomically
          const tx = await db.transaction("write");
          try {
            const updated = await tx.execute({
              sql: `
                UPDATE personal_transactions
                SET amount = ?, wallet = ?, date = ?, note = ?
                WHERE id = ? AND user_id = ?
                RETURNING id, type, amount, category, wallet, linked_group_id, linked_group_tx_id, date, note
              `,
              args: [amount, wallet, date, note, id, req.user!.id],
            });
            await tx.execute({
              sql: `
                UPDATE group_transactions
                SET amount = ?, date = ?, description = ?
                WHERE id = ? AND status = 'pending'
              `,
              args: [
                amount,
                date,
                note || `Contribution via ${wallet.toUpperCase()}`,
                linkedGroupTxId,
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
          error: "Use 'Pay group' to create a linked group transfer.",
        });
      }

      const updated = await db.execute({
        sql: `
          UPDATE personal_transactions
          SET type = ?, amount = ?, category = ?, wallet = ?, date = ?, note = ?
          WHERE id = ? AND user_id = ?
          RETURNING id, type, amount, category, wallet, linked_group_id, linked_group_tx_id, date, note
        `,
        args: [type, amount, category, wallet, date, note, id, req.user!.id],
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
        const linkedRes = await db.execute({
          sql: "SELECT status FROM group_transactions WHERE id = ?",
          args: [linkedGroupTxId],
        });
        if (
          linkedRes.rows.length > 0 &&
          String(linkedRes.rows[0].status) === "verified"
        ) {
          return res.status(403).json({
            error:
              "Verified group transfers cannot be deleted from your personal wallet. Ask the treasurer to remove it in the group ledger.",
          });
        }

        // Delete both personal transfer and its pending group contribution atomically
        const tx = await db.transaction("write");
        try {
          await tx.execute({
            sql: "DELETE FROM personal_transactions WHERE id = ? AND user_id = ?",
            args: [id, req.user!.id],
          });
          await tx.execute({
            sql: "DELETE FROM group_transactions WHERE id = ? AND status = 'pending'",
            args: [linkedGroupTxId],
          });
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
    const wallet =
      typeof req.body?.wallet === "string"
        ? req.body.wallet.toLowerCase()
        : "cash";
    if (!VALID_WALLETS.has(wallet)) {
      return res.status(400).json({ error: "Invalid wallet." });
    }

    try {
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
            INSERT INTO personal_transactions (user_id, type, amount, category, wallet, date, note)
            VALUES (?, 'allowance', ?, 'Allowance', ?, ?, ?)
            RETURNING id, type, amount, category, wallet, date, note
          `,
          args: [userId, amount, wallet, dateStr, note],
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
        SELECT id, from_wallet, to_wallet, amount, date, note
        FROM wallet_transfers
        WHERE user_id = ?
        ORDER BY date DESC, id DESC
      `,
      args: [req.user!.id],
    });
    res.json(
      result.rows.map((r) => ({
        id: Number(r.id),
        from_wallet: String(r.from_wallet) as "cash" | "gcash" | "maya" | "bank",
        to_wallet: String(r.to_wallet) as "cash" | "gcash" | "maya" | "bank",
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
  const fromWallet =
    typeof req.body?.from_wallet === "string"
      ? req.body.from_wallet.toLowerCase()
      : "";
  const toWallet =
    typeof req.body?.to_wallet === "string"
      ? req.body.to_wallet.toLowerCase()
      : "";
  const amount = roundMoney(Number(req.body?.amount));
  const date =
    typeof req.body?.date === "string" && req.body.date.trim()
      ? req.body.date.trim()
      : getTodayInManila();
  const note =
    typeof req.body?.note === "string" ? req.body.note.trim().slice(0, 300) : "";

  if (!VALID_WALLETS.has(fromWallet) || !VALID_WALLETS.has(toWallet)) {
    return res
      .status(400)
      .json({ error: "Source and destination wallets must be valid." });
  }
  if (fromWallet === toWallet) {
    return res.status(400).json({
      error: "Choose two different wallets to transfer between.",
    });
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
    const db = getDb();
    const inserted = await db.execute({
      sql: `
        INSERT INTO wallet_transfers (user_id, from_wallet, to_wallet, amount, date, note)
        VALUES (?, ?, ?, ?, ?, ?)
        RETURNING id, from_wallet, to_wallet, amount, date, note
      `,
      args: [req.user!.id, fromWallet, toWallet, amount, date, note],
    });
    const r = inserted.rows[0];
    res.status(201).json({
      id: Number(r.id),
      from_wallet: String(r.from_wallet),
      to_wallet: String(r.to_wallet),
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
    const wallet =
      typeof req.body?.wallet === "string"
        ? req.body.wallet.toLowerCase()
        : "gcash";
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
      return res.status(400).json({ error: "Please select a valid group." });
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      return res
        .status(400)
        .json({ error: "Amount must be a positive number." });
    }
    if (!VALID_WALLETS.has(wallet)) {
      return res.status(400).json({ error: "Invalid payment wallet." });
    }
    if (!isValidDateStr(date)) {
      return res
        .status(400)
        .json({ error: "Date must be in YYYY-MM-DD format." });
    }

    try {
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
          .json({ error: "You are not a member of this group." });
      }

      const memberId = Number(memberRes.rows[0].member_id);
      const role = String(memberRes.rows[0].role);
      const groupName = String(memberRes.rows[0].group_name);
      const status = role === "treasurer" ? "verified" : "pending";
      const personalNote = note || `Contribution to ${groupName}`;
      const groupDesc = note || `Contribution via ${wallet.toUpperCase()}`;

      const tx = await db.transaction("write");
      try {
        const groupInsert = await tx.execute({
          sql: `
            INSERT INTO group_transactions
              (group_id, member_id, type, amount, category, status, proof_ref, date, description, created_by_user_id)
            VALUES (?, ?, 'contribution', ?, 'Weekly Contribution', ?, ?, ?, ?, ?)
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
              (user_id, type, amount, category, wallet, linked_group_id, linked_group_tx_id, date, note)
            VALUES (?, 'group_transfer', ?, 'Group Contribution', ?, ?, ?, ?, ?)
            RETURNING id
          `,
          args: [userId, amount, wallet, groupId, groupTxId, date, personalNote],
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
        .json({ error: "Failed to complete group contribution transfer." });
    }
  }
);
