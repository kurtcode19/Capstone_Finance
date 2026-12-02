import React, { useState } from "react";
import {
  CheckCircle2,
  ExternalLink,
  Package,
  Pencil,
  Plus,
  ShoppingCart,
  Trash2,
} from "lucide-react";
import { ConfirmDialog, Modal, formatPeso } from "../ui";
import {
  EXPENSE_CATEGORIES,
  type ProjectedExpense,
  type ProjectedExpensePayload,
} from "../../types";

export function GroupBudgetTab({
  expenses,
  currentBalance,
  onAdd,
  onUpdate,
  onBuy,
  onDelete,
}: {
  expenses: ProjectedExpense[];
  currentBalance: number;
  onAdd: (exp: ProjectedExpensePayload) => Promise<void>;
  onUpdate: (id: number, exp: ProjectedExpensePayload) => Promise<void>;
  onBuy: (
    id: number,
    payload: { actualPrice?: number; category?: string; recordAsExpense: boolean }
  ) => Promise<void>;
  onDelete: (id: number) => void;
}) {
  const [name, setName] = useState("");
  const [link, setLink] = useState("");
  const [price, setPrice] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Upgraded Buy Modal state (actualPrice + category for shipping/discounts)
  const [purchaseTarget, setPurchaseTarget] = useState<ProjectedExpense | null>(
    null
  );
  const [actualPrice, setActualPrice] = useState("");
  const [buyCategory, setBuyCategory] = useState(EXPENSE_CATEGORIES[0]);
  const [recordAsExpense, setRecordAsExpense] = useState(true);
  const [purchasing, setPurchasing] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ProjectedExpense | null>(
    null
  );

  const plannedTotal = expenses
    .filter((e) => !e.purchased)
    .reduce((sum, exp) => sum + exp.price * (exp.quantity || 1), 0);
  const purchasedTotal = expenses
    .filter((e) => e.purchased)
    .reduce((sum, exp) => sum + exp.price * (exp.quantity || 1), 0);
  const surplusOrGap = currentBalance - plannedTotal;

  const resetForm = () => {
    setName("");
    setLink("");
    setPrice("");
    setQuantity("1");
    setEditingId(null);
  };

  const startEdit = (exp: ProjectedExpense) => {
    setEditingId(exp.id);
    setName(exp.name);
    setLink(exp.link || "");
    setPrice(String(exp.price));
    setQuantity(String(exp.quantity || 1));
  };

  const openBuyModal = (exp: ProjectedExpense) => {
    setPurchaseTarget(exp);
    setActualPrice(String(exp.price * (exp.quantity || 1)));
    setBuyCategory(EXPENSE_CATEGORIES[0]);
    setRecordAsExpense(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedPrice = parseFloat(price);
    const parsedQty = parseInt(quantity, 10) || 1;
    if (!name.trim() || !Number.isFinite(parsedPrice) || parsedPrice < 0) return;

    setSubmitting(true);
    try {
      const payload: ProjectedExpensePayload = {
        name: name.trim(),
        link: link.trim(),
        price: parsedPrice,
        quantity: Math.max(1, parsedQty),
      };
      if (editingId !== null) {
        const existing = expenses.find((e) => e.id === editingId);
        await onUpdate(editingId, {
          ...payload,
          purchased: existing?.purchased || false,
        });
      } else {
        await onAdd(payload);
      }
      resetForm();
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmPurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!purchaseTarget) return;
    setPurchasing(true);
    try {
      await onBuy(purchaseTarget.id, {
        actualPrice: parseFloat(actualPrice) || 0,
        category: buyCategory,
        recordAsExpense,
      });
      setPurchaseTarget(null);
    } finally {
      setPurchasing(false);
    }
  };

  const previewSubtotal =
    (parseFloat(price) || 0) * Math.max(1, parseInt(quantity, 10) || 1);

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="surface-card rounded-2xl p-5">
          <p className="text-xs font-medium text-slate-500">
            Available group cash
          </p>
          <p className="num mt-1 font-mono text-xl font-semibold text-slate-900">
            {formatPeso(currentBalance)}
          </p>
        </div>
        <div className="surface-card rounded-2xl p-5">
          <p className="text-xs font-medium text-slate-500">
            Remaining planned BOM
          </p>
          <p className="num mt-1 font-mono text-xl font-semibold text-slate-900">
            {formatPeso(plannedTotal)}
          </p>
          {purchasedTotal > 0 && (
            <p className="mt-0.5 text-xs text-slate-400">
              {formatPeso(purchasedTotal, 0)} already purchased
            </p>
          )}
        </div>
        <div className="surface-card rounded-2xl p-5">
          <p className="text-xs font-medium text-slate-500">
            {surplusOrGap >= 0 ? "Projected surplus" : "Funding gap"}
          </p>
          <p
            className={`num mt-1 font-mono text-xl font-semibold ${
              surplusOrGap >= 0 ? "text-emerald-700" : "text-red-600"
            }`}
          >
            {surplusOrGap >= 0 ? "+" : "-"}
            {formatPeso(Math.abs(surplusOrGap))}
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="surface-card h-fit rounded-2xl p-6 lg:col-span-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-slate-900">
              {editingId !== null ? "Edit component" : "Add component"}
            </h3>
            {editingId !== null && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs font-medium text-slate-500 hover:text-slate-800"
              >
                Cancel
              </button>
            )}
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            Plan hardware parts, quantities, and supplier links.
          </p>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-600">
                Component name
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Raspberry Pi 5, LiPo Battery"
                className="field-input"
                required
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2 space-y-1.5">
                <label className="text-xs font-medium text-slate-600">
                  Unit price
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-slate-400">
                    ₱
                  </span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    placeholder="0.00"
                    className="field-input num pl-8"
                    required
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-600">Qty</label>
                <input
                  type="number"
                  min="1"
                  max="9999"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className="field-input num"
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-600">
                Reference link (optional)
              </label>
              <input
                type="url"
                value={link}
                onChange={(e) => setLink(e.target.value)}
                placeholder="https://shopee.ph/..."
                className="field-input"
              />
            </div>

            {previewSubtotal > 0 && (
              <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs">
                <span className="text-slate-500">Estimated subtotal</span>
                <span className="num font-semibold text-slate-900">
                  {formatPeso(previewSubtotal)}
                </span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-indigo-600 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              {submitting
                ? "Saving..."
                : editingId !== null
                  ? "Save component"
                  : "Add to bill of materials"}
            </button>
          </form>
        </div>

        <div className="surface-card rounded-2xl p-6 lg:col-span-8">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-base font-semibold text-slate-900">
              Bill of materials
            </h3>
            <span className="text-xs font-medium text-slate-500">
              {expenses.filter((e) => !e.purchased).length} planned ·{" "}
              {expenses.filter((e) => e.purchased).length} purchased
            </span>
          </div>

          {expenses.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 py-16 text-center text-slate-500">
              <Package className="mb-3 h-8 w-8 text-slate-300" />
              <p className="text-sm font-medium text-slate-700">
                No components planned yet
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                    <th className="pb-3 pr-4">Component</th>
                    <th className="pb-3 pr-4 text-right">Qty</th>
                    <th className="pb-3 pr-4 text-right">Subtotal</th>
                    <th className="pb-3 pl-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {expenses.map((exp) => {
                    const qty = exp.quantity || 1;
                    const subtotal = exp.price * qty;
                    return (
                      <tr
                        key={exp.id}
                        className={`transition-colors hover:bg-slate-50/70 ${
                          exp.purchased ? "opacity-60" : ""
                        }`}
                      >
                        <td className="py-3.5 pr-4">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`font-medium text-slate-900 ${
                                exp.purchased ? "line-through" : ""
                              }`}
                            >
                              {exp.name}
                            </span>
                            {exp.purchased && (
                              <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                                <CheckCircle2 className="h-3 w-3" />
                                Purchased
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 flex items-center gap-3 text-xs text-slate-400">
                            <span className="num">
                              {formatPeso(exp.price)} each
                            </span>
                            {exp.link &&
                              (exp.link.startsWith("http://") ||
                                exp.link.startsWith("https://")) && (
                                <a
                                  href={exp.link}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 font-medium text-indigo-600 hover:text-indigo-700"
                                >
                                  <ExternalLink className="h-3 w-3" />
                                  Link
                                </a>
                              )}
                          </div>
                        </td>
                        <td className="num whitespace-nowrap py-3.5 pr-4 text-right text-slate-600">
                          ×{qty}
                        </td>
                        <td className="num whitespace-nowrap py-3.5 pr-4 text-right font-semibold text-slate-900">
                          {formatPeso(subtotal)}
                        </td>
                        <td className="whitespace-nowrap py-3.5 pl-4 text-right">
                          <div className="inline-flex items-center gap-1">
                            {!exp.purchased && (
                              <button
                                type="button"
                                onClick={() => openBuyModal(exp)}
                                className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                              >
                                <ShoppingCart className="h-3.5 w-3.5" />
                                <span className="hidden sm:inline">Buy</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => startEdit(exp)}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-800"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(exp)}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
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
      </div>

      {/* Upgraded Purchase Modal (actualPrice + category) */}
      <Modal
        open={Boolean(purchaseTarget)}
        onClose={() => setPurchaseTarget(null)}
        title="Confirm component purchase"
        description={
          purchaseTarget
            ? `${purchaseTarget.name} (×${purchaseTarget.quantity || 1})`
            : ""
        }
      >
        <form onSubmit={handleConfirmPurchase} className="space-y-4">
          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
            <input
              type="checkbox"
              checked={recordAsExpense}
              onChange={(e) => setRecordAsExpense(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-indigo-600"
            />
            <div className="text-sm">
              <p className="font-medium text-slate-900">
                Log as expense in the group ledger
              </p>
              <p className="text-xs text-slate-500">
                Adjust the actual price below to include shipping fees or
                discounts.
              </p>
            </div>
          </label>

          {recordAsExpense && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-600">
                  Actual amount paid
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-slate-400">
                    ₱
                  </span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={actualPrice}
                    onChange={(e) => setActualPrice(e.target.value)}
                    className="field-input num pl-8"
                    required
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-600">
                  Expense category
                </label>
                <select
                  value={buyCategory}
                  onChange={(e) => setBuyCategory(e.target.value)}
                  className="field-input"
                >
                  {EXPENSE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setPurchaseTarget(null)}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={purchasing}
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {purchasing ? "Saving..." : "Confirm purchase"}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Remove component"
        message={
          deleteTarget
            ? `Remove "${deleteTarget.name}" from your bill of materials?`
            : ""
        }
        confirmLabel="Remove"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            onDelete(deleteTarget.id);
            setDeleteTarget(null);
          }
        }}
      />
    </div>
  );
}
