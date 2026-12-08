import React, { useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  Clock,
  Pencil,
  Plus,
  Receipt,
  Settings,
  Users,
  X,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { format, parseISO } from "date-fns";
import { CircularProgressRing, SegmentedControl, formatPeso } from "../ui";
import { CategoryBadge, StatusBadge } from "../icons/CategoryBadge";
import type {
  GroupMember,
  GroupStats,
  GroupSummary,
  GroupTransaction,
} from "../../types";

const CHART_COLORS = ["#76E5A6", "#7C82F6", "#F4E878", "#F97316", "#38BDF8"];

export function GroupOverviewTab({
  group,
  currentUserId,
  theme,
  stats,
  members,
  transactions,
  onOpenNewTransaction,
  onEditTransaction,
  onNavigateLedger,
  onOpenGroupSettings,
  onUpdateGoal,
}: {
  group: GroupSummary;
  currentUserId: number;
  theme: "dark" | "light";
  stats: GroupStats | null;
  members: GroupMember[];
  transactions: GroupTransaction[];
  onOpenNewTransaction: () => void;
  onEditTransaction: (tx: GroupTransaction) => void;
  onNavigateLedger: () => void;
  onOpenGroupSettings: () => void;
  onUpdateGoal: (newGoal: number) => Promise<void>;
}) {
  const [timeframe, setTimeframe] = useState<"day" | "week" | "month">("week");
  const [memberView, setMemberView] = useState<"total" | "daily">("total");
  const [editingGoal, setEditingGoal] = useState(false);
  const [goalInput, setGoalInput] = useState("");
  const [savingGoal, setSavingGoal] = useState(false);

  const isLight = theme === "light";
  const isTreasurer = group.role === "treasurer";
  const fundingGoal = stats?.fundingGoal ?? group.funding_goal;
  const totalContributions = stats?.totalContributions || 0;
  const pendingContributions = stats?.pendingContributions || 0;
  const pendingCount = stats?.pendingCount || 0;
  const totalExpenses = stats?.totalExpenses || 0;
  const balance = stats?.balance || 0;
  const progressPct =
    fundingGoal > 0
      ? Math.min(100, Math.round((totalContributions / fundingGoal) * 100))
      : 0;
  const remainingToGoal = Math.max(0, fundingGoal - totalContributions);

  const recentTransactions = transactions.slice(0, 5);
  const categoryBreakdown = stats?.categoryBreakdown || [];
  const donutData = categoryBreakdown.slice(0, 5);

  const startEditGoal = () => {
    setGoalInput(String(fundingGoal));
    setEditingGoal(true);
  };

  const handleSaveGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseFloat(goalInput);
    if (!Number.isFinite(parsed) || parsed < 0) return;
    setSavingGoal(true);
    try {
      await onUpdateGoal(parsed);
      setEditingGoal(false);
    } finally {
      setSavingGoal(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Hero Row: Cobalt/Tangerine Virtual Treasury Card + Goal Ring Module */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Shared Treasury Card (Inspired by Image 2's cobalt+tangerine card + Image 1's clean hierarchy) */}
        <div className="relative overflow-hidden rounded-[28px] bg-brand-600 p-6 text-white shadow-lg sm:p-7 lg:col-span-7">
          <div className="pointer-events-none absolute -right-14 -top-14 h-48 w-48 rounded-full bg-tangerine/85" />
          <div className="pointer-events-none absolute -bottom-20 right-16 h-40 w-40 rounded-full bg-white/10 blur-2xl" />

          <div className="relative z-10 flex flex-col justify-between space-y-6">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/15 backdrop-blur-sm">
                    <Users className="h-4 w-4 text-white" />
                  </span>
                  <span className="text-xs font-bold text-indigo-100">
                    Shared fund balance
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-[#141625]/30 px-3 py-1 text-[11px] font-bold capitalize text-white backdrop-blur-sm">
                    {group.role}
                  </span>
                  <button
                    type="button"
                    onClick={onOpenGroupSettings}
                    aria-label="Group settings"
                    title="Group settings"
                    className="flex h-7 w-7 items-center justify-center rounded-full bg-[#141625]/30 text-white backdrop-blur-sm transition-colors hover:bg-[#141625]/50"
                  >
                    <Settings className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <p className="num mt-4 text-4xl font-extrabold tracking-tight text-white sm:text-5xl">
                {formatPeso(balance)}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-white/15 pt-5">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-mint/20 text-mint">
                  <ArrowDownLeft className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-[11px] text-indigo-100/80">Verified pool</p>
                  <p className="num text-sm font-extrabold text-white">
                    {formatPeso(totalContributions)}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-2xl bg-white/15 text-butter">
                  <ArrowUpRight className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-[11px] text-indigo-100/80">Total spent</p>
                  <p className="num text-sm font-extrabold text-white">
                    {formatPeso(totalExpenses)}
                  </p>
                </div>
              </div>

              {pendingCount > 0 && (
                <button
                  type="button"
                  onClick={onNavigateLedger}
                  className="flex items-center gap-2 rounded-2xl bg-[#141625]/35 px-3.5 py-2 text-left backdrop-blur-sm transition-colors hover:bg-[#141625]/50"
                >
                  <Clock className="h-4 w-4 text-butter" />
                  <div>
                    <p className="text-[11px] font-semibold text-butter">
                      {pendingCount} pending review
                    </p>
                    <p className="num text-xs font-bold text-white">
                      {formatPeso(pendingContributions)}
                    </p>
                  </div>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Funding Goal Ring Card */}
        <div
          className={`flex flex-col justify-between rounded-[28px] p-6 shadow-lg transition-colors lg:col-span-5 ${
            isLight
              ? "surface-card text-ink"
              : "bg-[#1C1E26] text-white ring-1 ring-white/10"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <p
              className={`text-xs font-semibold ${
                isLight ? "text-muted" : "text-slate-300"
              }`}
            >
              Funding goal progress
            </p>
            {isTreasurer && !editingGoal && (
              <button
                type="button"
                onClick={startEditGoal}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold transition-colors ${
                  isLight
                    ? "bg-elevated text-ink hover:opacity-85"
                    : "bg-white/10 text-slate-200 hover:bg-white/20"
                }`}
              >
                <Pencil className="h-3 w-3" />
                Edit goal
              </button>
            )}
            {editingGoal && (
              <button
                type="button"
                onClick={() => setEditingGoal(false)}
                className={`rounded-full p-1.5 ${
                  isLight
                    ? "bg-elevated text-muted hover:text-ink"
                    : "bg-white/10 text-slate-300 hover:bg-white/20"
                }`}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {editingGoal ? (
            <form
              onSubmit={handleSaveGoal}
              className="my-auto flex items-center gap-2 py-4"
            >
              <div className="relative flex-1">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs text-muted">
                  ₱
                </span>
                <input
                  type="number"
                  min="0"
                  step="100"
                  value={goalInput}
                  onChange={(e) => setGoalInput(e.target.value)}
                  className="field-input num pl-8"
                  autoFocus
                  required
                />
              </div>
              <button
                type="submit"
                disabled={savingGoal}
                className={`inline-flex items-center gap-1 rounded-xl px-3.5 py-2.5 text-xs font-bold disabled:opacity-50 ${
                  isLight
                    ? "bg-brand-600 text-white hover:bg-brand-700"
                    : "bg-mint text-[#0E1F16] hover:brightness-95"
                }`}
              >
                <Check className="h-3.5 w-3.5" />
                Save
              </button>
            </form>
          ) : (
            <div className="my-4 flex items-center gap-4">
              <CircularProgressRing
                percentage={progressPct}
                size={68}
                strokeWidth={6}
                trackColor={isLight ? "#E6E9F4" : "rgba(255,255,255,0.12)"}
                progressColor={isLight ? "#4640DE" : "#76E5A6"}
                labelClassName={isLight ? "text-ink" : "text-white"}
              />
              <div className="min-w-0">
                <p
                  className={`text-xs ${
                    isLight ? "text-muted" : "text-slate-400"
                  }`}
                >
                  Target pool
                </p>
                <p
                  className={`num mt-0.5 text-2xl font-extrabold tracking-tight ${
                    isLight ? "text-ink" : "text-white"
                  }`}
                >
                  {formatPeso(fundingGoal, 0)}
                </p>
                <p
                  className={`mt-0.5 text-xs ${
                    isLight ? "text-muted" : "text-slate-400"
                  }`}
                >
                  {remainingToGoal > 0
                    ? `${formatPeso(remainingToGoal, 0)} remaining`
                    : fundingGoal > 0
                      ? "Funding goal reached"
                      : "No funding goal set"}
                </p>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={onOpenNewTransaction}
            className={`inline-flex w-full items-center justify-center gap-1.5 rounded-2xl py-2.5 text-xs font-extrabold transition-all active:scale-[0.99] ${
              isLight
                ? "bg-brand-600 text-white hover:bg-brand-700"
                : "bg-butter text-[#141625] hover:brightness-95"
            }`}
          >
            <Plus className="h-4 w-4" />
            Record group transaction
          </button>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="surface-card rounded-3xl p-6">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-ink">
                Member contributions
              </h3>
              <p className="text-xs text-muted">
                Verified pool breakdown across teammates
              </p>
            </div>
            <SegmentedControl
              options={[
                { value: "total", label: "Total" },
                { value: "daily", label: "Daily" },
              ]}
              value={memberView}
              onChange={setMemberView}
            />
          </div>

          {members.length === 0 ? (
            <div className="flex h-64 items-center justify-center rounded-2xl border border-dashed border-line text-sm text-muted">
              Add team members to visualize contributions.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={
                    memberView === "total"
                      ? stats?.memberStats || []
                      : stats?.memberDailyStats || []
                  }
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="var(--chart-grid)"
                  />
                  <XAxis
                    dataKey={memberView === "total" ? "name" : "date"}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: "var(--chart-tick)", fontSize: 12 }}
                    dy={8}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: "var(--chart-tick)", fontSize: 12 }}
                    tickFormatter={(v) =>
                      `₱${v >= 1000 ? (v / 1000).toFixed(1) + "k" : v}`
                    }
                  />
                  <Tooltip
                    cursor={{ fill: "rgba(124, 130, 246, 0.08)" }}
                    formatter={(v: any) => formatPeso(Number(v))}
                    contentStyle={{
                      borderRadius: "14px",
                      border: "none",
                      backgroundColor: "var(--chart-tooltip-bg)",
                      color: "var(--chart-tooltip-text)",
                      fontWeight: 700,
                      fontSize: "12px",
                    }}
                    itemStyle={{ color: "var(--chart-tooltip-text)" }}
                    labelStyle={{ color: "var(--chart-tooltip-text)", opacity: 0.7 }}
                  />
                  {memberView === "total" ? (
                    <Bar
                      dataKey="total_contribution"
                      name="Contributed"
                      fill="#76E5A6"
                      radius={[10, 10, 4, 4]}
                      barSize={28}
                    />
                  ) : (
                    members.map((m, idx) => (
                      <Bar
                        key={m.id}
                        dataKey={m.display_name}
                        stackId="a"
                        fill={CHART_COLORS[idx % CHART_COLORS.length]}
                        radius={
                          idx === members.length - 1
                            ? [10, 10, 0, 0]
                            : [0, 0, 0, 0]
                        }
                        barSize={28}
                      />
                    ))
                  )}
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="surface-card rounded-3xl p-6">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-ink">
                Contribution trend
              </h3>
              <p className="text-xs text-muted">
                Verified project inflow over time
              </p>
            </div>
            <SegmentedControl
              options={[
                { value: "day", label: "Day" },
                { value: "week", label: "Week" },
                { value: "month", label: "Month" },
              ]}
              value={timeframe}
              onChange={setTimeframe}
            />
          </div>

          {totalContributions === 0 ? (
            <div className="flex h-64 items-center justify-center rounded-2xl border border-dashed border-line text-sm text-muted">
              Verified contributions will chart here.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={
                    timeframe === "day"
                      ? stats?.dailyTrend || []
                      : timeframe === "week"
                        ? stats?.weeklyTrend || []
                        : stats?.monthlyTrend || []
                  }
                >
                  <defs>
                    <linearGradient
                      id="groupInflowFill"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop offset="5%" stopColor="#7C82F6" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#7C82F6" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="var(--chart-grid)"
                  />
                  <XAxis
                    dataKey={
                      timeframe === "day"
                        ? "date"
                        : timeframe === "week"
                          ? "week"
                          : "month"
                    }
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: "var(--chart-tick)", fontSize: 12 }}
                    dy={8}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: "var(--chart-tick)", fontSize: 12 }}
                    tickFormatter={(v) =>
                      `₱${v >= 1000 ? (v / 1000).toFixed(1) + "k" : v}`
                    }
                  />
                  <Tooltip
                    formatter={(v: any) => formatPeso(Number(v))}
                    contentStyle={{
                      borderRadius: "14px",
                      border: "none",
                      backgroundColor: "var(--chart-tooltip-bg)",
                      color: "var(--chart-tooltip-text)",
                      fontWeight: 700,
                      fontSize: "12px",
                    }}
                    itemStyle={{ color: "var(--chart-tooltip-text)" }}
                    labelStyle={{ color: "var(--chart-tooltip-text)", opacity: 0.7 }}
                  />
                  <Area
                    type="monotone"
                    dataKey="amount"
                    name="Contributions"
                    stroke="#7C82F6"
                    strokeWidth={3}
                    fill="url(#groupInflowFill)"
                    activeDot={{
                      r: 6,
                      fill: "#F97316",
                      stroke: isLight ? "#FFFFFF" : "#1C1E26",
                      strokeWidth: 2,
                    }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Recent Activity & Category Donut */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="surface-card rounded-3xl p-5 sm:p-6 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-ink">Recent activity</h3>
              <p className="text-xs text-muted">
                Latest contributions and shared expenses
              </p>
            </div>
            {transactions.length > 0 && (
              <button
                type="button"
                onClick={onNavigateLedger}
                className="rounded-full bg-elevated px-3.5 py-1.5 text-xs font-bold text-ink hover:opacity-85"
              >
                Full ledger
              </button>
            )}
          </div>

          {recentTransactions.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line py-12 text-center">
              <Receipt className="mb-3 h-8 w-8 text-subtle" />
              <p className="text-sm font-bold text-ink">No transactions yet</p>
              <button
                type="button"
                onClick={onOpenNewTransaction}
                className="mt-4 inline-flex items-center gap-1.5 rounded-2xl bg-brand-600 px-4 py-2 text-xs font-bold text-white hover:bg-brand-700"
              >
                <Plus className="h-3.5 w-3.5" />
                Record transaction
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              {recentTransactions.map((t) => {
                const canModify =
                  isTreasurer ||
                  (t.status === "pending" &&
                    t.created_by_user_id === currentUserId);
                return (
                <button
                  key={t.id}
                  type="button"
                  disabled={!canModify}
                  onClick={() => canModify && onEditTransaction(t)}
                  className={`flex w-full items-center justify-between gap-3 rounded-2xl bg-elevated/55 px-3.5 py-3 text-left transition-colors ${
                    canModify ? "cursor-pointer hover:bg-elevated" : "cursor-default"
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${
                        t.status === "pending"
                          ? "bg-tangerine/20 text-tangerine"
                          : t.type === "contribution"
                            ? "bg-mint/20 text-emerald-500"
                            : "bg-rose-500/15 text-rose-500"
                      }`}
                    >
                      {t.status === "pending" ? (
                        <Clock className="h-4 w-4" />
                      ) : t.type === "contribution" ? (
                        <ArrowDownLeft className="h-4 w-4" />
                      ) : (
                        <ArrowUpRight className="h-4 w-4" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-sm font-bold text-ink">
                          {t.description || t.category}
                        </p>
                        {t.status === "pending" ? (
                          <StatusBadge variant="pending" />
                        ) : (
                          <CategoryBadge category={t.category} />
                        )}
                      </div>
                      <p className="truncate text-xs text-muted">
                        {format(parseISO(t.date), "MMM d, yyyy")}
                        {t.member_name
                          ? ` · ${t.member_name}`
                          : ` · ${t.category}`}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`num shrink-0 text-sm font-extrabold ${
                      t.type === "contribution"
                        ? "text-emerald-500"
                        : "text-ink"
                    }`}
                  >
                    {t.type === "contribution" ? "+" : "-"}
                    {formatPeso(t.amount)}
                  </span>
                </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Category Donut */}
        <div className="surface-card flex flex-col justify-between rounded-3xl p-5 sm:p-6 lg:col-span-5">
          <div className="mb-2">
            <h3 className="text-base font-bold text-ink">
              Spending by category
            </h3>
            <p className="text-xs text-muted">
              Where shared funds have been spent
            </p>
          </div>

          {donutData.length === 0 ? (
            <div className="flex h-52 items-center justify-center rounded-2xl border border-dashed border-line text-sm text-muted">
              No expenses logged yet.
            </div>
          ) : (
            <>
              <div className="relative mx-auto my-2 h-44 w-full max-w-[200px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={donutData}
                      dataKey="amount"
                      nameKey="category"
                      cx="50%"
                      cy="50%"
                      innerRadius={56}
                      outerRadius={76}
                      paddingAngle={4}
                      cornerRadius={8}
                      stroke="none"
                    >
                      {donutData.map((entry, idx) => (
                        <Cell
                          key={entry.category}
                          fill={CHART_COLORS[idx % CHART_COLORS.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(v: any) => formatPeso(Number(v))}
                      contentStyle={{
                        borderRadius: "12px",
                        border: "none",
                        backgroundColor: "var(--chart-tooltip-bg)",
                        color: "var(--chart-tooltip-text)",
                        fontWeight: 700,
                        fontSize: "12px",
                      }}
                      itemStyle={{ color: "var(--chart-tooltip-text)" }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="text-[11px] font-medium text-muted">
                    Expenses
                  </span>
                  <span className="num text-base font-extrabold text-ink">
                    {formatPeso(totalExpenses, 0)}
                  </span>
                </div>
              </div>

              <div className="mt-3 grid grid-cols-3 gap-3 border-t border-line pt-4">
                {donutData.slice(0, 3).map((item, idx) => {
                  const share =
                    totalExpenses > 0
                      ? Math.round((item.amount / totalExpenses) * 100)
                      : 0;
                  const color = CHART_COLORS[idx % CHART_COLORS.length];
                  return (
                    <div key={item.category} className="min-w-0">
                      <p className="truncate text-[11px] font-medium text-muted">
                        {item.category}
                      </p>
                      <p className="num mt-0.5 text-base font-extrabold text-ink">
                        {share}%
                      </p>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-elevated">
                        <div
                          style={{
                            width: `${Math.max(8, share)}%`,
                            backgroundColor: color,
                          }}
                          className="h-full rounded-full"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
