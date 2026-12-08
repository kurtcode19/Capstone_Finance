import { isValid, parseISO } from "date-fns";

export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
export const VALID_WALLETS = new Set(["cash", "gcash", "maya", "bank"]);
export const VALID_CYCLES = new Set(["weekly", "biweekly", "monthly"]);
export const VALID_SPLIT_MODES = new Set(["equal_goal", "fixed_periodic"]);

const MANILA_DATE_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Manila",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function getTodayInManila(): string {
  return MANILA_DATE_FORMATTER.format(new Date());
}

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function isValidDateStr(raw: string): boolean {
  return DATE_REGEX.test(raw) && isValid(parseISO(raw));
}

export function isSafeHttpUrl(raw: string): boolean {
  if (!raw) return true;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function parsePositiveId(raw: unknown): number | null {
  const id = Number(raw);
  return Number.isInteger(id) && id > 0 ? id : null;
}
