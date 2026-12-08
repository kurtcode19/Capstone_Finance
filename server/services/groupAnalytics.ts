import { format, isValid, parseISO, startOfMonth, startOfWeek } from "date-fns";
import type { Row } from "@libsql/client";
import { fromCentavos, toCentavos } from "../validators.js";

export function buildGroupOverviewStats({
  groupRow,
  memberRows,
  txRows,
  role,
}: {
  groupRow: Row;
  memberRows: Row[];
  txRows: Row[];
  role: "treasurer" | "member";
}) {
  let totalContributionsCents = 0;
  let pendingContributionsCents = 0;
  let pendingCount = 0;
  let totalExpensesCents = 0;

  const memberStatsById = new Map<
    number,
    { member_id: number; name: string; totalCents: number }
  >();
  let unassignedCents = 0;

  for (const m of memberRows) {
    const mid = Number(m.id);
    memberStatsById.set(mid, {
      member_id: mid,
      name: String(m.display_name),
      totalCents: 0,
    });
  }

  const expenseCategoryCents: Record<string, number> = {};
  const dailyTrendCents = new Map<string, { label: string; cents: number }>();
  const weeklyTrendCents = new Map<string, { label: string; cents: number }>();
  const monthlyTrendCents = new Map<string, { label: string; cents: number }>();
  const memberDailyCents = new Map<
    string,
    { label: string; members: Record<string, number> }
  >();

  for (const t of txRows) {
    const cents = toCentavos(Number(t.amount));
    const type = String(t.type);
    const status = String(t.status || "verified");

    if (type === "contribution") {
      if (status === "pending") {
        pendingContributionsCents += cents;
        pendingCount += 1;
        continue;
      }
      totalContributionsCents += cents;
      const mid = t.member_id === null ? null : Number(t.member_id);
      if (mid !== null && memberStatsById.has(mid)) {
        memberStatsById.get(mid)!.totalCents += cents;
      } else {
        unassignedCents += cents;
      }

      const memberName = t.member_name ? String(t.member_name) : "Unassigned";
      const dateStr = t.date ? String(t.date) : "";
      const dateObj = dateStr ? parseISO(dateStr) : null;
      if (dateObj && isValid(dateObj)) {
        const isoDay = format(dateObj, "yyyy-MM-dd");
        const dayLabel = format(dateObj, "MMM dd");
        const prevDay = dailyTrendCents.get(isoDay);
        dailyTrendCents.set(isoDay, {
          label: dayLabel,
          cents: (prevDay?.cents || 0) + cents,
        });

        const weekStart = startOfWeek(dateObj, { weekStartsOn: 1 });
        const isoWeek = format(weekStart, "yyyy-MM-dd");
        const weekLabel = format(weekStart, "MMM dd");
        const prevWeek = weeklyTrendCents.get(isoWeek);
        weeklyTrendCents.set(isoWeek, {
          label: weekLabel,
          cents: (prevWeek?.cents || 0) + cents,
        });

        const monthStart = startOfMonth(dateObj);
        const isoMonth = format(monthStart, "yyyy-MM");
        const monthLabel = format(monthStart, "MMM yyyy");
        const prevMonth = monthlyTrendCents.get(isoMonth);
        monthlyTrendCents.set(isoMonth, {
          label: monthLabel,
          cents: (prevMonth?.cents || 0) + cents,
        });

        const existingMemberDay = memberDailyCents.get(isoDay) || {
          label: dayLabel,
          members: {},
        };
        const safeKey = memberName === "date" ? "date (member)" : memberName;
        existingMemberDay.members[safeKey] =
          (existingMemberDay.members[safeKey] || 0) + cents;
        memberDailyCents.set(isoDay, existingMemberDay);
      }
    } else {
      totalExpensesCents += cents;
      const cat = t.category ? String(t.category) : "General Expense";
      expenseCategoryCents[cat] = (expenseCategoryCents[cat] || 0) + cents;
    }
  }

  const memberStats = Array.from(memberStatsById.values()).map((entry) => ({
    member_id: entry.member_id,
    name: entry.name,
    total_contribution: fromCentavos(entry.totalCents),
  }));
  if (unassignedCents > 0) {
    memberStats.push({
      member_id: 0,
      name: "Unassigned",
      total_contribution: fromCentavos(unassignedCents),
    });
  }

  return {
    group: {
      id: Number(groupRow.id),
      name: String(groupRow.name),
      invite_code: String(groupRow.invite_code),
      funding_goal: Number(groupRow.funding_goal || 0),
      split_mode: String(groupRow.split_mode || "equal_goal"),
      periodic_due_amount: Number(groupRow.periodic_due_amount || 0),
      role,
      member_count: memberRows.length,
    },
    stats: {
      totalContributions: fromCentavos(totalContributionsCents),
      pendingContributions: fromCentavos(pendingContributionsCents),
      pendingCount,
      totalExpenses: fromCentavos(totalExpensesCents),
      balance: fromCentavos(totalContributionsCents - totalExpensesCents),
      fundingGoal: Number(groupRow.funding_goal || 0),
      splitMode: String(groupRow.split_mode || "equal_goal"),
      periodicDueAmount: Number(groupRow.periodic_due_amount || 0),
      memberStats,
      categoryBreakdown: Object.entries(expenseCategoryCents)
        .map(([category, cents]) => ({ category, amount: fromCentavos(cents) }))
        .sort((a, b) => b.amount - a.amount),
      dailyTrend: [...dailyTrendCents.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([, v]) => ({ date: v.label, amount: fromCentavos(v.cents) })),
      weeklyTrend: [...weeklyTrendCents.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([, v]) => ({ week: v.label, amount: fromCentavos(v.cents) })),
      monthlyTrend: [...monthlyTrendCents.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([, v]) => ({ month: v.label, amount: fromCentavos(v.cents) })),
      memberDailyStats: [...memberDailyCents.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([, v]) => {
          const converted: Record<string, string | number> = {};
          for (const [k, cents] of Object.entries(v.members)) {
            converted[k] = fromCentavos(cents);
          }
          converted.date = v.label;
          return converted;
        }),
    },
  };
}
