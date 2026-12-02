import React, { useMemo, useState } from "react";
import { Download, Pencil, Receipt, Search, Trash2 } from "lucide-react";
import { format, parseISO } from "date-fns";
import { ConfirmDialog, SegmentedControl, formatPeso } from "./ui";
import type { Transaction } from "../types";

export function LedgerTab({
  transactions,
  onEdit,
  onDelete,
}: {
  transactions: Transaction[];
  onEdit: (tx: Transaction) => void;
  onDelete: (id: number) => void;
}) {
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<
    "all" | "contribution" | "expense"
  >("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [pendingDelete, setPendingDelete] = useState<Transaction | null>(null);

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
        (t.created_by_email || "").toLowerCase().includes(q) ||
        t.date.includes(q)
      );
    });
  }, [transactions, search, typeFilter, categoryFilter]);

  const summary = useMemo(() => {
    let inflow = 0;
    let outflow = 0;
    for (const t of filtered) {
      if (t.type === "contribution") inflow += t.amount;
      else outflow += t.amount;
    }
    return { inflow, outflow, net: inflow - outflow };
  }, [filtered]);

  const exportCsv = () => {
    const escapeCell = (val: string | number | null) =>
      `"${String(val ?? "").replace(/"/g, '""')}"`;
    const headers = [
      "Date",
      "Type",
      "Member",
      "Category",
      "Description",
      "Amount",
      "Recorded By",
    ];
    const rows = filtered.map((t) => [
      t.date,
      t.type,
      t.member_name || "",
      t.category,
      t.description,
      t.type === "contribution" ? t.amount : -t.amount,
      t.created_by_email || "",
    ]);
    const csv = [headers, ...rows]
      .map((row) => row.map(escapeCell).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `capstone-finance-ledger-${format(new Date(), "yyyy-MM-dd")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Filtered Summary Strip */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="surface-card rounded-2xl p-5">
          <p className="text-xs font-medium text-slate-500">Filtered inflow</p>
          <p className="num mt-1 font-mono text-xl font-semibold text-emerald-700">
            +{formatPeso(summary.inflow)}
          </p>
        </div>
        <div className="surface-card rounded-2xl p-5">
          <p className="text-xs font-medium text-slate-500">Filtered outflow</p>
          <p className="num mt-1 font-mono text-xl font-semibold text-slate-900">
            -{formatPeso(summary.outflow)}
          </p>
        </div>
        <div className="surface-card rounded-2xl p-5">
          <p className="text-xs font-medium text-slate-500">
            Net ({filtered.length}{" "}
            {filtered.length === 1 ? "entry" : "entries"})
          </p>
          <p
            className={`num mt-1 font-mono text-xl font-semibold ${
              summary.net >= 0 ? "text-slate-900" : "text-red-600"
            }`}
          >
            {summary.net >= 0 ? "+" : "-"}
            {formatPeso(Math.abs(summary.net))}
          </p>
        </div>
      </div>

      {/* Main Table Card */}
      <div className="surface-card rounded-2xl p-6">
        <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-1 flex-wrap items-center gap-3">
            <div className="relative min-w-[220px] flex-1 max-w-sm">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search description, member, date..."
                className="field-input pl-10"
              />
            </div>

            {categories.length > 1 && (
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="field-input w-auto min-w-[160px]"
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
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5" />
                Export CSV
              </button>
            )}
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 py-16 text-center text-slate-500">
            <Receipt className="mb-3 h-8 w-8 text-slate-300" />
            <p className="text-sm font-medium text-slate-700">
              {transactions.length === 0
                ? "No transactions recorded yet"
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
                  <th className="pb-3 pr-4">Member</th>
                  <th className="pb-3 text-right">Amount</th>
                  <th className="pb-3 pl-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((t) => {
                  const parsedDate = parseISO(t.date);
                  return (
                    <tr
                      key={t.id}
                      className="group transition-colors hover:bg-slate-50/70"
                    >
                      <td className="whitespace-nowrap py-3.5 pr-4">
                        <div className="font-medium text-slate-900">
                          {format(parsedDate, "MMM d, yyyy")}
                        </div>
                        <div className="text-xs text-slate-400">
                          {format(parsedDate, "EEEE")}
                        </div>
                      </td>
                      <td className="py-3.5 pr-4">
                        <div className="font-medium text-slate-900">
                          {t.description || t.category}
                        </div>
                        <div className="text-xs text-slate-400">
                          Logged by {t.created_by_email?.split("@")[0] || "Team"}
                        </div>
                      </td>
                      <td className="whitespace-nowrap py-3.5 pr-4">
                        <span className="inline-flex rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                          {t.category}
                        </span>
                      </td>
                      <td className="whitespace-nowrap py-3.5 pr-4">
                        {t.type === "contribution" ? (
                          <span className="inline-flex items-center rounded-md bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-700">
                            {t.member_name || "Unassigned"}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap py-3.5 text-right">
                        <span
                          className={`num font-semibold ${
                            t.type === "contribution"
                              ? "text-emerald-700"
                              : "text-slate-900"
                          }`}
                        >
                          {t.type === "contribution" ? "+" : "-"}
                          {formatPeso(t.amount)}
                        </span>
                      </td>
                      <td className="whitespace-nowrap py-3.5 pl-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onEdit(t)}
                            aria-label="Edit transaction"
                            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-800"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setPendingDelete(t)}
                            aria-label="Delete transaction"
                            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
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

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete transaction"
        message={
          pendingDelete
            ? `Delete "${pendingDelete.description || pendingDelete.category}" (${formatPeso(pendingDelete.amount)})? This will immediately recalculate your group balance.`
            : ""
        }
        confirmLabel="Delete transaction"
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
