import React, { useMemo, useState } from "react";
import { Download, History, Search, Trash2 } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { format, parseISO } from "date-fns";
import { SegmentedControl } from "./ui";
import type { Transaction } from "../types";

export function LedgerTab({
  transactions,
  onDelete,
}: {
  transactions: Transaction[];
  onDelete: (id: number) => void;
}) {
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | "contribution" | "expense">("all");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((t) => {
      if (typeFilter !== "all" && t.type !== typeFilter) return false;
      if (!q) return true;
      return (
        (t.description || "").toLowerCase().includes(q) ||
        (t.category || "").toLowerCase().includes(q) ||
        (t.member_name || "").toLowerCase().includes(q) ||
        (t.created_by_email || "").toLowerCase().includes(q) ||
        t.date.includes(q)
      );
    });
  }, [transactions, search, typeFilter]);

  const exportCsv = () => {
    const escapeCell = (val: string | number | null) => {
      const str = String(val ?? "");
      return `"${str.replace(/"/g, '""')}"`;
    };
    const headers = ["Date", "Type", "Member", "Category", "Description", "Amount", "Added By"];
    const rows = filtered.map((t) => [
      t.date,
      t.type,
      t.member_name || "",
      t.category,
      t.description,
      t.type === "contribution" ? t.amount : -t.amount,
      t.created_by_email || "",
    ]);
    const csv = [headers, ...rows].map((row) => row.map(escapeCell).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `capstone-finance-ledger-${format(new Date(), "yyyy-MM-dd")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <motion.div
      key="transactions"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
      className="space-y-8"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-2">
          <h2 className="text-3xl font-bold tracking-tight text-stone-900">
            Transaction History
          </h2>
          <p className="text-stone-500">
            A detailed log of all contributions and expenses.
          </p>
        </div>

        {transactions.length > 0 && (
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-2 self-start rounded-xl border border-stone-200 bg-white px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-stone-700 transition-all hover:border-stone-300 hover:bg-stone-50 sm:self-auto"
          >
            <Download className="h-4 w-4" />
            Export CSV
          </button>
        )}
      </div>

      <div className="glass-card rounded-[2rem] p-8 space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 max-w-sm">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search description, member, date..."
              className="w-full rounded-xl border border-stone-200/60 bg-stone-50/50 pl-10 pr-4 py-2.5 text-sm transition-all focus:border-brand-500 focus:bg-white focus:outline-none"
            />
          </div>

          <SegmentedControl
            options={[
              { value: "all", label: "All" },
              { value: "contribution", label: "Contributions" },
              { value: "expense", label: "Expenses" },
            ]}
            value={typeFilter}
            onChange={setTypeFilter}
          />
        </div>

        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-[2rem] border border-dashed border-stone-200 py-20 text-stone-400">
            <History className="mb-4 h-12 w-12 opacity-20" />
            <p className="text-sm font-medium">
              {transactions.length === 0
                ? "No transactions recorded yet"
                : "No transactions match your filter"}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-stone-100">
                  <th className="pb-4 text-[10px] font-bold uppercase tracking-[0.15em] text-stone-400">
                    Date
                  </th>
                  <th className="pb-4 text-[10px] font-bold uppercase tracking-[0.15em] text-stone-400">
                    Description
                  </th>
                  <th className="pb-4 text-[10px] font-bold uppercase tracking-[0.15em] text-stone-400">
                    Member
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
                <AnimatePresence mode="popLayout">
                  {filtered.map((t) => {
                    const parsedDate = parseISO(t.date);
                    return (
                      <motion.tr
                        key={t.id}
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0, x: -20 }}
                        className="group transition-colors hover:bg-stone-50/50"
                      >
                        <td className="py-5">
                          <div className="flex flex-col">
                            <span className="text-sm font-medium text-stone-900">
                              {format(parsedDate, "MMM dd, yyyy")}
                            </span>
                            <span className="text-[10px] font-medium text-stone-400 uppercase tracking-wider">
                              {format(parsedDate, "EEEE")}
                            </span>
                          </div>
                        </td>
                        <td className="py-5">
                          <div className="flex flex-col">
                            <span className="text-sm font-semibold text-stone-800">
                              {t.description || t.category}
                            </span>
                            <span className="text-[10px] text-stone-400">
                              Added by{" "}
                              {t.created_by_email?.split("@")[0] || "System"}
                            </span>
                          </div>
                        </td>
                        <td className="py-5">
                          {t.type === "contribution" ? (
                            <span className="inline-flex items-center rounded-full bg-brand-50 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-brand-700">
                              {t.member_name || "N/A"}
                            </span>
                          ) : (
                            <span className="text-xs font-medium text-stone-400 italic">
                              Expense
                            </span>
                          )}
                        </td>
                        <td className="py-5 text-right">
                          <span
                            className={`text-sm font-bold tabular-nums ${
                              t.type === "contribution"
                                ? "text-emerald-600"
                                : "text-rose-600"
                            }`}
                          >
                            {t.type === "contribution" ? "+" : "-"}₱
                            {t.amount.toLocaleString(undefined, {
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
                                  "Delete this transaction? This cannot be undone."
                                )
                              ) {
                                onDelete(t.id);
                              }
                            }}
                            aria-label="Delete transaction"
                            className="rounded-xl p-2 text-stone-300 transition-all hover:bg-rose-50 hover:text-rose-500 opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </td>
                      </motion.tr>
                    );
                  })}
                </AnimatePresence>
              </tbody>
            </table>
          </div>
        )}
      </div>
    </motion.div>
  );
}
