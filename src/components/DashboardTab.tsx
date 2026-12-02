import React, { useState } from "react";
import {
  Check,
  Pencil,
  PlusCircle,
  TrendingDown,
  TrendingUp,
  Wallet,
  X,
} from "lucide-react";
import { motion } from "motion/react";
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
import { format } from "date-fns";
import { SegmentedControl, StatCard } from "./ui";
import type { Member, NewTransactionPayload, Stats } from "../types";

export function DashboardTab({
  stats,
  members,
  onAddTransaction,
  onUpdateGoal,
}: {
  stats: Stats | null;
  members: Member[];
  onAddTransaction: (payload: NewTransactionPayload) => Promise<void>;
  onUpdateGoal: (newGoal: number) => Promise<void>;
}) {
  const [timeframe, setTimeframe] = useState<"day" | "week" | "month">("week");
  const [memberView, setMemberView] = useState<"total" | "daily">("total");
  const [editingGoal, setEditingGoal] = useState(false);
  const [goalInput, setGoalInput] = useState("");
  const [savingGoal, setSavingGoal] = useState(false);

  const monthlyGoal = stats?.monthlyGoal || 50000;
  const totalContributions = stats?.totalContributions || 0;
  const progressPct = Math.round((totalContributions / Math.max(1, monthlyGoal)) * 100);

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
    <motion.div
      key="dashboard"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
      className="space-y-8"
    >
      {/* Stats Grid */}
      <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Total Balance"
          value={stats?.balance || 0}
          icon={<Wallet className="h-6 w-6" />}
          color="bg-emerald-50 text-emerald-700"
        />
        <StatCard
          title="Contributions"
          value={totalContributions}
          icon={<TrendingUp className="h-6 w-6" />}
          color="bg-blue-50 text-blue-700"
        />
        <StatCard
          title="Expenses"
          value={stats?.totalExpenses || 0}
          icon={<TrendingDown className="h-6 w-6" />}
          color="bg-rose-50 text-rose-700"
        />
        <motion.div
          whileHover={{ y: -4 }}
          className="glass-card rounded-[2rem] p-6 transition-all duration-300"
        >
          <div className="flex items-center justify-between mb-4">
            <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-stone-400">
              Goal Progress
            </p>
            {!editingGoal ? (
              <button
                type="button"
                onClick={startEditGoal}
                title="Edit funding goal"
                className="rounded-xl bg-brand-50 p-2 text-brand-600 transition-colors hover:bg-brand-100"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setEditingGoal(false)}
                className="rounded-xl bg-stone-100 p-2 text-stone-500 hover:bg-stone-200"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {editingGoal ? (
            <form onSubmit={handleSaveGoal} className="flex items-center gap-2">
              <div className="relative flex-1">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-stone-400">
                  ₱
                </span>
                <input
                  type="number"
                  min="1"
                  step="100"
                  value={goalInput}
                  onChange={(e) => setGoalInput(e.target.value)}
                  className="w-full rounded-xl border border-stone-200 bg-white pl-7 pr-2 py-2 text-sm font-mono focus:border-brand-500 focus:outline-none"
                  autoFocus
                  required
                />
              </div>
              <button
                type="submit"
                disabled={savingGoal}
                className="rounded-xl bg-stone-900 p-2 text-white hover:bg-stone-800 disabled:opacity-50"
              >
                <Check className="h-4 w-4" />
              </button>
            </form>
          ) : (
            <>
              <div className="flex items-end justify-between mb-2">
                <span className="font-mono text-2xl font-medium tracking-tight text-stone-900">
                  {progressPct}%
                </span>
                <span className="text-[10px] text-stone-400 font-bold uppercase tracking-wider">
                  ₱{monthlyGoal.toLocaleString()}
                </span>
              </div>
              <div className="h-1.5 w-full bg-stone-100 rounded-full overflow-hidden">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${Math.min(100, progressPct)}%` }}
                  transition={{ duration: 1.5, ease: "circOut" }}
                  className="h-full bg-brand-500 rounded-full"
                />
              </div>
            </>
          )}
        </motion.div>
      </div>

      <div className="grid gap-8 lg:grid-cols-2">
        {/* Member Contribution Chart */}
        <div className="glass-card rounded-[2rem] p-8">
          <div className="mb-8 flex items-center justify-between flex-wrap gap-4">
            <div>
              <h3 className="text-lg font-bold tracking-tight text-stone-900">
                Member Contributions
              </h3>
              <p className="text-[10px] font-bold uppercase tracking-wider text-stone-400 mt-1">
                Breakdown by member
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
          <div className="h-72 w-full">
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
                  stroke="#f5f5f4"
                />
                <XAxis
                  dataKey={memberView === "total" ? "name" : "date"}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "#a8a29e", fontSize: 10, fontWeight: 600 }}
                  dy={10}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "#a8a29e", fontSize: 10, fontWeight: 600 }}
                  tickFormatter={(value) =>
                    `₱${value >= 1000 ? (value / 1000).toFixed(1) + "k" : value}`
                  }
                />
                <Tooltip
                  cursor={{ fill: "#f5f5f4", radius: 8 }}
                  contentStyle={{
                    borderRadius: "20px",
                    border: "none",
                    boxShadow: "0 20px 25px -5px rgb(0 0 0 / 0.1)",
                    padding: "12px 16px",
                  }}
                  itemStyle={{ fontWeight: 700, fontSize: "12px" }}
                  labelStyle={{
                    fontSize: "10px",
                    textTransform: "uppercase",
                    letterSpacing: "0.05em",
                    color: "#a8a29e",
                    marginBottom: "4px",
                  }}
                />
                {memberView === "total" ? (
                  <Bar
                    dataKey="total_contribution"
                    name="Contributed"
                    fill="#10b981"
                    radius={[8, 8, 8, 8]}
                    barSize={32}
                  />
                ) : (
                  members.map((m, idx) => (
                    <Bar
                      key={m.id}
                      dataKey={m.name}
                      stackId="a"
                      fill={
                        ["#10b981", "#3b82f6", "#f59e0b", "#ef4444", "#8b5cf6"][
                          idx % 5
                        ]
                      }
                      radius={
                        idx === members.length - 1
                          ? [8, 8, 0, 0]
                          : [0, 0, 0, 0]
                      }
                      barSize={32}
                    />
                  ))
                )}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Growth Trend Chart */}
        <div className="glass-card rounded-[2rem] p-8">
          <div className="mb-8 flex items-center justify-between flex-wrap gap-4">
            <div>
              <h3 className="text-lg font-bold tracking-tight text-stone-900">
                Growth Trend
              </h3>
              <p className="text-[10px] font-bold uppercase tracking-wider text-stone-400 mt-1">
                Contribution flow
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
          <div className="h-72 w-full">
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
                  <linearGradient id="colorAmount" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.15} />
                    <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="#f5f5f4"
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
                  tick={{ fill: "#a8a29e", fontSize: 10, fontWeight: 600 }}
                  dy={10}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "#a8a29e", fontSize: 10, fontWeight: 600 }}
                  tickFormatter={(value) =>
                    `₱${value >= 1000 ? (value / 1000).toFixed(1) + "k" : value}`
                  }
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: "20px",
                    border: "none",
                    boxShadow: "0 20px 25px -5px rgb(0 0 0 / 0.1)",
                    padding: "12px 16px",
                  }}
                  itemStyle={{ fontWeight: 700, fontSize: "12px" }}
                  labelStyle={{
                    fontSize: "10px",
                    textTransform: "uppercase",
                    letterSpacing: "0.05em",
                    color: "#a8a29e",
                    marginBottom: "4px",
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="amount"
                  name="Contributions"
                  stroke="#3b82f6"
                  strokeWidth={4}
                  fillOpacity={1}
                  fill="url(#colorAmount)"
                  animationDuration={1200}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="grid gap-8 lg:grid-cols-2">
        {/* Quick Add Form */}
        <div className="glass-card rounded-[2rem] p-8">
          <h3 className="mb-8 text-lg font-bold tracking-tight text-stone-900">
            Quick Add Transaction
          </h3>
          <TransactionForm members={members} onSubmit={onAddTransaction} />
        </div>
      </div>
    </motion.div>
  );
}

function TransactionForm({
  members,
  onSubmit,
}: {
  members: Member[];
  onSubmit: (data: NewTransactionPayload) => Promise<void>;
}) {
  const [type, setType] = useState<"contribution" | "expense">("contribution");
  const [amount, setAmount] = useState("");
  const [memberId, setMemberId] = useState("");
  const [category, setCategory] = useState("");
  const [description, setDescription] = useState("");
  const [date, setDate] = useState(format(new Date(), "yyyy-MM-dd"));
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAmount = parseFloat(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) return;
    if (type === "contribution" && !memberId) return;

    setSubmitting(true);
    try {
      await onSubmit({
        type,
        amount: parsedAmount,
        member_id: type === "contribution" ? parseInt(memberId, 10) : null,
        category:
          category.trim() ||
          (type === "contribution" ? "Weekly Contribution" : "General Expense"),
        date,
        description: description.trim(),
      });

      setAmount("");
      setMemberId("");
      setCategory("");
      setDescription("");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="flex gap-2 rounded-2xl bg-stone-100 p-1">
        <button
          type="button"
          onClick={() => setType("contribution")}
          className={`flex-1 rounded-xl py-2.5 text-xs font-bold uppercase tracking-wider transition-all duration-300 ${
            type === "contribution"
              ? "bg-white text-stone-900 shadow-sm"
              : "text-stone-400 hover:text-stone-600"
          }`}
        >
          Contribution
        </button>
        <button
          type="button"
          onClick={() => setType("expense")}
          className={`flex-1 rounded-xl py-2.5 text-xs font-bold uppercase tracking-wider transition-all duration-300 ${
            type === "expense"
              ? "bg-white text-stone-900 shadow-sm"
              : "text-stone-400 hover:text-stone-600"
          }`}
        >
          Expense
        </button>
      </div>

      <div className="grid gap-6 sm:grid-cols-2">
        <div className="space-y-2">
          <label className="text-[10px] font-bold uppercase tracking-[0.1em] text-stone-400 ml-1">
            Amount
          </label>
          <div className="relative">
            <span className="absolute left-4 top-1/2 -translate-y-1/2 font-medium text-stone-400">
              ₱
            </span>
            <input
              type="number"
              step="0.01"
              min="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
              className="w-full rounded-2xl border border-stone-200/60 bg-stone-50/50 pl-8 pr-4 py-3.5 text-sm transition-all focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-brand-500/5"
              required
            />
          </div>
        </div>
        <div className="space-y-2">
          <label className="text-[10px] font-bold uppercase tracking-[0.1em] text-stone-400 ml-1">
            Date
          </label>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="w-full rounded-2xl border border-stone-200/60 bg-stone-50/50 px-4 py-3.5 text-sm transition-all focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-brand-500/5"
            required
          />
        </div>
      </div>

      {type === "contribution" && (
        <div className="space-y-2">
          <label className="text-[10px] font-bold uppercase tracking-[0.1em] text-stone-400 ml-1">
            Member
          </label>
          <select
            value={memberId}
            onChange={(e) => setMemberId(e.target.value)}
            className="w-full rounded-2xl border border-stone-200/60 bg-stone-50/50 px-4 py-3.5 text-sm transition-all focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-brand-500/5"
            required
          >
            <option value="">
              {members.length === 0 ? "Add a member first..." : "Select Member"}
            </option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="space-y-2">
        <label className="text-[10px] font-bold uppercase tracking-[0.1em] text-stone-400 ml-1">
          Description
        </label>
        <input
          type="text"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder={
            type === "contribution"
              ? "e.g. Weekly Contribution Week 5..."
              : "e.g. Sensors, PCB Fabrication..."
          }
          className="w-full rounded-2xl border border-stone-200/60 bg-stone-50/50 px-4 py-3.5 text-sm transition-all focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-brand-500/5"
        />
      </div>

      <button
        type="submit"
        disabled={submitting || (type === "contribution" && members.length === 0)}
        className="flex w-full items-center justify-center gap-2 rounded-2xl bg-stone-900 py-4 font-bold text-white transition-all hover:bg-stone-800 active:scale-[0.98] disabled:opacity-50"
      >
        <PlusCircle className="h-5 w-5" />
        {submitting ? "Recording..." : "Record Transaction"}
      </button>
    </form>
  );
}
