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
  currentUserId,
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
  currentUserId: number;
  members: GroupMember[];
  totalContributions: number;
  onAdd: (name: string) => Promise<void>;
  onRename: (id: number, name: string) => Promise<void>;
  onDelete: (id: number) => void;
  stats: { member_id?: number; name: string; total_contribution: number }[];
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

  const avatarColors = [
    "bg-mint/20 text-emerald-500",
    "bg-periwinkle/20 text-periwinkle",
    "bg-butter/25 text-amber-500",
    "bg-tangerine/20 text-tangerine",
  ];

  return (
    <div className="space-y-6">
      {/* Top Strip + Invite Code Pill */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="surface-card rounded-3xl p-5">
          <p className="text-xs font-semibold text-muted">Invite code</p>
          <div className="mt-1.5 flex items-center justify-between gap-2">
            <span className="font-mono text-2xl font-bold tracking-widest text-periwinkle">
              {group.invite_code}
            </span>
            <button
              type="button"
              onClick={copyInviteCode}
              className="inline-flex items-center gap-1 rounded-xl bg-periwinkle/15 px-3 py-1.5 text-xs font-bold text-periwinkle hover:bg-periwinkle/25"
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

        <div className="surface-card rounded-3xl p-5">
          <p className="text-xs font-semibold text-muted">
            {group.split_mode === "fixed_periodic"
              ? "Per-member fixed due"
              : "Equal-share target"}
          </p>
          <p className="num mt-1.5 text-2xl font-extrabold tracking-tight text-ink">
            {members.length > 0 ? formatPeso(perMemberTarget, 0) : "—"}
          </p>
          <p className="mt-0.5 text-xs text-muted">
            {members.length} {members.length === 1 ? "member" : "members"}
          </p>
        </div>

        <div className="surface-card rounded-3xl p-5">
          <p className="text-xs font-semibold text-muted">
            Average contributed
          </p>
          <p className="num mt-1.5 text-2xl font-extrabold tracking-tight text-emerald-500">
            {members.length > 0 ? formatPeso(averageContribution, 0) : "—"}
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {isTreasurer && (
          <div className="surface-card h-fit rounded-3xl p-5 sm:p-6 lg:col-span-4">
            <h3 className="text-base font-bold text-ink">Add offline teammate</h3>
            <p className="mt-1 text-xs text-muted">
              Track teammates who haven&apos;t signed up yet, or share the
              invite code above so they can join with their own account.
            </p>
            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted">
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
                className="flex w-full items-center justify-center gap-1.5 rounded-2xl bg-brand-600 py-2.5 text-sm font-bold text-white hover:bg-brand-700 disabled:opacity-50"
              >
                <Plus className="h-4 w-4" />
                {submitting ? "Adding..." : "Add member"}
              </button>
            </form>
          </div>
        )}

        <div
          className={`surface-card rounded-3xl p-5 sm:p-6 ${
            isTreasurer ? "lg:col-span-8" : "lg:col-span-12"
          }`}
        >
          <h3 className="mb-4 text-base font-bold text-ink">
            Member standings
          </h3>
          {members.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line py-14 text-center text-muted">
              <Users className="mb-3 h-8 w-8 text-subtle" />
              <p className="text-sm font-bold text-ink">No members yet</p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {members.map((m, idx) => {
                const contributed =
                  (
                    stats.find((s) => s.member_id === m.id) ||
                    stats.find((s) => s.name === m.display_name)
                  )?.total_contribution || 0;
                const canRename = isTreasurer || m.user_id === currentUserId;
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
                  <div
                    key={m.id}
                    className="flex flex-col justify-between gap-3 rounded-2xl bg-elevated/55 p-4 sm:flex-row sm:items-center"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      {isEditing ? (
                        <div className="flex flex-1 items-center gap-1.5">
                          <input
                            type="text"
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            className="field-input py-1.5 text-sm"
                            autoFocus
                            onKeyDown={(e) => {
                              if (e.key === "Enter") handleSaveRename(m.id);
                              if (e.key === "Escape") setEditingMemberId(null);
                            }}
                          />
                          <button
                            type="button"
                            onClick={() => handleSaveRename(m.id)}
                            className="rounded-xl bg-mint p-2 text-[#0E1F16]"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingMemberId(null)}
                            className="rounded-xl p-2 text-muted hover:bg-surface"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <>
                          <div
                            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-xs font-extrabold ${
                              avatarColors[idx % avatarColors.length]
                            }`}
                          >
                            {m.display_name.charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate text-sm font-bold text-ink">
                                {m.display_name}
                              </span>
                              {m.role === "treasurer" && (
                                <span className="rounded-full bg-periwinkle/20 px-2 py-0.5 text-[10px] font-bold text-periwinkle">
                                  Treasurer
                                </span>
                              )}
                            </div>
                            <p className="truncate text-xs text-muted">
                              {m.email ? m.email : "Not linked yet"}
                            </p>
                          </div>
                        </>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-4 sm:justify-end">
                      <div className="w-32 space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span
                            className={
                              remaining === 0 && perMemberTarget > 0
                                ? "font-bold text-emerald-500"
                                : "text-muted"
                            }
                          >
                            {remaining === 0 && perMemberTarget > 0
                              ? "Target met"
                              : `${formatPeso(remaining, 0)} left`}
                          </span>
                          <span className="num font-semibold text-muted">
                            {memberPct}%
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface">
                          <div
                            style={{ width: `${memberPct}%` }}
                            className={`h-full rounded-full ${
                              remaining === 0 && perMemberTarget > 0
                                ? "bg-mint"
                                : "bg-periwinkle"
                            }`}
                          />
                        </div>
                      </div>

                      <span className="num shrink-0 text-sm font-extrabold text-emerald-500">
                        {formatPeso(contributed)}
                      </span>

                      <div className="inline-flex items-center gap-1">
                        {canRename && (
                          <button
                            type="button"
                            aria-label={`Rename ${m.display_name}`}
                            onClick={() => {
                              setEditingMemberId(m.id);
                              setEditName(m.display_name);
                            }}
                            className="rounded-lg p-1.5 text-muted hover:bg-surface hover:text-ink"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {isTreasurer && m.role !== "treasurer" && (
                          <button
                            type="button"
                            aria-label={`Remove ${m.display_name}`}
                            onClick={() => setMemberToDelete(m)}
                            className="rounded-lg p-1.5 text-muted hover:bg-rose-500/15 hover:text-rose-500"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Contribution History */}
      <div className="surface-card rounded-3xl p-5 sm:p-6">
        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-base font-bold text-ink">
              Contribution history
            </h3>
            <p className="text-xs text-muted">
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
              className="rounded-xl border border-line bg-elevated px-3.5 py-2 text-xs font-bold text-ink hover:opacity-85"
            >
              {sortOrder === "desc" ? "Newest first" : "Oldest first"}
            </button>
          </div>
        </div>

        {filteredTransactions.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted">
            No contributions recorded yet.
          </p>
        ) : (
          <div className="space-y-2">
            {filteredTransactions.map((t) => (
              <div
                key={t.id}
                className="flex items-center justify-between gap-3 rounded-2xl bg-elevated/55 px-4 py-3"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-periwinkle/15 px-2.5 py-0.5 text-xs font-bold text-periwinkle">
                      {t.member_name || "Unassigned"}
                    </span>
                    <span className="truncate text-sm font-semibold text-ink">
                      {t.description || t.category}
                    </span>
                    {t.status === "pending" && (
                      <span className="rounded-full bg-tangerine/20 px-2 py-0.5 text-[10px] font-bold text-tangerine">
                        Pending
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-muted">
                    {format(parseISO(t.date), "MMM d, yyyy")}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <span className="num text-sm font-extrabold text-emerald-500">
                    +{formatPeso(t.amount)}
                  </span>
                  {(isTreasurer ||
                    (t.status === "pending" &&
                      t.created_by_user_id === currentUserId)) && (
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        aria-label="Edit contribution"
                        onClick={() => onEditTransaction(t)}
                        className="rounded-lg p-1.5 text-muted hover:bg-surface hover:text-ink"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label="Delete contribution"
                        onClick={() => setTxToDelete(t)}
                        className="rounded-lg p-1.5 text-muted hover:bg-rose-500/15 hover:text-rose-500"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}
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
