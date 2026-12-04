import React, { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Calculator,
  CheckCircle2,
  Laptop,
  Plus,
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
    id: "workspaces",
    shortTitle: "Workspaces",
    title: "Personal Wallet & Group Projects",
    subtitle:
      "Capstone Finance keeps your personal allowance and shared team treasuries separate, yet connected.",
    icon: <Wallet className="h-5 w-5" />,
    accentClass: "bg-mint/20 text-emerald-500",
    bullets: [
      "Use My Wallet to track your private Cash, GCash, Maya, and Bank balances.",
      "Switch to any Group Project to manage shared funds, member dues, and capstone expenses.",
      "Toggle between Light and Dark mode anytime using the switch in the top header.",
    ],
    webTip:
      "Use the left sidebar to jump between My Wallet, your groups, and each section tab.",
    mobileTip:
      "Tap the workspace pill at the top-left to switch between My Wallet and your groups.",
  },
  {
    id: "safe-to-spend",
    shortTitle: "Daily Limit",
    title: "Daily Safe-to-Spend & Allowance",
    subtitle:
      "Know exactly how much you can spend today without touching your savings or group dues.",
    icon: <Sparkles className="h-5 w-5" />,
    accentClass: "bg-butter/25 text-amber-500",
    bullets: [
      "Set your recurring allowance amount, cycle (weekly, biweekly, monthly), and next payday in Settings or Pockets.",
      "Your Daily Safe-to-Spend automatically deducts ring-fenced Savings Pockets and unpaid Group Dues, then divides what's left by the days until your next allowance.",
      "On payday, tap Log allowance to add funds and advance your next allowance date in one click.",
    ],
    webTip:
      "Click Configure on the Allowance Runway card or open your profile in the bottom-left sidebar.",
    mobileTip:
      "Tap the green calendar button beside your wallet card to log your allowance right away.",
  },
  {
    id: "recording",
    shortTitle: "Quick Add",
    title: "Recording Transactions Fast",
    subtitle:
      "Log daily expenses, incoming allowance, or group payments in seconds.",
    icon: <Plus className="h-5 w-5" />,
    accentClass: "bg-brand-600/15 text-brand-500",
    bullets: [
      "In My Wallet, record Expenses, Allowance, or choose Pay group to transfer straight into a project.",
      "In a Group workspace, log teammate Contributions or project Expenses with optional GCash/receipt references.",
      "Tap or click any existing transaction row to edit details or delete an entry.",
    ],
    webTip:
      "Press the N key anywhere (outside inputs) or click Record in the top-right header.",
    mobileTip:
      "Tap the highlighted + button in the center of the floating bottom dock.",
  },
  {
    id: "groups",
    shortTitle: "Groups",
    title: "Shared Treasuries & Verification",
    subtitle:
      "Collect team contributions transparently with invite codes and treasurer sign-off.",
    icon: <Users className="h-5 w-5" />,
    accentClass: "bg-periwinkle/20 text-periwinkle",
    bullets: [
      "Create a group with an Equal Goal Share or Fixed Per-Member Due, then share the 6-character invite code from the Members tab.",
      "When members pay from My Wallet → Obligations (or Pay group), their personal wallet is deducted and the group ledger is credited automatically.",
      "Treasurers can review pending member payments with reference numbers in the Ledger tab and Verify or Reject them.",
    ],
    webTip:
      "Export the filtered group ledger to CSV anytime from the Ledger tab for thesis or audit reports.",
    mobileTip:
      "Check the Obligations tab in My Wallet to see every group balance you owe and tap Pay now.",
  },
  {
    id: "bom-pockets",
    shortTitle: "BOM & Goals",
    title: "Bill of Materials & Savings Pockets",
    subtitle:
      "Plan capstone parts ahead of time and protect your personal savings goals.",
    icon: <Calculator className="h-5 w-5" />,
    accentClass: "bg-tangerine/20 text-tangerine",
    bullets: [
      "In a Group's Budgeting tab, list planned hardware components with unit price, quantity, and Shopee/Lazada links to see your projected surplus or funding gap.",
      "When you purchase a component, click Buy to adjust the actual paid amount (including shipping or discounts) and log it to the group ledger automatically.",
      "In My Wallet → Pockets, create personal savings goals with +₱100 / +₱500 quick-add buttons so those funds stay protected.",
    ],
    webTip:
      "Compare Available group cash against Remaining planned BOM at the top of the Budgeting tab.",
    mobileTip:
      "Swipe to the Pockets tab (personal) or Budgeting tab (group) from the bottom dock.",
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
      title="How to use Capstone Finance"
      description="Quick walkthrough for both web and mobile app."
    >
      <div className="space-y-5">
        {/* Stepper Pills */}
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

        {/* Active Step Content */}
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

          {/* Web vs Mobile Tips */}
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
                <span>Mobile app tip</span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-muted">
                {step.mobileTip}
              </p>
            </div>
          </div>
        </div>

        {/* Footer Controls */}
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
