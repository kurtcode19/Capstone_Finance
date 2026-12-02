import React, { useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  Pencil,
  Plus,
  Receipt,
  X,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { format, parseISO } from "date-fns";
import { SegmentedControl, formatPeso } from "./ui";
import type { Member, Stats, Transaction } from "../types";

const CHART_COLORS = ["#0F766E", "#2563EB", "#D97706", "#7C3AED", "#E11D48"];

export function DashboardTab({
  stats,
  members,
  transactions,
  onOpenNewTransaction,
  onEditTransaction,
  onNavigateLedger,
  onUpdateGoal,
}: {
  stats: Stats | null;
  members: Member[];
  transactions: Transaction[];
  onOpenNewTransaction: () => void;
  onEditTransaction: (tx: Transaction) => void;
  onNavigateLedger: () => void;
  onUpdateGoal: (newGoal: number) => Promise<void>;
}) {
  const [timeframe, setTimeframe] = useState<"day" | "week" | "month">("week");
  const [memberView, setMemberView] = useState<"total" | "daily">("total");
  const [editingGoal, setEditingGoal] = useState(false);
  const [goalInput, setGoalInput] = useState("");
  const [savingGoal, setSavingGoal] = useState(false);

  const monthlyGoal = stats?.monthlyGoal || 50000;
  const totalContributions = stats?.totalContributions || 0;
  const totalExpenses = stats?.totalExpenses || 0;
  const balance = stats?.balance || 0;
  const progressPct = Math.min(
    100,
    Math.round((totalContributions / Math.max(1, monthlyGoal)) * 100)
  );
  const remainingToGoal = Math.max(0, monthlyGoal - totalContributions);

  const recentTransactions = transactions.slice(0, 5);
  const categoryBreakdown = stats?.categoryBreakdown || [];
  const maxCategory = categoryBreakdown[0]?.amount || 1;

  const startEditGoal = () => {
    setGoalInput(String(monthlyGoal));
    setEditingGoal(true);
  };

  const handleSaveGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseFloat(goalInput);
    if (!Number.isFinite(parsed) || parsed <= 0) return;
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
      {/* Signature Treasury Balance Hero */}
      <section className="rounded-2xl bg-slate-950 p-6 text-white shadow-sm sm:p-8">
        <div className="grid gap-8 lg:grid-cols-12 lg:items-end">
          <div className="space-y-5 lg:col-span-7">
            <div>
              <p className="text-sm font-medium text-slate-400">
                Available cash balance
              </p>
              <p className="num mt-1.5 font-mono text-4xl font-semibold tracking-tight text-white sm:text-5xl">
                {formatPeso(balance)}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-x-8 gap-y-3 border-t border-white/10 pt-5">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
                  <ArrowDownLeft className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-xs text-slate-400">Total contributions</p>
                  <p className="num text-sm font-semibold text-white">
                    {formatPeso(totalContributions)}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-500/15 text-rose-400">
                  <ArrowUpRight className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-xs text-slate-400">Total expenses</p>
                  <p className="num text-sm font-semibold text-white">
                    {formatPeso(totalExpenses)}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Goal Progress Module */}
          <div className="rounded-xl border border-white/10 bg-white/[0.04] p-5 lg:col-span-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-slate-300">
                Funding goal progress
              </p>
              {!editingGoal ? (
                <button
                  type="button"
                  onClick={startEditGoal}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
                >
                  <Pencil className="h-3 w-3" />
                  Edit goal
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setEditingGoal(false)}
                  className="rounded-md p-1 text-slate-400 hover:bg-white/10 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {editingGoal ? (
              <form
                onSubmit={handleSaveGoal}
                className="mt-3 flex items-center gap-2"
              >
                <div className="relative flex-1">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                    ₱
                  </span>
                  <input
                    type="number"
                    min="1"
                    step="100"
                    value={goalInput}
                    onChange={(e) => setGoalInput(e.target.value)}
                    className="num w-full rounded-lg border border-white/20 bg-slate-900 py-2 pl-7 pr-3 text-sm text-white focus:border-brand-500 focus:outline-none"
                    autoFocus
                    required
                  />
                </div>
                <button
                  type="submit"
                  disabled={savingGoal}
                  className="inline-flex items-center gap-1 rounded-lg bg-brand-600 px-3 py-2 text-xs font-semibold text-white hover:bg-brand-500 disabled:opacity-50"
                >
                  <Check className="h-3.5 w-3.5" />
                  Save
                </button>
              </form>
            ) : (
              <>
                <div className="mt-2.5 flex items-baseline justify-between">
                  <span className="num font-mono text-2xl font-semibold text-white">
                    {progressPct}%
                  </span>
                  <span className="num text-xs text-slate-400">
                    Target {formatPeso(monthlyGoal, 0)}
                  </span>
                </div>
                <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    style={{ width: `${progressPct}%` }}
                    className="h-full rounded-full bg-brand-500 transition-all duration-700"
                  />
                </div>
                <p className="mt-2.5 text-xs text-slate-400">
                  {remainingToGoal > 0
                    ? `${formatPeso(remainingToGoal, 0)} remaining to reach target`
                    : "Funding goal reached"}
                </p>
              </>
            )}
          </div>
        </div>
      </section>

      {/* Charts Grid */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="surface-card rounded-2xl p-6">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Member contributions
              </h3>
              <p className="text-xs text-slate-500">
                Pool breakdown across team members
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
            <div className="flex h-64 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 text-center text-sm text-slate-500">
              Add team members to visualize their contributions.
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
                    stroke="#EEF2F6"
                  />
                  <XAxis
                    dataKey={memberView === "total" ? "name" : "date"}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: "#64748B", fontSize: 12 }}
                    dy={8}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: "#64748B", fontSize: 12 }}
                    tickFormatter={(v) =>
                      `₱${v >= 1000 ? (v / 1000).toFixed(1) + "k" : v}`
                    }
                  />
                  <Tooltip
                    cursor={{ fill: "#F8FAFC" }}
                    formatter={(value: any) => formatPeso(Number(value))}
                    contentStyle={{
                      borderRadius: "12px",
                      border: "1px solid #E2E8F0",
                      boxShadow: "0 10px 25px -5px rgb(15 23 42 / 0.08)",
                      fontSize: "12px",
                    }}
                  />
                  {memberView === "total" ? (
                    <Bar
                      dataKey="total_contribution"
                      name="Contributed"
                      fill="#0F766E"
                      radius={[6, 6, 0, 0]}
                      barSize={30}
                    />
                  ) : (
                    members.map((m, idx) => (
                      <Bar
                        key={m.id}
                        dataKey={m.name}
                        stackId="a"
                        fill={CHART_COLORS[idx % CHART_COLORS.length]}
                        radius={
                          idx === members.length - 1
                            ? [6, 6, 0, 0]
                            : [0, 0, 0, 0]
                        }
                        barSize={30}
                      />
                    ))
                  )}
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="surface-card rounded-2xl p-6">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Contribution trend
              </h3>
              <p className="text-xs text-slate-500">
                Cash inflow over time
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
            <div className="flex h-64 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 text-center text-sm text-slate-500">
              Record a contribution to see inflow trends.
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
                      id="inflowFill"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop
                        offset="5%"
                        stopColor="#0F766E"
                        stopOpacity={0.18}
                      />
                      <stop
                        offset="95%"
                        stopColor="#0F766E"
                        stopOpacity={0}
                      />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="#EEF2F6"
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
                    tick={{ fill: "#64748B", fontSize: 12 }}
                    dy={8}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: "#64748B", fontSize: 12 }}
                    tickFormatter={(v) =>
                      `₱${v >= 1000 ? (v / 1000).toFixed(1) + "k" : v}`
                    }
                  />
                  <Tooltip
                    formatter={(value: any) => formatPeso(Number(value))}
                    contentStyle={{
                      borderRadius: "12px",
                      border: "1px solid #E2E8F0",
                      boxShadow: "0 10px 25px -5px rgb(15 23 42 / 0.08)",
                      fontSize: "12px",
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="amount"
                    name="Contributions"
                    stroke="#0F766E"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#inflowFill)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Recent Activity & Category Breakdown */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="surface-card rounded-2xl p-6 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Recent activity
              </h3>
              <p className="text-xs text-slate-500">
                Latest contributions and expenses
              </p>
            </div>
            {transactions.length > 0 && (
              <button
                type="button"
                onClick={onNavigateLedger}
                className="text-xs font-semibold text-brand-600 hover:text-brand-700"
              >
                View full ledger
              </button>
            )}
          </div>

          {recentTransactions.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 py-12 text-center">
              <Receipt className="mb-3 h-8 w-8 text-slate-300" />
              <p className="text-sm font-medium text-slate-700">
                No transactions yet
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Log your first contribution or project expense to get started.
              </p>
              <button
                type="button"
                onClick={onOpenNewTransaction}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                <Plus className="h-3.5 w-3.5" />
                Record transaction
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {recentTransactions.map((t) => (
                <div
                  key={t.id}
                  onClick={() => onEditTransaction(t)}
                  className="flex cursor-pointer items-center justify-between gap-4 py-3.5 transition-colors hover:bg-slate-50/70 -mx-2 px-2 rounded-xl"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                        t.type === "contribution"
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-rose-50 text-rose-700"
                      }`}
                    >
                      {t.type === "contribution" ? (
                        <ArrowDownLeft className="h-4 w-4" />
                      ) : (
                        <ArrowUpRight className="h-4 w-4" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900">
                        {t.description || t.category}
                      </p>
                      <p className="truncate text-xs text-slate-500">
                        {format(parseISO(t.date), "MMM d, yyyy")}
                        {t.member_name ? ` · ${t.member_name}` : ` · ${t.category}`}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`num shrink-0 text-sm font-semibold ${
                      t.type === "contribution"
                        ? "text-emerald-700"
                        : "text-slate-900"
                    }`}
                  >
                    {t.type === "contribution" ? "+" : "-"}
                    {formatPeso(t.amount)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="surface-card rounded-2xl p-6 lg:col-span-5">
          <div className="mb-4">
            <h3 className="text-base font-semibold text-slate-900">
              Spending by category
            </h3>
            <p className="text-xs text-slate-500">
              Where project funds have been spent
            </p>
          </div>

          {categoryBreakdown.length === 0 ? (
            <div className="flex h-48 items-center justify-center rounded-xl border border-dashed border-slate-200 px-4 text-center text-sm text-slate-500">
              No expenses logged yet.
            </div>
          ) : (
            <div className="space-y-4">
              {categoryBreakdown.map((item) => {
                const share =
                  totalExpenses > 0
                    ? Math.round((item.amount / totalExpenses) * 100)
                    : 0;
                const width = Math.max(
                  6,
                  Math.round((item.amount / maxCategory) * 100)
                );
                return (
                  <div key={item.category} className="space-y-1.5">
                    <div className="flex items-center justify-between text-sm">
                      <span className="truncate font-medium text-slate-700">
                        {item.category}
                      </span>
                      <span className="num shrink-0 font-semibold text-slate-900">
                        {formatPeso(item.amount, 0)}{" "}
                        <span className="text-xs font-normal text-slate-400">
                          ({share}%)
                        </span>
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        style={{ width: `${width}%` }}
                        className="h-full rounded-full bg-slate-800"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
