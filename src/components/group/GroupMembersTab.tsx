import React, { useState } from "react";
import { Check, Copy, Pencil, Plus, Trash2, Users, X } from "lucide-react";
import { format, parseISO } from "date-fns";
import { ConfirmDialog, formatPeso } from "../ui";
import type {
  GroupMember,
  GroupSummary,
  GroupTransaction,
} from "../../types";

export function GroupMembersTab({
  group,
  members,
  totalContributions,
  onAdd,
  onRename,
  onDelete,
  stats,
  transactions,
  onEditTransaction,
  onDeleteTransaction,
}: {
  group: GroupSummary;
  members: GroupMember[];
  totalContributions: number;
  onAdd: (name: string) => Promise<void>;
  onRename: (id: number, name: string) => Promise<void>;
  onDelete: (id: number) => void;
  stats: { name: string; total_contribution: number }[];
  transactions: GroupTransaction[];
  onEditTransaction: (tx: GroupTransaction) => void;
  onDeleteTransaction: (id: number) => void;
}) {
  const [newName, setNewName] = useState("");
  const [filterMember, setFilterMember] = useState<string>("all");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [submitting, setSubmitting] = useState(false);
  const [copied, setCopied] = useState(false);

  const [editingMemberId, setEditingMemberId] = useState<number | null>(null);
  const [editName, setEditName] = useState("");
  const [memberToDelete, setMemberToDelete] = useState<GroupMember | null>(
    null
  );
  const [txToDelete, setTxToDelete] = useState<GroupTransaction | null>(null);

  const isTreasurer = group.role === "treasurer";
  const perMemberTarget =
    group.split_mode === "fixed_periodic"
      ? group.periodic_due_amount
      : members.length > 0
        ? group.funding_goal / members.length
        : group.funding_goal;
  const averageContribution =
    members.length > 0 ? totalContributions / members.length : 0;

  const filteredTransactions = transactions
    .filter(
      (t) => filterMember === "all" || t.member_id?.toString() === filterMember
    )
    .sort((a, b) => {
      const dateA = parseISO(a.date).getTime();
      const dateB = parseISO(b.date).getTime();
      return sortOrder === "desc" ? dateB - dateA : dateA - dateB;
    });

  const copyInviteCode = async () => {
    try {
      await navigator.clipboard.writeText(group.invite_code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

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

  const handleSaveRename = async (id: number) => {
    if (!editName.trim()) return;
    await onRename(id, editName.trim());
    setEditingMemberId(null);
  };

  return (
    <div className="space-y-6">
      {/* Top Strip + Invite Code Pill */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="surface-card rounded-2xl p-5">
          <p className="text-xs font-medium text-slate-500">Invite code</p>
          <div className="mt-1.5 flex items-center justify-between gap-2">
            <span className="font-mono text-xl font-bold tracking-widest text-indigo-700">
              {group.invite_code}
            </span>
            <button
              type="button"
              onClick={copyInviteCode}
              className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy
                </>
              )}
            </button>
          </div>
        </div>

        <div className="surface-card rounded-2xl p-5">
          <p className="text-xs font-medium text-slate-500">
            {group.split_mode === "fixed_periodic"
              ? "Per-member fixed due"
              : "Equal-share target"}
          </p>
          <p className="num mt-1 font-mono text-xl font-semibold text-slate-900">
            {members.length > 0 ? formatPeso(perMemberTarget, 0) : "—"}
          </p>
          <p className="mt-0.5 text-xs text-slate-400">
            {members.length} {members.length === 1 ? "member" : "members"}
          </p>
        </div>

        <div className="surface-card rounded-2xl p-5">
          <p className="text-xs font-medium text-slate-500">
            Average contributed
          </p>
          <p className="num mt-1 font-mono text-xl font-semibold text-emerald-700">
            {members.length > 0 ? formatPeso(averageContribution, 0) : "—"}
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="surface-card h-fit rounded-2xl p-6 lg:col-span-4">
          <h3 className="text-base font-semibold text-slate-900">
            Add teammate
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Track teammates even before they sign up — when they join with the
            invite code, their account links automatically by name.
          </p>
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-600">
                Full name
              </label>
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. Maria Santos"
                className="field-input"
                required
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-indigo-600 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              {submitting ? "Adding..." : "Add member"}
            </button>
          </form>
        </div>

        <div className="surface-card rounded-2xl p-6 lg:col-span-8">
          <h3 className="mb-4 text-base font-semibold text-slate-900">
            Member standings
          </h3>
          {members.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 py-14 text-center text-slate-500">
              <Users className="mb-3 h-8 w-8 text-slate-300" />
              <p className="text-sm font-medium text-slate-700">
                No members yet
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                    <th className="pb-3 pr-4">Member</th>
                    <th className="pb-3 pr-4">Progress</th>
                    <th className="pb-3 text-right">Verified</th>
                    <th className="pb-3 pl-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {members.map((m) => {
                    const contributed =
                      stats.find((s) => s.name === m.display_name)
                        ?.total_contribution || 0;
                    const memberPct =
                      perMemberTarget > 0
                        ? Math.min(
                            100,
                            Math.round((contributed / perMemberTarget) * 100)
                          )
                        : 0;
                    const remaining = Math.max(0, perMemberTarget - contributed);
                    const isEditing = editingMemberId === m.id;

                    return (
                      <tr
                        key={m.id}
                        className="transition-colors hover:bg-slate-50/70"
                      >
                        <td className="py-3.5 pr-4">
                          {isEditing ? (
                            <div className="flex items-center gap-1.5">
                              <input
                                type="text"
                                value={editName}
                                onChange={(e) => setEditName(e.target.value)}
                                className="field-input py-1.5 text-sm"
                                autoFocus
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") handleSaveRename(m.id);
                                  if (e.key === "Escape")
                                    setEditingMemberId(null);
                                }}
                              />
                              <button
                                type="button"
                                onClick={() => handleSaveRename(m.id)}
                                className="rounded-lg bg-slate-900 p-1.5 text-white"
                              >
                                <Check className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingMemberId(null)}
                                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-3">
                              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-xs font-semibold text-indigo-700">
                                {m.display_name.charAt(0).toUpperCase()}
                              </div>
                              <div>
                                <div className="flex items-center gap-1.5">
                                  <span className="font-medium text-slate-900">
                                    {m.display_name}
                                  </span>
                                  {m.role === "treasurer" && (
                                    <span className="rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">
                                      Treasurer
                                    </span>
                                  )}
                                </div>
                                <p className="text-[11px] text-slate-400">
                                  {m.email ? m.email : "Not linked yet"}
                                </p>
                              </div>
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 pr-4">
                          <div className="w-36 space-y-1">
                            <div className="flex items-center justify-between text-xs">
                              <span
                                className={
                                  remaining === 0 && perMemberTarget > 0
                                    ? "font-medium text-emerald-700"
                                    : "text-slate-500"
                                }
                              >
                                {remaining === 0 && perMemberTarget > 0
                                  ? "Target met"
                                  : `${formatPeso(remaining, 0)} left`}
                              </span>
                              <span className="num text-slate-400">
                                {memberPct}%
                              </span>
                            </div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                              <div
                                style={{ width: `${memberPct}%` }}
                                className={`h-full rounded-full ${
                                  remaining === 0 && perMemberTarget > 0
                                    ? "bg-emerald-600"
                                    : "bg-indigo-600"
                                }`}
                              />
                            </div>
                          </div>
                        </td>
                        <td className="num whitespace-nowrap py-3.5 text-right font-semibold text-emerald-700">
                          {formatPeso(contributed)}
                        </td>
                        <td className="whitespace-nowrap py-3.5 pl-4 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingMemberId(m.id);
                                setEditName(m.display_name);
                              }}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-800"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            {isTreasurer && m.role !== "treasurer" && (
                              <button
                                type="button"
                                onClick={() => setMemberToDelete(m)}
                                className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Contribution History */}
      <div className="surface-card rounded-2xl p-6">
        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Contribution history
            </h3>
            <p className="text-xs text-slate-500">
              Filter verified and pending contributions by member
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={filterMember}
              onChange={(e) => setFilterMember(e.target.value)}
              className="field-input w-auto min-w-[150px]"
            >
              <option value="all">All members</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.display_name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() =>
                setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"))
              }
              className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              {sortOrder === "desc" ? "Newest first" : "Oldest first"}
            </button>
          </div>
        </div>

        {filteredTransactions.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-500">
            No contributions recorded yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="pb-3 pr-4">Date</th>
                  <th className="pb-3 pr-4">Member</th>
                  <th className="pb-3 pr-4">Description</th>
                  <th className="pb-3 text-right">Amount</th>
                  <th className="pb-3 pl-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredTransactions.map((t) => (
                  <tr
                    key={t.id}
                    className="transition-colors hover:bg-slate-50/70"
                  >
                    <td className="whitespace-nowrap py-3.5 pr-4 text-slate-600">
                      {format(parseISO(t.date), "MMM d, yyyy")}
                    </td>
                    <td className="whitespace-nowrap py-3.5 pr-4">
                      <span className="inline-flex rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700">
                        {t.member_name || "Unassigned"}
                      </span>
                    </td>
                    <td className="py-3.5 pr-4 text-slate-700">
                      <span>{t.description || t.category}</span>
                      {t.status === "pending" && (
                        <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                          Pending
                        </span>
                      )}
                    </td>
                    <td className="num whitespace-nowrap py-3.5 text-right font-semibold text-emerald-700">
                      +{formatPeso(t.amount)}
                    </td>
                    <td className="whitespace-nowrap py-3.5 pl-4 text-right">
                      {isTreasurer || t.status === "pending" ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onEditTransaction(t)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-800"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setTxToDelete(t)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-300">Locked</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(memberToDelete)}
        title="Remove member"
        message={
          memberToDelete
            ? `Remove ${memberToDelete.display_name} from this group? Past transactions will remain as unassigned.`
            : ""
        }
        confirmLabel="Remove member"
        onCancel={() => setMemberToDelete(null)}
        onConfirm={() => {
          if (memberToDelete) {
            onDelete(memberToDelete.id);
            setMemberToDelete(null);
          }
        }}
      />

      <ConfirmDialog
        open={Boolean(txToDelete)}
        title="Delete contribution"
        message={
          txToDelete
            ? `Delete this ${formatPeso(txToDelete.amount)} contribution?`
            : ""
        }
        confirmLabel="Delete"
        onCancel={() => setTxToDelete(null)}
        onConfirm={() => {
          if (txToDelete) {
            onDeleteTransaction(txToDelete.id);
            setTxToDelete(null);
          }
        }}
      />
    </div>
  );
}
