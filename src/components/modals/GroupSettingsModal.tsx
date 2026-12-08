import React, { useEffect, useState } from "react";
import { LogOut, RefreshCw, ShieldAlert, Trash2, UserCheck } from "lucide-react";
import { ConfirmDialog, Modal } from "../ui";
import type { GroupMember, GroupSummary, SplitMode } from "../../types";

export function GroupSettingsModal({
  open,
  onClose,
  group,
  currentUserId,
  members,
  onUpdateGroup,
  onRegenerateCode,
  onTransferTreasurer,
  onLeaveGroup,
  onDeleteGroup,
}: {
  open: boolean;
  onClose: () => void;
  group: GroupSummary;
  currentUserId: number;
  members: GroupMember[];
  onUpdateGroup: (payload: {
    name: string;
    funding_goal: number;
    split_mode: SplitMode;
    periodic_due_amount: number;
  }) => Promise<void>;
  onRegenerateCode: () => Promise<void>;
  onTransferTreasurer: (memberId: number) => Promise<void>;
  onLeaveGroup: () => Promise<void>;
  onDeleteGroup: () => Promise<void>;
}) {
  const isTreasurer = group.role === "treasurer";

  const [name, setName] = useState(group.name);
  const [fundingGoal, setFundingGoal] = useState(String(group.funding_goal));
  const [splitMode, setSplitMode] = useState<SplitMode>(group.split_mode);
  const [periodicDue, setPeriodicDue] = useState(
    String(group.periodic_due_amount || 0)
  );
  const [saving, setSaving] = useState(false);
  const [rotating, setRotating] = useState(false);
  const [transferTargetId, setTransferTargetId] = useState("");
  const [transferring, setTransferring] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [confirmLeaveOpen, setConfirmLeaveOpen] = useState(false);

  const eligibleSuccessors = members.filter(
    (m) => m.user_id !== null && m.user_id !== currentUserId
  );

  useEffect(() => {
    if (!open) return;
    setName(group.name);
    setFundingGoal(String(group.funding_goal));
    setSplitMode(group.split_mode);
    setPeriodicDue(String(group.periodic_due_amount || 0));
    setTransferTargetId(
      eligibleSuccessors[0] ? String(eligibleSuccessors[0].id) : ""
    );
  }, [open, group]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      await onUpdateGroup({
        name: name.trim(),
        funding_goal: Math.max(0, parseFloat(fundingGoal) || 0),
        split_mode: splitMode,
        periodic_due_amount:
          splitMode === "fixed_periodic"
            ? Math.max(0, parseFloat(periodicDue) || 0)
            : 0,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleRotateCode = async () => {
    setRotating(true);
    try {
      await onRegenerateCode();
    } finally {
      setRotating(false);
    }
  };

  const handleTransfer = async () => {
    const id = parseInt(transferTargetId, 10);
    if (!id) return;
    setTransferring(true);
    try {
      await onTransferTreasurer(id);
      onClose();
    } finally {
      setTransferring(false);
    }
  };

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title="Group settings"
        description={
          isTreasurer
            ? "Manage shared treasury details, invite code, and ownership."
            : "Manage your membership in this group."
        }
      >
        <div className="space-y-6">
          {isTreasurer ? (
            <>
              <form onSubmit={handleSave} className="space-y-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="group-settings-name"
                    className="text-xs font-semibold text-muted"
                  >
                    Group name
                  </label>
                  <input
                    id="group-settings-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    maxLength={100}
                    className="field-input"
                    required
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="group-settings-goal"
                      className="text-xs font-semibold text-muted"
                    >
                      Funding goal
                    </label>
                    <div className="relative">
                      <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-subtle">
                        ₱
                      </span>
                      <input
                        id="group-settings-goal"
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
                      htmlFor="group-settings-split"
                      className="text-xs font-semibold text-muted"
                    >
                      Contribution split
                    </label>
                    <select
                      id="group-settings-split"
                      value={splitMode}
                      onChange={(e) =>
                        setSplitMode(e.target.value as SplitMode)
                      }
                      className="field-input"
                    >
                      <option value="equal_goal">Equal share of goal</option>
                      <option value="fixed_periodic">
                        Fixed per-member due
                      </option>
                    </select>
                  </div>
                </div>

                {splitMode === "fixed_periodic" && (
                  <div className="space-y-1.5">
                    <label
                      htmlFor="group-settings-due"
                      className="text-xs font-semibold text-muted"
                    >
                      Target due per member
                    </label>
                    <div className="relative">
                      <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-subtle">
                        ₱
                      </span>
                      <input
                        id="group-settings-due"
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

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={saving}
                    className="rounded-xl bg-brand-600 px-5 py-2 text-sm font-bold text-white hover:bg-brand-700 disabled:opacity-50"
                  >
                    {saving ? "Saving..." : "Save changes"}
                  </button>
                </div>
              </form>

              {/* Invite Code Rotation */}
              <div className="rounded-2xl border border-line bg-elevated/50 p-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold text-ink">
                      Invite code:{" "}
                      <span className="font-mono tracking-widest text-periwinkle">
                        {group.invite_code}
                      </span>
                    </p>
                    <p className="mt-0.5 text-xs text-muted">
                      Rotating the code immediately invalidates the old one.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={rotating}
                    onClick={handleRotateCode}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-2 text-xs font-bold text-ink hover:bg-elevated disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${rotating ? "animate-spin" : ""}`}
                    />
                    Rotate
                  </button>
                </div>
              </div>

              {/* Transfer Treasurer Role */}
              {eligibleSuccessors.length > 0 && (
                <div className="space-y-2.5 rounded-2xl border border-line bg-elevated/50 p-4">
                  <div className="flex items-center gap-2 text-xs font-bold text-ink">
                    <UserCheck className="h-4 w-4 text-periwinkle" />
                    <span>Transfer treasurer role</span>
                  </div>
                  <p className="text-xs text-muted">
                    Hand off treasurer controls to another joined teammate. You
                    will become a regular member.
                  </p>
                  <div className="flex items-center gap-2">
                    <select
                      aria-label="Select new treasurer"
                      value={transferTargetId}
                      onChange={(e) => setTransferTargetId(e.target.value)}
                      className="field-input flex-1"
                    >
                      {eligibleSuccessors.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.display_name} ({m.email})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={transferring || !transferTargetId}
                      onClick={handleTransfer}
                      className="shrink-0 rounded-xl bg-periwinkle px-3.5 py-2.5 text-xs font-bold text-[var(--accent-link-ink)] hover:brightness-105 disabled:opacity-50"
                    >
                      {transferring ? "Transferring..." : "Transfer"}
                    </button>
                  </div>
                </div>
              )}

              {/* Danger Zone */}
              <div className="rounded-2xl border border-rose-500/30 bg-rose-500/5 p-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="flex items-center gap-1.5 text-xs font-bold text-rose-500">
                      <ShieldAlert className="h-4 w-4" />
                      Delete group workspace
                    </p>
                    <p className="mt-0.5 text-xs text-muted">
                      Permanently removes this group, ledger, and BOM items.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteOpen(true)}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-rose-700"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="space-y-4">
              <div className="rounded-2xl border border-line bg-elevated/50 p-4 text-xs text-muted">
                You are a <span className="font-bold text-ink">member</span> of{" "}
                <span className="font-bold text-ink">{group.name}</span>. Only
                the treasurer can edit shared settings or delete the group.
              </div>
              <button
                type="button"
                onClick={() => setConfirmLeaveOpen(true)}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-rose-600 py-2.5 text-sm font-bold text-white hover:bg-rose-700"
              >
                <LogOut className="h-4 w-4" />
                Leave this group
              </button>
            </div>
          )}
        </div>
      </Modal>

      <ConfirmDialog
        open={confirmDeleteOpen}
        title="Delete group permanently"
        message={`Delete "${group.name}" and all of its transactions and BOM items? Personal wallet records will remain intact, but group history cannot be recovered.`}
        confirmLabel="Delete group"
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={async () => {
          setConfirmDeleteOpen(false);
          await onDeleteGroup();
          onClose();
        }}
      />

      <ConfirmDialog
        open={confirmLeaveOpen}
        title="Leave group"
        message={`Leave "${group.name}"? Your past verified contributions will stay in the group's archive as unassigned.`}
        confirmLabel="Leave group"
        onCancel={() => setConfirmLeaveOpen(false)}
        onConfirm={async () => {
          setConfirmLeaveOpen(false);
          await onLeaveGroup();
          onClose();
        }}
      />
    </>
  );
}
