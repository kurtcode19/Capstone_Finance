import React, { useState } from "react";
import { Modal } from "../ui";
import type { SplitMode } from "../../types";

export function CreateJoinGroupModal({
  open,
  onClose,
  onCreate,
  onJoin,
}: {
  open: boolean;
  onClose: () => void;
  onCreate: (payload: {
    name: string;
    funding_goal: number;
    split_mode: SplitMode;
    periodic_due_amount: number;
  }) => Promise<void>;
  onJoin: (inviteCode: string) => Promise<void>;
}) {
  const [tab, setTab] = useState<"create" | "join">("create");
  const [name, setName] = useState("");
  const [fundingGoal, setFundingGoal] = useState("15000");
  const [splitMode, setSplitMode] = useState<SplitMode>("equal_goal");
  const [periodicDue, setPeriodicDue] = useState("500");
  const [inviteCode, setInviteCode] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSubmitting(true);
    try {
      await onCreate({
        name: name.trim(),
        funding_goal: parseFloat(fundingGoal) || 0,
        split_mode: splitMode,
        periodic_due_amount:
          splitMode === "fixed_periodic" ? parseFloat(periodicDue) || 0 : 0,
      });
      setName("");
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteCode.trim()) return;
    setSubmitting(true);
    try {
      await onJoin(inviteCode.trim().toUpperCase());
      setInviteCode("");
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Shared student fund"
      description="Start a shared fund for dorm bills, org dues, trips, or group projects—or join with an invite code."
    >
      <div className="mb-5 grid grid-cols-2 gap-1.5 rounded-2xl bg-elevated p-1">
        <button
          type="button"
          onClick={() => setTab("create")}
          className={`rounded-xl py-2 text-sm font-bold transition-all ${
            tab === "create"
              ? "bg-brand-600 text-white shadow-sm"
              : "text-muted hover:text-ink"
          }`}
        >
          Create group
        </button>
        <button
          type="button"
          onClick={() => setTab("join")}
          className={`rounded-xl py-2 text-sm font-bold transition-all ${
            tab === "join"
              ? "bg-brand-600 text-white shadow-sm"
              : "text-muted hover:text-ink"
          }`}
        >
          Join with code
        </button>
      </div>

      {tab === "create" ? (
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="create-group-name"
              className="text-xs font-semibold text-muted"
            >
              Shared fund name
            </label>
            <input
              id="create-group-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Dorm Room 304, Org Week Fund, Tagaytay Trip"
              className="field-input"
              autoFocus
              required
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="create-group-goal"
                className="text-xs font-semibold text-muted"
              >
                Funding goal
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-slate-400">
                  ₱
                </span>
                <input
                  id="create-group-goal"
                  type="number"
                  min="0"
                  step="100"
                  value={fundingGoal}
                  onChange={(e) => setFundingGoal(e.target.value)}
                  className="field-input num pl-8"
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="create-group-split"
                className="text-xs font-semibold text-muted"
              >
                Contribution split
              </label>
              <select
                id="create-group-split"
                value={splitMode}
                onChange={(e) => setSplitMode(e.target.value as SplitMode)}
                className="field-input"
              >
                <option value="equal_goal">Equal share of goal</option>
                <option value="fixed_periodic">Fixed per-member due</option>
              </select>
            </div>
          </div>

          {splitMode === "fixed_periodic" && (
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-muted">
                Target due per member
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-slate-400">
                  ₱
                </span>
                <input
                  type="number"
                  min="0"
                  step="50"
                  value={periodicDue}
                  onChange={(e) => setPeriodicDue(e.target.value)}
                  className="field-input num pl-8"
                  required
                />
              </div>
            </div>
          )}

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
              disabled={submitting}
              className="rounded-xl bg-brand-600 px-5 py-2 text-sm font-bold text-white hover:bg-brand-700 disabled:opacity-50"
            >
              {submitting ? "Creating..." : "Create group"}
            </button>
          </div>
        </form>
      ) : (
        <form onSubmit={handleJoin} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="join-group-code"
              className="text-xs font-semibold text-muted"
            >
              6-character invite code
            </label>
            <input
              id="join-group-code"
              type="text"
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
              placeholder="e.g. A7K2MP"
              maxLength={12}
              className="field-input font-mono uppercase tracking-widest"
              autoFocus
              required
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
              disabled={submitting}
              className="rounded-xl bg-brand-600 px-5 py-2 text-sm font-bold text-white hover:bg-brand-700 disabled:opacity-50"
            >
              {submitting ? "Joining..." : "Join group"}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}
