import React from "react";
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowRightLeft,
  ArrowUpRight,
  Banknote,
  Building2,
  CalendarClock,
  PiggyBank,
  Smartphone,
  Wallet,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { format, parseISO } from "date-fns";
import { formatPeso } from "../ui";
import type {
  GroupObligation,
  PersonalTransaction,
  WalletSummary,
  WalletType,
} from "../../types";

const WALLET_META: {
  key: WalletType;
  label: string;
  icon: React.ReactNode;
  accent: string;
}[] = [
  {
    key: "cash",
    label: "Cash",
    icon: <Banknote className="h-4 w-4" />,
    accent: "bg-emerald-50 text-emerald-700",
  },
  {
    key: "gcash",
    label: "GCash",
    icon: <Smartphone className="h-4 w-4" />,
    accent: "bg-sky-50 text-sky-700",
  },
  {
    key: "maya",
    label: "Maya",
    icon: <Wallet className="h-4 w-4" />,
    accent: "bg-teal-50 text-teal-700",
  },
  {
    key: "bank",
    label: "Bank",
    icon: <Building2 className="h-4 w-4" />,
    accent: "bg-slate-100 text-slate-700",
  },
];

export function WalletOverviewTab({
  summary,
  obligations,
  transactions,
  onPayGroup,
  onLogAllowance,
  onOpenSettings,
  onEditTransaction,
  onNavigateTab,
}: {
  summary: WalletSummary | null;
  obligations: GroupObligation[];
  transactions: PersonalTransaction[];
  onPayGroup: (groupId: number, amount: number) => void;
  onLogAllowance: () => void;
  onOpenSettings: () => void;
  onEditTransaction: (tx: PersonalTransaction) => void;
  onNavigateTab: (tab: "transactions" | "pockets" | "obligations") => void;
}) {
  const dailySafe = summary?.dailySafeToSpend || 0;
  const personalBalance = summary?.personalBalance || 0;
  const savings = summary?.ringFencedSavings || 0;
  const pendingDues = summary?.pendingGroupObligations || 0;
  const daysLeft = summary?.daysUntilNextAllowance || 7;
  const allowanceAmount = summary?.allowanceAmount || 0;
  const totalOutflow = summary?.totalOutflow || 0;
  const categoryBreakdown = summary?.categoryBreakdown || [];
  const maxCategory = categoryBreakdown[0]?.amount || 1;
  const unpaidObligations = obligations.filter((o) => o.remaining > 0);
  const recentTx = transactions.slice(0, 5);

  return (
    <div className="space-y-6">
      {/* Safe-to-Spend Hero */}
      <section className="rounded-2xl bg-slate-950 p-6 text-white shadow-sm sm:p-8">
        <div className="grid gap-8 lg:grid-cols-12 lg:items-end">
          <div className="space-y-5 lg:col-span-7">
            <div>
              <p className="text-sm font-medium text-emerald-400">
                Daily safe-to-spend limit
              </p>
              <div className="mt-1.5 flex items-baseline gap-3">
                <p className="num font-mono text-4xl font-semibold tracking-tight text-white sm:text-5xl">
                  {formatPeso(dailySafe)}
                </p>
                <span className="text-sm text-slate-400">/ day</span>
              </div>
              <p className="mt-2 text-xs text-slate-400">
                Calculated for the next{" "}
                <span className="font-semibold text-slate-200">
                  {daysLeft} {daysLeft === 1 ? "day" : "days"}
                </span>
                {summary?.nextAllowanceDate
                  ? ` (until ${format(parseISO(summary.nextAllowanceDate), "MMM d")})`
                  : " · set your next allowance date for exact burn rate"}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-x-7 gap-y-3 border-t border-white/10 pt-5">
              <div>
                <p className="text-xs text-slate-400">Total cash on hand</p>
                <p className="num mt-0.5 text-base font-semibold text-white">
                  {formatPeso(personalBalance)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Ring-fenced savings</p>
                <p className="num mt-0.5 text-base font-semibold text-emerald-400">
                  {formatPeso(savings)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Pending group dues</p>
                <p className="num mt-0.5 text-base font-semibold text-amber-400">
                  {formatPeso(pendingDues)}
                </p>
              </div>
            </div>
          </div>

          {/* Allowance Quick-Action Card */}
          <div className="rounded-xl border border-white/10 bg-white/[0.04] p-5 lg:col-span-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-300">
                <CalendarClock className="h-4 w-4 text-emerald-400" />
                <span>Allowance schedule</span>
              </div>
              <button
                type="button"
                onClick={onOpenSettings}
                className="text-xs font-medium text-slate-300 hover:text-white"
              >
                Configure
              </button>
            </div>

            {allowanceAmount > 0 ? (
              <div className="mt-3 space-y-3">
                <div>
                  <p className="num font-mono text-2xl font-semibold text-white">
                    {formatPeso(allowanceAmount, 0)}
                    <span className="ml-1.5 font-sans text-xs font-normal text-slate-400">
                      / {summary?.allowanceCycle || "weekly"}
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onLogAllowance}
                  className="w-full rounded-xl bg-brand-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-brand-500"
                >
                  Log {summary?.allowanceCycle || "weekly"} allowance now
                </button>
              </div>
            ) : (
              <div className="mt-3 space-y-3">
                <p className="text-xs leading-relaxed text-slate-400">
                  Set your recurring allowance amount and next payday to enable
                  one-click logging and accurate daily limits.
                </p>
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="w-full rounded-xl bg-white/10 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/15"
                >
                  Set allowance schedule
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Pending Group Obligations Alert */}
      {unpaidObligations.length > 0 && (
        <div className="flex flex-col justify-between gap-4 rounded-2xl border border-amber-200 bg-amber-50/70 p-5 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div>
              <p className="text-sm font-semibold text-amber-950">
                You have {formatPeso(pendingDues)} in remaining group
                contributions
              </p>
              <p className="mt-0.5 text-xs text-amber-800">
                Across {unpaidObligations.length}{" "}
                {unpaidObligations.length === 1 ? "project" : "projects"} (
                {unpaidObligations.map((o) => o.groupName).join(", ")}).
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigateTab("obligations")}
              className="rounded-xl border border-amber-300 bg-white px-3.5 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-50"
            >
              View all
            </button>
            <button
              type="button"
              onClick={() =>
                onPayGroup(
                  unpaidObligations[0].groupId,
                  unpaidObligations[0].remaining
                )
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              <ArrowRightLeft className="h-3.5 w-3.5" />
              Pay now
            </button>
          </div>
        </div>
      )}

      {/* Wallet Breakdown */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {WALLET_META.map((w) => {
          const val = summary?.walletBreakdown?.[w.key] || 0;
          return (
            <div key={w.key} className="surface-card rounded-2xl p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">
                  {w.label}
                </span>
                <span
                  className={`flex h-8 w-8 items-center justify-center rounded-lg ${w.accent}`}
                >
                  {w.icon}
                </span>
              </div>
              <p
                className={`num mt-3 font-mono text-xl font-semibold ${
                  val < 0 ? "text-red-600" : "text-slate-900"
                }`}
              >
                {formatPeso(val)}
              </p>
            </div>
          );
        })}
      </div>

      {/* Spending Trend + Category Breakdown */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="surface-card rounded-2xl p-6 lg:col-span-7">
          <div className="mb-5">
            <h3 className="text-base font-semibold text-slate-900">
              Daily spending
            </h3>
            <p className="text-xs text-slate-500">
              Recent personal expenses and group transfers
            </p>
          </div>

          {(summary?.dailySpendTrend?.length || 0) === 0 ? (
            <div className="flex h-56 items-center justify-center rounded-xl border border-dashed border-slate-200 text-sm text-slate-500">
              No personal spending recorded yet.
            </div>
          ) : (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={summary?.dailySpendTrend || []}>
                  <defs>
                    <linearGradient
                      id="personalSpendFill"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop
                        offset="5%"
                        stopColor="#0F766E"
                        stopOpacity={0.2}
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
                    dataKey="date"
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
                    formatter={(v: any) => formatPeso(Number(v))}
                    contentStyle={{
                      borderRadius: "12px",
                      border: "1px solid #E2E8F0",
                      fontSize: "12px",
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="amount"
                    name="Spent"
                    stroke="#0F766E"
                    strokeWidth={2.5}
                    fill="url(#personalSpendFill)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="surface-card rounded-2xl p-6 lg:col-span-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Spending breakdown
              </h3>
              <p className="text-xs text-slate-500">Top personal categories</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab("pockets")}
              className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:text-brand-700"
            >
              <PiggyBank className="h-3.5 w-3.5" />
              Goals
            </button>
          </div>

          {categoryBreakdown.length === 0 ? (
            <div className="flex h-48 items-center justify-center rounded-xl border border-dashed border-slate-200 text-sm text-slate-500">
              Expenses will appear here by category.
            </div>
          ) : (
            <div className="space-y-4">
              {categoryBreakdown.slice(0, 6).map((item) => {
                const share =
                  totalOutflow > 0
                    ? Math.round((item.amount / totalOutflow) * 100)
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
                        className="h-full rounded-full bg-brand-600"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Recent Personal Activity */}
      <div className="surface-card rounded-2xl p-6">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Recent wallet activity
            </h3>
            <p className="text-xs text-slate-500">
              Latest allowance entries, expenses, and group transfers
            </p>
          </div>
          {transactions.length > 0 && (
            <button
              type="button"
              onClick={() => onNavigateTab("transactions")}
              className="text-xs font-semibold text-brand-600 hover:text-brand-700"
            >
              View all transactions
            </button>
          )}
        </div>

        {recentTx.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-500">
            No wallet activity yet. Press <kbd className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs">N</kbd> to record your first entry.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {recentTx.map((t) => (
              <div
                key={t.id}
                onClick={() => onEditTransaction(t)}
                className="-mx-2 flex cursor-pointer items-center justify-between gap-4 rounded-xl px-2 py-3.5 transition-colors hover:bg-slate-50/70"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                      t.type === "allowance"
                        ? "bg-emerald-50 text-emerald-700"
                        : t.type === "group_transfer"
                          ? "bg-indigo-50 text-indigo-700"
                          : "bg-slate-100 text-slate-700"
                    }`}
                  >
                    {t.type === "allowance" ? (
                      <ArrowDownLeft className="h-4 w-4" />
                    ) : t.type === "group_transfer" ? (
                      <ArrowRightLeft className="h-4 w-4" />
                    ) : (
                      <ArrowUpRight className="h-4 w-4" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900">
                      {t.note || t.category}
                    </p>
                    <p className="truncate text-xs text-slate-500">
                      {format(parseISO(t.date), "MMM d, yyyy")} ·{" "}
                      {t.wallet.toUpperCase()}
                      {t.linked_group_name ? ` · ${t.linked_group_name}` : ""}
                    </p>
                  </div>
                </div>
                <span
                  className={`num shrink-0 text-sm font-semibold ${
                    t.type === "allowance"
                      ? "text-emerald-700"
                      : "text-slate-900"
                  }`}
                >
                  {t.type === "allowance" ? "+" : "-"}
                  {formatPeso(t.amount)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
