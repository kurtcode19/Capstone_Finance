import { format } from "date-fns";

export interface ClientParsedReceipt {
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
  const currencyMatch = text.match(
    /(?:PHP|Php|₱|P)\s*([0-9]{1,3}(?:,[0-9]{3})*(?:\.[0-9]{1,2})?|[0-9]+(?:\.[0-9]{1,2})?)/i
  );
  if (currencyMatch) {
    const val = parseFloat(currencyMatch[1].replace(/,/g, ""));
    if (Number.isFinite(val) && val > 0) return Math.round(val * 100) / 100;
  }
  const fallbackMatch = text.match(
    /\b([0-9]{1,3}(?:,[0-9]{3})*\.[0-9]{2}|[0-9]{1,6}(?:\.[0-9]{1,2})?)\b/
  );
  if (fallbackMatch) {
    const val = parseFloat(fallbackMatch[1].replace(/,/g, ""));
    if (Number.isFinite(val) && val > 0 && val <= 1_000_000) {
      return Math.round(val * 100) / 100;
    }
  }
  return null;
}

function extractDate(text: string, fallbackDate: string): string {
  const iso = text.match(/\b(20\d{2})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])\b/);
  if (iso) return iso[0];

  const slash = text.match(/\b(0?[1-9]|1[0-2])\/(0?[1-9]|[12]\d|3[01])\/(20\d{2})\b/);
  if (slash) {
    return `${slash[3]}-${slash[1].padStart(2, "0")}-${slash[2].padStart(2, "0")}`;
  }
  return fallbackDate;
}

function extractMerchantNote(text: string, type: "allowance" | "expense"): string {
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

export function parseClientReceiptText(rawText: string): ClientParsedReceipt | null {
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

  const today = format(new Date(), "yyyy-MM-dd");
  return {
    type,
    amount,
    walletHint,
    category,
    date: extractDate(text, today),
    note: extractMerchantNote(text, type),
  };
}

function splitCsvLine(line: string): string[] {
  const cols: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      cols.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  cols.push(cur.trim());
  return cols;
}

export function parseStatementCsv(csvText: string): ClientParsedReceipt[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const headerCols = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
  const dateIdx = headerCols.findIndex((h) => h.includes("date"));
  const descIdx = headerCols.findIndex(
    (h) =>
      h.includes("desc") ||
      h.includes("note") ||
      h.includes("merchant") ||
      h.includes("particular") ||
      h.includes("detail")
  );
  const amountIdx = headerCols.findIndex((h) => h.includes("amount"));
  const debitIdx = headerCols.findIndex(
    (h) => h.includes("debit") || h.includes("out") || h.includes("withdraw")
  );
  const creditIdx = headerCols.findIndex(
    (h) => h.includes("credit") || h.includes("in") || h.includes("deposit")
  );
  const typeIdx = headerCols.findIndex((h) => h.includes("type"));
  const catIdx = headerCols.findIndex((h) => h.includes("categ"));

  const today = format(new Date(), "yyyy-MM-dd");
  const results: ClientParsedReceipt[] = [];

  for (let i = 1; i < Math.min(lines.length, 101); i++) {
    const cols = splitCsvLine(lines[i]);
    const cleanNum = (raw: string | undefined) => {
      if (!raw) return NaN;
      return parseFloat(raw.replace(/[₱$,\sPHPphp]/g, ""));
    };

    let amount = 0;
    let type: "allowance" | "expense" = "expense";

    if (amountIdx >= 0) {
      const val = cleanNum(cols[amountIdx]);
      if (!Number.isFinite(val) || val === 0) continue;
      if (val > 0) {
        const typeStr = typeIdx >= 0 ? (cols[typeIdx] || "").toLowerCase() : "";
        type =
          typeStr.includes("allow") ||
          typeStr.includes("in") ||
          typeStr.includes("credit")
            ? "allowance"
            : "expense";
        amount = Math.round(Math.abs(val) * 100) / 100;
      } else {
        type = "expense";
        amount = Math.round(Math.abs(val) * 100) / 100;
      }
    } else if (debitIdx >= 0 || creditIdx >= 0) {
      const deb = debitIdx >= 0 ? cleanNum(cols[debitIdx]) : NaN;
      const cred = creditIdx >= 0 ? cleanNum(cols[creditIdx]) : NaN;
      if (Number.isFinite(cred) && cred > 0) {
        type = "allowance";
        amount = Math.round(cred * 100) / 100;
      } else if (Number.isFinite(deb) && deb > 0) {
        type = "expense";
        amount = Math.round(deb * 100) / 100;
      } else {
        continue;
      }
    } else {
      continue;
    }

    const note = (descIdx >= 0 ? cols[descIdx] : "") || "Imported entry";
    const date = extractDate(dateIdx >= 0 ? cols[dateIdx] || "" : "", today);
    let category =
      catIdx >= 0 && cols[catIdx]
        ? cols[catIdx]
        : type === "allowance"
          ? "Allowance"
          : "Personal";
    if (category === "Personal" && type === "expense") {
      for (const c of CATEGORY_HINTS) {
        if (c.pattern.test(note)) {
          category = c.category;
          break;
        }
      }
    }

    results.push({
      type,
      amount,
      walletHint: null,
      category,
      date,
      note: note.slice(0, 120),
    });
  }

  return results;
}
