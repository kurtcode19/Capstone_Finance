import React, { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { Modal, formatPeso } from "../ui";
import { WalletEmblem } from "../icons/BrandBadges";
import type { UserWallet } from "../../types";

export function ReconcileWalletModal({
  open,
  wallet,
  onClose,
  onReconcile,
}: {
  open: boolean;
  wallet: UserWallet | null;
  onClose: () => void;
  onReconcile: (
    walletId: number,
    targetBalance: number,
    note?: string
  ) => Promise<void>;
}) {
  const [targetBalance, setTargetBalance] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !wallet) return;
    setTargetBalance(String(wallet.balance));
    setNote("");
  }, [open, wallet]);

  if (!wallet) return null;

  const parsedTarget = parseFloat(targetBalance);
  const delta = Number.isFinite(parsedTarget)
    ? Math.round((parsedTarget - wallet.balance) * 100) / 100
    : 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!Number.isFinite(parsedTarget)) return;
    setSaving(true);
    try {
      await onReconcile(wallet.id, parsedTarget, note.trim() || undefined);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Sync wallet balance"
      description="Enter what your real app or wallet currently shows. FinEz logs the difference automatically."
    >
      <div className="mb-5 flex items-center justify-between rounded-2xl border border-line bg-elevated/60 p-4">
        <div className="flex items-center gap-3">
          <WalletEmblem
            iconKey={wallet.icon_key}
            colorKey={wallet.color_key}
            size="lg"
          />
          <div>
            <p className="text-sm font-bold text-ink">{wallet.name}</p>
            <p className="text-xs text-muted">Currently tracked in FinEz</p>
          </div>
        </div>
        <span className="num text-lg font-extrabold text-ink">
          {formatPeso(wallet.balance)}
        </span>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label
            htmlFor="sync-target-balance"
            className="text-xs font-semibold text-muted"
          >
            Actual balance right now
          </label>
          <div className="relative">
            <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-subtle">
              ₱
            </span>
            <input
              id="sync-target-balance"
              type="number"
              step="0.01"
              value={targetBalance}
              onChange={(e) => setTargetBalance(e.target.value)}
              className="field-input num pl-8 text-base font-bold"
              autoFocus
              required
            />
          </div>
        </div>

        {Number.isFinite(parsedTarget) && (
          <div className="flex items-center justify-between rounded-2xl bg-elevated/60 px-4 py-3 text-xs">
            <span className="text-muted">Adjustment to log</span>
            <span
              className={`num font-extrabold ${
                delta > 0
                  ? "text-emerald-500"
                  : delta < 0
                    ? "text-tangerine"
                    : "text-muted"
              }`}
            >
              {delta === 0
                ? "Already synced"
                : `${delta > 0 ? "+" : "-"}${formatPeso(Math.abs(delta))}`}
            </span>
          </div>
        )}

        <div className="space-y-1.5">
          <label
            htmlFor="sync-note"
            className="text-xs font-semibold text-muted"
          >
            Note (optional)
          </label>
          <input
            id="sync-note"
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="e.g. Checked GCash app balance"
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
            disabled={saving || delta === 0}
            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-5 py-2 text-sm font-bold text-white hover:bg-brand-700 disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${saving ? "animate-spin" : ""}`} />
            {saving ? "Syncing..." : "Update balance"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
