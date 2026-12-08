import React, { useMemo, useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  Clock,
  Download,
  Pencil,
  Receipt,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { format, parseISO } from "date-fns";
import { ConfirmDialog, SegmentedControl, formatPeso } from "../ui";
import { downloadCsv } from "../../lib/csv";
import type { GroupSummary, GroupTransaction } from "../../types";

const PAGE_SIZE = 30;

export function GroupLedgerTab({
  group,
  currentUserId,
  transactions,
  onEdit,
  onVerify,
  onDelete,
}: {
  group: GroupSummary;
  currentUserId: number;
  transactions: GroupTransaction[];
  onEdit: (tx: GroupTransaction) => void;
  onVerify: (txId: number, action: "verify" | "reject") => Promise<void>;
  onDelete: (id: number) => void;
}) {
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<
    "all" | "contribution" | "expense"
  >("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [pendingDelete, setPendingDelete] = useState<GroupTransaction | null>(
    null
  );
  const [verifyingTxId, setVerifyingTxId] = useState<number | null>(null);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const isTreasurer = group.role === "treasurer";

  const handleVerifyAction = async (
    txId: number,
    action: "verify" | "reject"
  ) => {
    if (verifyingTxId !== null) return;
    setVerifyingTxId(txId);
    try {
      await onVerify(txId, action);
    } finally {
      setVerifyingTxId(null);
    }
  };
  const pendingQueue = useMemo(
    () => transactions.filter((t) => t.status === "pending"),
    [transactions]
  );

  const categories = useMemo(() => {
    const set = new Set<string>();
    transactions.forEach((t) => set.add(t.category));
    return Array.from(set).sort();
  }, [transactions]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((t) => {
      if (typeFilter !== "all" && t.type !== typeFilter) return false;
      if (categoryFilter !== "all" && t.category !== categoryFilter)
        return false;
      if (!q) return true;
      return (
        (t.description || "").toLowerCase().includes(q) ||
        (t.category || "").toLowerCase().includes(q) ||
        (t.member_name || "").toLowerCase().includes(q) ||
        (t.proof_ref || "").toLowerCase().includes(q) ||
        t.date.includes(q)
      );
    });
  }, [transactions, search, typeFilter, categoryFilter]);

  const summary = useMemo(() => {
    let inflow = 0;
    let outflow = 0;
    for (const t of filtered) {
      if (t.type === "contribution" && t.status === "verified")
        inflow += t.amount;
      else if (t.type === "expense") outflow += t.amount;
    }
    return { inflow, outflow, net: inflow - outflow };
  }, [filtered]);

  const visibleTransactions = filtered.slice(0, visibleCount);

  const exportCsv = () => {
    downloadCsv(
      `${group.name.toLowerCase().replace(/\s+/g, "-")}-ledger-${format(new Date(), "yyyy-MM-dd")}.csv`,
      [
        "Date",
        "Type",
        "Status",
        "Member",
        "Category",
        "Description",
        "Proof Ref",
        "Amount",
        "Recorded By",
      ],
      filtered.map((t) => [
        t.date,
        t.type,
        t.status,
        t.member_name || "",
        t.category,
        t.description,
        t.proof_ref || "",
        t.type === "contribution" ? t.amount : -t.amount,
        t.created_by_email || "",
      ])
    );
  };

  return (
    <div className="space-y-6">
      {/* Treasurer Verification Queue */}
      {isTreasurer && pendingQueue.length > 0 && (
        <div className="surface-card rounded-3xl border-tangerine/40 p-5">
          <div className="mb-3 flex items-center gap-2">
            <Clock className="h-4 w-4 text-tangerine" />
            <h3 className="text-sm font-bold text-ink">
              Pending contributions awaiting verification ({pendingQueue.length})
            </h3>
          </div>
          <div className="space-y-2.5">
            {pendingQueue.map((t) => (
              <div
                key={t.id}
                className="flex flex-col justify-between gap-3 rounded-2xl bg-elevated/70 p-3.5 sm:flex-row sm:items-center"
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold text-ink">
                    {t.member_name || "Member"} ·{" "}
                    <span className="num text-emerald-500">
                      {formatPeso(t.amount)}
                    </span>
                  </p>
                  <p className="text-xs text-muted">
                    {format(parseISO(t.date), "MMM d, yyyy")}
                    {t.description ? ` · ${t.description}` : ""}
                    {t.proof_ref ? ` · Ref: ${t.proof_ref}` : ""}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    disabled={verifyingTxId === t.id}
                    onClick={() => handleVerifyAction(t.id, "reject")}
                    className="inline-flex items-center gap-1 rounded-xl border border-line bg-surface px-3 py-1.5 text-xs font-bold text-muted hover:text-rose-500 disabled:opacity-50"
                  >
                    <X className="h-3.5 w-3.5" />
                    Reject
                  </button>
                  <button
                    type="button"
                    disabled={verifyingTxId === t.id}
                    onClick={() => handleVerifyAction(t.id, "verify")}
                    className="inline-flex items-center gap-1 rounded-xl bg-mint px-3 py-1.5 text-xs font-bold text-[#0E1F16] hover:brightness-95 disabled:opacity-50"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Verify
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Filtered Summary Strip */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="surface-card rounded-3xl p-5">
          <p className="text-xs font-semibold text-muted">Verified inflow</p>
          <p className="num mt-1.5 text-2xl font-extrabold tracking-tight text-emerald-500">
            +{formatPeso(summary.inflow)}
          </p>
        </div>
        <div className="surface-card rounded-3xl p-5">
          <p className="text-xs font-semibold text-muted">Filtered outflow</p>
          <p className="num mt-1.5 text-2xl font-extrabold tracking-tight text-ink">
            -{formatPeso(summary.outflow)}
          </p>
        </div>
        <div className="surface-card rounded-3xl p-5">
          <p className="text-xs font-semibold text-muted">
            Net ({filtered.length}{" "}
            {filtered.length === 1 ? "entry" : "entries"})
          </p>
          <p
            className={`num mt-1.5 text-2xl font-extrabold tracking-tight ${
              summary.net >= 0 ? "text-ink" : "text-rose-500"
            }`}
          >
            {summary.net >= 0 ? "+" : "-"}
            {formatPeso(Math.abs(summary.net))}
          </p>
        </div>
      </div>

      {/* Main Ledger */}
      <div className="surface-card rounded-3xl p-5 sm:p-6">
        <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-1 flex-wrap items-center gap-3">
            <div className="relative min-w-[200px] max-w-sm flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search description, member, ref #..."
                className="field-input pl-10"
              />
            </div>

            {categories.length > 1 && (
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="field-input w-auto min-w-[150px]"
              >
                <option value="all">All categories</option>
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <SegmentedControl
              options={[
                { value: "all", label: "All" },
                { value: "contribution", label: "Contributions" },
                { value: "expense", label: "Expenses" },
              ]}
              value={typeFilter}
              onChange={setTypeFilter}
            />

            {filtered.length > 0 && (
              <button
                type="button"
                onClick={exportCsv}
                className="inline-flex items-center gap-1.5 rounded-full border border-line bg-elevated px-3.5 py-2 text-xs font-bold text-ink hover:opacity-85"
              >
                <Download className="h-3.5 w-3.5" />
                Export CSV
              </button>
            )}
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line py-16 text-center text-muted">
            <Receipt className="mb-3 h-8 w-8 text-subtle" />
            <p className="text-sm font-bold text-ink">
              {transactions.length === 0
                ? "No group transactions yet"
                : "No transactions match your filters"}
            </p>
          </div>
        ) : (
          <>
            {/* Mobile App Card List */}
            <div className="space-y-2.5 sm:hidden">
              {visibleTransactions.map((t) => {
                const canModify =
                  isTreasurer ||
                  (t.status === "pending" &&
                    t.created_by_user_id === currentUserId);
                return (
                  <div
                    key={t.id}
                    className="flex items-center justify-between gap-3 rounded-2xl bg-elevated/60 p-3.5"
                  >
                    <button
                      type="button"
                      disabled={!canModify}
                      onClick={() => canModify && onEdit(t)}
                      className={`flex min-w-0 flex-1 items-center gap-3 text-left ${canModify ? "cursor-pointer" : "cursor-default"}`}
                    >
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
                        <p className="truncate text-sm font-bold text-ink">
                          {t.description || t.category}
                        </p>
                        <p className="truncate text-xs text-muted">
                          {format(parseISO(t.date), "MMM d")}
                          {t.member_name ? ` · ${t.member_name}` : ` · ${t.category}`}
                        </p>
                      </div>
                    </button>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <span
                        className={`num text-sm font-extrabold ${
                          t.type === "contribution"
                            ? "text-emerald-500"
                            : "text-ink"
                        }`}
                      >
                        {t.type === "contribution" ? "+" : "-"}
                        {formatPeso(t.amount)}
                      </span>
                      {canModify && (
                        <button
                          type="button"
                          onClick={() => setPendingDelete(t)}
                          aria-label="Delete transaction"
                          className="rounded-lg p-1.5 text-subtle hover:bg-rose-500/15 hover:text-rose-500"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden overflow-x-auto sm:block">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-line text-xs font-semibold text-muted">
                    <th className="pb-3 pr-4">Date</th>
                    <th className="pb-3 pr-4">Description</th>
                    <th className="pb-3 pr-4">Category</th>
                    <th className="pb-3 pr-4">Member</th>
                    <th className="pb-3 text-right">Amount</th>
                    <th className="pb-3 pl-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line text-sm">
                  {visibleTransactions.map((t) => {
                    const canModify =
                      isTreasurer ||
                      (t.status === "pending" &&
                        t.created_by_user_id === currentUserId);
                    return (
                      <tr
                        key={t.id}
                        className="transition-colors hover:bg-elevated/50"
                      >
                        <td className="whitespace-nowrap py-3.5 pr-4 font-semibold text-ink">
                          {format(parseISO(t.date), "MMM d, yyyy")}
                        </td>
                        <td className="py-3.5 pr-4">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-ink">
                              {t.description || t.category}
                            </span>
                            {t.status === "pending" && (
                              <span className="rounded-full bg-tangerine/20 px-2 py-0.5 text-[10px] font-bold text-tangerine">
                                Pending
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-muted">
                            {t.proof_ref
                              ? `Ref: ${t.proof_ref}`
                              : `By ${t.created_by_email?.split("@")[0] || "Team"}`}
                          </div>
                        </td>
                        <td className="whitespace-nowrap py-3.5 pr-4">
                          <span className="inline-flex rounded-full bg-elevated px-2.5 py-0.5 text-xs font-semibold text-muted">
                            {t.category}
                          </span>
                        </td>
                        <td className="whitespace-nowrap py-3.5 pr-4">
                          {t.type === "contribution" ? (
                            <span className="inline-flex rounded-full bg-periwinkle/15 px-2.5 py-0.5 text-xs font-bold text-periwinkle">
                              {t.member_name || "Unassigned"}
                            </span>
                          ) : (
                            <span className="text-xs text-subtle">—</span>
                          )}
                        </td>
                        <td className="num whitespace-nowrap py-3.5 text-right font-extrabold">
                          <span
                            className={
                              t.type === "contribution"
                                ? "text-emerald-500"
                                : "text-ink"
                            }
                          >
                            {t.type === "contribution" ? "+" : "-"}
                            {formatPeso(t.amount)}
                          </span>
                        </td>
                        <td className="whitespace-nowrap py-3.5 pl-4 text-right">
                          {canModify ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => onEdit(t)}
                                aria-label="Edit transaction"
                                className="rounded-lg p-1.5 text-muted hover:bg-elevated hover:text-ink"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setPendingDelete(t)}
                                aria-label="Delete transaction"
                                className="rounded-lg p-1.5 text-muted hover:bg-rose-500/15 hover:text-rose-500"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs text-subtle">Locked</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {filtered.length > visibleCount && (
              <div className="mt-5 flex justify-center">
                <button
                  type="button"
                  onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
                  className="rounded-full border border-line bg-elevated px-5 py-2 text-xs font-bold text-ink hover:opacity-85"
                >
                  Load more ({filtered.length - visibleCount} remaining)
                </button>
              </div>
            )}
          </>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete group transaction"
        message={
          pendingDelete
            ? `Delete "${pendingDelete.description || pendingDelete.category}" (${formatPeso(pendingDelete.amount)})?`
            : ""
        }
        confirmLabel="Delete"
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) {
            onDelete(pendingDelete.id);
            setPendingDelete(null);
          }
        }}
      />
    </div>
  );
}
