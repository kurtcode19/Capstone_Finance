import React, { useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { ConfirmDialog, Modal, formatPeso } from "../ui";
import {
  WALLET_COLOR_STYLES,
  WALLET_ICON_OPTIONS,
  WALLET_PRESETS,
  WalletEmblem,
  type WalletColorKey,
  type WalletIconKey,
} from "../icons/BrandBadges";
import type { UserWallet, UserWalletPayload, WalletType } from "../../types";

const COLOR_KEYS = Object.keys(WALLET_COLOR_STYLES) as WalletColorKey[];

export function ManageWalletsModal({
  open,
  onClose,
  wallets,
  onAddWallet,
  onUpdateWallet,
  onDeleteWallet,
}: {
  open: boolean;
  onClose: () => void;
  wallets: UserWallet[];
  onAddWallet: (payload: UserWalletPayload) => Promise<void>;
  onUpdateWallet: (
    id: number,
    payload: Partial<UserWalletPayload>
  ) => Promise<void>;
  onDeleteWallet: (id: number) => Promise<void>;
}) {
  const [editingId, setEditingId] = useState<number | null>(null);
  const [name, setName] = useState("");
  const [kind, setKind] = useState<WalletType>("bank");
  const [iconKey, setIconKey] = useState<WalletIconKey>("gotyme");
  const [colorKey, setColorKey] = useState<WalletColorKey>("cyan");
  const [initialBalance, setInitialBalance] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<UserWallet | null>(null);

  const resetForm = () => {
    setEditingId(null);
    setName("");
    setKind("bank");
    setIconKey("gotyme");
    setColorKey("cyan");
    setInitialBalance("");
  };

  const applyPreset = (p: (typeof WALLET_PRESETS)[number]) => {
    setEditingId(null);
    setName(p.name);
    setKind(p.kind);
    setIconKey(p.icon_key);
    setColorKey(p.color_key);
  };

  const startEdit = (w: UserWallet) => {
    setEditingId(w.id);
    setName(w.name);
    setKind(w.kind);
    setIconKey((w.icon_key as WalletIconKey) || "cash");
    setColorKey((w.color_key as WalletColorKey) || "emerald");
    setInitialBalance("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      if (editingId !== null) {
        await onUpdateWallet(editingId, {
          name: name.trim(),
          kind,
          icon_key: iconKey,
          color_key: colorKey,
        });
      } else {
        await onAddWallet({
          name: name.trim(),
          kind,
          icon_key: iconKey,
          color_key: colorKey,
          initial_balance: parseFloat(initialBalance) || 0,
        });
      }
      resetForm();
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Modal
        open={open}
        onClose={() => {
          resetForm();
          onClose();
        }}
        title="Customize your wallets"
        description="Add your PH banks, e-wallets, transit cards, or cash stashes—and rename or hide ones you don't use."
      >
        <div className="space-y-5">
          {/* Quick Presets */}
          {editingId === null && (
            <div>
              <p className="mb-2 text-xs font-semibold text-muted">
                Quick presets
              </p>
              <div className="flex flex-wrap gap-1.5">
                {WALLET_PRESETS.map((p) => (
                  <button
                    key={p.name}
                    type="button"
                    onClick={() => applyPreset(p)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-elevated/70 px-2.5 py-1.5 text-xs font-semibold text-ink transition-colors hover:border-periwinkle hover:bg-elevated"
                  >
                    <WalletEmblem
                      iconKey={p.icon_key}
                      colorKey={p.color_key}
                      size="sm"
                    />
                    <span>{p.name}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Create / Edit Form */}
          <form
            onSubmit={handleSubmit}
            className="space-y-4 rounded-2xl border border-line bg-elevated/40 p-4"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <WalletEmblem iconKey={iconKey} colorKey={colorKey} size="md" />
                <div>
                  <p className="text-xs font-bold text-ink">
                    {editingId !== null ? "Edit wallet" : "New wallet"}
                  </p>
                  <p className="text-[11px] text-muted">
                    {name.trim() || "Live preview"}
                  </p>
                </div>
              </div>
              {editingId !== null && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="text-xs font-semibold text-muted hover:text-ink"
                >
                  Cancel edit
                </button>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label
                  htmlFor="wallet-name-input"
                  className="text-xs font-semibold text-muted"
                >
                  Wallet name
                </label>
                <input
                  id="wallet-name-input"
                  type="text"
                  maxLength={40}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. GoTyme, SeaBank, BPI"
                  className="field-input"
                  required
                />
              </div>

              {editingId === null ? (
                <div className="space-y-1">
                  <label
                    htmlFor="wallet-opening-input"
                    className="text-xs font-semibold text-muted"
                  >
                    Starting balance (optional)
                  </label>
                  <div className="relative">
                    <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-xs text-subtle">
                      ₱
                    </span>
                    <input
                      id="wallet-opening-input"
                      type="number"
                      min="0"
                      step="0.01"
                      value={initialBalance}
                      onChange={(e) => setInitialBalance(e.target.value)}
                      placeholder="0.00"
                      className="field-input num pl-7"
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-1">
                  <label
                    htmlFor="wallet-kind-select"
                    className="text-xs font-semibold text-muted"
                  >
                    Account type
                  </label>
                  <select
                    id="wallet-kind-select"
                    value={kind}
                    onChange={(e) => setKind(e.target.value as WalletType)}
                    className="field-input"
                  >
                    <option value="cash">Cash / Card</option>
                    <option value="gcash">E-Wallet</option>
                    <option value="maya">Digital Wallet</option>
                    <option value="bank">Bank / Digital Bank</option>
                  </select>
                </div>
              )}
            </div>

            {/* Icon Emblem Picker */}
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-muted">Badge emblem</p>
              <div className="flex flex-wrap gap-1.5">
                {WALLET_ICON_OPTIONS.map((opt) => {
                  const active = iconKey === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setIconKey(opt.key)}
                      title={opt.label}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-2 py-1 text-[11px] font-semibold transition-all ${
                        active
                          ? "bg-surface text-ink ring-2 ring-brand-600"
                          : "bg-surface/60 text-muted hover:text-ink"
                      }`}
                    >
                      <WalletEmblem
                        iconKey={opt.key}
                        colorKey={colorKey}
                        size="sm"
                      />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Color Swatches */}
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-muted">Accent color</p>
              <div className="flex flex-wrap items-center gap-2">
                {COLOR_KEYS.map((ck) => {
                  const active = colorKey === ck;
                  return (
                    <button
                      key={ck}
                      type="button"
                      aria-label={`Select ${ck} color`}
                      onClick={() => setColorKey(ck)}
                      className={`h-6 w-6 rounded-full transition-transform ${
                        WALLET_COLOR_STYLES[ck].swatch
                      } ${
                        active
                          ? "scale-110 ring-2 ring-ink ring-offset-2 ring-offset-surface"
                          : "opacity-75 hover:opacity-100"
                      }`}
                    />
                  );
                })}
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-brand-600 py-2.5 text-xs font-bold text-white hover:bg-brand-700 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              {saving
                ? "Saving..."
                : editingId !== null
                  ? "Save wallet changes"
                  : "Add wallet"}
            </button>
          </form>

          {/* Active Wallets List */}
          <div>
            <p className="mb-2 text-xs font-semibold text-muted">
              Active wallets ({wallets.length})
            </p>
            <div className="space-y-2">
              {wallets.map((w) => (
                <div
                  key={w.id}
                  className="flex items-center justify-between gap-3 rounded-2xl bg-elevated/60 px-3.5 py-2.5"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <WalletEmblem
                      iconKey={w.icon_key}
                      colorKey={w.color_key}
                      size="md"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-ink">
                        {w.name}
                      </p>
                      <p className="num text-xs text-muted">
                        {formatPeso(w.balance)}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      aria-label={`Edit ${w.name}`}
                      onClick={() => startEdit(w)}
                      className="rounded-lg p-1.5 text-muted hover:bg-surface hover:text-ink"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    {wallets.length > 1 && (
                      <button
                        type="button"
                        aria-label={`Remove ${w.name}`}
                        onClick={() => setDeleteTarget(w)}
                        className="rounded-lg p-1.5 text-muted hover:bg-rose-500/15 hover:text-rose-500"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Remove wallet"
        message={
          deleteTarget
            ? `Remove "${deleteTarget.name}" from your active wallets? Any past transactions will remain safely preserved in your history.`
            : ""
        }
        confirmLabel="Remove wallet"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (deleteTarget) {
            await onDeleteWallet(deleteTarget.id);
            setDeleteTarget(null);
          }
        }}
      />
    </>
  );
}
