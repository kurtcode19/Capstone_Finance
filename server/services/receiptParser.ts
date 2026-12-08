import { getTodayInManila, roundMoney } from "../validators.js";

export interface ParsedReceipt {
  type: "allowance" | "expense";
  amount: number;
  walletHint: string | null;
  category: string;
  date: string;
  note: string;
}

const WALLET_HINTS: { pattern: RegExp; hint: string }[] = [
  { pattern: /\bgcash\b/i, hint: "gcash" },
  { pattern: /\bmaya\b|\bpaymaya\b/i, hint: "maya" },
  { pattern: /\bgotyme\b/i, hint: "gotyme" },
  { pattern: /\bseabank\b/i, hint: "seabank" },
  { pattern: /\bbpi\b/i, hint: "bpi" },
  { pattern: /\bbdo\b/i, hint: "bdo" },
  { pattern: /\bunionbank\b|\bubp\b/i, hint: "unionbank" },
  { pattern: /\bshopeepay\b/i, hint: "shopeepay" },
  { pattern: /\bbeep\b/i, hint: "beep" },
  { pattern: /\bcash\b/i, hint: "cash" },
  { pattern: /\bbank\b|\binstapay\b|\bpesonet\b/i, hint: "bank" },
];

const INFLOW_PATTERN =
  /\b(received|credited|cash\s*in|deposited|deposit|allowance|refund|rebate|you got|sent you|incoming|topped up)\b/i;

const CATEGORY_HINTS: { pattern: RegExp; category: string }[] = [
  {
    pattern:
      /\b(jollibee|mcdo|mcdonald|starbucks|coffee|milk\s*tea|grabfood|foodpanda|kfc|chowking|mang inasal|7-?eleven|ministop|uncle john|bakery|lunch|dinner|breakfast|cafe|snack|canteen|cafeteria)\b/i,
    category: "Food & Coffee",
  },
  {
    pattern:
      /\b(grab\b|angkas|joyride|move\s*it|jeep|bus|lrt|mrt|beep|fare|commute|tricycle|taxi|gas|fuel)\b/i,
    category: "Commute & Rides",
  },
  {
    pattern:
      /\b(tuition|bookstore|national book|photocopy|print|printing|notebook|school|university|college|lab\s*fee|library)\b/i,
    category: "School & Books",
  },
  {
    pattern:
      /\b(rent|dorm|boarding|meralco|maynilad|manila water|electric|water bill|laundry|grocer|supermarket|puregold|sm hypermarket|robinsons)\b/i,
    category: "Dorm & Bills",
  },
  {
    pattern:
      /\b(globe|smart|dito|tnt|tm|load|prepaid|giga|go\+|fiber|pldt|converge|wifi|internet|data)\b/i,
    category: "Mobile & WiFi",
  },
  {
    pattern:
      /\b(spotify|netflix|youtube|apple|icloud|google one|canva|chatgpt|notion|disney|steam|valorant|mlbb|codm)\b/i,
    category: "Subscriptions",
  },
  {
    pattern: /\b(cinema|movie|bowling|karaoke|ktv|arcade|hangout|party|bar|concert)\b/i,
    category: "Hangouts & Fun",
  },
];

function extractAmount(text: string): number | null {
  // Prioritize explicit currency amounts like PHP 145.00, Php 1,250.50, ₱350, P 200.00
  const currencyMatch = text.match(
    /(?:PHP|Php|₱|P)\s*([0-9]{1,3}(?:,[0-9]{3})*(?:\.[0-9]{1,2})?|[0-9]+(?:\.[0-9]{1,2})?)/i
  );
  if (currencyMatch) {
    const val = parseFloat(currencyMatch[1].replace(/,/g, ""));
    if (Number.isFinite(val) && val > 0) return roundMoney(val);
  }

  // Fallback: standalone decimal number (avoid matching long reference numbers)
  const fallbackMatch = text.match(
    /\b([0-9]{1,3}(?:,[0-9]{3})*\.[0-9]{2}|[0-9]{1,6}(?:\.[0-9]{1,2})?)\b/
  );
  if (fallbackMatch) {
    const val = parseFloat(fallbackMatch[1].replace(/,/g, ""));
    if (Number.isFinite(val) && val > 0 && val <= 1_000_000) {
      return roundMoney(val);
    }
  }
  return null;
}

function extractDate(text: string, fallbackDate: string): string {
  // ISO YYYY-MM-DD
  const iso = text.match(/\b(20\d{2})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])\b/);
  if (iso) return iso[0];

  // MM/DD/YYYY
  const slash = text.match(/\b(0?[1-9]|1[0-2])\/(0?[1-9]|[12]\d|3[01])\/(20\d{2})\b/);
  if (slash) {
    const mm = slash[1].padStart(2, "0");
    const dd = slash[2].padStart(2, "0");
    return `${slash[3]}-${mm}-${dd}`;
  }

  return fallbackDate;
}

function extractMerchantNote(text: string, type: "allowance" | "expense"): string {
  // Look for "to <Merchant>", "at <Merchant>", "from <Sender>"
  const patterns =
    type === "allowance"
      ? [
          /\bfrom\s+([A-Za-z0-9 &.'\-/]{2,45}?)(?:\s+on\b|\s+via\b|\s+with\b|\s+Ref|\.|,|$)/i,
        ]
      : [
          /\b(?:to|at|for)\s+([A-Za-z0-9 &.'\-/]{2,45}?)(?:\s+on\b|\s+via\b|\s+with\b|\s+Ref|\.|,|$)/i,
        ];

  for (const rx of patterns) {
    const m = text.match(rx);
    if (m && m[1]) {
      const cleaned = m[1].trim().replace(/\s+/g, " ");
      if (cleaned.length >= 2 && !/^(your|the|a|an)$/i.test(cleaned)) {
        return cleaned.slice(0, 120);
      }
    }
  }

  return text.replace(/\s+/g, " ").trim().slice(0, 120);
}

export function parseReceiptText(
  rawText: string,
  defaultDate: string = getTodayInManila()
): ParsedReceipt | null {
  const text = rawText.trim();
  if (!text) return null;

  const amount = extractAmount(text);
  if (!amount) return null;

  const type: "allowance" | "expense" = INFLOW_PATTERN.test(text)
    ? "allowance"
    : "expense";

  let walletHint: string | null = null;
  for (const w of WALLET_HINTS) {
    if (w.pattern.test(text)) {
      walletHint = w.hint;
      break;
    }
  }

  let category = type === "allowance" ? "Allowance" : "Personal";
  if (type === "expense") {
    for (const c of CATEGORY_HINTS) {
      if (c.pattern.test(text)) {
        category = c.category;
        break;
      }
    }
  }

  const date = extractDate(text, defaultDate);
  const note = extractMerchantNote(text, type);

  return {
    type,
    amount,
    walletHint,
    category,
    date,
    note,
  };
}
