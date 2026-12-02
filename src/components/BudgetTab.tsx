import React, { useState } from "react";
import { Calculator, ExternalLink, PlusCircle, Trash2 } from "lucide-react";
import { motion } from "motion/react";
import type { ProjectedExpense } from "../types";

export function BudgetTab({
  expenses,
  currentBalance,
  onAdd,
  onDelete,
}: {
  expenses: ProjectedExpense[];
  currentBalance: number;
  onAdd: (exp: Omit<ProjectedExpense, "id">) => Promise<void>;
  onDelete: (id: number) => void;
}) {
  const [name, setName] = useState("");
  const [link, setLink] = useState("");
  const [price, setPrice] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const total = expenses.reduce((sum, exp) => sum + exp.price, 0);
  const surplusOrGap = currentBalance - total;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedPrice = parseFloat(price);
    if (!name.trim() || !Number.isFinite(parsedPrice) || parsedPrice < 0) return;

    setSubmitting(true);
    try {
      await onAdd({ name: name.trim(), link: link.trim(), price: parsedPrice });
      setName("");
      setLink("");
      setPrice("");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <motion.div
      key="budget"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
      className="space-y-8"
    >
      <div className="flex flex-col gap-2">
        <h2 className="text-3xl font-bold tracking-tight text-stone-900">
          Projected Expenses
        </h2>
        <p className="text-stone-500">
          Plan your project costs by listing components, links, and prices.
        </p>
      </div>

      {/* Budget vs Balance Summary */}
      <div className="grid gap-6 sm:grid-cols-3">
        <div className="glass-card rounded-[2rem] p-6">
          <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-stone-400">
            Current Balance
          </p>
          <p className="mt-1 font-mono text-2xl font-medium text-stone-900">
            ₱{currentBalance.toLocaleString(undefined, { minimumFractionDigits: 2 })}
          </p>
        </div>
        <div className="glass-card rounded-[2rem] p-6">
          <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-stone-400">
            Total Projected
          </p>
          <p className="mt-1 font-mono text-2xl font-medium text-stone-900">
            ₱{total.toLocaleString(undefined, { minimumFractionDigits: 2 })}
          </p>
        </div>
        <div className="glass-card rounded-[2rem] p-6">
          <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-stone-400">
            {surplusOrGap >= 0 ? "Projected Surplus" : "Funding Gap"}
          </p>
          <p
            className={`mt-1 font-mono text-2xl font-medium ${
              surplusOrGap >= 0 ? "text-emerald-600" : "text-rose-600"
            }`}
          >
            {surplusOrGap >= 0 ? "+" : "-"}₱
            {Math.abs(surplusOrGap).toLocaleString(undefined, {
              minimumFractionDigits: 2,
            })}
          </p>
        </div>
      </div>

      <div className="grid gap-8 lg:grid-cols-3">
        <div className="lg:col-span-1">
          <div className="glass-card rounded-[2rem] p-8">
            <h3 className="mb-6 text-lg font-bold tracking-tight text-stone-900">
              Add Component
            </h3>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <label className="text-[10px] font-bold uppercase tracking-[0.1em] text-stone-400 ml-1">
                  Component Name
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Arduino Uno, GPS Module..."
                  className="w-full rounded-2xl border border-stone-200/60 bg-stone-50/50 px-4 py-3.5 text-sm transition-all focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-brand-500/5"
                  required
                />
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-bold uppercase tracking-[0.1em] text-stone-400 ml-1">
                  Reference Link (Optional)
                </label>
                <input
                  type="url"
                  value={link}
                  onChange={(e) => setLink(e.target.value)}
                  placeholder="https://..."
                  className="w-full rounded-2xl border border-stone-200/60 bg-stone-50/50 px-4 py-3.5 text-sm transition-all focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-brand-500/5"
                />
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-bold uppercase tracking-[0.1em] text-stone-400 ml-1">
                  Estimated Price
                </label>
                <div className="relative">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 font-medium text-stone-400">
                    ₱
                  </span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    placeholder="0.00"
                    className="w-full rounded-2xl border border-stone-200/60 bg-stone-50/50 pl-8 pr-4 py-3.5 text-sm transition-all focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-brand-500/5"
                    required
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-stone-900 py-4 font-bold text-white transition-all hover:bg-stone-800 active:scale-[0.98] disabled:opacity-50"
              >
                <PlusCircle className="h-5 w-5" />
                {submitting ? "Adding..." : "Add to List"}
              </button>
            </form>
          </div>
        </div>

        <div className="lg:col-span-2">
          <div className="glass-card rounded-[2rem] p-8">
            <div className="mb-8 flex items-center justify-between">
              <h3 className="text-lg font-bold tracking-tight text-stone-900">
                Component List
              </h3>
              <span className="text-xs font-bold uppercase tracking-wider text-stone-400">
                {expenses.length} {expenses.length === 1 ? "item" : "items"}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-stone-100">
                    <th className="pb-4 text-[10px] font-bold uppercase tracking-[0.15em] text-stone-400">
                      Component
                    </th>
                    <th className="pb-4 text-right text-[10px] font-bold uppercase tracking-[0.15em] text-stone-400">
                      Price
                    </th>
                    <th className="pb-4 text-right text-[10px] font-bold uppercase tracking-[0.15em] text-stone-400">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-50">
                  {expenses.length === 0 ? (
                    <tr>
                      <td
                        colSpan={3}
                        className="py-20 text-center text-stone-400"
                      >
                        <Calculator className="mx-auto mb-4 h-12 w-12 opacity-10" />
                        <p className="text-sm font-medium">
                          No components added yet
                        </p>
                      </td>
                    </tr>
                  ) : (
                    expenses.map((exp) => (
                      <tr
                        key={exp.id}
                        className="group transition-colors hover:bg-stone-50/50"
                      >
                        <td className="py-5">
                          <div className="flex flex-col">
                            <span className="text-sm font-semibold text-stone-800">
                              {exp.name}
                            </span>
                            {exp.link &&
                              (exp.link.startsWith("http://") ||
                                exp.link.startsWith("https://")) && (
                                <a
                                  href={exp.link}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="mt-1 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-brand-600 hover:text-brand-700"
                                >
                                  <ExternalLink className="h-3 w-3" />
                                  View Link
                                </a>
                              )}
                          </div>
                        </td>
                        <td className="py-5 text-right">
                          <span className="text-sm font-bold tabular-nums text-stone-900">
                            ₱
                            {exp.price.toLocaleString(undefined, {
                              minimumFractionDigits: 2,
                            })}
                          </span>
                        </td>
                        <td className="py-5 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              if (
                                window.confirm(`Remove "${exp.name}" from projected expenses?`)
                              ) {
                                onDelete(exp.id);
                              }
                            }}
                            aria-label={`Delete ${exp.name}`}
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
        </div>
      </div>
    </motion.div>
  );
}
