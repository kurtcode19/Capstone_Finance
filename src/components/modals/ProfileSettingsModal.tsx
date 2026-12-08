import React, { useEffect, useState } from "react";
import { Check, Copy, KeyRound, LogOut, RefreshCw, Smartphone } from "lucide-react";
import { Modal } from "../ui";
import { api } from "../../lib/api";
import type { AllowanceCycle, AuthUser } from "../../types";

export function ProfileSettingsModal({
  open,
  onClose,
  user,
  onSave,
  onChangePassword,
  onLogoutAll,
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
  onChangePassword: (
    currentPassword: string,
    newPassword: string
  ) => Promise<void>;
  onLogoutAll: () => Promise<void>;
}) {
  const [tab, setTab] = useState<"profile" | "autolog" | "security">("profile");
  const [name, setName] = useState(user.name);
  const [amount, setAmount] = useState(String(user.allowance_amount || ""));
  const [cycle, setCycle] = useState<AllowanceCycle>(user.allowance_cycle);
  const [nextDate, setNextDate] = useState(user.next_allowance_date || "");
  const [saving, setSaving] = useState(false);

  const [webhookToken, setWebhookToken] = useState("");
  const [loadingToken, setLoadingToken] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwError, setPwError] = useState("");
  const [updatingPw, setUpdatingPw] = useState(false);
  const [revokingAll, setRevokingAll] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTab("profile");
    setName(user.name);
    setAmount(user.allowance_amount ? String(user.allowance_amount) : "");
    setCycle(user.allowance_cycle);
    setNextDate(user.next_allowance_date || "");
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setPwError("");
  }, [open, user]);

  useEffect(() => {
    if (!open || tab !== "autolog" || webhookToken) return;
    setLoadingToken(true);
    api
      .getWebhookToken()
      .then(({ token }) => setWebhookToken(token))
      .catch(() => {})
      .finally(() => setLoadingToken(false));
  }, [open, tab, webhookToken]);

  const webhookEndpoint = `${window.location.origin}/api/wallet/ingest`;
  const [copiedToken, setCopiedToken] = useState(false);

  const handleCopyWebhook = async () => {
    if (!webhookEndpoint) return;
    try {
      await navigator.clipboard.writeText(webhookEndpoint);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleCopyToken = async () => {
    if (!webhookToken) return;
    try {
      await navigator.clipboard.writeText(webhookToken);
      setCopiedToken(true);
      window.setTimeout(() => setCopiedToken(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleRotateToken = async () => {
    setLoadingToken(true);
    try {
      const { token } = await api.rotateWebhookToken();
      setWebhookToken(token);
    } finally {
      setLoadingToken(false);
    }
  };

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

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError("");
    if (newPassword.length < 8) {
      setPwError("New password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError("New passwords do not match.");
      return;
    }
    setUpdatingPw(true);
    try {
      await onChangePassword(currentPassword, newPassword);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      onClose();
    } catch {
      // toast handled by parent
    } finally {
      setUpdatingPw(false);
    }
  };

  const handleLogoutAllClick = async () => {
    setRevokingAll(true);
    try {
      await onLogoutAll();
      onClose();
    } finally {
      setRevokingAll(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Account & allowance settings"
      description="Manage your allowance pacing, automatic phone logging, and account security."
    >
      <div className="mb-5 grid grid-cols-3 gap-1 rounded-2xl bg-elevated p-1">
        <button
          type="button"
          onClick={() => setTab("profile")}
          className={`rounded-xl py-2 text-xs font-bold transition-all ${
            tab === "profile"
              ? "bg-brand-600 text-white shadow-sm"
              : "text-muted hover:text-ink"
          }`}
        >
          Allowance
        </button>
        <button
          type="button"
          onClick={() => setTab("autolog")}
          className={`inline-flex items-center justify-center gap-1 rounded-xl py-2 text-xs font-bold transition-all ${
            tab === "autolog"
              ? "bg-brand-600 text-white shadow-sm"
              : "text-muted hover:text-ink"
          }`}
        >
          <Smartphone className="h-3.5 w-3.5" />
          Auto-log
        </button>
        <button
          type="button"
          onClick={() => setTab("security")}
          className={`inline-flex items-center justify-center gap-1 rounded-xl py-2 text-xs font-bold transition-all ${
            tab === "security"
              ? "bg-brand-600 text-white shadow-sm"
              : "text-muted hover:text-ink"
          }`}
        >
          <KeyRound className="h-3.5 w-3.5" />
          Security
        </button>
      </div>

      {tab === "profile" && (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="profile-display-name"
              className="text-xs font-semibold text-muted"
            >
              Display name
            </label>
            <input
              id="profile-display-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="field-input"
              required
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="profile-allowance-amount"
                className="text-xs font-semibold text-muted"
              >
                Recurring allowance
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-slate-400">
                  ₱
                </span>
                <input
                  id="profile-allowance-amount"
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
              <label
                htmlFor="profile-allowance-cycle"
                className="text-xs font-semibold text-muted"
              >
                Cycle
              </label>
              <select
                id="profile-allowance-cycle"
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
            <label
              htmlFor="profile-next-date"
              className="text-xs font-semibold text-muted"
            >
              Next allowance date
            </label>
            <input
              id="profile-next-date"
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
      )}

      {tab === "autolog" && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-line bg-elevated/50 p-4">
            <p className="text-xs font-bold text-ink">
              Personal auto-capture link (free, private)
            </p>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              Send GCash, Maya, or bank SMS/notification text to this private
              URL and FinEz parses the wallet, peso amount, and category
              automatically.
            </p>

            <div className="mt-3 space-y-2">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  aria-label="Auto-capture endpoint URL"
                  value={webhookEndpoint}
                  className="field-input flex-1 font-mono text-[11px]"
                />
                <button
                  type="button"
                  onClick={handleCopyWebhook}
                  className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-line bg-surface px-3 py-2.5 text-xs font-bold text-ink hover:bg-elevated"
                >
                  {copiedUrl ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-500" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      URL
                    </>
                  )}
                </button>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="password"
                  readOnly
                  aria-label="Personal bearer token"
                  value={loadingToken ? "" : webhookToken}
                  placeholder={loadingToken ? "Loading token..." : ""}
                  className="field-input flex-1 font-mono text-[11px]"
                />
                <button
                  type="button"
                  onClick={handleCopyToken}
                  disabled={!webhookToken}
                  className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-brand-600 px-3 py-2.5 text-xs font-bold text-white hover:bg-brand-700 disabled:opacity-50"
                >
                  {copiedToken ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Token
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="mt-2.5 flex items-center justify-between text-[11px] text-muted">
              <span>Send via <code className="font-mono">Authorization: Bearer &lt;token&gt;</code> header (kept out of URL logs).</span>
              <button
                type="button"
                disabled={loadingToken}
                onClick={handleRotateToken}
                className="inline-flex shrink-0 items-center gap-1 font-bold text-periwinkle hover:underline"
              >
                <RefreshCw
                  className={`h-3 w-3 ${loadingToken ? "animate-spin" : ""}`}
                />
                Reset token
              </button>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-2xl border border-line bg-surface p-3.5">
              <p className="text-xs font-bold text-ink">iPhone Shortcuts (Free)</p>
              <ol className="mt-1.5 list-decimal space-y-1 pl-4 text-[11px] leading-relaxed text-muted">
                <li>Open Shortcuts → Automation → New (GCash/Maya/Bank SMS).</li>
                <li>
                  Action: <span className="font-semibold text-ink">Get Contents of URL</span> (POST to endpoint above).
                </li>
                <li>
                  Header <code className="font-mono">Authorization: Bearer &lt;token&gt;</code> + JSON{" "}
                  <code className="font-mono">{`{"text": "Message"}`}</code>.
                </li>
              </ol>
            </div>

            <div className="rounded-2xl border border-line bg-surface p-3.5">
              <p className="text-xs font-bold text-ink">Android MacroDroid (Free)</p>
              <ol className="mt-1.5 list-decimal space-y-1 pl-4 text-[11px] leading-relaxed text-muted">
                <li>Trigger: Notification from GCash / Maya / Bank app.</li>
                <li>Action: HTTP Request → POST to endpoint above.</li>
                <li>
                  Header <code className="font-mono">X-FinEz-Token: &lt;token&gt;</code> + Body{" "}
                  <code className="font-mono">{`{"text": "{not_text}"}`}</code>.
                </li>
              </ol>
            </div>
          </div>
        </div>
      )}

      {tab === "security" && (
        <div className="space-y-5">
          <form onSubmit={handlePasswordSubmit} className="space-y-3.5">
            <div className="space-y-1.5">
              <label
                htmlFor="pw-current"
                className="text-xs font-semibold text-muted"
              >
                Current password
              </label>
              <input
                id="pw-current"
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                autoComplete="current-password"
                className="field-input"
                required
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="pw-new"
                className="text-xs font-semibold text-muted"
              >
                New password (min 8 characters)
              </label>
              <input
                id="pw-new"
                type="password"
                minLength={8}
                maxLength={128}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                autoComplete="new-password"
                className="field-input"
                required
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="pw-confirm"
                className="text-xs font-semibold text-muted"
              >
                Confirm new password
              </label>
              <input
                id="pw-confirm"
                type="password"
                minLength={8}
                maxLength={128}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                autoComplete="new-password"
                className="field-input"
                required
              />
            </div>

            {pwError && (
              <p className="text-xs font-semibold text-rose-500">{pwError}</p>
            )}

            <button
              type="submit"
              disabled={updatingPw}
              className="w-full rounded-xl bg-brand-600 py-2.5 text-sm font-bold text-white hover:bg-brand-700 disabled:opacity-50"
            >
              {updatingPw
                ? "Updating password..."
                : "Update password & revoke other sessions"}
            </button>
          </form>

          <div className="border-t border-line pt-4">
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-rose-500/25 bg-rose-500/5 p-3.5">
              <div>
                <p className="text-xs font-bold text-ink">
                  Sign out everywhere
                </p>
                <p className="text-xs text-muted">
                  Immediately revokes all active browser sessions on every
                  device.
                </p>
              </div>
              <button
                type="button"
                disabled={revokingAll}
                onClick={handleLogoutAllClick}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-rose-600 px-3 py-2 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50"
              >
                <LogOut className="h-3.5 w-3.5" />
                {revokingAll ? "Revoking..." : "Sign out all"}
              </button>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
