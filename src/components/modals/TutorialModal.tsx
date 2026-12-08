import React, { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Calculator,
  CheckCircle2,
  ClipboardPaste,
  Laptop,
  Smartphone,
  Sparkles,
  Users,
  Wallet,
} from "lucide-react";
import { Modal } from "../ui";

interface TutorialStep {
  id: string;
  shortTitle: string;
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  accentClass: string;
  bullets: string[];
  webTip: string;
  mobileTip: string;
}

const STEPS: TutorialStep[] = [
  {
    id: "wallets",
    shortTitle: "Custom Wallets",
    title: "Your Custom Student Wallets",
    subtitle:
      "FinEz adapts to the exact wallets and banks you use—from Cash and GCash to GoTyme, SeaBank, BPI, or Beep Card.",
    icon: <Wallet className="h-5 w-5" />,
    accentClass: "bg-mint/20 text-emerald-500",
    bullets: [
      "Click Customize on My Wallet to add, rename, recolor, or remove wallets anytime.",
      "Move money between any two wallets (like Cash → GCash) without distorting your spending stats.",
      "Tap Sync on any wallet card to enter your real app balance and reconcile the difference in 1 tap.",
    ],
    webTip:
      "Use the left sidebar to switch between My Wallet, your shared funds, and each tab.",
    mobileTip:
      "Tap the workspace pill at the top-left to jump between My Wallet and any shared fund.",
  },
  {
    id: "safe-to-spend",
    shortTitle: "Daily Limit",
    title: "Daily Safe-to-Spend & Baon Pacing",
    subtitle:
      "Know exactly how much you can spend today without touching your savings pockets or shared dues.",
    icon: <Sparkles className="h-5 w-5" />,
    accentClass: "bg-butter/25 text-amber-500",
    bullets: [
      "Set your allowance amount, cycle (weekly, biweekly, monthly), and next payday in Settings or Pockets.",
      "Daily Safe-to-Spend automatically deducts ring-fenced Savings Pockets and unpaid Shared Fund dues.",
      "On allowance day, tap Log allowance to top up your wallet and advance your next payday in one click.",
    ],
    webTip:
      "Click Configure on the Allowance Runway card or open your profile in the bottom-left sidebar.",
    mobileTip:
      "Tap the green calendar button beside your wallet card to log allowance immediately.",
  },
  {
    id: "smart-sync",
    shortTitle: "Smart Sync",
    title: "Zero-Typing Receipt Paste & Auto-Log",
    subtitle:
      "Skip typing every coffee or ride manually with built-in SMS receipt parsing and free phone automation.",
    icon: <ClipboardPaste className="h-5 w-5" />,
    accentClass: "bg-brand-600/15 text-brand-500",
    bullets: [
      "Paste any GCash, Maya, or PH bank SMS/email alert into Paste / CSV—FinEz extracts amount, wallet, date, and category automatically.",
      "Upload CSV statements from your bank or e-wallet to bulk-import up to 100 rows at once.",
      "Open Account Settings → Auto-log to connect free iPhone Shortcuts or Android MacroDroid notifications.",
    ],
    webTip:
      "Press N anywhere (outside inputs) to quick-add, or tap the purple clipboard button on the action rail.",
    mobileTip:
      "Tap the highlighted + button in the center of the floating dock for instant entry.",
  },
  {
    id: "shared-funds",
    shortTitle: "Shared Funds",
    title: "Dorms, Orgs, Trips & Group Projects",
    subtitle:
      "Collect shared student contributions transparently with 6-character invite codes and treasurer sign-off.",
    icon: <Users className="h-5 w-5" />,
    accentClass: "bg-periwinkle/20 text-periwinkle",
    bullets: [
      "Create a shared fund with Equal Goal Share or Fixed Per-Member Dues for roommates, orgs, trips, or classes.",
      "Paying from My Wallet → Obligations deducts your personal wallet and credits the shared ledger atomically.",
      "Treasurers verify or reject pending entries with GCash/receipt refs—rejected entries refund the member automatically.",
    ],
    webTip:
      "Export filtered personal or shared ledgers to CSV anytime for transparent liquidation.",
    mobileTip:
      "Check the Obligations tab in My Wallet to see every shared fund balance you owe and tap Pay now.",
  },
  {
    id: "planned-buys",
    shortTitle: "Goals & Buys",
    title: "Planned Buys & Savings Pockets",
    subtitle:
      "Plan shared expenses ahead of time and protect your personal savings goals.",
    icon: <Calculator className="h-5 w-5" />,
    accentClass: "bg-tangerine/20 text-tangerine",
    bullets: [
      "In any Shared Fund's Planned buys tab, list upcoming groceries, event supplies, tickets, or materials with prices and links.",
      "When you buy an item, click Buy to adjust the actual paid amount and log it to the shared ledger automatically.",
      "In My Wallet → Pockets, ring-fence personal savings goals with +₱100 / +₱500 quick-add buttons.",
    ],
    webTip:
      "Compare Available shared cash against Remaining planned buys at the top of the tab.",
    mobileTip:
      "Use the floating bottom dock to jump between Overview, Transactions/Ledger, and Pockets/Planned buys.",
  },
];

export function TutorialModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [stepIdx, setStepIdx] = useState(0);

  useEffect(() => {
    if (open) {
      setStepIdx(0);
    }
  }, [open]);

  const step = STEPS[stepIdx];
  const isFirst = stepIdx === 0;
  const isLast = stepIdx === STEPS.length - 1;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="How to use FinEz"
      description="Quick walkthrough for desktop and mobile."
    >
      <div className="space-y-5">
        <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          {STEPS.map((s, idx) => {
            const active = idx === stepIdx;
            const completed = idx < stepIdx;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setStepIdx(idx)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition-all ${
                  active
                    ? "bg-brand-600 text-white shadow-xs"
                    : completed
                      ? "bg-mint/15 text-emerald-500"
                      : "bg-elevated text-muted hover:text-ink"
                }`}
              >
                <span className="num">{idx + 1}.</span>
                <span>{s.shortTitle}</span>
              </button>
            );
          })}
        </div>

        <div className="rounded-2xl border border-line bg-elevated/55 p-4 sm:p-5">
          <div className="flex items-start gap-3">
            <span
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${step.accentClass}`}
            >
              {step.icon}
            </span>
            <div className="min-w-0">
              <h3 className="text-base font-extrabold tracking-tight text-ink">
                {step.title}
              </h3>
              <p className="mt-0.5 text-xs leading-relaxed text-muted">
                {step.subtitle}
              </p>
            </div>
          </div>

          <ul className="mt-4 space-y-2.5">
            {step.bullets.map((b, i) => (
              <li
                key={i}
                className="flex items-start gap-2.5 text-xs leading-relaxed text-ink sm:text-sm"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                <span>{b}</span>
              </li>
            ))}
          </ul>

          <div className="mt-4 grid gap-2.5 border-t border-line pt-4 sm:grid-cols-2">
            <div className="rounded-xl bg-surface p-3 ring-1 ring-line">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-periwinkle">
                <Laptop className="h-3.5 w-3.5" />
                <span>Web tip</span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-muted">
                {step.webTip}
              </p>
            </div>
            <div className="rounded-xl bg-surface p-3 ring-1 ring-line">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-500">
                <Smartphone className="h-3.5 w-3.5" />
                <span>Mobile tip</span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-muted">
                {step.mobileTip}
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 pt-1">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted">
            <BookOpen className="h-3.5 w-3.5" />
            Step {stepIdx + 1} of {STEPS.length}
          </span>

          <div className="flex items-center gap-2">
            {!isFirst && (
              <button
                type="button"
                onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
                className="inline-flex items-center gap-1 rounded-xl border border-line bg-elevated px-3.5 py-2 text-xs font-bold text-ink hover:opacity-85"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back
              </button>
            )}

            {isLast ? (
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2 text-xs font-bold text-white hover:bg-brand-700"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Got it, let&apos;s go
              </button>
            ) : (
              <button
                type="button"
                onClick={() =>
                  setStepIdx((i) => Math.min(STEPS.length - 1, i + 1))
                }
                className="inline-flex items-center gap-1 rounded-xl bg-brand-600 px-4 py-2 text-xs font-bold text-white hover:bg-brand-700"
              >
                Next
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}
