import React, { useEffect, useState } from "react";
import { CalendarClock, Pencil, PiggyBank, Plus, Trash2 } from "lucide-react";
import { format, parseISO } from "date-fns";
import { ConfirmDialog, formatPeso } from "../ui";
import type {
  AllowanceCycle,
  AuthUser,
  SavingsGoal,
  SavingsGoalPayload,
} from "../../types";

export function WalletPocketsTab({
  user,
  goals,
  onSaveProfile,
  onAddGoal,
  onUpdateGoal,
  onDeleteGoal,
}: {
  user: AuthUser;
  goals: SavingsGoal[];
  onSaveProfile: (payload: {
    name: string;
    allowance_amount: number;
    allowance_cycle: AllowanceCycle;
    next_allowance_date: string | null;
  }) => Promise<void>;
  onAddGoal: (payload: SavingsGoalPayload) => Promise<void>;
  onUpdateGoal: (id: number, payload: SavingsGoalPayload) => Promise<void>;
  onDeleteGoal: (id: number) => void;
}) {
  const [allowanceAmount, setAllowanceAmount] = useState(
    String(user.allowance_amount || "")
  );
  const [allowanceCycle, setAllowanceCycle] = useState<AllowanceCycle>(
    user.allowance_cycle
  );
  const [nextDate, setNextDate] = useState(user.next_allowance_date || "");
  const [savingSchedule, setSavingSchedule] = useState(false);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [title, setTitle] = useState("");
  const [targetAmount, setTargetAmount] = useState("");
  const [savedAmount, setSavedAmount] = useState("");
  const [deadline, setDeadline] = useState("");
  const [savingGoal, setSavingGoal] = useState(false);
  const [updatingGoalId, setUpdatingGoalId] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SavingsGoal | null>(null);

  useEffect(() => {
    setAllowanceAmount(String(user.allowance_amount || ""));
    setAllowanceCycle(user.allowance_cycle);
    setNextDate(user.next_allowance_date || "");
  }, [user.allowance_amount, user.allowance_cycle, user.next_allowance_date]);

  const resetGoalForm = () => {
    setEditingId(null);
    setTitle("");
    setTargetAmount("");
    setSavedAmount("");
    setDeadline("");
  };

  const handleSaveSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSchedule(true);
    try {
      await onSaveProfile({
        name: user.name,
        allowance_amount: parseFloat(allowanceAmount) || 0,
        allowance_cycle: allowanceCycle,
        next_allowance_date: nextDate.trim() || null,
      });
    } finally {
      setSavingSchedule(false);
    }
  };

  const handleSaveGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = parseFloat(targetAmount);
    const saved = parseFloat(savedAmount) || 0;
    if (!title.trim() || !Number.isFinite(target) || target <= 0) return;

    setSavingGoal(true);
    try {
      const payload: SavingsGoalPayload = {
        title: title.trim(),
        target_amount: target,
        saved_amount: Math.max(0, saved),
        deadline: deadline.trim() || null,
      };
      if (editingId !== null) {
        await onUpdateGoal(editingId, payload);
      } else {
        await onAddGoal(payload);
      }
      resetGoalForm();
    } finally {
      setSavingGoal(false);
    }
  };

  const startEditGoal = (g: SavingsGoal) => {
    setEditingId(g.id);
    setTitle(g.title);
    setTargetAmount(String(g.target_amount));
    setSavedAmount(String(g.saved_amount));
    setDeadline(g.deadline || "");
  };

  const quickAddToGoal = async (g: SavingsGoal, delta: number) => {
    if (updatingGoalId !== null) return;
    setUpdatingGoalId(g.id);
    try {
      await onUpdateGoal(g.id, {
        title: g.title,
        target_amount: g.target_amount,
        saved_amount: Math.max(0, g.saved_amount + delta),
        deadline: g.deadline,
      });
    } finally {
      setUpdatingGoalId(null);
    }
  };

  const barAccents = ["bg-mint", "bg-periwinkle", "bg-butter", "bg-tangerine"];

  return (
    <div className="space-y-6">
      {/* Allowance Schedule Card */}
      <div className="surface-card rounded-3xl p-5 sm:p-6">
        <div className="mb-4 flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-mint/20 text-emerald-500">
            <CalendarClock className="h-5 w-5" />
          </span>
          <div>
            <h3 className="text-base font-bold text-ink">Allowance schedule</h3>
            <p className="text-xs text-muted">
              Used to compute your daily safe-to-spend limit and one-click
              allowance logging.
            </p>
          </div>
        </div>

        <form
          onSubmit={handleSaveSchedule}
          className="grid gap-4 sm:grid-cols-4 sm:items-end"
        >
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-muted">
              Allowance amount
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-subtle">
                ₱
              </span>
              <input
                type="number"
                min="0"
                step="50"
                value={allowanceAmount}
                onChange={(e) => setAllowanceAmount(e.target.value)}
                placeholder="2000"
                className="field-input num pl-8"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-muted">Cycle</label>
            <select
              value={allowanceCycle}
              onChange={(e) =>
                setAllowanceCycle(e.target.value as AllowanceCycle)
              }
              className="field-input"
            >
              <option value="weekly">Weekly</option>
              <option value="biweekly">Biweekly</option>
              <option value="monthly">Monthly</option>
            </select>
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

          <button
            type="submit"
            disabled={savingSchedule}
            className="rounded-2xl bg-brand-600 px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-brand-700 disabled:opacity-50"
          >
            {savingSchedule ? "Saving..." : "Save schedule"}
          </button>
        </form>
      </div>

      {/* Savings Goals Grid */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="surface-card h-fit rounded-3xl p-5 sm:p-6 lg:col-span-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-ink">
              {editingId !== null ? "Edit savings goal" : "New savings pocket"}
            </h3>
            {editingId !== null && (
              <button
                type="button"
                onClick={resetGoalForm}
                className="text-xs font-semibold text-muted hover:text-ink"
              >
                Cancel
              </button>
            )}
          </div>
          <p className="mt-1 text-xs text-muted">
            Ring-fenced savings are excluded from your daily safe-to-spend.
          </p>

          <form onSubmit={handleSaveGoal} className="mt-5 space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-muted">
                Goal title
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Emergency Fund, New SSD"
                className="field-input"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted">
                  Target
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-subtle">
                    ₱
                  </span>
                  <input
                    type="number"
                    min="1"
                    step="50"
                    value={targetAmount}
                    onChange={(e) => setTargetAmount(e.target.value)}
                    placeholder="5000"
                    className="field-input num pl-7"
                    required
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted">
                  Saved so far
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-subtle">
                    ₱
                  </span>
                  <input
                    type="number"
                    min="0"
                    step="50"
                    value={savedAmount}
                    onChange={(e) => setSavedAmount(e.target.value)}
                    placeholder="0"
                    className="field-input num pl-7"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-muted">
                Target date (optional)
              </label>
              <input
                type="date"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="field-input"
              />
            </div>

            <button
              type="submit"
              disabled={savingGoal}
              className="flex w-full items-center justify-center gap-1.5 rounded-2xl bg-mint py-2.5 text-sm font-bold text-[#0E1F16] transition-all hover:brightness-95 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              {savingGoal
                ? "Saving..."
                : editingId !== null
                  ? "Save changes"
                  : "Create pocket"}
            </button>
          </form>
        </div>

        <div className="space-y-4 lg:col-span-8">
          {goals.length === 0 ? (
            <div className="surface-card flex flex-col items-center justify-center rounded-3xl py-16 text-center text-muted">
              <PiggyBank className="mb-3 h-8 w-8 text-subtle" />
              <p className="text-sm font-bold text-ink">
                No savings pockets yet
              </p>
              <p className="mt-1 text-xs text-muted">
                Create a goal to set aside money safely away from daily
                spending.
              </p>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {goals.map((g, idx) => {
                const pct = Math.min(
                  100,
                  Math.round(
                    (g.saved_amount / Math.max(1, g.target_amount)) * 100
                  )
                );
                return (
                  <div
                    key={g.id}
                    className="surface-card flex flex-col justify-between rounded-3xl p-5"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h4 className="font-bold text-ink">{g.title}</h4>
                          {g.deadline && (
                            <p className="mt-0.5 text-xs text-muted">
                              By {format(parseISO(g.deadline), "MMM d, yyyy")}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => startEditGoal(g)}
                            className="rounded-lg p-1.5 text-muted hover:bg-elevated hover:text-ink"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(g)}
                            className="rounded-lg p-1.5 text-muted hover:bg-rose-500/15 hover:text-rose-500"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="mt-4 flex items-baseline justify-between">
                        <span className="num text-2xl font-extrabold tracking-tight text-ink">
                          {formatPeso(g.saved_amount, 0)}
                        </span>
                        <span className="num text-xs font-semibold text-muted">
                          of {formatPeso(g.target_amount, 0)} ({pct}%)
                        </span>
                      </div>

                      <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-elevated">
                        <div
                          style={{ width: `${pct}%` }}
                          className={`h-full rounded-full transition-all duration-500 ${
                            barAccents[idx % barAccents.length]
                          }`}
                        />
                      </div>
                    </div>

                    <div className="mt-4 flex items-center gap-2 border-t border-line pt-3.5">
                      <button
                        type="button"
                        disabled={updatingGoalId === g.id}
                        onClick={() => quickAddToGoal(g, 100)}
                        className="flex-1 rounded-xl border border-line bg-elevated py-2 text-xs font-bold text-ink transition-colors hover:opacity-85 disabled:opacity-50"
                      >
                        +₱100
                      </button>
                      <button
                        type="button"
                        disabled={updatingGoalId === g.id}
                        onClick={() => quickAddToGoal(g, 500)}
                        className="flex-1 rounded-xl border border-line bg-elevated py-2 text-xs font-bold text-ink transition-colors hover:opacity-85 disabled:opacity-50"
                      >
                        +₱500
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete savings pocket"
        message={
          deleteTarget
            ? `Remove "${deleteTarget.title}"? Its saved balance will return to your available daily safe-to-spend.`
            : ""
        }
        confirmLabel="Delete pocket"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            onDeleteGoal(deleteTarget.id);
            setDeleteTarget(null);
          }
        }}
      />
    </div>
  );
}
