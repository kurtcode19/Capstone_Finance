import { Router, type Response } from "express";
import { generateInviteCode, getDb } from "../db.js";
import {
  createRateLimiter,
  requireAuth,
  type AuthenticatedRequest,
} from "../auth.js";
import {
  getTodayInManila,
  isSafeHttpUrl,
  isValidDateStr,
  parsePagination,
  parsePositiveId,
  roundMoney,
  VALID_SPLIT_MODES,
} from "../validators.js";
import { buildGroupOverviewStats } from "../services/groupAnalytics.js";

export const groupsRouter = Router();
groupsRouter.use(requireAuth);

const joinGroupLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: "Too many invite code attempts. Please try again in 15 minutes.",
});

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

async function memberBelongsToGroup(
  groupId: number,
  memberId: number
): Promise<boolean> {
  const db = getDb();
  const res = await db.execute({
    sql: "SELECT 1 FROM group_members WHERE id = ? AND group_id = ? LIMIT 1",
    args: [memberId, groupId],
  });
  return res.rows.length > 0;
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
        balance: roundMoney(Number(r.balance || 0)),
        pending_count: Number(r.pending_count || 0),
      }))
    );
  } catch (err: unknown) {
    console.error("List groups error:", err);
    res.status(500).json({ error: "Failed to load groups." });
  }
});

groupsRouter.post("/", async (req: AuthenticatedRequest, res) => {
  const userId = req.user!.id;
  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  const fundingGoal = roundMoney(Number(req.body?.funding_goal ?? 10000));
  const splitMode =
    typeof req.body?.split_mode === "string"
      ? req.body.split_mode
      : "equal_goal";
  const periodicDueAmount = roundMoney(
    Number(req.body?.periodic_due_amount ?? 0)
  );

  if (!name || name.length > 100) {
    return res
      .status(400)
      .json({ error: "Group name must be 1 to 100 characters." });
  }
  if (!Number.isFinite(fundingGoal) || fundingGoal < 0) {
    return res
      .status(400)
      .json({ error: "Funding goal must be zero or positive." });
  }
  if (!VALID_SPLIT_MODES.has(splitMode)) {
    return res.status(400).json({ error: "Invalid split mode." });
  }
  if (!Number.isFinite(periodicDueAmount) || periodicDueAmount < 0) {
    return res
      .status(400)
      .json({ error: "Periodic due must be zero or positive." });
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
        args: [
          name,
          inviteCode,
          fundingGoal,
          splitMode,
          periodicDueAmount,
          userId,
        ],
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
  } catch (err: unknown) {
    console.error("Create group error:", err);
    res.status(500).json({ error: "Failed to create group." });
  }
});

groupsRouter.post(
  "/join",
  joinGroupLimiter,
  async (req: AuthenticatedRequest, res) => {
    const userId = req.user!.id;
    const inviteCode =
      typeof req.body?.inviteCode === "string"
        ? req.body.inviteCode.trim().toUpperCase()
        : "";

    if (!inviteCode || inviteCode.length < 4) {
      return res
        .status(400)
        .json({ error: "Please enter a valid invite code." });
    }

    try {
      const db = getDb();
      const groupRes = await db.execute({
        sql: "SELECT id, name FROM groups WHERE invite_code = ?",
        args: [inviteCode],
      });
      if (groupRes.rows.length === 0) {
        return res
          .status(404)
          .json({ error: "No group found with that invite code." });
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

      // Always insert a distinct linked member row (prevents hijacking unlinked members by name)
      try {
        await db.execute({
          sql: "INSERT INTO group_members (group_id, user_id, display_name, role) VALUES (?, ?, ?, 'member')",
          args: [groupId, userId, displayName],
        });
      } catch (insertErr: unknown) {
        const msg = String((insertErr as Error)?.message || "");
        if (msg.toLowerCase().includes("unique")) {
          const raced = await getMembership(groupId, userId);
          return res.json({
            id: groupId,
            name: String(g.name),
            role: raced?.role || "member",
            alreadyMember: true,
          });
        }
        throw insertErr;
      }

      res.status(201).json({
        id: groupId,
        name: String(g.name),
        role: "member",
        alreadyMember: false,
      });
    } catch (err: unknown) {
      console.error("Join group error:", err);
      res.status(500).json({ error: "Failed to join group." });
    }
  }
);

groupsRouter.patch("/:groupId", async (req: AuthenticatedRequest, res) => {
  const ctx = await requireMember(req, res);
  if (!ctx) return;
  if (ctx.membership.role !== "treasurer") {
    return res
      .status(403)
      .json({ error: "Only treasurers can update group settings." });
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
        ? roundMoney(Number(req.body.funding_goal))
        : Number(cur.funding_goal);
    const splitMode =
      typeof req.body?.split_mode === "string" &&
      VALID_SPLIT_MODES.has(req.body.split_mode)
        ? req.body.split_mode
        : String(cur.split_mode);
    const periodicDue =
      req.body?.periodic_due_amount !== undefined
        ? roundMoney(Number(req.body.periodic_due_amount))
        : Number(cur.periodic_due_amount);

    if (!Number.isFinite(fundingGoal) || fundingGoal < 0) {
      return res
        .status(400)
        .json({ error: "Funding goal must be zero or positive." });
    }
    if (!Number.isFinite(periodicDue) || periodicDue < 0) {
      return res
        .status(400)
        .json({ error: "Periodic due must be zero or positive." });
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
  } catch (err: unknown) {
    console.error("Update group error:", err);
    res.status(500).json({ error: "Failed to update group settings." });
  }
});

// --- Group Lifecycle: Regenerate Invite Code, Transfer Treasurer, Leave, Delete ---
groupsRouter.post(
  "/:groupId/regenerate-code",
  async (req: AuthenticatedRequest, res) => {
    const ctx = await requireMember(req, res);
    if (!ctx) return;
    if (ctx.membership.role !== "treasurer") {
      return res
        .status(403)
        .json({ error: "Only treasurers can regenerate the invite code." });
    }

    try {
      const db = getDb();
      let newCode = generateInviteCode();
      for (let i = 0; i < 5; i++) {
        const check = await db.execute({
          sql: "SELECT id FROM groups WHERE invite_code = ?",
          args: [newCode],
        });
        if (check.rows.length === 0) break;
        newCode = generateInviteCode();
      }

      await db.execute({
        sql: "UPDATE groups SET invite_code = ? WHERE id = ?",
        args: [newCode, ctx.groupId],
      });
      res.json({ invite_code: newCode });
    } catch (err: unknown) {
      console.error("Regenerate invite code error:", err);
      res.status(500).json({ error: "Failed to regenerate invite code." });
    }
  }
);

groupsRouter.post(
  "/:groupId/transfer-treasurer",
  async (req: AuthenticatedRequest, res) => {
    const ctx = await requireMember(req, res);
    if (!ctx) return;
    if (ctx.membership.role !== "treasurer") {
      return res
        .status(403)
        .json({ error: "Only treasurers can transfer the treasurer role." });
    }

    const targetMemberId = parsePositiveId(req.body?.memberId);
    if (!targetMemberId) {
      return res.status(400).json({ error: "Please select a valid member." });
    }
    if (targetMemberId === ctx.membership.memberId) {
      return res
        .status(400)
        .json({ error: "You are already the treasurer of this group." });
    }

    try {
      const db = getDb();
      const targetRes = await db.execute({
        sql: "SELECT id, user_id, display_name FROM group_members WHERE id = ? AND group_id = ?",
        args: [targetMemberId, ctx.groupId],
      });
      if (targetRes.rows.length === 0) {
        return res.status(404).json({ error: "Member not found." });
      }
      if (targetRes.rows[0].user_id === null) {
        return res.status(400).json({
          error:
            "Only a teammate who has joined with their own account can become treasurer.",
        });
      }

      const tx = await db.transaction("write");
      try {
        await tx.execute({
          sql: "UPDATE group_members SET role = 'treasurer' WHERE id = ? AND group_id = ?",
          args: [targetMemberId, ctx.groupId],
        });
        await tx.execute({
          sql: "UPDATE group_members SET role = 'member' WHERE id = ? AND group_id = ?",
          args: [ctx.membership.memberId, ctx.groupId],
        });
        await tx.commit();
        res.json({
          success: true,
          newTreasurerName: String(targetRes.rows[0].display_name),
        });
      } catch (innerErr) {
        await tx.rollback();
        throw innerErr;
      }
    } catch (err: unknown) {
      console.error("Transfer treasurer error:", err);
      res.status(500).json({ error: "Failed to transfer treasurer role." });
    }
  }
);

groupsRouter.post("/:groupId/leave", async (req: AuthenticatedRequest, res) => {
  const ctx = await requireMember(req, res);
  if (!ctx) return;

  try {
    const db = getDb();
    if (ctx.membership.role === "treasurer") {
      const otherTreasurers = await db.execute({
        sql: "SELECT COUNT(*) AS cnt FROM group_members WHERE group_id = ? AND role = 'treasurer' AND id != ?",
        args: [ctx.groupId, ctx.membership.memberId],
      });
      if (Number(otherTreasurers.rows[0]?.cnt || 0) === 0) {
        return res.status(400).json({
          error:
            "Transfer the treasurer role to another member before leaving, or delete the group.",
        });
      }
    }

    const tx = await db.transaction("write");
    try {
      await tx.execute({
        sql: "UPDATE group_transactions SET member_id = NULL WHERE group_id = ? AND member_id = ?",
        args: [ctx.groupId, ctx.membership.memberId],
      });
      await tx.execute({
        sql: "DELETE FROM group_members WHERE id = ? AND group_id = ?",
        args: [ctx.membership.memberId, ctx.groupId],
      });
      await tx.commit();
      res.json({ success: true });
    } catch (innerErr) {
      await tx.rollback();
      throw innerErr;
    }
  } catch (err: unknown) {
    console.error("Leave group error:", err);
    res.status(500).json({ error: "Failed to leave group." });
  }
});

groupsRouter.delete("/:groupId", async (req: AuthenticatedRequest, res) => {
  const ctx = await requireMember(req, res);
  if (!ctx) return;
  if (ctx.membership.role !== "treasurer") {
    return res
      .status(403)
      .json({ error: "Only treasurers can delete a group." });
  }

  try {
    const db = getDb();
    const tx = await db.transaction("write");
    try {
      await tx.execute({
        sql: "UPDATE personal_transactions SET linked_group_id = NULL, linked_group_tx_id = NULL WHERE linked_group_id = ?",
        args: [ctx.groupId],
      });
      await tx.execute({
        sql: "DELETE FROM group_projected_expenses WHERE group_id = ?",
        args: [ctx.groupId],
      });
      await tx.execute({
        sql: "DELETE FROM group_transactions WHERE group_id = ?",
        args: [ctx.groupId],
      });
      await tx.execute({
        sql: "DELETE FROM group_members WHERE group_id = ?",
        args: [ctx.groupId],
      });
      await tx.execute({
        sql: "DELETE FROM groups WHERE id = ?",
        args: [ctx.groupId],
      });
      await tx.commit();
      res.json({ success: true });
    } catch (innerErr) {
      await tx.rollback();
      throw innerErr;
    }
  } catch (err: unknown) {
    console.error("Delete group error:", err);
    res.status(500).json({ error: "Failed to delete group." });
  }
});

// --- Group Overview & Analytics ---
groupsRouter.get(
  "/:groupId/overview",
  async (req: AuthenticatedRequest, res) => {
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

      res.json(
        buildGroupOverviewStats({
          groupRow: groupRes.rows[0],
          memberRows: membersRes.rows,
          txRows: txRes.rows,
          role: ctx.membership.role,
        })
      );
    } catch (err: unknown) {
      console.error("Group overview error:", err);
      res.status(500).json({ error: "Failed to load group overview." });
    }
  }
);

// --- Group Members ---
groupsRouter.get(
  "/:groupId/members",
  async (req: AuthenticatedRequest, res) => {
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
    } catch (err: unknown) {
      console.error("Group members error:", err);
      res.status(500).json({ error: "Failed to load members." });
    }
  }
);

groupsRouter.post(
  "/:groupId/members",
  async (req: AuthenticatedRequest, res) => {
    const ctx = await requireMember(req, res);
    if (!ctx) return;
    if (ctx.membership.role !== "treasurer") {
      return res
        .status(403)
        .json({ error: "Only treasurers can add roster members." });
    }

    const displayName =
      typeof req.body?.display_name === "string"
        ? req.body.display_name.trim()
        : typeof req.body?.name === "string"
          ? req.body.name.trim()
          : "";
    if (!displayName || displayName.length > 100) {
      return res
        .status(400)
        .json({ error: "Member name must be 1 to 100 characters." });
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
    } catch (err: unknown) {
      console.error("Add group member error:", err);
      res.status(500).json({ error: "Failed to add member." });
    }
  }
);

groupsRouter.put(
  "/:groupId/members/:id",
  async (req: AuthenticatedRequest, res) => {
    const ctx = await requireMember(req, res);
    if (!ctx) return;
    const id = parsePositiveId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid member ID." });

    if (ctx.membership.role !== "treasurer" && id !== ctx.membership.memberId) {
      return res
        .status(403)
        .json({ error: "Only treasurers can rename other group members." });
    }

    const displayName =
      typeof req.body?.display_name === "string"
        ? req.body.display_name.trim()
        : typeof req.body?.name === "string"
          ? req.body.name.trim()
          : "";
    if (!displayName || displayName.length > 100) {
      return res
        .status(400)
        .json({ error: "Member name must be 1 to 100 characters." });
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
    } catch (err: unknown) {
      console.error("Rename group member error:", err);
      res.status(500).json({ error: "Failed to update member." });
    }
  }
);

groupsRouter.delete(
  "/:groupId/members/:id",
  async (req: AuthenticatedRequest, res) => {
    const ctx = await requireMember(req, res);
    if (!ctx) return;
    if (ctx.membership.role !== "treasurer") {
      return res
        .status(403)
        .json({ error: "Only treasurers can remove members." });
    }
    const id = parsePositiveId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid member ID." });
    if (id === ctx.membership.memberId) {
      return res
        .status(400)
        .json({ error: "You cannot remove yourself from the group." });
    }

    try {
      const db = getDb();
      const tx = await db.transaction("write");
      try {
        await tx.execute({
          sql: "UPDATE group_transactions SET member_id = NULL WHERE group_id = ? AND member_id = ?",
          args: [ctx.groupId, id],
        });
        await tx.execute({
          sql: "DELETE FROM group_members WHERE id = ? AND group_id = ?",
          args: [id, ctx.groupId],
        });
        await tx.commit();
        res.json({ success: true });
      } catch (innerErr) {
        await tx.rollback();
        throw innerErr;
      }
    } catch (err: unknown) {
      console.error("Delete group member error:", err);
      res.status(500).json({ error: "Failed to remove member." });
    }
  }
);

// --- Group Transactions ---
groupsRouter.get(
  "/:groupId/transactions",
  async (req: AuthenticatedRequest, res) => {
    const ctx = await requireMember(req, res);
    if (!ctx) return;

    try {
      const db = getDb();
      const { limit, offset } = parsePagination(
        req.query as Record<string, unknown>
      );
      const limitClause = limit !== null ? " LIMIT ? OFFSET ?" : "";
      const args: (number | string)[] = [ctx.groupId];
      if (limit !== null) {
        args.push(limit, offset);
      }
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
          ORDER BY gt.date DESC, gt.id DESC${limitClause}
        `,
        args,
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
          created_by_user_id:
            r.created_by_user_id === null ? null : Number(r.created_by_user_id),
          created_by_email:
            r.created_by_email === null ? null : String(r.created_by_email),
        }))
      );
    } catch (err: unknown) {
      console.error("Group transactions error:", err);
      res.status(500).json({ error: "Failed to load group transactions." });
    }
  }
);

groupsRouter.post(
  "/:groupId/transactions",
  async (req: AuthenticatedRequest, res) => {
    const ctx = await requireMember(req, res);
    if (!ctx) return;

    const type = req.body?.type;
    const amount = roundMoney(Number(req.body?.amount));
    const rawMemberId = req.body?.member_id;
    let memberId =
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
      typeof req.body?.description === "string"
        ? req.body.description.trim().slice(0, 300)
        : "";
    const proofRef =
      typeof req.body?.proof_ref === "string" && req.body.proof_ref.trim()
        ? req.body.proof_ref.trim().slice(0, 120)
        : null;

    if (type !== "contribution" && type !== "expense") {
      return res
        .status(400)
        .json({ error: "Type must be 'contribution' or 'expense'." });
    }
    if (type === "expense" && ctx.membership.role !== "treasurer") {
      return res
        .status(403)
        .json({ error: "Only treasurers can record group expenses." });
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
    if (memberId !== null && (!Number.isInteger(memberId) || memberId <= 0)) {
      return res.status(400).json({ error: "Invalid member ID." });
    }

    if (type === "contribution") {
      // Non-treasurers can only submit pending contributions for themselves
      if (ctx.membership.role !== "treasurer") {
        memberId = ctx.membership.memberId;
      } else if (memberId !== null) {
        const validMember = await memberBelongsToGroup(ctx.groupId, memberId);
        if (!validMember) {
          return res
            .status(400)
            .json({ error: "Selected member does not belong to this group." });
        }
      }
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
          RETURNING id, group_id, member_id, type, amount, category, status, proof_ref, date, description, created_by_user_id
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
        created_by_user_id: Number(r.created_by_user_id),
      });
    } catch (err: unknown) {
      console.error("Add group tx error:", err);
      res.status(500).json({ error: "Failed to record group transaction." });
    }
  }
);

groupsRouter.put(
  "/:groupId/transactions/:id",
  async (req: AuthenticatedRequest, res) => {
    const ctx = await requireMember(req, res);
    if (!ctx) return;
    const id = parsePositiveId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid transaction ID." });

    const type = req.body?.type;
    const amount = roundMoney(Number(req.body?.amount));
    const rawMemberId = req.body?.member_id;
    let memberId =
      rawMemberId === null || rawMemberId === undefined || rawMemberId === ""
        ? null
        : Number(rawMemberId);
    const category =
      typeof req.body?.category === "string" && req.body.category.trim()
        ? req.body.category.trim().slice(0, 100)
        : "General";
    const date = typeof req.body?.date === "string" ? req.body.date.trim() : "";
    const description =
      typeof req.body?.description === "string"
        ? req.body.description.trim().slice(0, 300)
        : "";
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
      return res
        .status(400)
        .json({ error: "Date must be in YYYY-MM-DD format." });
    }
    if (memberId !== null && (!Number.isInteger(memberId) || memberId <= 0)) {
      return res.status(400).json({ error: "Invalid member ID." });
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
        return res
          .status(403)
          .json({ error: "Only treasurers can edit verified transactions." });
      }
      if (ctx.membership.role !== "treasurer" && type === "expense") {
        return res
          .status(403)
          .json({ error: "Only treasurers can record or edit group expenses." });
      }

      if (type === "contribution") {
        if (ctx.membership.role !== "treasurer") {
          memberId = ctx.membership.memberId;
        } else if (memberId !== null) {
          const validMember = await memberBelongsToGroup(ctx.groupId, memberId);
          if (!validMember) {
            return res.status(400).json({
              error: "Selected member does not belong to this group.",
            });
          }
        }
      }

      const tx = await db.transaction("write");
      try {
        const updated = await tx.execute({
          sql: `
            UPDATE group_transactions
            SET member_id = ?, type = ?, amount = ?, category = ?, proof_ref = ?, date = ?, description = ?
            WHERE id = ? AND group_id = ?
            RETURNING id, group_id, member_id, type, amount, category, status, proof_ref, date, description, created_by_user_id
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

        // Keep any linked personal transfer in sync
        await tx.execute({
          sql: `
            UPDATE personal_transactions
            SET amount = ?, date = ?
            WHERE linked_group_tx_id = ?
          `,
          args: [amount, date, id],
        });

        await tx.commit();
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
          created_by_user_id:
            r.created_by_user_id === null ? null : Number(r.created_by_user_id),
        });
      } catch (innerErr) {
        await tx.rollback();
        throw innerErr;
      }
    } catch (err: unknown) {
      console.error("Update group tx error:", err);
      res.status(500).json({ error: "Failed to update transaction." });
    }
  }
);

groupsRouter.post(
  "/:groupId/transactions/:id/verify",
  async (req: AuthenticatedRequest, res) => {
    const ctx = await requireMember(req, res);
    if (!ctx) return;
    if (ctx.membership.role !== "treasurer") {
      return res.status(403).json({
        error: "Only treasurers can verify pending contributions.",
      });
    }
    const id = parsePositiveId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid transaction ID." });

    const action = req.body?.action === "reject" ? "reject" : "verify";

    try {
      const db = getDb();
      if (action === "reject") {
        // Atomically refund linked personal wallet deduction BEFORE deleting group_transactions
        // (deleting group_transactions first would trigger ON DELETE SET NULL on linked_group_tx_id)
        const tx = await db.transaction("write");
        try {
          const checkPending = await tx.execute({
            sql: "SELECT id FROM group_transactions WHERE id = ? AND group_id = ? AND status = 'pending'",
            args: [id, ctx.groupId],
          });
          if (checkPending.rows.length === 0) {
            await tx.rollback();
            return res
              .status(404)
              .json({ error: "Pending transaction not found." });
          }
          await tx.execute({
            sql: "DELETE FROM personal_transactions WHERE linked_group_tx_id = ?",
            args: [id],
          });
          await tx.execute({
            sql: "DELETE FROM group_transactions WHERE id = ? AND group_id = ? AND status = 'pending'",
            args: [id, ctx.groupId],
          });
          await tx.commit();
          return res.json({ success: true, status: "rejected" });
        } catch (innerErr) {
          await tx.rollback();
          throw innerErr;
        }
      }

      const updated = await db.execute({
        sql: "UPDATE group_transactions SET status = 'verified' WHERE id = ? AND group_id = ? RETURNING id, status",
        args: [id, ctx.groupId],
      });
      if (updated.rows.length === 0) {
        return res.status(404).json({ error: "Transaction not found." });
      }
      res.json({ success: true, status: "verified" });
    } catch (err: unknown) {
      console.error("Verify group tx error:", err);
      res.status(500).json({ error: "Failed to process verification." });
    }
  }
);

groupsRouter.delete(
  "/:groupId/transactions/:id",
  async (req: AuthenticatedRequest, res) => {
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
        return res
          .status(403)
          .json({ error: "Only treasurers can delete verified transactions." });
      }

      // Atomically remove linked personal wallet deduction too
      const tx = await db.transaction("write");
      try {
        await tx.execute({
          sql: "DELETE FROM personal_transactions WHERE linked_group_tx_id = ?",
          args: [id],
        });
        await tx.execute({
          sql: "DELETE FROM group_transactions WHERE id = ? AND group_id = ?",
          args: [id, ctx.groupId],
        });
        await tx.commit();
        res.json({ success: true });
      } catch (innerErr) {
        await tx.rollback();
        throw innerErr;
      }
    } catch (err: unknown) {
      console.error("Delete group tx error:", err);
      res.status(500).json({ error: "Failed to delete transaction." });
    }
  }
);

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
  } catch (err: unknown) {
    console.error("Fetch group BOM error:", err);
    res.status(500).json({ error: "Failed to load bill of materials." });
  }
});

groupsRouter.post("/:groupId/bom", async (req: AuthenticatedRequest, res) => {
  const ctx = await requireMember(req, res);
  if (!ctx) return;

  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  const link = typeof req.body?.link === "string" ? req.body.link.trim() : "";
  const price = roundMoney(Number(req.body?.price));
  const quantity =
    req.body?.quantity === undefined ? 1 : Number(req.body.quantity);

  if (!name || name.length > 150) {
    return res
      .status(400)
      .json({ error: "Component name must be 1 to 150 characters." });
  }
  if (!Number.isFinite(price) || price < 0) {
    return res
      .status(400)
      .json({ error: "Price must be a valid non-negative number." });
  }
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 9999) {
    return res
      .status(400)
      .json({ error: "Quantity must be a positive whole number." });
  }
  if (!isSafeHttpUrl(link)) {
    return res
      .status(400)
      .json({ error: "Reference link must start with http:// or https://." });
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
  } catch (err: unknown) {
    console.error("Add BOM item error:", err);
    res.status(500).json({ error: "Failed to add component." });
  }
});

groupsRouter.put(
  "/:groupId/bom/:itemId",
  async (req: AuthenticatedRequest, res) => {
    const ctx = await requireMember(req, res);
    if (!ctx) return;
    const itemId = parsePositiveId(req.params.itemId);
    if (!itemId) {
      return res.status(400).json({ error: "Invalid component ID." });
    }

    const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
    const link = typeof req.body?.link === "string" ? req.body.link.trim() : "";
    const price = roundMoney(Number(req.body?.price));
    const quantity =
      req.body?.quantity === undefined ? 1 : Number(req.body.quantity);
    const requestedPurchased =
      req.body?.purchased !== undefined ? (req.body.purchased ? 1 : 0) : null;

    if (!name || name.length > 150) {
      return res
        .status(400)
        .json({ error: "Component name must be 1 to 150 characters." });
    }
    if (!Number.isFinite(price) || price < 0) {
      return res.status(400).json({ error: "Price must be non-negative." });
    }
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 9999) {
      return res
        .status(400)
        .json({ error: "Quantity must be a positive whole number." });
    }
    if (!isSafeHttpUrl(link)) {
      return res
        .status(400)
        .json({ error: "Reference link must start with http:// or https://." });
    }

    try {
      const db = getDb();
      const existing = await db.execute({
        sql: "SELECT purchased FROM group_projected_expenses WHERE id = ? AND group_id = ?",
        args: [itemId, ctx.groupId],
      });
      if (existing.rows.length === 0) {
        return res.status(404).json({ error: "Component not found." });
      }
      // Only treasurers can toggle purchased status directly
      const purchased =
        ctx.membership.role === "treasurer" && requestedPurchased !== null
          ? requestedPurchased
          : Number(existing.rows[0].purchased || 0);

      const updated = await db.execute({
        sql: `
          UPDATE group_projected_expenses
          SET name = ?, link = ?, price = ?, quantity = ?, purchased = ?
          WHERE id = ? AND group_id = ?
          RETURNING id, name, link, price, quantity, purchased
        `,
        args: [name, link, price, quantity, purchased, itemId, ctx.groupId],
      });
      const r = updated.rows[0];
      res.json({
        id: Number(r.id),
        name: String(r.name),
        link: String(r.link || ""),
        price: Number(r.price),
        quantity: Number(r.quantity || 1),
        purchased: Boolean(Number(r.purchased || 0)),
      });
    } catch (err: unknown) {
      console.error("Update BOM item error:", err);
      res.status(500).json({ error: "Failed to update component." });
    }
  }
);

groupsRouter.post(
  "/:groupId/bom/:itemId/buy",
  async (req: AuthenticatedRequest, res) => {
    const ctx = await requireMember(req, res);
    if (!ctx) return;
    if (ctx.membership.role !== "treasurer") {
      return res.status(403).json({
        error: "Only treasurers can mark components purchased and log expenses.",
      });
    }
    const itemId = parsePositiveId(req.params.itemId);
    if (!itemId) {
      return res.status(400).json({ error: "Invalid component ID." });
    }

    const recordAsExpense = req.body?.recordAsExpense !== false;
    const customCategory =
      typeof req.body?.category === "string" && req.body.category.trim()
        ? req.body.category.trim().slice(0, 100)
        : "Hardware & Components";

    try {
      const db = getDb();
      const existing = await db.execute({
        sql: "SELECT id, name, price, quantity, purchased FROM group_projected_expenses WHERE id = ? AND group_id = ?",
        args: [itemId, ctx.groupId],
      });
      if (existing.rows.length === 0) {
        return res.status(404).json({ error: "Component not found." });
      }

      const item = existing.rows[0];
      if (Number(item.purchased || 0) === 1) {
        return res
          .status(409)
          .json({ error: "Component is already marked as purchased." });
      }

      const qty = Number(item.quantity || 1);
      const defaultTotal = roundMoney(Number(item.price) * qty);
      const actualPrice =
        req.body?.actualPrice !== undefined && req.body?.actualPrice !== ""
          ? roundMoney(Number(req.body.actualPrice))
          : defaultTotal;

      if (!Number.isFinite(actualPrice) || actualPrice < 0) {
        return res
          .status(400)
          .json({ error: "Actual price must be a valid number." });
      }

      const tx = await db.transaction("write");
      try {
        const markRes = await tx.execute({
          sql: "UPDATE group_projected_expenses SET purchased = 1 WHERE id = ? AND group_id = ? AND purchased = 0",
          args: [itemId, ctx.groupId],
        });
        if ((markRes.rowsAffected ?? 0) === 0) {
          await tx.rollback();
          return res
            .status(409)
            .json({ error: "Component is already marked as purchased." });
        }

        if (recordAsExpense && actualPrice > 0) {
          const today = getTodayInManila();
          const desc =
            qty > 1 ? `${String(item.name)} (x${qty})` : String(item.name);
          await tx.execute({
            sql: `
              INSERT INTO group_transactions
                (group_id, member_id, type, amount, category, status, date, description, created_by_user_id)
              VALUES (?, NULL, 'expense', ?, ?, 'verified', ?, ?, ?)
            `,
            args: [
              ctx.groupId,
              actualPrice,
              customCategory,
              today,
              desc,
              req.user!.id,
            ],
          });
        }

        await tx.commit();
        res.json({ success: true });
      } catch (innerErr) {
        await tx.rollback();
        throw innerErr;
      }
    } catch (err: unknown) {
      console.error("Buy BOM item error:", err);
      res.status(500).json({ error: "Failed to mark component as purchased." });
    }
  }
);

groupsRouter.delete(
  "/:groupId/bom/:itemId",
  async (req: AuthenticatedRequest, res) => {
    const ctx = await requireMember(req, res);
    if (!ctx) return;
    if (ctx.membership.role !== "treasurer") {
      return res
        .status(403)
        .json({ error: "Only treasurers can remove BOM components." });
    }
    const itemId = parsePositiveId(req.params.itemId);
    if (!itemId) {
      return res.status(400).json({ error: "Invalid component ID." });
    }

    try {
      const db = getDb();
      await db.execute({
        sql: "DELETE FROM group_projected_expenses WHERE id = ? AND group_id = ?",
        args: [itemId, ctx.groupId],
      });
      res.json({ success: true });
    } catch (err: unknown) {
      console.error("Delete BOM item error:", err);
      res.status(500).json({ error: "Failed to delete component." });
    }
  }
);
