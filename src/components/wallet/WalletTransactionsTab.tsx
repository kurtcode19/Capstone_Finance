import React, { useMemo, useState } from "react";
import {
  ArrowRightLeft,
  CalendarPlus,
  Pencil,
  Receipt,
  Search,
  Trash2,
} from "lucide-react";
import { format, parseISO } from "date-fns";
import { ConfirmDialog, SegmentedControl, formatPeso } from "../ui";
import {
  WALLET_OPTIONS,
  type PersonalTransaction,
  type WalletType,
} from "../../types";

export function WalletTransactionsTab({
  transactions,
  allowanceAmount,
  allowanceCycle,
  onLogAllowance,
  onEdit,
  onDelete,
}: {
  transactions: PersonalTransaction[];
  allowanceAmount: number;
  allowanceCycle: string;
  onLogAllowance: (wallet: WalletType) => Promise<void>;
  onEdit: (tx: PersonalTransaction) => void;
  onDelete: (id: number) => void;
}) {
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<
    "all" | "allowance" | "expense" | "group_transfer"
  >("all");
  const [walletFilter, setWalletFilter] = useState<string>("all");
  const [allowanceWallet, setAllowanceWallet] = useState<WalletType>("cash");
  const [loggingAllowance, setLoggingAllowance] = useState(false);
  const [pendingDelete, setPendingDelete] =
    useState<PersonalTransaction | null>(null);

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
        <div className="surface-card flex flex-col justify-between gap-4 rounded-2xl p-5 sm:flex-row sm:items-center">
          <div>
            <p className="text-sm font-semibold text-slate-900">
              Quick log {allowanceCycle} allowance ({formatPeso(allowanceAmount, 0)})
            </p>
            <p className="text-xs text-slate-500">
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
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
            >
              <CalendarPlus className="h-4 w-4" />
              {loggingAllowance ? "Logging..." : "Log allowance"}
            </button>
          </div>
        </div>
      )}

      {/* Personal Ledger Table */}
      <div className="surface-card rounded-2xl p-6">
        <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-1 flex-wrap items-center gap-3">
            <div className="relative min-w-[220px] flex-1 max-w-sm">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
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

          <SegmentedControl
            options={[
              { value: "all", label: "All" },
              { value: "allowance", label: "Allowance" },
              { value: "expense", label: "Expenses" },
              { value: "group_transfer", label: "Group" },
            ]}
            value={typeFilter}
            onChange={setTypeFilter}
          />
        </div>

        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 py-16 text-center text-slate-500">
            <Receipt className="mb-3 h-8 w-8 text-slate-300" />
            <p className="text-sm font-medium text-slate-700">
              {transactions.length === 0
                ? "No personal transactions recorded yet"
                : "No transactions match your filters"}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="pb-3 pr-4">Date</th>
                  <th className="pb-3 pr-4">Description</th>
                  <th className="pb-3 pr-4">Category</th>
                  <th className="pb-3 pr-4">Wallet</th>
                  <th className="pb-3 text-right">Amount</th>
                  <th className="pb-3 pl-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((t) => (
                  <tr
                    key={t.id}
                    className="transition-colors hover:bg-slate-50/70"
                  >
                    <td className="whitespace-nowrap py-3.5 pr-4 font-medium text-slate-900">
                      {format(parseISO(t.date), "MMM d, yyyy")}
                    </td>
                    <td className="py-3.5 pr-4">
                      <div className="font-medium text-slate-900">
                        {t.note || t.category}
                      </div>
                      {t.linked_group_name && (
                        <div className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-indigo-600">
                          <ArrowRightLeft className="h-3 w-3" />
                          Transferred to {t.linked_group_name}
                        </div>
                      )}
                    </td>
                    <td className="whitespace-nowrap py-3.5 pr-4">
                      <span className="inline-flex rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                        {t.category}
                      </span>
                    </td>
                    <td className="whitespace-nowrap py-3.5 pr-4">
                      <span className="inline-flex rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-medium uppercase text-emerald-700">
                        {t.wallet}
                      </span>
                    </td>
                    <td className="num whitespace-nowrap py-3.5 text-right font-semibold">
                      <span
                        className={
                          t.type === "allowance"
                            ? "text-emerald-700"
                            : "text-slate-900"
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
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-800"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingDelete(t)}
                          aria-label="Delete transaction"
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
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
        )}
      </div>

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
