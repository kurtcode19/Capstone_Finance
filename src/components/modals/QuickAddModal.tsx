import React, { useEffect, useState } from "react";
import { format } from "date-fns";
import { ArrowRightLeft, Users, Wallet } from "lucide-react";
import { Modal } from "../ui";
import {
  CONTRIBUTION_CATEGORIES,
  EXPENSE_CATEGORIES,
  PERSONAL_EXPENSE_CATEGORIES,
  WALLET_OPTIONS,
  type ContributeToGroupPayload,
  type GroupMember,
  type GroupSummary,
  type GroupTransaction,
  type GroupTransactionPayload,
  type PersonalTransaction,
  type PersonalTransactionPayload,
  type WalletTransferPayload,
  type WalletType,
} from "../../types";

export type QuickAddPreset = {
  mode?: "expense" | "allowance" | "move" | "pay_group";
  groupId?: number;
  amount?: number;
};

export function QuickAddModal({
  open,
  onClose,
  scope,
  currentUserId,
  activeGroup,
  groups,
  groupMembers,
  editingPersonal,
  editingGroup,
  preset,
  onSavePersonal,
  onTransferWallet,
  onContributeToGroup,
  onSaveGroup,
}: {
  open: boolean;
  onClose: () => void;
  scope: "personal" | "group";
  currentUserId: number;
  activeGroup: GroupSummary | null;
  groups: GroupSummary[];
  groupMembers: GroupMember[];
  editingPersonal: PersonalTransaction | null;
  editingGroup: GroupTransaction | null;
  preset: QuickAddPreset | null;
  onSavePersonal: (
    payload: PersonalTransactionPayload,
    editId?: number
  ) => Promise<void>;
  onTransferWallet: (payload: WalletTransferPayload) => Promise<void>;
  onContributeToGroup: (payload: ContributeToGroupPayload) => Promise<void>;
  onSaveGroup: (
    payload: GroupTransactionPayload,
    editId?: number
  ) => Promise<void>;
}) {
  // Personal state
  const [personalMode, setPersonalMode] = useState<
    "expense" | "allowance" | "move" | "pay_group"
  >("expense");
  const [wallet, setWallet] = useState<WalletType>("cash");
  const [toWallet, setToWallet] = useState<WalletType>("gcash");
  const [targetGroupId, setTargetGroupId] = useState<string>("");
  const [proofRef, setProofRef] = useState("");

  // Group state
  const [groupType, setGroupType] = useState<"contribution" | "expense">(
    "contribution"
  );
  const [memberId, setMemberId] = useState("");

  // Shared fields
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("");
  const [date, setDate] = useState(format(new Date(), "yyyy-MM-dd"));
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const isEditing = Boolean(editingPersonal || editingGroup);
  const isGroupTreasurer = activeGroup?.role === "treasurer";
  const selfGroupMember = groupMembers.find((m) => m.user_id === currentUserId);

  useEffect(() => {
    if (!open) return;

    if (editingPersonal) {
      setPersonalMode(
        editingPersonal.type === "allowance" ? "allowance" : "expense"
      );
      setAmount(String(editingPersonal.amount));
      setWallet(editingPersonal.wallet);
      setCategory(editingPersonal.category);
      setDate(editingPersonal.date);
      setNote(editingPersonal.note || "");
      return;
    }

    if (editingGroup) {
      setGroupType(editingGroup.type);
      setAmount(String(editingGroup.amount));
      setMemberId(editingGroup.member_id ? String(editingGroup.member_id) : "");
      setCategory(editingGroup.category);
      setDate(editingGroup.date);
      setNote(editingGroup.description || "");
      setProofRef(editingGroup.proof_ref || "");
      return;
    }

    // Fresh entry
    setDate(format(new Date(), "yyyy-MM-dd"));
    setNote("");
    setProofRef("");

    if (scope === "personal") {
      const nextMode = preset?.mode || "expense";
      setPersonalMode(nextMode);
      setAmount(preset?.amount ? String(preset.amount) : "");
      setWallet(nextMode === "pay_group" ? "gcash" : "cash");
      setToWallet("gcash");
      setCategory(
        nextMode === "allowance" ? "Allowance" : PERSONAL_EXPENSE_CATEGORIES[0]
      );
      setTargetGroupId(
        preset?.groupId
          ? String(preset.groupId)
          : groups[0]
            ? String(groups[0].id)
            : ""
      );
    } else {
      setGroupType("contribution");
      setAmount("");
      setMemberId(
        !isGroupTreasurer && selfGroupMember ? String(selfGroupMember.id) : ""
      );
      setCategory(CONTRIBUTION_CATEGORIES[0]);
    }
  }, [
    open,
    scope,
    editingPersonal,
    editingGroup,
    preset,
    groups,
    isGroupTreasurer,
    selfGroupMember,
  ]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAmount = parseFloat(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) return;

    setSubmitting(true);
    try {
      if (scope === "personal") {
        if (personalMode === "move" && !editingPersonal) {
          if (wallet === toWallet) return;
          await onTransferWallet({
            from_wallet: wallet,
            to_wallet: toWallet,
            amount: parsedAmount,
            date,
            note: note.trim(),
          });
        } else if (personalMode === "pay_group" && !editingPersonal) {
          const gid = parseInt(targetGroupId, 10);
          if (!gid) return;
          await onContributeToGroup({
            groupId: gid,
            amount: parsedAmount,
            wallet,
            date,
            proofRef: proofRef.trim() || undefined,
            note: note.trim() || undefined,
          });
        } else {
          await onSavePersonal(
            {
              type:
                editingPersonal?.type === "group_transfer"
                  ? "group_transfer"
                  : personalMode === "allowance"
                    ? "allowance"
                    : "expense",
              amount: parsedAmount,
              wallet,
              category:
                personalMode === "allowance"
                  ? "Allowance"
                  : category || PERSONAL_EXPENSE_CATEGORIES[0],
              date,
              note: note.trim(),
            },
            editingPersonal?.id
          );
        }
      } else {
        if (groupType === "contribution" && !memberId) return;
        await onSaveGroup(
          {
            type: groupType,
            amount: parsedAmount,
            member_id:
              groupType === "contribution" ? parseInt(memberId, 10) : null,
            category:
              category ||
              (groupType === "contribution"
                ? CONTRIBUTION_CATEGORIES[0]
                : EXPENSE_CATEGORIES[0]),
            date,
            description: note.trim(),
            proof_ref: proofRef.trim() || undefined,
          },
          editingGroup?.id
        );
      }
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const title = isEditing
    ? "Edit transaction"
    : scope === "personal"
      ? personalMode === "pay_group"
        ? "Pay group contribution"
        : personalMode === "move"
          ? "Move funds between wallets"
          : "Record personal transaction"
      : "Record group transaction";

  return (
    <Modal open={open} onClose={onClose} title={title}>
      {/* Prominent Context Badge */}
      <div
        className={`mb-5 flex items-center gap-2 rounded-2xl px-3.5 py-2.5 text-xs font-bold ${
          scope === "personal"
            ? "bg-mint/15 text-emerald-500 ring-1 ring-mint/30"
            : "bg-periwinkle/15 text-periwinkle ring-1 ring-periwinkle/30"
        }`}
      >
        {scope === "personal" ? (
          <>
            <Wallet className="h-3.5 w-3.5" />
            <span>Logging to: My Wallet (Personal)</span>
          </>
        ) : (
          <>
            <Users className="h-3.5 w-3.5" />
            <span>
              Logging to: {activeGroup?.name || "Group"} (Shared)
            </span>
          </>
        )}
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Mode Switcher */}
        {scope === "personal" && !editingPersonal && (
          <div className="grid grid-cols-4 gap-1 rounded-2xl bg-elevated p-1">
            <button
              type="button"
              onClick={() => {
                setPersonalMode("expense");
                setCategory(PERSONAL_EXPENSE_CATEGORIES[0]);
              }}
              className={`rounded-xl py-2 text-xs font-bold transition-all ${
                personalMode === "expense"
                  ? "bg-brand-600 text-white shadow-sm"
                  : "text-muted hover:text-ink"
              }`}
            >
              Expense
            </button>
            <button
              type="button"
              onClick={() => {
                setPersonalMode("allowance");
                setCategory("Allowance");
              }}
              className={`rounded-xl py-2 text-xs font-bold transition-all ${
                personalMode === "allowance"
                  ? "bg-mint text-[#0E1F16] shadow-sm"
                  : "text-muted hover:text-ink"
              }`}
            >
              Allowance
            </button>
            <button
              type="button"
              onClick={() => {
                setPersonalMode("move");
                setWallet("cash");
                setToWallet("gcash");
              }}
              className={`rounded-xl py-2 text-xs font-bold transition-all ${
                personalMode === "move"
                  ? "bg-butter text-[#141625] shadow-sm"
                  : "text-muted hover:text-ink"
              }`}
            >
              Move
            </button>
            <button
              type="button"
              onClick={() => {
                setPersonalMode("pay_group");
                setWallet("gcash");
              }}
              disabled={groups.length === 0}
              className={`inline-flex items-center justify-center gap-1 rounded-xl py-2 text-xs font-bold transition-all disabled:opacity-40 ${
                personalMode === "pay_group"
                  ? "bg-periwinkle text-white shadow-sm"
                  : "text-muted hover:text-ink"
              }`}
            >
              <ArrowRightLeft className="h-3 w-3" />
              Group
            </button>
          </div>
        )}

        {scope === "group" && isGroupTreasurer && (
          <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-elevated p-1">
            <button
              type="button"
              onClick={() => {
                setGroupType("contribution");
                setCategory(CONTRIBUTION_CATEGORIES[0]);
              }}
              className={`rounded-xl py-2 text-sm font-bold transition-all ${
                groupType === "contribution"
                  ? "bg-mint text-[#0E1F16] shadow-sm"
                  : "text-muted hover:text-ink"
              }`}
            >
              Contribution
            </button>
            <button
              type="button"
              onClick={() => {
                setGroupType("expense");
                setCategory(EXPENSE_CATEGORIES[0]);
              }}
              className={`rounded-xl py-2 text-sm font-bold transition-all ${
                groupType === "expense"
                  ? "bg-brand-600 text-white shadow-sm"
                  : "text-muted hover:text-ink"
              }`}
            >
              Expense
            </button>
          </div>
        )}

        {/* Amount + Date */}
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-muted">Amount</label>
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
            <label className="text-xs font-semibold text-muted">Date</label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="field-input"
              required
            />
          </div>
        </div>

        {/* Personal-Specific Fields */}
        {scope === "personal" && (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label
                  htmlFor="qa-wallet"
                  className="text-xs font-semibold text-muted"
                >
                  {personalMode === "move" ? "From wallet" : "Payment wallet"}
                </label>
                <select
                  id="qa-wallet"
                  value={wallet}
                  onChange={(e) => {
                    const next = e.target.value as WalletType;
                    setWallet(next);
                    if (personalMode === "move" && next === toWallet) {
                      const alt = WALLET_OPTIONS.find((w) => w.value !== next);
                      if (alt) setToWallet(alt.value);
                    }
                  }}
                  className="field-input"
                >
                  {WALLET_OPTIONS.map((w) => (
                    <option key={w.value} value={w.value}>
                      {w.label}
                    </option>
                  ))}
                </select>
              </div>

              {personalMode === "move" ? (
                <div className="space-y-1.5">
                  <label
                    htmlFor="qa-to-wallet"
                    className="text-xs font-semibold text-muted"
                  >
                    To wallet
                  </label>
                  <select
                    id="qa-to-wallet"
                    value={toWallet}
                    onChange={(e) => setToWallet(e.target.value as WalletType)}
                    className="field-input"
                  >
                    {WALLET_OPTIONS.filter((w) => w.value !== wallet).map(
                      (w) => (
                        <option key={w.value} value={w.value}>
                          {w.label}
                        </option>
                      )
                    )}
                  </select>
                </div>
              ) : personalMode === "pay_group" ? (
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-muted">
                    Destination group
                  </label>
                  <select
                    value={targetGroupId}
                    onChange={(e) => setTargetGroupId(e.target.value)}
                    className="field-input"
                    required
                  >
                    <option value="">Select group</option>
                    {groups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-muted">
                    Category
                  </label>
                  {personalMode === "allowance" ? (
                    <input
                      type="text"
                      value="Allowance"
                      readOnly
                      className="field-input opacity-70"
                    />
                  ) : (
                    <select
                      value={
                        PERSONAL_EXPENSE_CATEGORIES.includes(category)
                          ? category
                          : PERSONAL_EXPENSE_CATEGORIES[0]
                      }
                      onChange={(e) => setCategory(e.target.value)}
                      className="field-input"
                    >
                      {PERSONAL_EXPENSE_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}
            </div>

            {personalMode === "pay_group" && (
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted">
                  GCash / Receipt reference (optional)
                </label>
                <input
                  type="text"
                  value={proofRef}
                  onChange={(e) => setProofRef(e.target.value)}
                  placeholder="e.g. GCash Ref #10294857"
                  className="field-input"
                />
              </div>
            )}
          </>
        )}

        {/* Group-Specific Fields */}
        {scope === "group" && (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              {groupType === "contribution" && (
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-muted">
                    Member
                  </label>
                  <select
                    value={memberId}
                    onChange={(e) => setMemberId(e.target.value)}
                    disabled={!isGroupTreasurer && Boolean(selfGroupMember)}
                    className="field-input disabled:opacity-75"
                    required
                  >
                    <option value="">Select member</option>
                    {groupMembers.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.display_name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div
                className={`space-y-1.5 ${
                  groupType === "expense" ? "sm:col-span-2" : ""
                }`}
              >
                <label className="text-xs font-semibold text-muted">
                  Category
                </label>
                <select
                  value={
                    (groupType === "contribution"
                      ? CONTRIBUTION_CATEGORIES
                      : EXPENSE_CATEGORIES
                    ).includes(category)
                      ? category
                      : groupType === "contribution"
                        ? CONTRIBUTION_CATEGORIES[0]
                        : EXPENSE_CATEGORIES[0]
                  }
                  onChange={(e) => setCategory(e.target.value)}
                  className="field-input"
                >
                  {(groupType === "contribution"
                    ? CONTRIBUTION_CATEGORIES
                    : EXPENSE_CATEGORIES
                  ).map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {groupType === "contribution" && (
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted">
                  Proof / Reference number (optional)
                </label>
                <input
                  type="text"
                  value={proofRef}
                  onChange={(e) => setProofRef(e.target.value)}
                  placeholder="e.g. GCash Ref #..."
                  className="field-input"
                />
              </div>
            )}
          </>
        )}

        {/* Note / Description */}
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-muted">
            {scope === "personal" ? "Note" : "Description"}
          </label>
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={
              scope === "personal"
                ? personalMode === "pay_group"
                  ? "e.g. Week 4 share"
                  : "e.g. Lunch at cafeteria"
                : "e.g. ESP32-S3 board & jumper wires"
            }
            className="field-input"
          />
        </div>

        <div className="flex justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-line bg-elevated px-4 py-2.5 text-sm font-semibold text-ink hover:opacity-85"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-brand-700 disabled:opacity-50"
          >
            {submitting
              ? "Saving..."
              : isEditing
                ? "Save changes"
                : scope === "personal" && personalMode === "pay_group"
                  ? "Transfer to group"
                  : scope === "personal" && personalMode === "move"
                    ? "Move funds"
                    : "Record transaction"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
