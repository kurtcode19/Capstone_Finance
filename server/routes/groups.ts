import { Router, type Response } from "express";
import { format, isValid, parseISO, startOfMonth, startOfWeek } from "date-fns";
import { generateInviteCode, getDb } from "../db.ts";
import { requireAuth, type AuthenticatedRequest } from "../auth.ts";
import {
  isSafeHttpUrl,
  isValidDateStr,
  parsePositiveId,
  VALID_SPLIT_MODES,
} from "../validators.ts";

export const groupsRouter = Router();
groupsRouter.use(requireAuth);

interface GroupMembership {
  memberId: number;
  role: "treasurer" | "member";
  displayName: string;
}

async function getMembership(
  groupId: number,
  userId: number
): Promise<GroupMembership | null> {
  const db = getDb();
  const res = await db.execute({
    sql: "SELECT id, role, display_name FROM group_members WHERE group_id = ? AND user_id = ?",
    args: [groupId, userId],
  });
  if (res.rows.length === 0) return null;
  return {
    memberId: Number(res.rows[0].id),
    role: String(res.rows[0].role) as "treasurer" | "member",
    displayName: String(res.rows[0].display_name),
  };
}

async function requireMember(
  req: AuthenticatedRequest,
  res: Response
): Promise<{ groupId: number; membership: GroupMembership } | null> {
  const groupId = parsePositiveId(req.params.groupId);
  if (!groupId) {
    res.status(400).json({ error: "Invalid group ID." });
    return null;
  }
  const membership = await getMembership(groupId, req.user!.id);
  if (!membership) {
    res.status(403).json({ error: "You do not have access to this group." });
    return null;
  }
  return { groupId, membership };
}

// --- List & Create / Join Groups ---
groupsRouter.get("/", async (req: AuthenticatedRequest, res) => {
  try {
    const db = getDb();
    const result = await db.execute({
      sql: `
        SELECT
          g.id,
          g.name,
          g.invite_code,
          g.funding_goal,
          g.split_mode,
          g.periodic_due_amount,
          gm.role,
          (SELECT COUNT(*) FROM group_members gm2 WHERE gm2.group_id = g.id) AS member_count,
          (SELECT COALESCE(SUM(CASE WHEN type = 'contribution' AND status = 'verified' THEN amount WHEN type = 'expense' THEN -amount ELSE 0 END), 0)
           FROM group_transactions gt WHERE gt.group_id = g.id) AS balance,
          (SELECT COUNT(*) FROM group_transactions gt2 WHERE gt2.group_id = g.id AND gt2.status = 'pending') AS pending_count
        FROM group_members gm
        JOIN groups g ON g.id = gm.group_id
        WHERE gm.user_id = ?
        ORDER BY g.id ASC
      `,
      args: [req.user!.id],
    });

    res.json(
      result.rows.map((r) => ({
        id: Number(r.id),
        name: String(r.name),
        invite_code: String(r.invite_code),
        funding_goal: Number(r.funding_goal || 0),
        split_mode: String(r.split_mode || "equal_goal"),
        periodic_due_amount: Number(r.periodic_due_amount || 0),
        role: String(r.role) as "treasurer" | "member",
        member_count: Number(r.member_count || 1),
        balance: Number(r.balance || 0),
        pending_count: Number(r.pending_count || 0),
      }))
    );
  } catch (err: any) {
    console.error("List groups error:", err);
    res.status(500).json({ error: "Failed to load groups." });
  }
});

groupsRouter.post("/", async (req: AuthenticatedRequest, res) => {
  const userId = req.user!.id;
  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  const fundingGoal = Number(req.body?.funding_goal ?? 10000);
  const splitMode =
    typeof req.body?.split_mode === "string" ? req.body.split_mode : "equal_goal";
  const periodicDueAmount = Number(req.body?.periodic_due_amount ?? 0);

  if (!name || name.length > 100) {
    return res.status(400).json({ error: "Group name must be 1 to 100 characters." });
  }
  if (!Number.isFinite(fundingGoal) || fundingGoal < 0) {
    return res.status(400).json({ error: "Funding goal must be zero or positive." });
  }
  if (!VALID_SPLIT_MODES.has(splitMode)) {
    return res.status(400).json({ error: "Invalid split mode." });
  }
  if (!Number.isFinite(periodicDueAmount) || periodicDueAmount < 0) {
    return res.status(400).json({ error: "Periodic due must be zero or positive." });
  }

  try {
    const db = getDb();
    const userRes = await db.execute({
      sql: "SELECT name, email FROM users WHERE id = ?",
      args: [userId],
    });
    const displayName =
      String(userRes.rows[0]?.name || "").trim() ||
      String(userRes.rows[0]?.email || req.user!.email).split("@")[0];

    let inviteCode = generateInviteCode();
    for (let i = 0; i < 5; i++) {
      const check = await db.execute({
        sql: "SELECT id FROM groups WHERE invite_code = ?",
        args: [inviteCode],
      });
      if (check.rows.length === 0) break;
      inviteCode = generateInviteCode();
    }

    const tx = await db.transaction("write");
    try {
      const groupRes = await tx.execute({
        sql: `
          INSERT INTO groups (name, invite_code, funding_goal, split_mode, periodic_due_amount, created_by)
          VALUES (?, ?, ?, ?, ?, ?)
          RETURNING id, name, invite_code, funding_goal, split_mode, periodic_due_amount
        `,
        args: [name, inviteCode, fundingGoal, splitMode, periodicDueAmount, userId],
      });
      const g = groupRes.rows[0];
      const groupId = Number(g.id);

      await tx.execute({
        sql: `
          INSERT INTO group_members (group_id, user_id, display_name, role)
          VALUES (?, ?, ?, 'treasurer')
        `,
        args: [groupId, userId, displayName],
      });

      await tx.commit();

      res.status(201).json({
        id: groupId,
        name: String(g.name),
        invite_code: String(g.invite_code),
        funding_goal: Number(g.funding_goal),
        split_mode: String(g.split_mode),
        periodic_due_amount: Number(g.periodic_due_amount),
        role: "treasurer",
        member_count: 1,
        balance: 0,
        pending_count: 0,
      });
    } catch (innerErr) {
      await tx.rollback();
      throw innerErr;
    }
  } catch (err: any) {
    console.error("Create group error:", err);
    res.status(500).json({ error: "Failed to create group." });
  }
});

groupsRouter.post("/join", async (req: AuthenticatedRequest, res) => {
  const userId = req.user!.id;
  const inviteCode =
    typeof req.body?.inviteCode === "string"
      ? req.body.inviteCode.trim().toUpperCase()
      : "";

  if (!inviteCode || inviteCode.length < 4) {
    return res.status(400).json({ error: "Please enter a valid invite code." });
  }

  try {
    const db = getDb();
    const groupRes = await db.execute({
      sql: "SELECT id, name, invite_code, funding_goal, split_mode, periodic_due_amount FROM groups WHERE invite_code = ?",
      args: [inviteCode],
    });
    if (groupRes.rows.length === 0) {
      return res.status(404).json({ error: "No group found with that invite code." });
    }
    const g = groupRes.rows[0];
    const groupId = Number(g.id);

    const existing = await getMembership(groupId, userId);
    if (existing) {
      return res.json({
        id: groupId,
        name: String(g.name),
        role: existing.role,
        alreadyMember: true,
      });
    }

    const userRes = await db.execute({
      sql: "SELECT name, email FROM users WHERE id = ?",
      args: [userId],
    });
    const displayName =
      String(userRes.rows[0]?.name || "").trim() ||
      String(userRes.rows[0]?.email || req.user!.email).split("@")[0];

    // Attach to an unlinked member row with matching name if one exists
    const unlinked = await db.execute({
      sql: "SELECT id FROM group_members WHERE group_id = ? AND user_id IS NULL AND lower(display_name) = lower(?) LIMIT 1",
      args: [groupId, displayName],
    });

    if (unlinked.rows.length > 0) {
      await db.execute({
        sql: "UPDATE group_members SET user_id = ? WHERE id = ?",
        args: [userId, Number(unlinked.rows[0].id)],
      });
    } else {
      await db.execute({
        sql: "INSERT INTO group_members (group_id, user_id, display_name, role) VALUES (?, ?, ?, 'member')",
        args: [groupId, userId, displayName],
      });
    }

    res.status(201).json({
      id: groupId,
      name: String(g.name),
      role: "member",
      alreadyMember: false,
    });
  } catch (err: any) {
    console.error("Join group error:", err);
    res.status(500).json({ error: "Failed to join group." });
  }
});

groupsRouter.patch("/:groupId", async (req: AuthenticatedRequest, res) => {
  const ctx = await requireMember(req, res);
  if (!ctx) return;
  if (ctx.membership.role !== "treasurer") {
    return res.status(403).json({ error: "Only treasurers can update group settings." });
  }

  try {
    const db = getDb();
    const existing = await db.execute({
      sql: "SELECT name, funding_goal, split_mode, periodic_due_amount FROM groups WHERE id = ?",
      args: [ctx.groupId],
    });
    if (existing.rows.length === 0) {
      return res.status(404).json({ error: "Group not found." });
    }
    const cur = existing.rows[0];

    const name =
      typeof req.body?.name === "string" && req.body.name.trim()
        ? req.body.name.trim().slice(0, 100)
        : String(cur.name);
    const fundingGoal =
      req.body?.funding_goal !== undefined
        ? Number(req.body.funding_goal)
        : Number(cur.funding_goal);
    const splitMode =
      typeof req.body?.split_mode === "string" && VALID_SPLIT_MODES.has(req.body.split_mode)
        ? req.body.split_mode
        : String(cur.split_mode);
    const periodicDue =
      req.body?.periodic_due_amount !== undefined
        ? Number(req.body.periodic_due_amount)
        : Number(cur.periodic_due_amount);

    if (!Number.isFinite(fundingGoal) || fundingGoal < 0) {
      return res.status(400).json({ error: "Funding goal must be zero or positive." });
    }
    if (!Number.isFinite(periodicDue) || periodicDue < 0) {
      return res.status(400).json({ error: "Periodic due must be zero or positive." });
    }

    const updated = await db.execute({
      sql: `
        UPDATE groups
        SET name = ?, funding_goal = ?, split_mode = ?, periodic_due_amount = ?
        WHERE id = ?
        RETURNING id, name, invite_code, funding_goal, split_mode, periodic_due_amount
      `,
      args: [name, fundingGoal, splitMode, periodicDue, ctx.groupId],
    });
    const r = updated.rows[0];
    res.json({
      id: Number(r.id),
      name: String(r.name),
      invite_code: String(r.invite_code),
      funding_goal: Number(r.funding_goal),
      split_mode: String(r.split_mode),
      periodic_due_amount: Number(r.periodic_due_amount),
    });
  } catch (err: any) {
    console.error("Update group error:", err);
    res.status(500).json({ error: "Failed to update group settings." });
  }
});

// --- Group Overview & Analytics ---
groupsRouter.get("/:groupId/overview", async (req: AuthenticatedRequest, res) => {
  const ctx = await requireMember(req, res);
  if (!ctx) return;

  try {
    const db = getDb();
    const [groupRes, membersRes, txRes] = await Promise.all([
      db.execute({
        sql: "SELECT id, name, invite_code, funding_goal, split_mode, periodic_due_amount FROM groups WHERE id = ?",
        args: [ctx.groupId],
      }),
      db.execute({
        sql: "SELECT id, user_id, display_name, role FROM group_members WHERE group_id = ? ORDER BY display_name ASC",
        args: [ctx.groupId],
      }),
      db.execute({
        sql: `
          SELECT gt.type, gt.amount, gt.member_id, gt.category, gt.status, gt.date, gm.display_name AS member_name
          FROM group_transactions gt
          LEFT JOIN group_members gm ON gm.id = gt.member_id
          WHERE gt.group_id = ?
        `,
        args: [ctx.groupId],
      }),
    ]);

    const g = groupRes.rows[0];
    let totalContributions = 0;
    let pendingContributions = 0;
    let pendingCount = 0;
    let totalExpenses = 0;

    const memberStatsMap: Record<string, number> = {};
    const expenseCategoryMap: Record<string, number> = {};
    const dailyTrendMap = new Map<string, { label: string; amount: number }>();
    const weeklyTrendMap = new Map<string, { label: string; amount: number }>();
    const monthlyTrendMap = new Map<string, { label: string; amount: number }>();
    const memberDailyMap = new Map<string, { label: string; members: Record<string, number> }>();

    for (const m of membersRes.rows) {
      memberStatsMap[String(m.display_name)] = 0;
    }

    for (const t of txRes.rows) {
      const amount = Number(t.amount);
      const type = String(t.type);
      const status = String(t.status || "verified");

      if (type === "contribution") {
        if (status === "pending") {
          pendingContributions += amount;
          pendingCount += 1;
          continue;
        }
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

    res.json({
      group: {
        id: Number(g.id),
        name: String(g.name),
        invite_code: String(g.invite_code),
        funding_goal: Number(g.funding_goal || 0),
        split_mode: String(g.split_mode || "equal_goal"),
        periodic_due_amount: Number(g.periodic_due_amount || 0),
        role: ctx.membership.role,
        member_count: membersRes.rows.length,
      },
      stats: {
        totalContributions,
        pendingContributions,
        pendingCount,
        totalExpenses,
        balance: totalContributions - totalExpenses,
        fundingGoal: Number(g.funding_goal || 0),
        splitMode: String(g.split_mode || "equal_goal"),
        periodicDueAmount: Number(g.periodic_due_amount || 0),
        memberStats: Object.entries(memberStatsMap).map(([name, total_contribution]) => ({
          name,
          total_contribution,
        })),
        categoryBreakdown: Object.entries(expenseCategoryMap)
          .map(([category, amount]) => ({ category, amount }))
          .sort((a, b) => b.amount - a.amount),
        dailyTrend: [...dailyTrendMap.entries()]
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([, v]) => ({ date: v.label, amount: v.amount })),
        weeklyTrend: [...weeklyTrendMap.entries()]
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([, v]) => ({ week: v.label, amount: v.amount })),
        monthlyTrend: [...monthlyTrendMap.entries()]
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([, v]) => ({ month: v.label, amount: v.amount })),
        memberDailyStats: [...memberDailyMap.entries()]
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([, v]) => ({ date: v.label, ...v.members })),
      },
    });
  } catch (err: any) {
    console.error("Group overview error:", err);
    res.status(500).json({ error: "Failed to load group overview." });
  }
});

// --- Group Members ---
groupsRouter.get("/:groupId/members", async (req: AuthenticatedRequest, res) => {
  const ctx = await requireMember(req, res);
  if (!ctx) return;

  try {
    const db = getDb();
    const result = await db.execute({
      sql: `
        SELECT gm.id, gm.group_id, gm.user_id, gm.display_name, gm.role, u.email
        FROM group_members gm
        LEFT JOIN users u ON u.id = gm.user_id
        WHERE gm.group_id = ?
        ORDER BY gm.role DESC, gm.display_name ASC
      `,
      args: [ctx.groupId],
    });
    res.json(
      result.rows.map((r) => ({
        id: Number(r.id),
        group_id: Number(r.group_id),
        user_id: r.user_id === null ? null : Number(r.user_id),
        display_name: String(r.display_name),
        role: String(r.role) as "treasurer" | "member",
        email: r.email === null ? null : String(r.email),
      }))
    );
  } catch (err: any) {
    console.error("Group members error:", err);
    res.status(500).json({ error: "Failed to load members." });
  }
});

groupsRouter.post("/:groupId/members", async (req: AuthenticatedRequest, res) => {
  const ctx = await requireMember(req, res);
  if (!ctx) return;
  const displayName =
    typeof req.body?.display_name === "string"
      ? req.body.display_name.trim()
      : typeof req.body?.name === "string"
        ? req.body.name.trim()
        : "";
  if (!displayName || displayName.length > 100) {
    return res.status(400).json({ error: "Member name must be 1 to 100 characters." });
  }

  try {
    const db = getDb();
    const inserted = await db.execute({
      sql: `
        INSERT INTO group_members (group_id, user_id, display_name, role)
        VALUES (?, NULL, ?, 'member')
        RETURNING id, group_id, user_id, display_name, role
      `,
      args: [ctx.groupId, displayName],
    });
    const r = inserted.rows[0];
    res.status(201).json({
      id: Number(r.id),
      group_id: Number(r.group_id),
      user_id: null,
      display_name: String(r.display_name),
      role: String(r.role),
      email: null,
    });
  } catch (err: any) {
    console.error("Add group member error:", err);
    res.status(500).json({ error: "Failed to add member." });
  }
});

groupsRouter.put("/:groupId/members/:id", async (req: AuthenticatedRequest, res) => {
  const ctx = await requireMember(req, res);
  if (!ctx) return;
  const id = parsePositiveId(req.params.id);
  if (!id) return res.status(400).json({ error: "Invalid member ID." });

  const displayName =
    typeof req.body?.display_name === "string"
      ? req.body.display_name.trim()
      : typeof req.body?.name === "string"
        ? req.body.name.trim()
        : "";
  if (!displayName || displayName.length > 100) {
    return res.status(400).json({ error: "Member name must be 1 to 100 characters." });
  }

  try {
    const db = getDb();
    const updated = await db.execute({
      sql: `
        UPDATE group_members SET display_name = ?
        WHERE id = ? AND group_id = ?
        RETURNING id, group_id, user_id, display_name, role
      `,
      args: [displayName, id, ctx.groupId],
    });
    if (updated.rows.length === 0) {
      return res.status(404).json({ error: "Member not found." });
    }
    const r = updated.rows[0];
    res.json({
      id: Number(r.id),
      group_id: Number(r.group_id),
      user_id: r.user_id === null ? null : Number(r.user_id),
      display_name: String(r.display_name),
      role: String(r.role),
    });
  } catch (err: any) {
    console.error("Rename group member error:", err);
    res.status(500).json({ error: "Failed to update member." });
  }
});

groupsRouter.delete("/:groupId/members/:id", async (req: AuthenticatedRequest, res) => {
  const ctx = await requireMember(req, res);
  if (!ctx) return;
  if (ctx.membership.role !== "treasurer") {
    return res.status(403).json({ error: "Only treasurers can remove members." });
  }
  const id = parsePositiveId(req.params.id);
  if (!id) return res.status(400).json({ error: "Invalid member ID." });
  if (id === ctx.membership.memberId) {
    return res.status(400).json({ error: "You cannot remove yourself from the group." });
  }

  try {
    const db = getDb();
    await db.execute({
      sql: "UPDATE group_transactions SET member_id = NULL WHERE group_id = ? AND member_id = ?",
      args: [ctx.groupId, id],
    });
    await db.execute({
      sql: "DELETE FROM group_members WHERE id = ? AND group_id = ?",
      args: [id, ctx.groupId],
    });
    res.json({ success: true });
  } catch (err: any) {
    console.error("Delete group member error:", err);
    res.status(500).json({ error: "Failed to remove member." });
  }
});

// --- Group Transactions ---
groupsRouter.get("/:groupId/transactions", async (req: AuthenticatedRequest, res) => {
  const ctx = await requireMember(req, res);
  if (!ctx) return;

  try {
    const db = getDb();
    const result = await db.execute({
      sql: `
        SELECT
          gt.id,
          gt.group_id,
          gt.member_id,
          gm.display_name AS member_name,
          gt.type,
          gt.amount,
          gt.category,
          gt.status,
          gt.proof_ref,
          gt.date,
          gt.description,
          gt.created_by_user_id,
          u.email AS created_by_email
        FROM group_transactions gt
        LEFT JOIN group_members gm ON gm.id = gt.member_id
        LEFT JOIN users u ON u.id = gt.created_by_user_id
        WHERE gt.group_id = ?
        ORDER BY gt.date DESC, gt.id DESC
      `,
      args: [ctx.groupId],
    });

    res.json(
      result.rows.map((r) => ({
        id: Number(r.id),
        group_id: Number(r.group_id),
        member_id: r.member_id === null ? null : Number(r.member_id),
        member_name: r.member_name === null ? null : String(r.member_name),
        type: String(r.type) as "contribution" | "expense",
        amount: Number(r.amount),
        category: String(r.category),
        status: String(r.status || "verified") as "verified" | "pending",
        proof_ref: r.proof_ref === null ? null : String(r.proof_ref),
        date: String(r.date),
        description: String(r.description || ""),
        created_by_email: r.created_by_email === null ? null : String(r.created_by_email),
      }))
    );
  } catch (err: any) {
    console.error("Group transactions error:", err);
    res.status(500).json({ error: "Failed to load group transactions." });
  }
});

groupsRouter.post("/:groupId/transactions", async (req: AuthenticatedRequest, res) => {
  const ctx = await requireMember(req, res);
  if (!ctx) return;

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
  const proofRef =
    typeof req.body?.proof_ref === "string" && req.body.proof_ref.trim()
      ? req.body.proof_ref.trim().slice(0, 120)
      : null;

  if (type !== "contribution" && type !== "expense") {
    return res.status(400).json({ error: "Type must be 'contribution' or 'expense'." });
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    return res.status(400).json({ error: "Amount must be a positive number." });
  }
  if (!isValidDateStr(date)) {
    return res.status(400).json({ error: "Date must be in YYYY-MM-DD format." });
  }
  if (memberId !== null && (!Number.isInteger(memberId) || memberId <= 0)) {
    return res.status(400).json({ error: "Invalid member ID." });
  }

  const status =
    type === "contribution" && ctx.membership.role !== "treasurer"
      ? "pending"
      : "verified";

  try {
    const db = getDb();
    const inserted = await db.execute({
      sql: `
        INSERT INTO group_transactions
          (group_id, member_id, type, amount, category, status, proof_ref, date, description, created_by_user_id)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        RETURNING id, group_id, member_id, type, amount, category, status, proof_ref, date, description
      `,
      args: [
        ctx.groupId,
        type === "contribution" ? memberId : null,
        type,
        amount,
        category,
        status,
        proofRef,
        date,
        description,
        req.user!.id,
      ],
    });
    const r = inserted.rows[0];
    res.status(201).json({
      id: Number(r.id),
      group_id: Number(r.group_id),
      member_id: r.member_id === null ? null : Number(r.member_id),
      type: String(r.type),
      amount: Number(r.amount),
      category: String(r.category),
      status: String(r.status),
      proof_ref: r.proof_ref === null ? null : String(r.proof_ref),
      date: String(r.date),
      description: String(r.description || ""),
    });
  } catch (err: any) {
    console.error("Add group tx error:", err);
    res.status(500).json({ error: "Failed to record group transaction." });
  }
});

groupsRouter.put("/:groupId/transactions/:id", async (req: AuthenticatedRequest, res) => {
  const ctx = await requireMember(req, res);
  if (!ctx) return;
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
      : "General";
  const date = typeof req.body?.date === "string" ? req.body.date.trim() : "";
  const description =
    typeof req.body?.description === "string" ? req.body.description.trim().slice(0, 300) : "";
  const proofRef =
    typeof req.body?.proof_ref === "string" && req.body.proof_ref.trim()
      ? req.body.proof_ref.trim().slice(0, 120)
      : null;

  if (type !== "contribution" && type !== "expense") {
    return res.status(400).json({ error: "Invalid type." });
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    return res.status(400).json({ error: "Amount must be positive." });
  }
  if (!isValidDateStr(date)) {
    return res.status(400).json({ error: "Date must be in YYYY-MM-DD format." });
  }

  try {
    const db = getDb();
    const existing = await db.execute({
      sql: "SELECT status, created_by_user_id FROM group_transactions WHERE id = ? AND group_id = ?",
      args: [id, ctx.groupId],
    });
    if (existing.rows.length === 0) {
      return res.status(404).json({ error: "Transaction not found." });
    }
    const curStatus = String(existing.rows[0].status);
    const createdBy = Number(existing.rows[0].created_by_user_id || 0);
    if (
      ctx.membership.role !== "treasurer" &&
      (curStatus === "verified" || createdBy !== req.user!.id)
    ) {
      return res.status(403).json({ error: "Only treasurers can edit verified transactions." });
    }

    const updated = await db.execute({
      sql: `
        UPDATE group_transactions
        SET member_id = ?, type = ?, amount = ?, category = ?, proof_ref = ?, date = ?, description = ?
        WHERE id = ? AND group_id = ?
        RETURNING id, group_id, member_id, type, amount, category, status, proof_ref, date, description
      `,
      args: [
        type === "contribution" ? memberId : null,
        type,
        amount,
        category,
        proofRef,
        date,
        description,
        id,
        ctx.groupId,
      ],
    });
    const r = updated.rows[0];
    res.json({
      id: Number(r.id),
      group_id: Number(r.group_id),
      member_id: r.member_id === null ? null : Number(r.member_id),
      type: String(r.type),
      amount: Number(r.amount),
      category: String(r.category),
      status: String(r.status),
      proof_ref: r.proof_ref === null ? null : String(r.proof_ref),
      date: String(r.date),
      description: String(r.description || ""),
    });
  } catch (err: any) {
    console.error("Update group tx error:", err);
    res.status(500).json({ error: "Failed to update transaction." });
  }
});

groupsRouter.post("/:groupId/transactions/:id/verify", async (req: AuthenticatedRequest, res) => {
  const ctx = await requireMember(req, res);
  if (!ctx) return;
  if (ctx.membership.role !== "treasurer") {
    return res.status(403).json({ error: "Only treasurers can verify pending contributions." });
  }
  const id = parsePositiveId(req.params.id);
  if (!id) return res.status(400).json({ error: "Invalid transaction ID." });

  const action = req.body?.action === "reject" ? "reject" : "verify";

  try {
    const db = getDb();
    if (action === "reject") {
      await db.execute({
        sql: "DELETE FROM group_transactions WHERE id = ? AND group_id = ? AND status = 'pending'",
        args: [id, ctx.groupId],
      });
      return res.json({ success: true, status: "rejected" });
    }

    const updated = await db.execute({
      sql: "UPDATE group_transactions SET status = 'verified' WHERE id = ? AND group_id = ? RETURNING id, status",
      args: [id, ctx.groupId],
    });
    if (updated.rows.length === 0) {
      return res.status(404).json({ error: "Transaction not found." });
    }
    res.json({ success: true, status: "verified" });
  } catch (err: any) {
    console.error("Verify group tx error:", err);
    res.status(500).json({ error: "Failed to process verification." });
  }
});

groupsRouter.delete("/:groupId/transactions/:id", async (req: AuthenticatedRequest, res) => {
  const ctx = await requireMember(req, res);
  if (!ctx) return;
  const id = parsePositiveId(req.params.id);
  if (!id) return res.status(400).json({ error: "Invalid transaction ID." });

  try {
    const db = getDb();
    const existing = await db.execute({
      sql: "SELECT status, created_by_user_id FROM group_transactions WHERE id = ? AND group_id = ?",
      args: [id, ctx.groupId],
    });
    if (existing.rows.length === 0) {
      return res.status(404).json({ error: "Transaction not found." });
    }
    const status = String(existing.rows[0].status);
    const createdBy = Number(existing.rows[0].created_by_user_id || 0);
    if (
      ctx.membership.role !== "treasurer" &&
      (status === "verified" || createdBy !== req.user!.id)
    ) {
      return res.status(403).json({ error: "Only treasurers can delete verified transactions." });
    }

    await db.execute({
      sql: "DELETE FROM group_transactions WHERE id = ? AND group_id = ?",
      args: [id, ctx.groupId],
    });
    res.json({ success: true });
  } catch (err: any) {
    console.error("Delete group tx error:", err);
    res.status(500).json({ error: "Failed to delete transaction." });
  }
});

// --- Group BOM (Projected Expenses) ---
groupsRouter.get("/:groupId/bom", async (req: AuthenticatedRequest, res) => {
  const ctx = await requireMember(req, res);
  if (!ctx) return;

  try {
    const db = getDb();
    const result = await db.execute({
      sql: "SELECT id, name, link, price, quantity, purchased FROM group_projected_expenses WHERE group_id = ? ORDER BY purchased ASC, id ASC",
      args: [ctx.groupId],
    });
    res.json(
      result.rows.map((r) => ({
        id: Number(r.id),
        name: String(r.name),
        link: String(r.link || ""),
        price: Number(r.price),
        quantity: Number(r.quantity || 1),
        purchased: Boolean(Number(r.purchased || 0)),
      }))
    );
  } catch (err: any) {
    console.error("Fetch group BOM error:", err);
    res.status(500).json({ error: "Failed to load bill of materials." });
  }
});

groupsRouter.post("/:groupId/bom", async (req: AuthenticatedRequest, res) => {
  const ctx = await requireMember(req, res);
  if (!ctx) return;

  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  const link = typeof req.body?.link === "string" ? req.body.link.trim() : "";
  const price = Number(req.body?.price);
  const quantity = req.body?.quantity === undefined ? 1 : Number(req.body.quantity);

  if (!name || name.length > 150) {
    return res.status(400).json({ error: "Component name must be 1 to 150 characters." });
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
    const inserted = await db.execute({
      sql: `
        INSERT INTO group_projected_expenses (group_id, name, link, price, quantity, purchased)
        VALUES (?, ?, ?, ?, ?, 0)
        RETURNING id, name, link, price, quantity, purchased
      `,
      args: [ctx.groupId, name, link, price, quantity],
    });
    const r = inserted.rows[0];
    res.status(201).json({
      id: Number(r.id),
      name: String(r.name),
      link: String(r.link || ""),
      price: Number(r.price),
      quantity: Number(r.quantity || 1),
      purchased: Boolean(Number(r.purchased || 0)),
    });
  } catch (err: any) {
    console.error("Add BOM item error:", err);
    res.status(500).json({ error: "Failed to add component." });
  }
});

groupsRouter.put("/:groupId/bom/:itemId", async (req: AuthenticatedRequest, res) => {
  const ctx = await requireMember(req, res);
  if (!ctx) return;
  const itemId = parsePositiveId(req.params.itemId);
  if (!itemId) return res.status(400).json({ error: "Invalid component ID." });

  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  const link = typeof req.body?.link === "string" ? req.body.link.trim() : "";
  const price = Number(req.body?.price);
  const quantity = req.body?.quantity === undefined ? 1 : Number(req.body.quantity);
  const purchased = req.body?.purchased ? 1 : 0;

  if (!name || name.length > 150) {
    return res.status(400).json({ error: "Component name must be 1 to 150 characters." });
  }
  if (!Number.isFinite(price) || price < 0) {
    return res.status(400).json({ error: "Price must be non-negative." });
  }
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 9999) {
    return res.status(400).json({ error: "Quantity must be a positive whole number." });
  }
  if (!isSafeHttpUrl(link)) {
    return res.status(400).json({ error: "Reference link must start with http:// or https://." });
  }

  try {
    const db = getDb();
    const updated = await db.execute({
      sql: `
        UPDATE group_projected_expenses
        SET name = ?, link = ?, price = ?, quantity = ?, purchased = ?
        WHERE id = ? AND group_id = ?
        RETURNING id, name, link, price, quantity, purchased
      `,
      args: [name, link, price, quantity, purchased, itemId, ctx.groupId],
    });
    if (updated.rows.length === 0) {
      return res.status(404).json({ error: "Component not found." });
    }
    const r = updated.rows[0];
    res.json({
      id: Number(r.id),
      name: String(r.name),
      link: String(r.link || ""),
      price: Number(r.price),
      quantity: Number(r.quantity || 1),
      purchased: Boolean(Number(r.purchased || 0)),
    });
  } catch (err: any) {
    console.error("Update BOM item error:", err);
    res.status(500).json({ error: "Failed to update component." });
  }
});

groupsRouter.post("/:groupId/bom/:itemId/buy", async (req: AuthenticatedRequest, res) => {
  const ctx = await requireMember(req, res);
  if (!ctx) return;
  const itemId = parsePositiveId(req.params.itemId);
  if (!itemId) return res.status(400).json({ error: "Invalid component ID." });

  const recordAsExpense = req.body?.recordAsExpense !== false;
  const customCategory =
    typeof req.body?.category === "string" && req.body.category.trim()
      ? req.body.category.trim().slice(0, 100)
      : "Hardware & Components";

  try {
    const db = getDb();
    const existing = await db.execute({
      sql: "SELECT id, name, price, quantity FROM group_projected_expenses WHERE id = ? AND group_id = ?",
      args: [itemId, ctx.groupId],
    });
    if (existing.rows.length === 0) {
      return res.status(404).json({ error: "Component not found." });
    }

    const item = existing.rows[0];
    const qty = Number(item.quantity || 1);
    const defaultTotal = Number(item.price) * qty;
    const actualPrice =
      req.body?.actualPrice !== undefined && req.body?.actualPrice !== ""
        ? Number(req.body.actualPrice)
        : defaultTotal;

    if (!Number.isFinite(actualPrice) || actualPrice < 0) {
      return res.status(400).json({ error: "Actual price must be a valid number." });
    }

    const tx = await db.transaction("write");
    try {
      await tx.execute({
        sql: "UPDATE group_projected_expenses SET purchased = 1 WHERE id = ? AND group_id = ?",
        args: [itemId, ctx.groupId],
      });

      if (recordAsExpense && actualPrice > 0) {
        const today = format(new Date(), "yyyy-MM-dd");
        const desc = qty > 1 ? `${String(item.name)} (x${qty})` : String(item.name);
        await tx.execute({
          sql: `
            INSERT INTO group_transactions
              (group_id, member_id, type, amount, category, status, date, description, created_by_user_id)
            VALUES (?, NULL, 'expense', ?, ?, 'verified', ?, ?, ?)
          `,
          args: [ctx.groupId, actualPrice, customCategory, today, desc, req.user!.id],
        });
      }

      await tx.commit();
      res.json({ success: true });
    } catch (innerErr) {
      await tx.rollback();
      throw innerErr;
    }
  } catch (err: any) {
    console.error("Buy BOM item error:", err);
    res.status(500).json({ error: "Failed to mark component as purchased." });
  }
});

groupsRouter.delete("/:groupId/bom/:itemId", async (req: AuthenticatedRequest, res) => {
  const ctx = await requireMember(req, res);
  if (!ctx) return;
  const itemId = parsePositiveId(req.params.itemId);
  if (!itemId) return res.status(400).json({ error: "Invalid component ID." });

  try {
    const db = getDb();
    await db.execute({
      sql: "DELETE FROM group_projected_expenses WHERE id = ? AND group_id = ?",
      args: [itemId, ctx.groupId],
    });
    res.json({ success: true });
  } catch (err: any) {
    console.error("Delete BOM item error:", err);
    res.status(500).json({ error: "Failed to delete component." });
  }
});
