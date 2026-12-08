import React, { useState } from "react";
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowRightLeft,
  ArrowUpRight,
  CalendarClock,
  CalendarPlus,
  ClipboardPaste,
  PiggyBank,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import {
  Area,
  AreaChart,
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
import { CircularProgressRing, formatPeso } from "../ui";
import { WalletEmblem } from "../icons/BrandBadges";
import { CategoryBadge } from "../icons/CategoryBadge";
import type {
  GroupObligation,
  PersonalTransaction,
  UserWallet,
  WalletSummary,
} from "../../types";

const DONUT_COLORS = ["#2DD4BF", "#F2D377", "#F58442", "#60A5FA", "#A78BFA", "#FB7185"];

export function WalletOverviewTab({
  userName,
  theme,
  summary,
  wallets,
  obligations,
  transactions,
  onOpenQuickAdd,
  onOpenImport,
  onManageWallets,
  onReconcileWallet,
  onPayGroup,
  onLogAllowance,
  onOpenSettings,
  onEditTransaction,
  onNavigateTab,
}: {
  userName: string;
  theme: "dark" | "light";
  summary: WalletSummary | null;
  wallets: UserWallet[];
  obligations: GroupObligation[];
  transactions: PersonalTransaction[];
  onOpenQuickAdd: () => void;
  onOpenImport: () => void;
  onManageWallets: () => void;
  onReconcileWallet: (wallet: UserWallet) => void;
  onPayGroup: (groupId: number, amount: number) => void;
  onLogAllowance: () => Promise<void> | void;
  onOpenSettings: () => void;
  onEditTransaction: (tx: PersonalTransaction) => void;
  onNavigateTab: (tab: "transactions" | "pockets" | "obligations") => void;
}) {
  const [loggingAllowance, setLoggingAllowance] = useState(false);

  const handleLogAllowanceClick = async () => {
    if (loggingAllowance) return;
    setLoggingAllowance(true);
    try {
      await onLogAllowance();
    } finally {
      setLoggingAllowance(false);
    }
  };

  const dailySafe = summary?.dailySafeToSpend || 0;
  const personalBalance = summary?.personalBalance || 0;
  const savings = summary?.ringFencedSavings || 0;
  const pendingDues = summary?.pendingGroupObligations || 0;
  const daysLeft = summary?.daysUntilNextAllowance || 7;
  const allowanceAmount = summary?.allowanceAmount || 0;
  const totalOutflow = summary?.totalOutflow || 0;
  const categoryBreakdown = summary?.categoryBreakdown || [];
  const unpaidObligations = obligations.filter((o) => o.remaining > 0);
  const recentTx = transactions.slice(0, 5);

  // Ratio of available spendable balance vs allowance for the circular ring
  const spendablePool = Math.max(0, personalBalance - savings - pendingDues);
  const allowanceRingPct =
    allowanceAmount > 0
      ? Math.min(100, Math.round((spendablePool / allowanceAmount) * 100))
      : personalBalance > 0
        ? Math.min(100, Math.round((spendablePool / personalBalance) * 100))
        : 0;

  const isLight = theme === "light";
  const donutData = categoryBreakdown.slice(0, 5);

  return (
    <div className="space-y-6">
      {/* Top Hero Grid: Split-Tone Wallet Card + Action Rail (Left) & Cobalt Ring Card (Right) */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Split-Tone Virtual Wallet Card + Vertical Action Rail */}
        <div className="flex gap-3 lg:col-span-7">
          <div
            className={`flex flex-1 flex-col overflow-hidden rounded-[28px] shadow-lg transition-colors ${
              isLight
                ? "surface-card text-ink"
                : "bg-[#111917] text-white ring-1 ring-white/10"
            }`}
          >
            {/* Top Band: Jewel Pine + Persimmon in Light Mode, Brushed Champagne Gold in Dark Mode */}
            <div
              className={`relative flex items-center justify-between overflow-hidden px-5 py-4 sm:px-6 ${
                isLight
                  ? "hero-pine text-white"
                  : "hero-champagne text-[#101A17]"
              }`}
            >
              {isLight && (
                <div className="pointer-events-none absolute -right-8 -top-8 h-28 w-28 rounded-full bg-tangerine/85" />
              )}
              <div className="relative z-10 min-w-0">
                <p className="truncate text-sm font-extrabold tracking-tight sm:text-base">
                  {userName}
                </p>
                <p
                  className={`mt-0.5 text-xs font-semibold ${
                    isLight ? "text-emerald-100/90" : "opacity-75"
                  }`}
                >
                  Personal Wallet · {daysLeft} {daysLeft === 1 ? "day" : "days"} left
                </p>
              </div>
              <div
                className={`relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                  isLight ? "bg-white/20 backdrop-blur-sm" : "bg-[#101A17]/10"
                }`}
              >
                <Sparkles
                  className={`h-4 w-4 ${isLight ? "text-white" : "text-[#101A17]"}`}
                />
              </div>
            </div>

            {/* Balance Body */}
            <div className="flex flex-1 flex-col justify-between p-5 sm:p-6">
              <div>
                <p
                  className={`text-xs font-medium ${
                    isLight ? "text-muted" : "text-[#8FA49D]"
                  }`}
                >
                  Daily safe-to-spend
                </p>
                <div className="mt-1 flex items-baseline gap-2">
                  <p
                    className={`num text-3xl font-extrabold tracking-tight sm:text-4xl ${
                      isLight ? "text-ink" : "text-white"
                    }`}
                  >
                    {formatPeso(dailySafe)}
                  </p>
                  <span
                    className={`text-xs font-bold ${
                      isLight ? "text-brand-600" : "text-mint"
                    }`}
                  >
                    / day
                  </span>
                </div>
                <p
                  className={`mt-1.5 text-xs ${
                    isLight ? "text-muted" : "text-[#8FA49D]"
                  }`}
                >
                  {summary?.nextAllowanceDate
                    ? summary.isAllowanceOverdue
                      ? `Allowance date (${format(parseISO(summary.nextAllowanceDate), "MMM d")}) passed — log allowance or update schedule`
                      : `Paced until ${format(parseISO(summary.nextAllowanceDate), "MMM d")}`
                    : "Set next allowance date for exact daily pacing"}
                </p>
              </div>

              <div
                className={`mt-5 grid grid-cols-3 gap-2 border-t pt-4 ${
                  isLight ? "border-line" : "border-white/10"
                }`}
              >
                <div>
                  <p
                    className={`text-[11px] ${
                      isLight ? "text-muted" : "text-[#8FA49D]"
                    }`}
                  >
                    Cash on hand
                  </p>
                  <p
                    className={`num mt-0.5 truncate text-sm font-bold ${
                      isLight ? "text-ink" : "text-white"
                    }`}
                  >
                    {formatPeso(personalBalance, 0)}
                  </p>
                </div>
                <div>
                  <p
                    className={`text-[11px] ${
                      isLight ? "text-muted" : "text-[#8FA49D]"
                    }`}
                  >
                    Saved
                  </p>
                  <p
                    className={`num mt-0.5 truncate text-sm font-bold ${
                      isLight ? "text-emerald-600" : "text-mint"
                    }`}
                  >
                    {formatPeso(savings, 0)}
                  </p>
                </div>
                <div>
                  <p
                    className={`text-[11px] ${
                      isLight ? "text-muted" : "text-[#8FA49D]"
                    }`}
                  >
                    Shared dues
                  </p>
                  <p
                    className={`num mt-0.5 truncate text-sm font-bold ${
                      isLight ? "text-tangerine" : "text-butter"
                    }`}
                  >
                    {formatPeso(pendingDues, 0)}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Vertical Tactile Action Rail */}
          <div className="flex w-14 shrink-0 flex-col gap-3 sm:w-16">
            <button
              type="button"
              onClick={onOpenQuickAdd}
              title="Record transaction"
              aria-label="Record transaction"
              className="flex flex-1 items-center justify-center rounded-2xl border border-line bg-surface text-ink shadow-sm transition-transform hover:bg-elevated active:scale-95"
            >
              <Plus className="h-5 w-5" />
            </button>
            <button
              type="button"
              disabled={loggingAllowance}
              onClick={
                allowanceAmount > 0 ? handleLogAllowanceClick : onOpenSettings
              }
              title={
                allowanceAmount > 0
                  ? "Log allowance now"
                  : "Set allowance schedule"
              }
              aria-label="Log allowance"
              className="flex flex-1 items-center justify-center rounded-2xl bg-mint text-[#081C15] shadow-sm transition-transform hover:brightness-95 active:scale-95 disabled:opacity-50"
            >
              <CalendarPlus className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={onOpenImport}
              title="Paste SMS receipt or upload CSV"
              aria-label="Paste receipt or upload CSV"
              className="flex flex-1 items-center justify-center rounded-2xl bg-periwinkle text-[var(--accent-link-ink)] shadow-sm transition-transform hover:brightness-105 active:scale-95"
            >
              <ClipboardPaste className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Deep Botanical Allowance & Runway Card */}
        <div className="hero-runway relative flex flex-col justify-between overflow-hidden rounded-[28px] p-6 text-white lg:col-span-5">
          <div className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full bg-tangerine/30 blur-2xl" />
          <div className="pointer-events-none absolute -bottom-16 -left-10 h-36 w-36 rounded-full bg-mint/15 blur-2xl" />
          <div className="relative z-10 flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-100/90">
              <CalendarClock className="h-4 w-4 text-butter" />
              <span>Allowance runway</span>
            </div>
            <button
              type="button"
              onClick={onOpenSettings}
              className="rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-white transition-colors hover:bg-white/25"
            >
              Configure
            </button>
          </div>

          <div className="relative z-10 my-4 flex items-center gap-4">
            <CircularProgressRing
              percentage={allowanceRingPct}
              size={64}
              strokeWidth={6}
              trackColor="rgba(255,255,255,0.2)"
              progressColor="#5CE6A0"
            />
            <div className="min-w-0">
              <p className="text-xs text-emerald-100/85">
                {allowanceAmount > 0
                  ? `Recurring ${summary?.allowanceCycle || "weekly"} allowance`
                  : "Spendable pool"}
              </p>
              <p className="num mt-0.5 text-2xl font-extrabold tracking-tight text-white">
                {allowanceAmount > 0
                  ? formatPeso(allowanceAmount, 0)
                  : formatPeso(spendablePool, 0)}
              </p>
              <p className="mt-0.5 text-xs text-emerald-100/75">
                {formatPeso(spendablePool, 0)} free after savings &amp; dues
              </p>
            </div>
          </div>

          <div className="relative z-10">
            {allowanceAmount > 0 ? (
              <button
                type="button"
                disabled={loggingAllowance}
                onClick={handleLogAllowanceClick}
                className="w-full rounded-2xl bg-white py-2.5 text-xs font-bold text-brand-700 shadow-sm transition-all hover:bg-brand-50 active:scale-[0.99] disabled:opacity-50"
              >
                {loggingAllowance
                  ? "Logging allowance..."
                  : `Log ${summary?.allowanceCycle || "weekly"} allowance now`}
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenSettings}
                className="w-full rounded-2xl bg-white/15 py-2.5 text-xs font-bold text-white ring-1 ring-white/25 transition-colors hover:bg-white/25"
              >
                Set allowance schedule
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Pending Group Obligations Alert */}
      {unpaidObligations.length > 0 && (
        <div className="surface-card flex flex-col justify-between gap-4 rounded-3xl border-tangerine/40 p-5 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-tangerine/15 text-tangerine">
              <AlertCircle className="h-5 w-5" />
            </span>
            <div>
              <p className="text-sm font-bold text-ink">
                {formatPeso(pendingDues)} in remaining shared fund dues
              </p>
              <p className="mt-0.5 text-xs text-muted">
                Across {unpaidObligations.length}{" "}
                {unpaidObligations.length === 1 ? "fund" : "funds"} (
                {unpaidObligations.map((o) => o.groupName).join(", ")})
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigateTab("obligations")}
              className="rounded-xl border border-line bg-elevated px-3.5 py-2 text-xs font-semibold text-ink transition-colors hover:opacity-85"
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
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-brand-700"
            >
              <ArrowRightLeft className="h-3.5 w-3.5" />
              Pay now
            </button>
          </div>
        </div>
      )}

      {/* Customizable Wallets Row with 1-Tap Balance Sync */}
      <div>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-bold text-ink">Your wallets</h2>
            <span className="rounded-full bg-elevated px-2 py-0.5 text-[11px] font-semibold text-muted">
              {wallets.length}
            </span>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onManageWallets}
              className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1 text-xs font-bold text-ink transition-colors hover:border-periwinkle hover:bg-elevated"
            >
              <SlidersHorizontal className="h-3 w-3 text-periwinkle" />
              Customize
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab("pockets")}
              className="inline-flex items-center gap-1 text-xs font-semibold text-periwinkle hover:underline"
            >
              <PiggyBank className="h-3.5 w-3.5" />
              Savings pockets
            </button>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
          {wallets.map((w) => (
            <div
              key={w.id}
              className="surface-card group flex flex-col justify-between rounded-3xl p-4 sm:p-5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <WalletEmblem
                    iconKey={w.icon_key}
                    colorKey={w.color_key}
                    size="md"
                  />
                  <span className="truncate text-xs font-bold text-ink">
                    {w.name}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onReconcileWallet(w)}
                  title={`Sync ${w.name} balance`}
                  aria-label={`Sync ${w.name} balance`}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-elevated/80 px-2 py-1 text-[10px] font-bold text-muted transition-colors hover:bg-brand-600 hover:text-white"
                >
                  <RefreshCw className="h-2.5 w-2.5" />
                  Sync
                </button>
              </div>
              <p
                className={`num mt-3.5 text-lg font-extrabold tracking-tight sm:text-xl ${
                  w.balance < 0 ? "text-rose-500" : "text-ink"
                }`}
              >
                {formatPeso(w.balance)}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Analytics Row: Smooth Area Trend + Thick Segmented Donut (Image 1 + Image 2) */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="surface-card rounded-3xl p-6 lg:col-span-7">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-ink">Daily spending</h3>
              <p className="text-xs text-muted">
                Recent personal expenses and group transfers
              </p>
            </div>
            <span className="num rounded-full bg-elevated px-3 py-1 text-xs font-bold text-ink">
              {formatPeso(totalOutflow, 0)} total
            </span>
          </div>

          {(summary?.dailySpendTrend?.length || 0) === 0 ? (
            <div className="flex h-60 items-center justify-center rounded-2xl border border-dashed border-line text-sm text-muted">
              No personal spending recorded yet.
            </div>
          ) : (
            <div className="h-60 w-full">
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
                      <stop offset="5%" stopColor="#2DD4BF" stopOpacity={0.32} />
                      <stop offset="95%" stopColor="#2DD4BF" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="var(--chart-grid)"
                  />
                  <XAxis
                    dataKey="date"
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
                      boxShadow: "0 10px 25px rgba(0,0,0,0.2)",
                    }}
                    itemStyle={{ color: "var(--chart-tooltip-text)" }}
                    labelStyle={{ color: "var(--chart-tooltip-text)", opacity: 0.7 }}
                  />
                  <Area
                    type="monotone"
                    dataKey="amount"
                    name="Spent"
                    stroke="#2DD4BF"
                    strokeWidth={3}
                    fill="url(#personalSpendFill)"
                    activeDot={{
                      r: 6,
                      fill: isLight ? "#0D5C54" : "#F2D377",
                      stroke: isLight ? "#FFFFFF" : "#111917",
                      strokeWidth: 2,
                    }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Thick Donut Breakdown (Directly inspired by Image 1 center screen) */}
        <div className="surface-card flex flex-col justify-between rounded-3xl p-6 lg:col-span-5">
          <div className="mb-2 flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-ink">
                Spending breakdown
              </h3>
              <p className="text-xs text-muted">Top personal categories</p>
            </div>
          </div>

          {donutData.length === 0 ? (
            <div className="flex h-60 items-center justify-center rounded-2xl border border-dashed border-line text-sm text-muted">
              Expenses will chart here by category.
            </div>
          ) : (
            <>
              <div className="relative mx-auto my-2 h-48 w-full max-w-[220px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={donutData}
                      dataKey="amount"
                      nameKey="category"
                      cx="50%"
                      cy="50%"
                      innerRadius={62}
                      outerRadius={84}
                      paddingAngle={4}
                      cornerRadius={8}
                      stroke="none"
                    >
                      {donutData.map((entry, idx) => (
                        <Cell
                          key={entry.category}
                          fill={DONUT_COLORS[idx % DONUT_COLORS.length]}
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
                    Total spent
                  </span>
                  <span className="num text-lg font-extrabold tracking-tight text-ink">
                    {formatPeso(totalOutflow, 0)}
                  </span>
                </div>
              </div>

              {/* 3-Column Percentage + Mini Progress Bars (Image 1 signature) */}
              <div className="mt-3 grid grid-cols-3 gap-3 border-t border-line pt-4">
                {donutData.slice(0, 3).map((item, idx) => {
                  const share =
                    totalOutflow > 0
                      ? Math.round((item.amount / totalOutflow) * 100)
                      : 0;
                  const color = DONUT_COLORS[idx % DONUT_COLORS.length];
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

      {/* Recent Activity */}
      <div className="surface-card rounded-3xl p-5 sm:p-6">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-ink">Transactions</h3>
            <p className="text-xs text-muted">
              Latest allowance entries, expenses, and transfers
            </p>
          </div>
          {transactions.length > 0 && (
            <button
              type="button"
              onClick={() => onNavigateTab("transactions")}
              className="rounded-full bg-elevated px-3.5 py-1.5 text-xs font-bold text-ink transition-colors hover:opacity-85"
            >
              See all
            </button>
          )}
        </div>

        {recentTx.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted">
            No wallet activity yet. Tap{" "}
            <span className="font-bold text-ink">+</span> or press{" "}
            <kbd className="rounded-md bg-elevated px-1.5 py-0.5 font-mono text-xs text-ink">
              N
            </kbd>{" "}
            to record your first entry.
          </p>
        ) : (
          <div className="space-y-2">
            {recentTx.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => onEditTransaction(t)}
                className="flex w-full items-center justify-between gap-3 rounded-2xl bg-elevated/55 px-3.5 py-3 text-left transition-colors hover:bg-elevated"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${
                      t.type === "allowance"
                        ? "bg-mint/20 text-emerald-500"
                        : t.type === "group_transfer"
                          ? "bg-periwinkle/20 text-periwinkle"
                          : "bg-butter/20 text-amber-500"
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
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-bold text-ink">
                        {t.note || t.category}
                      </p>
                      <CategoryBadge category={t.category} />
                    </div>
                    <p className="mt-0.5 truncate text-xs text-muted">
                      {format(parseISO(t.date), "MMM d, yyyy")} ·{" "}
                      {t.wallet_name || t.wallet.toUpperCase()}
                      {t.linked_group_name ? ` · ${t.linked_group_name}` : ""}
                    </p>
                  </div>
                </div>
                <span
                  className={`num shrink-0 text-sm font-extrabold ${
                    t.type === "allowance" ? "text-emerald-500" : "text-ink"
                  }`}
                >
                  {t.type === "allowance" ? "+" : "-"}
                  {formatPeso(t.amount)}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
