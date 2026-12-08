import React, { useMemo, useState } from "react";
import {
  ArrowDownLeft,
  ArrowRightLeft,
  ArrowUpRight,
  CalendarPlus,
  Download,
  Pencil,
  Receipt,
  Search,
  Trash2,
} from "lucide-react";
import { format, parseISO } from "date-fns";
import { ConfirmDialog, SegmentedControl, formatPeso } from "../ui";
import { downloadCsv } from "../../lib/csv";
import {
  WALLET_OPTIONS,
  type PersonalTransaction,
  type WalletTransfer,
  type WalletType,
} from "../../types";

const PAGE_SIZE = 30;

export function WalletTransactionsTab({
  transactions,
  transfers,
  allowanceAmount,
  allowanceCycle,
  onLogAllowance,
  onEdit,
  onDelete,
  onDeleteTransfer,
}: {
  transactions: PersonalTransaction[];
  transfers: WalletTransfer[];
  allowanceAmount: number;
  allowanceCycle: string;
  onLogAllowance: (wallet: WalletType) => Promise<void>;
  onEdit: (tx: PersonalTransaction) => void;
  onDelete: (id: number) => void;
  onDeleteTransfer: (id: number) => void;
}) {
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<
    "all" | "allowance" | "expense" | "group_transfer"
  >("all");
  const [walletFilter, setWalletFilter] = useState<string>("all");
  const [allowanceWallet, setAllowanceWallet] = useState<WalletType>("cash");
  const [loggingAllowance, setLoggingAllowance] = useState(false);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [pendingDelete, setPendingDelete] =
    useState<PersonalTransaction | null>(null);
  const [pendingDeleteTransfer, setPendingDeleteTransfer] =
    useState<WalletTransfer | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((t) => {
      if (typeFilter !== "all" && t.type !== typeFilter) return false;
      if (walletFilter !== "all" && t.wallet !== walletFilter) return false;
      if (!q) return true;
      return (
        (t.note || "").toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.wallet.toLowerCase().includes(q) ||
        (t.linked_group_name || "").toLowerCase().includes(q) ||
        t.date.includes(q)
      );
    });
  }, [transactions, search, typeFilter, walletFilter]);

  const visibleTransactions = filtered.slice(0, visibleCount);

  const exportPersonalCsv = () => {
    downloadCsv(
      `my-wallet-transactions-${format(new Date(), "yyyy-MM-dd")}.csv`,
      ["Date", "Type", "Wallet", "Category", "Description", "Linked Group", "Amount"],
      filtered.map((t) => [
        t.date,
        t.type,
        t.wallet.toUpperCase(),
        t.category,
        t.note || "",
        t.linked_group_name || "",
        t.type === "allowance" ? t.amount : -t.amount,
      ])
    );
  };

  const handleQuickAllowance = async () => {
    setLoggingAllowance(true);
    try {
      await onLogAllowance(allowanceWallet);
    } finally {
      setLoggingAllowance(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* One-Click Allowance Bar */}
      {allowanceAmount > 0 && (
        <div className="surface-card flex flex-col justify-between gap-4 rounded-3xl p-5 sm:flex-row sm:items-center">
          <div>
            <p className="text-sm font-bold text-ink">
              Quick log {allowanceCycle} allowance ({formatPeso(allowanceAmount, 0)})
            </p>
            <p className="mt-0.5 text-xs text-muted">
              Adds your configured allowance to the selected wallet and updates
              your next allowance date.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={allowanceWallet}
              onChange={(e) => setAllowanceWallet(e.target.value as WalletType)}
              className="field-input w-auto"
            >
              {WALLET_OPTIONS.map((w) => (
                <option key={w.value} value={w.value}>
                  {w.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={loggingAllowance}
              onClick={handleQuickAllowance}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-2xl bg-mint px-4 py-2.5 text-xs font-bold text-[#0E1F16] transition-all hover:brightness-95 disabled:opacity-50"
            >
              <CalendarPlus className="h-4 w-4" />
              {loggingAllowance ? "Logging..." : "Log allowance"}
            </button>
          </div>
        </div>
      )}

      {/* Personal Ledger Card */}
      <div className="surface-card rounded-3xl p-5 sm:p-6">
        <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-1 flex-wrap items-center gap-3">
            <div className="relative min-w-[200px] max-w-sm flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search notes, category, group..."
                className="field-input pl-10"
              />
            </div>

            <select
              value={walletFilter}
              onChange={(e) => setWalletFilter(e.target.value)}
              className="field-input w-auto min-w-[130px]"
            >
              <option value="all">All wallets</option>
              {WALLET_OPTIONS.map((w) => (
                <option key={w.value} value={w.value}>
                  {w.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-3 overflow-x-auto no-scrollbar">
            <SegmentedControl
              options={[
                { value: "all", label: "All" },
                { value: "allowance", label: "Allowance" },
                { value: "expense", label: "Expenses" },
                { value: "group_transfer", label: "Group" },
              ]}
              value={typeFilter}
              onChange={(v) => {
                setTypeFilter(v);
                setVisibleCount(PAGE_SIZE);
              }}
            />
            {filtered.length > 0 && (
              <button
                type="button"
                onClick={exportPersonalCsv}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-line bg-elevated px-3.5 py-2 text-xs font-bold text-ink hover:opacity-85"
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
            <p className="text-sm font-semibold text-ink">
              {transactions.length === 0
                ? "No personal transactions recorded yet"
                : "No transactions match your filters"}
            </p>
          </div>
        ) : (
          <>
            {/* Mobile App Card List */}
            <div className="space-y-2.5 sm:hidden">
              {visibleTransactions.map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between gap-3 rounded-2xl bg-elevated/60 p-3.5"
                >
                  <button
                    type="button"
                    onClick={() => onEdit(t)}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left"
                  >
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
                      <p className="truncate text-sm font-bold text-ink">
                        {t.note || t.category}
                      </p>
                      <p className="truncate text-xs text-muted">
                        {format(parseISO(t.date), "MMM d")} · {t.wallet.toUpperCase()} · {t.category}
                      </p>
                    </div>
                  </button>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span
                      className={`num text-sm font-extrabold ${
                        t.type === "allowance" ? "text-emerald-500" : "text-ink"
                      }`}
                    >
                      {t.type === "allowance" ? "+" : "-"}
                      {formatPeso(t.amount)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setPendingDelete(t)}
                      aria-label="Delete transaction"
                      className="rounded-lg p-1.5 text-subtle hover:bg-rose-500/15 hover:text-rose-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden overflow-x-auto sm:block">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-line text-xs font-semibold text-muted">
                    <th className="pb-3 pr-4">Date</th>
                    <th className="pb-3 pr-4">Description</th>
                    <th className="pb-3 pr-4">Category</th>
                    <th className="pb-3 pr-4">Wallet</th>
                    <th className="pb-3 text-right">Amount</th>
                    <th className="pb-3 pl-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line text-sm">
                  {visibleTransactions.map((t) => (
                    <tr
                      key={t.id}
                      className="transition-colors hover:bg-elevated/50"
                    >
                      <td className="whitespace-nowrap py-3.5 pr-4 font-semibold text-ink">
                        {format(parseISO(t.date), "MMM d, yyyy")}
                      </td>
                      <td className="py-3.5 pr-4">
                        <div className="font-semibold text-ink">
                          {t.note || t.category}
                        </div>
                        {t.linked_group_name && (
                          <div className="mt-0.5 inline-flex items-center gap-1 text-xs font-semibold text-periwinkle">
                            <ArrowRightLeft className="h-3 w-3" />
                            Transferred to {t.linked_group_name}
                          </div>
                        )}
                      </td>
                      <td className="whitespace-nowrap py-3.5 pr-4">
                        <span className="inline-flex rounded-full bg-elevated px-2.5 py-0.5 text-xs font-semibold text-muted">
                          {t.category}
                        </span>
                      </td>
                      <td className="whitespace-nowrap py-3.5 pr-4">
                        <span className="inline-flex rounded-full bg-mint/15 px-2.5 py-0.5 text-xs font-bold uppercase text-emerald-500">
                          {t.wallet}
                        </span>
                      </td>
                      <td className="num whitespace-nowrap py-3.5 text-right font-extrabold">
                        <span
                          className={
                            t.type === "allowance"
                              ? "text-emerald-500"
                              : "text-ink"
                          }
                        >
                          {t.type === "allowance" ? "+" : "-"}
                          {formatPeso(t.amount)}
                        </span>
                      </td>
                      <td className="whitespace-nowrap py-3.5 pl-4 text-right">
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
                      </td>
                    </tr>
                  ))}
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

      {/* Wallet-to-Wallet Moves */}
      {transfers.length > 0 && (
        <div className="surface-card rounded-3xl p-5 sm:p-6">
          <div className="mb-4">
            <h3 className="text-base font-bold text-ink">
              Wallet-to-wallet transfers
            </h3>
            <p className="text-xs text-muted">
              Internal moves between Cash, GCash, Maya, and Bank (neutral to
              total spending).
            </p>
          </div>
          <div className="space-y-2">
            {transfers.map((tr) => (
              <div
                key={tr.id}
                className="flex items-center justify-between gap-3 rounded-2xl bg-elevated/55 px-4 py-3"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-butter/20 text-amber-500">
                    <ArrowRightLeft className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-ink">
                      {tr.from_wallet.toUpperCase()} → {tr.to_wallet.toUpperCase()}
                      {tr.note ? ` · ${tr.note}` : ""}
                    </p>
                    <p className="text-xs text-muted">
                      {format(parseISO(tr.date), "MMM d, yyyy")}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="num text-sm font-extrabold text-ink">
                    {formatPeso(tr.amount)}
                  </span>
                  <button
                    type="button"
                    aria-label="Delete wallet transfer"
                    onClick={() => setPendingDeleteTransfer(tr)}
                    className="rounded-lg p-1.5 text-muted hover:bg-rose-500/15 hover:text-rose-500"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pendingDeleteTransfer)}
        title="Delete wallet transfer"
        message={
          pendingDeleteTransfer
            ? `Remove this ${formatPeso(pendingDeleteTransfer.amount)} transfer from ${pendingDeleteTransfer.from_wallet.toUpperCase()} to ${pendingDeleteTransfer.to_wallet.toUpperCase()}?`
            : ""
        }
        confirmLabel="Delete"
        onCancel={() => setPendingDeleteTransfer(null)}
        onConfirm={() => {
          if (pendingDeleteTransfer) {
            onDeleteTransfer(pendingDeleteTransfer.id);
            setPendingDeleteTransfer(null);
          }
        }}
      />

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete personal transaction"
        message={
          pendingDelete
            ? `Delete "${pendingDelete.note || pendingDelete.category}" (${formatPeso(pendingDelete.amount)})?`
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
