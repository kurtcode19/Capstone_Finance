import React, { useMemo, useState } from "react";
import { ClipboardPaste, FileSpreadsheet, Sparkles, Upload } from "lucide-react";
import { Modal, formatPeso } from "../ui";
import { CategoryBadge } from "../icons/CategoryBadge";
import {
  parseClientReceiptText,
  parseStatementCsv,
  type ClientParsedReceipt,
} from "../../lib/receiptParser";
import { PERSONAL_EXPENSE_CATEGORIES, type UserWallet } from "../../types";

export function ImportReceiptModal({
  open,
  onClose,
  wallets,
  onImportItems,
}: {
  open: boolean;
  onClose: () => void;
  wallets: UserWallet[];
  onImportItems: (
    items: {
      type: "allowance" | "expense";
      amount: number;
      wallet_id: number;
      category: string;
      date: string;
      note: string;
    }[]
  ) => Promise<void>;
}) {
  const [tab, setTab] = useState<"paste" | "csv">("paste");
  const [rawText, setRawText] = useState("");
  const [selectedWalletId, setSelectedWalletId] = useState<string>(
    wallets[0] ? String(wallets[0].id) : ""
  );
  const [overrideCategory, setOverrideCategory] = useState("");
  const [csvRows, setCsvRows] = useState<ClientParsedReceipt[]>([]);
  const [csvSelected, setCsvSelected] = useState<Set<number>>(new Set());
  const [submitting, setSubmitting] = useState(false);

  const parsed = useMemo(() => parseClientReceiptText(rawText), [rawText]);

  // Auto-match detected wallet hint to user's actual wallet list
  const matchedWallet = useMemo(() => {
    if (selectedWalletId) {
      const explicit = wallets.find((w) => String(w.id) === selectedWalletId);
      if (explicit && !parsed?.walletHint) return explicit;
    }
    if (parsed?.walletHint) {
      const hint = parsed.walletHint.toLowerCase();
      const found = wallets.find(
        (w) =>
          w.icon_key.toLowerCase() === hint ||
          w.name.toLowerCase().includes(hint) ||
          (w.slug && w.slug.toLowerCase() === hint)
      );
      if (found) return found;
    }
    return (
      wallets.find((w) => String(w.id) === selectedWalletId) || wallets[0] || null
    );
  }, [wallets, selectedWalletId, parsed?.walletHint]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || "");
      const rows = parseStatementCsv(text);
      setCsvRows(rows);
      setCsvSelected(new Set(rows.map((_, idx) => idx)));
    };
    reader.readAsText(file);
  };

  const handleSavePaste = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!parsed || !matchedWallet) return;
    setSubmitting(true);
    try {
      await onImportItems([
        {
          type: parsed.type,
          amount: parsed.amount,
          wallet_id: matchedWallet.id,
          category:
            parsed.type === "allowance"
              ? "Allowance"
              : overrideCategory || parsed.category,
          date: parsed.date,
          note: parsed.note,
        },
      ]);
      setRawText("");
      setOverrideCategory("");
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveCsv = async () => {
    const targetWalletId =
      Number(selectedWalletId) || wallets[0]?.id || 0;
    if (!targetWalletId) return;
    const chosen = csvRows
      .filter((_, idx) => csvSelected.has(idx))
      .map((r) => ({
        type: r.type,
        amount: r.amount,
        wallet_id: targetWalletId,
        category: r.category,
        date: r.date,
        note: r.note,
      }));
    if (chosen.length === 0) return;

    setSubmitting(true);
    try {
      await onImportItems(chosen);
      setCsvRows([]);
      setCsvSelected(new Set());
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Smart import & receipt paste"
      description="Paste any GCash, Maya, or PH bank SMS/email alert—or import a CSV export—to log entries automatically."
    >
      <div className="mb-5 grid grid-cols-2 gap-1.5 rounded-2xl bg-elevated p-1">
        <button
          type="button"
          onClick={() => setTab("paste")}
          className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition-all ${
            tab === "paste"
              ? "bg-brand-600 text-white shadow-sm"
              : "text-muted hover:text-ink"
          }`}
        >
          <ClipboardPaste className="h-3.5 w-3.5" />
          Paste SMS / Receipt
        </button>
        <button
          type="button"
          onClick={() => setTab("csv")}
          className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition-all ${
            tab === "csv"
              ? "bg-brand-600 text-white shadow-sm"
              : "text-muted hover:text-ink"
          }`}
        >
          <FileSpreadsheet className="h-3.5 w-3.5" />
          Upload CSV
        </button>
      </div>

      {tab === "paste" ? (
        <form onSubmit={handleSavePaste} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="receipt-paste-box"
              className="text-xs font-semibold text-muted"
            >
              SMS or email confirmation text
            </label>
            <textarea
              id="receipt-paste-box"
              rows={4}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder='e.g. "You have paid PHP 145.00 to Jollibee via GCash on 2026-12-08. Ref No. 9283712"'
              className="field-input resize-none"
              autoFocus
            />
          </div>

          {parsed ? (
            <div className="space-y-3 rounded-2xl border border-mint/30 bg-mint/5 p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-500">
                  <Sparkles className="h-3.5 w-3.5" />
                  Detected {parsed.type === "allowance" ? "incoming funds" : "expense"}
                </span>
                <span
                  className={`num text-base font-extrabold ${
                    parsed.type === "allowance" ? "text-emerald-500" : "text-ink"
                  }`}
                >
                  {parsed.type === "allowance" ? "+" : "-"}
                  {formatPeso(parsed.amount)}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <CategoryBadge category={overrideCategory || parsed.category} />
                <span className="rounded-lg bg-elevated px-2 py-0.5 font-semibold text-muted">
                  {parsed.date}
                </span>
                <span className="truncate font-medium text-ink">
                  {parsed.note}
                </span>
              </div>

              <div className="grid gap-3 pt-1 sm:grid-cols-2">
                <div className="space-y-1">
                  <label
                    htmlFor="paste-wallet-select"
                    className="text-[11px] font-semibold text-muted"
                  >
                    Wallet
                  </label>
                  <select
                    id="paste-wallet-select"
                    value={matchedWallet ? String(matchedWallet.id) : ""}
                    onChange={(e) => setSelectedWalletId(e.target.value)}
                    className="field-input py-2 text-xs"
                  >
                    {wallets.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name}
                      </option>
                    ))}
                  </select>
                </div>

                {parsed.type === "expense" && (
                  <div className="space-y-1">
                    <label
                      htmlFor="paste-cat-select"
                      className="text-[11px] font-semibold text-muted"
                    >
                      Category
                    </label>
                    <select
                      id="paste-cat-select"
                      value={overrideCategory || parsed.category}
                      onChange={(e) => setOverrideCategory(e.target.value)}
                      className="field-input py-2 text-xs"
                    >
                      {PERSONAL_EXPENSE_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            </div>
          ) : rawText.trim() ? (
            <p className="text-xs font-medium text-tangerine">
              No peso amount detected yet. Include a value like &quot;PHP 150&quot;
              or &quot;₱150.00&quot;.
            </p>
          ) : null}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-line bg-elevated px-4 py-2 text-sm font-semibold text-ink"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!parsed || !matchedWallet || submitting}
              className="rounded-xl bg-brand-600 px-5 py-2 text-sm font-bold text-white hover:bg-brand-700 disabled:opacity-50"
            >
              {submitting ? "Importing..." : "Save entry"}
            </button>
          </div>
        </form>
      ) : (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label
                htmlFor="csv-wallet-select"
                className="text-xs font-semibold text-muted"
              >
                Import into wallet
              </label>
              <select
                id="csv-wallet-select"
                value={selectedWalletId || (wallets[0] ? String(wallets[0].id) : "")}
                onChange={(e) => setSelectedWalletId(e.target.value)}
                className="field-input"
              >
                {wallets.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="csv-file-input"
                className="text-xs font-semibold text-muted"
              >
                CSV file (Date, Description, Amount)
              </label>
              <label
                htmlFor="csv-file-input"
                className="flex cursor-pointer items-center justify-center gap-2 rounded-2xl border border-dashed border-line bg-elevated/50 px-3 py-2.5 text-xs font-bold text-ink hover:border-periwinkle"
              >
                <Upload className="h-3.5 w-3.5 text-periwinkle" />
                Choose CSV file
                <input
                  id="csv-file-input"
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          {csvRows.length > 0 && (
            <div className="max-h-56 space-y-1.5 overflow-y-auto rounded-2xl border border-line bg-elevated/40 p-3">
              {csvRows.map((row, idx) => {
                const checked = csvSelected.has(idx);
                return (
                  <label
                    key={idx}
                    className="flex cursor-pointer items-center justify-between gap-2 rounded-xl bg-surface px-3 py-2 text-xs"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => {
                          setCsvSelected((prev) => {
                            const next = new Set(prev);
                            if (next.has(idx)) next.delete(idx);
                            else next.add(idx);
                            return next;
                          });
                        }}
                        className="accent-brand-600"
                      />
                      <span className="truncate font-semibold text-ink">
                        {row.note}
                      </span>
                      <span className="shrink-0 text-muted">{row.date}</span>
                    </span>
                    <span
                      className={`num shrink-0 font-bold ${
                        row.type === "allowance" ? "text-emerald-500" : "text-ink"
                      }`}
                    >
                      {row.type === "allowance" ? "+" : "-"}
                      {formatPeso(row.amount)}
                    </span>
                  </label>
                );
              })}
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-line bg-elevated px-4 py-2 text-sm font-semibold text-ink"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={csvSelected.size === 0 || submitting}
              onClick={handleSaveCsv}
              className="rounded-xl bg-brand-600 px-5 py-2 text-sm font-bold text-white hover:bg-brand-700 disabled:opacity-50"
            >
              {submitting
                ? "Importing..."
                : `Import ${csvSelected.size} ${csvSelected.size === 1 ? "entry" : "entries"}`}
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}
