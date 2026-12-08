import React from "react";
import type { WalletType } from "../../types";

export type WalletColorKey =
  | "emerald"
  | "sky"
  | "teal"
  | "indigo"
  | "amber"
  | "rose"
  | "violet"
  | "orange"
  | "cyan"
  | "slate";

export type WalletIconKey =
  | "cash"
  | "gcash"
  | "maya"
  | "gotyme"
  | "seabank"
  | "bpi"
  | "bdo"
  | "shopeepay"
  | "bank"
  | "beep"
  | "coinjar"
  | "card"
  | "scholarship";

export const WALLET_COLOR_STYLES: Record<
  WalletColorKey,
  {
    bg: string;
    text: string;
    ring: string;
    swatch: string;
    pill: string;
  }
> = {
  emerald: {
    bg: "bg-emerald-500/14",
    text: "text-emerald-500",
    ring: "ring-emerald-500/25",
    swatch: "bg-emerald-500",
    pill: "bg-emerald-500/12 text-emerald-500 ring-1 ring-inset ring-emerald-500/25",
  },
  sky: {
    bg: "bg-sky-500/14",
    text: "text-sky-500",
    ring: "ring-sky-500/25",
    swatch: "bg-sky-500",
    pill: "bg-sky-500/12 text-sky-500 ring-1 ring-inset ring-sky-500/25",
  },
  teal: {
    bg: "bg-teal-500/14",
    text: "text-teal-500",
    ring: "ring-teal-500/25",
    swatch: "bg-teal-500",
    pill: "bg-teal-500/12 text-teal-500 ring-1 ring-inset ring-teal-500/25",
  },
  indigo: {
    bg: "bg-indigo-500/14",
    text: "text-indigo-400",
    ring: "ring-indigo-500/25",
    swatch: "bg-indigo-500",
    pill: "bg-indigo-500/12 text-indigo-400 ring-1 ring-inset ring-indigo-500/25",
  },
  cyan: {
    bg: "bg-cyan-500/14",
    text: "text-cyan-400",
    ring: "ring-cyan-500/25",
    swatch: "bg-cyan-500",
    pill: "bg-cyan-500/12 text-cyan-400 ring-1 ring-inset ring-cyan-500/25",
  },
  orange: {
    bg: "bg-orange-500/14",
    text: "text-orange-500",
    ring: "ring-orange-500/25",
    swatch: "bg-orange-500",
    pill: "bg-orange-500/12 text-orange-500 ring-1 ring-inset ring-orange-500/25",
  },
  rose: {
    bg: "bg-rose-500/14",
    text: "text-rose-500",
    ring: "ring-rose-500/25",
    swatch: "bg-rose-500",
    pill: "bg-rose-500/12 text-rose-500 ring-1 ring-inset ring-rose-500/25",
  },
  amber: {
    bg: "bg-amber-500/14",
    text: "text-amber-500",
    ring: "ring-amber-500/25",
    swatch: "bg-amber-500",
    pill: "bg-amber-500/12 text-amber-500 ring-1 ring-inset ring-amber-500/25",
  },
  violet: {
    bg: "bg-violet-500/14",
    text: "text-violet-400",
    ring: "ring-violet-500/25",
    swatch: "bg-violet-500",
    pill: "bg-violet-500/12 text-violet-400 ring-1 ring-inset ring-violet-500/25",
  },
  slate: {
    bg: "bg-slate-500/14",
    text: "text-slate-400",
    ring: "ring-slate-500/25",
    swatch: "bg-slate-500",
    pill: "bg-slate-500/12 text-slate-400 ring-1 ring-inset ring-slate-500/25",
  },
};

export const WALLET_PRESETS: {
  name: string;
  kind: WalletType;
  icon_key: WalletIconKey;
  color_key: WalletColorKey;
}[] = [
  { name: "GoTyme", kind: "bank", icon_key: "gotyme", color_key: "cyan" },
  { name: "SeaBank", kind: "bank", icon_key: "seabank", color_key: "orange" },
  { name: "BPI", kind: "bank", icon_key: "bpi", color_key: "rose" },
  { name: "BDO", kind: "bank", icon_key: "bdo", color_key: "indigo" },
  { name: "ShopeePay", kind: "gcash", icon_key: "shopeepay", color_key: "orange" },
  { name: "Beep Card", kind: "cash", icon_key: "beep", color_key: "sky" },
  { name: "Coin Jar", kind: "cash", icon_key: "coinjar", color_key: "amber" },
  { name: "Scholarship", kind: "bank", icon_key: "scholarship", color_key: "violet" },
];

export const WALLET_ICON_OPTIONS: { key: WalletIconKey; label: string }[] = [
  { key: "cash", label: "Cash" },
  { key: "gcash", label: "GCash" },
  { key: "maya", label: "Maya" },
  { key: "gotyme", label: "GoTyme" },
  { key: "seabank", label: "SeaBank" },
  { key: "bpi", label: "BPI" },
  { key: "bdo", label: "BDO" },
  { key: "shopeepay", label: "ShopeePay" },
  { key: "bank", label: "Bank" },
  { key: "beep", label: "Beep" },
  { key: "coinjar", label: "Coin Jar" },
  { key: "card", label: "Debit Card" },
  { key: "scholarship", label: "Grant" },
];

export function FinEzLogo({
  size = 36,
  className = "",
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <defs>
        <linearGradient
          id="finez-logo-bg"
          x1="6"
          y1="4"
          x2="58"
          y2="60"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#5B56E8" />
          <stop offset="100%" stopColor="#352EC4" />
        </linearGradient>
        <linearGradient
          id="finez-logo-dot"
          x1="36"
          y1="38"
          x2="49"
          y2="49"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#8DF3B8" />
          <stop offset="100%" stopColor="#4ADE80" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="18" fill="url(#finez-logo-bg)" />
      <rect
        x="1.5"
        y="1.5"
        width="61"
        height="61"
        rx="16.5"
        stroke="white"
        strokeOpacity="0.2"
        strokeWidth="1.5"
      />
      <path
        d="M20 18.5C20 17.12 21.12 16 22.5 16H43.5C44.88 16 46 17.12 46 18.5C46 19.88 44.88 21 43.5 21H26V29.5H39.5C40.88 29.5 42 30.62 42 32C42 33.38 40.88 34.5 39.5 34.5H26V45.5C26 46.88 24.88 48 23.5 48H22.5C21.12 48 20 46.88 20 45.5V18.5Z"
        fill="white"
      />
      <circle cx="42.5" cy="43.5" r="5.5" fill="url(#finez-logo-dot)" />
    </svg>
  );
}

/** Hand-crafted duotone SVG brand/wallet emblems for PH student wallets */
export function WalletEmblem({
  iconKey,
  colorKey = "indigo",
  size = "md",
}: {
  iconKey: string;
  colorKey?: string;
  size?: "sm" | "md" | "lg";
}) {
  const palette =
    WALLET_COLOR_STYLES[(colorKey as WalletColorKey) || "indigo"] ||
    WALLET_COLOR_STYLES.indigo;

  const boxClass =
    size === "sm"
      ? "h-6 w-6 rounded-lg"
      : size === "lg"
        ? "h-11 w-11 rounded-2xl"
        : "h-9 w-9 rounded-[14px]";
  const svgSize = size === "sm" ? 13 : size === "lg" ? 22 : 18;

  const renderGlyph = () => {
    switch (iconKey) {
      case "gcash":
        return (
          <svg width={svgSize} height={svgSize} viewBox="0 0 24 24" fill="none">
            <path
              d="M12.2 4.5a7.5 7.5 0 1 0 7.1 9.8h-5.8v-2.8h8.8c.1.5.2 1 .2 1.5a10 10 0 1 1-3.1-7.2l-2 2A7.3 7.3 0 0 0 12.2 4.5Z"
              fill="currentColor"
            />
            <circle cx="17.8" cy="6.6" r="1.8" fill="currentColor" fillOpacity="0.45" />
          </svg>
        );
      case "maya":
        return (
          <svg width={svgSize} height={svgSize} viewBox="0 0 24 24" fill="none">
            <rect
              x="2.5"
              y="5.5"
              width="19"
              height="13"
              rx="6.5"
              fill="currentColor"
              fillOpacity="0.18"
            />
            <path
              d="M6.8 15.8V8.4l5.2 4.5 5.2-4.5v7.4"
              stroke="currentColor"
              strokeWidth="2.3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        );
      case "gotyme":
        return (
          <svg width={svgSize} height={svgSize} viewBox="0 0 24 24" fill="none">
            <rect
              x="3"
              y="4.5"
              width="18"
              height="15"
              rx="4"
              stroke="currentColor"
              strokeWidth="2"
              fill="currentColor"
              fillOpacity="0.14"
            />
            <path
              d="M7.5 12h4.2M9.6 9.9V14.1M14.5 9.8h2.6m-2.6 4.4h2.6"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </svg>
        );
      case "seabank":
        return (
          <svg width={svgSize} height={svgSize} viewBox="0 0 24 24" fill="none">
            <path
              d="M4 15.5c2.2-1.8 4.2-1.8 6.4 0s4.2 1.8 6.4 0c1-.8 2.1-1.2 3.2-1.2"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
            <path
              d="M5 10.5c2-1.6 3.8-1.6 5.8 0s3.8 1.6 5.8 0c.8-.6 1.6-1 2.4-1"
              stroke="currentColor"
              strokeOpacity="0.55"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
            <circle cx="12" cy="5.8" r="1.8" fill="currentColor" />
          </svg>
        );
      case "bpi":
        return (
          <svg width={svgSize} height={svgSize} viewBox="0 0 24 24" fill="none">
            <path
              d="M12 3.2 19 6v5.4c0 4.5-3 7.9-7 9.4-4-1.5-7-4.9-7-9.4V6l7-2.8Z"
              fill="currentColor"
              fillOpacity="0.18"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinejoin="round"
            />
            <path
              d="M9.5 10.2h3.1a1.5 1.5 0 0 1 0 3H9.5v-3Zm0 3h3.6a1.6 1.6 0 0 1 0 3.2H9.5v-3.2Z"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
          </svg>
        );
      case "bdo":
        return (
          <svg width={svgSize} height={svgSize} viewBox="0 0 24 24" fill="none">
            <rect
              x="3.5"
              y="3.5"
              width="17"
              height="17"
              rx="4.5"
              fill="currentColor"
              fillOpacity="0.18"
              stroke="currentColor"
              strokeWidth="1.9"
            />
            <path
              d="M8.5 8.5h4.2a2 2 0 0 1 0 4H8.5v-4Zm0 4h4.7a2 2 0 0 1 0 4H8.5v-4Z"
              fill="currentColor"
            />
          </svg>
        );
      case "shopeepay":
        return (
          <svg width={svgSize} height={svgSize} viewBox="0 0 24 24" fill="none">
            <path
              d="M5.5 8.5h13l-1 11.2a1.8 1.8 0 0 1-1.8 1.6H8.3a1.8 1.8 0 0 1-1.8-1.6l-1-11.2Z"
              fill="currentColor"
              fillOpacity="0.18"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinejoin="round"
            />
            <path
              d="M9 8.5V7a3 3 0 0 1 6 0v1.5"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
            />
            <path
              d="M14 12.2c-.6-.6-1.3-.8-2-.8-1.1 0-1.9.6-1.9 1.4 0 .9.8 1.2 1.9 1.5 1.1.3 2 .7 2 1.6 0 1-.9 1.6-2.1 1.6-.9 0-1.7-.3-2.2-.9"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
            />
          </svg>
        );
      case "beep":
        return (
          <svg width={svgSize} height={svgSize} viewBox="0 0 24 24" fill="none">
            <rect
              x="3"
              y="5.5"
              width="18"
              height="13"
              rx="3.2"
              fill="currentColor"
              fillOpacity="0.16"
              stroke="currentColor"
              strokeWidth="1.9"
            />
            <path
              d="M11 9.5a3.5 3.5 0 0 1 0 5M14 8a5.6 5.6 0 0 1 0 8"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
            />
            <circle cx="8" cy="12" r="1.4" fill="currentColor" />
          </svg>
        );
      case "coinjar":
        return (
          <svg width={svgSize} height={svgSize} viewBox="0 0 24 24" fill="none">
            <path
              d="M8 6.5h8l1.6 2.5a6.5 6.5 0 0 1 1 3.5V16a4 4 0 0 1-4 4H9.4a4 4 0 0 1-4-4v-3.5a6.5 6.5 0 0 1 1-3.5L8 6.5Z"
              fill="currentColor"
              fillOpacity="0.18"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinejoin="round"
            />
            <path
              d="M9 4h6"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
            />
            <circle cx="12" cy="13.5" r="2.2" fill="currentColor" />
          </svg>
        );
      case "card":
        return (
          <svg width={svgSize} height={svgSize} viewBox="0 0 24 24" fill="none">
            <rect
              x="2.8"
              y="5.2"
              width="18.4"
              height="13.6"
              rx="3.2"
              fill="currentColor"
              fillOpacity="0.16"
              stroke="currentColor"
              strokeWidth="1.9"
            />
            <path d="M3 10h18" stroke="currentColor" strokeWidth="2" />
            <rect x="6" y="13.5" width="4.5" height="2.2" rx="1" fill="currentColor" />
          </svg>
        );
      case "scholarship":
        return (
          <svg width={svgSize} height={svgSize} viewBox="0 0 24 24" fill="none">
            <path
              d="M12 4.5 21 9l-9 4.5L3 9l9-4.5Z"
              fill="currentColor"
              fillOpacity="0.2"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinejoin="round"
            />
            <path
              d="M6.5 11.2v4.6c0 1.4 2.5 2.7 5.5 2.7s5.5-1.3 5.5-2.7v-4.6"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
            />
          </svg>
        );
      case "bank":
        return (
          <svg width={svgSize} height={svgSize} viewBox="0 0 24 24" fill="none">
            <path
              d="M3.5 9.5 12 4.5l8.5 5H3.5Z"
              fill="currentColor"
              fillOpacity="0.22"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            <path
              d="M6.5 10v7.5M10.2 10v7.5M13.8 10v7.5M17.5 10v7.5M4 19.5h16"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
            />
          </svg>
        );
      case "cash":
      default:
        return (
          <svg width={svgSize} height={svgSize} viewBox="0 0 24 24" fill="none">
            <rect
              x="2.8"
              y="6"
              width="18.4"
              height="12"
              rx="3"
              fill="currentColor"
              fillOpacity="0.18"
              stroke="currentColor"
              strokeWidth="1.9"
            />
            <circle cx="12" cy="12" r="2.8" fill="currentColor" />
            <circle cx="6.5" cy="12" r="1" fill="currentColor" fillOpacity="0.6" />
            <circle cx="17.5" cy="12" r="1" fill="currentColor" fillOpacity="0.6" />
          </svg>
        );
    }
  };

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center ring-1 ring-inset ${boxClass} ${palette.bg} ${palette.text} ${palette.ring}`}
    >
      {renderGlyph()}
    </span>
  );
}
