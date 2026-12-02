import React, { useEffect, useState } from "react";
import { format } from "date-fns";
import { Modal } from "./ui";
import {
  CONTRIBUTION_CATEGORIES,
  EXPENSE_CATEGORIES,
  type Member,
  type Transaction,
  type TransactionPayload,
} from "../types";

export function TransactionModal({
  open,
  onClose,
  members,
  editing,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  members: Member[];
  editing: Transaction | null;
  onSave: (payload: TransactionPayload, editId?: number) => Promise<void>;
}) {
  const [type, setType] = useState<"contribution" | "expense">("contribution");
  const [amount, setAmount] = useState("");
  const [memberId, setMemberId] = useState("");
  const [category, setCategory] = useState(CONTRIBUTION_CATEGORIES[0]);
  const [description, setDescription] = useState("");
  const [date, setDate] = useState(format(new Date(), "yyyy-MM-dd"));
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setType(editing.type);
      setAmount(String(editing.amount));
      setMemberId(editing.member_id ? String(editing.member_id) : "");
      setCategory(editing.category);
      setDescription(editing.description || "");
      setDate(editing.date);
    } else {
      setType("contribution");
      setAmount("");
      setMemberId("");
      setCategory(CONTRIBUTION_CATEGORIES[0]);
      setDescription("");
      setDate(format(new Date(), "yyyy-MM-dd"));
    }
  }, [open, editing]);

  const categories =
    type === "contribution" ? CONTRIBUTION_CATEGORIES : EXPENSE_CATEGORIES;

  const handleTypeChange = (next: "contribution" | "expense") => {
    setType(next);
    const nextList =
      next === "contribution" ? CONTRIBUTION_CATEGORIES : EXPENSE_CATEGORIES;
    if (!nextList.includes(category)) {
      setCategory(nextList[0]);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAmount = parseFloat(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) return;
    if (type === "contribution" && !memberId) return;

    setSubmitting(true);
    try {
      await onSave(
        {
          type,
          amount: parsedAmount,
          member_id: type === "contribution" ? parseInt(memberId, 10) : null,
          category: category.trim() || categories[0],
          date,
          description: description.trim(),
        },
        editing?.id
      );
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? "Edit transaction" : "Record transaction"}
      description={
        editing
          ? "Update the details of this ledger entry."
          : "Log a member contribution or project expense."
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => handleTypeChange("contribution")}
            className={`rounded-lg py-2 text-sm font-medium transition-all ${
              type === "contribution"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            Contribution
          </button>
          <button
            type="button"
            onClick={() => handleTypeChange("expense")}
            className={`rounded-lg py-2 text-sm font-medium transition-all ${
              type === "expense"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            Expense
          </button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-600">Amount</label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-medium text-slate-400">
                ₱
              </span>
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="field-input num pl-8"
                autoFocus
                required
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-600">Date</label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="field-input"
              required
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {type === "contribution" && (
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-600">
                Member
              </label>
              <select
                value={memberId}
                onChange={(e) => setMemberId(e.target.value)}
                className="field-input"
                required
              >
                <option value="">
                  {members.length === 0 ? "Add a member first" : "Select member"}
                </option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div
            className={`space-y-1.5 ${
              type === "expense" ? "sm:col-span-2" : ""
            }`}
          >
            <label className="text-xs font-medium text-slate-600">
              Category
            </label>
            <select
              value={
                categories.includes(category) ? category : categories[0]
              }
              onChange={(e) => setCategory(e.target.value)}
              className="field-input"
            >
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-slate-600">
            Description
          </label>
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={
              type === "contribution"
                ? "e.g. Week 5 contribution"
                : "e.g. ESP32-S3 dev board & ultrasonic sensors"
            }
            className="field-input"
          />
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={
              submitting || (type === "contribution" && members.length === 0)
            }
            className="rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-50"
          >
            {submitting
              ? "Saving..."
              : editing
                ? "Save changes"
                : "Record transaction"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
