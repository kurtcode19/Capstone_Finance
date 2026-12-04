import React, { useEffect, useState } from "react";
import { Modal } from "../ui";
import type { AllowanceCycle, AuthUser } from "../../types";

export function ProfileSettingsModal({
  open,
  onClose,
  user,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  user: AuthUser;
  onSave: (payload: {
    name: string;
    allowance_amount: number;
    allowance_cycle: AllowanceCycle;
    next_allowance_date: string | null;
  }) => Promise<void>;
}) {
  const [name, setName] = useState(user.name);
  const [amount, setAmount] = useState(String(user.allowance_amount || ""));
  const [cycle, setCycle] = useState<AllowanceCycle>(user.allowance_cycle);
  const [nextDate, setNextDate] = useState(user.next_allowance_date || "");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName(user.name);
    setAmount(user.allowance_amount ? String(user.allowance_amount) : "");
    setCycle(user.allowance_cycle);
    setNextDate(user.next_allowance_date || "");
  }, [open, user]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave({
        name: name.trim() || user.name,
        allowance_amount: parseFloat(amount) || 0,
        allowance_cycle: cycle,
        next_allowance_date: nextDate.trim() || null,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Profile & allowance schedule"
      description="Configure your recurring allowance so your daily safe-to-spend stays accurate."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-muted">
            Display name
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="field-input"
            required
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-muted">
              Recurring allowance
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-slate-400">
                ₱
              </span>
              <input
                type="number"
                min="0"
                step="50"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="e.g. 2000"
                className="field-input num pl-8"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-muted">Cycle</label>
            <select
              value={cycle}
              onChange={(e) => setCycle(e.target.value as AllowanceCycle)}
              className="field-input"
            >
              <option value="weekly">Weekly</option>
              <option value="biweekly">Biweekly</option>
              <option value="monthly">Monthly</option>
            </select>
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-muted">
            Next allowance date
          </label>
          <input
            type="date"
            value={nextDate}
            onChange={(e) => setNextDate(e.target.value)}
            className="field-input"
          />
        </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-line bg-elevated px-4 py-2 text-sm font-semibold text-ink hover:opacity-85"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-brand-600 px-5 py-2 text-sm font-bold text-white hover:bg-brand-700 disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save settings"}
            </button>
          </div>
      </form>
    </Modal>
  );
}
