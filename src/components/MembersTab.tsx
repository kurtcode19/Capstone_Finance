import React, { useState } from "react";
import { PlusCircle, Trash2 } from "lucide-react";
import { motion } from "motion/react";
import { format, parseISO } from "date-fns";
import type { Member, Transaction } from "../types";

export function MembersTab({
  members,
  onAdd,
  onDelete,
  stats,
  transactions,
  onDeleteTransaction,
}: {
  members: Member[];
  onAdd: (name: string) => Promise<void>;
  onDelete: (id: number) => void;
  stats: { name: string; total_contribution: number }[];
  transactions: Transaction[];
  onDeleteTransaction: (id: number) => void;
}) {
  const [newName, setNewName] = useState("");
  const [filterMember, setFilterMember] = useState<string>("all");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [submitting, setSubmitting] = useState(false);

  const filteredTransactions = transactions
    .filter(
      (t) =>
        filterMember === "all" || t.member_id?.toString() === filterMember
    )
    .sort((a, b) => {
      const dateA = parseISO(a.date).getTime();
      const dateB = parseISO(b.date).getTime();
      return sortOrder === "desc" ? dateB - dateA : dateA - dateB;
    });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setSubmitting(true);
    try {
      await onAdd(newName.trim());
      setNewName("");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <motion.div
      key="members"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
      className="space-y-10"
    >
      <div className="flex flex-col gap-2">
        <h2 className="text-3xl font-bold tracking-tight text-stone-900">
          Members & Contributions
        </h2>
        <p className="text-stone-500">
          Manage group members and track their individual contribution history.
        </p>
      </div>

      <div className="grid gap-8 lg:grid-cols-3">
        <div className="lg:col-span-1">
          <div className="glass-card rounded-[2rem] p-8">
            <h3 className="mb-6 text-lg font-bold tracking-tight text-stone-900">
              Add New Member
            </h3>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <label className="text-[10px] font-bold uppercase tracking-[0.1em] text-stone-400 ml-1">
                  Full Name
                </label>
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Enter member name..."
                  className="w-full rounded-2xl border border-stone-200/60 bg-stone-50/50 px-4 py-3.5 text-sm transition-all focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-brand-500/5"
                  required
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-stone-900 py-4 font-bold text-white transition-all hover:bg-stone-800 active:scale-[0.98] disabled:opacity-50"
              >
                <PlusCircle className="h-5 w-5" />
                {submitting ? "Adding..." : "Add Member"}
              </button>
            </form>
          </div>
        </div>

        <div className="lg:col-span-2">
          <div className="glass-card rounded-[2rem] p-8">
            <h3 className="mb-8 text-lg font-bold tracking-tight text-stone-900">
              Member Summary
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-stone-100">
                    <th className="pb-4 text-[10px] font-bold uppercase tracking-[0.15em] text-stone-400">
                      Member Name
                    </th>
                    <th className="pb-4 text-right text-[10px] font-bold uppercase tracking-[0.15em] text-stone-400">
                      Total Contributed
                    </th>
                    <th className="pb-4 text-right text-[10px] font-bold uppercase tracking-[0.15em] text-stone-400">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-50">
                  {members.length === 0 ? (
                    <tr>
                      <td
                        colSpan={3}
                        className="py-12 text-center text-sm text-stone-400"
                      >
                        No members added yet. Add your first team member on the
                        left.
                      </td>
                    </tr>
                  ) : (
                    members.map((m) => {
                      const memberStat = stats.find((s) => s.name === m.name);
                      return (
                        <tr
                          key={m.id}
                          className="group transition-colors hover:bg-stone-50/50"
                        >
                          <td className="py-5">
                            <div className="flex items-center gap-3">
                              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-stone-100 text-sm font-bold text-stone-600">
                                {m.name.charAt(0).toUpperCase()}
                              </div>
                              <span className="text-sm font-semibold text-stone-800">
                                {m.name}
                              </span>
                            </div>
                          </td>
                          <td className="py-5 text-right">
                            <span className="text-sm font-bold tabular-nums text-emerald-600">
                              ₱
                              {(
                                memberStat?.total_contribution || 0
                              ).toLocaleString(undefined, {
                                minimumFractionDigits: 2,
                              })}
                            </span>
                          </td>
                          <td className="py-5 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                if (
                                  window.confirm(
                                    `Are you sure you want to delete ${m.name}? This will unassign their transactions.`
                                  )
                                ) {
                                  onDelete(m.id);
                                }
                              }}
                              aria-label={`Delete ${m.name}`}
                              className="rounded-xl p-2 text-stone-300 transition-all hover:bg-rose-50 hover:text-rose-500 opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      <div className="glass-card rounded-[2rem] p-8">
        <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <h3 className="text-lg font-bold tracking-tight text-stone-900">
            Detailed Contribution Ledger
          </h3>

          <div className="flex flex-wrap items-center gap-3">
            <select
              value={filterMember}
              onChange={(e) => setFilterMember(e.target.value)}
              className="rounded-xl border border-stone-200/60 bg-stone-50/50 px-4 py-2 text-xs font-bold uppercase tracking-wider text-stone-600 focus:border-brand-500 focus:bg-white focus:outline-none"
            >
              <option value="all">All Members</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() =>
                setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"))
              }
              className="flex items-center gap-2 rounded-xl border border-stone-200/60 bg-stone-50/50 px-4 py-2 text-xs font-bold uppercase tracking-wider text-stone-600 hover:bg-stone-100"
            >
              {sortOrder === "desc" ? "Newest First" : "Oldest First"}
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-stone-100">
                <th className="pb-4 text-[10px] font-bold uppercase tracking-[0.15em] text-stone-400">
                  Date
                </th>
                <th className="pb-4 text-[10px] font-bold uppercase tracking-[0.15em] text-stone-400">
                  Member
                </th>
                <th className="pb-4 text-[10px] font-bold uppercase tracking-[0.15em] text-stone-400">
                  Description
                </th>
                <th className="pb-4 text-right text-[10px] font-bold uppercase tracking-[0.15em] text-stone-400">
                  Amount
                </th>
                <th className="pb-4 text-right text-[10px] font-bold uppercase tracking-[0.15em] text-stone-400">
                  Action
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-50">
              {filteredTransactions.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="py-12 text-center text-sm text-stone-400"
                  >
                    No contributions recorded yet.
                  </td>
                </tr>
              ) : (
                filteredTransactions.map((t) => (
                  <tr
                    key={t.id}
                    className="group transition-colors hover:bg-stone-50/50"
                  >
                    <td className="py-5 text-sm font-medium text-stone-600">
                      {format(parseISO(t.date), "MMM dd, yyyy")}
                    </td>
                    <td className="py-5">
                      <span className="inline-flex items-center rounded-full bg-brand-50 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-brand-700">
                        {t.member_name || "Unassigned"}
                      </span>
                    </td>
                    <td className="py-5 text-sm text-stone-600">
                      {t.description || t.category}
                    </td>
                    <td className="py-5 text-right font-bold tabular-nums text-emerald-600">
                      ₱
                      {t.amount.toLocaleString(undefined, {
                        minimumFractionDigits: 2,
                      })}
                    </td>
                    <td className="py-5 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          if (
                            window.confirm(
                              "Delete this contribution? This cannot be undone."
                            )
                          ) {
                            onDeleteTransaction(t.id);
                          }
                        }}
                        aria-label="Delete contribution"
                        className="rounded-xl p-2 text-stone-300 transition-all hover:bg-rose-50 hover:text-rose-500 opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </motion.div>
  );
}
