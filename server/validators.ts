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

/** Convert peso float into exact integer centavos to avoid IEEE-754 drift. */
export function toCentavos(pesos: number): number {
  return Math.round((pesos + Number.EPSILON) * 100);
}

/** Convert integer centavos back to a clean 2-decimal peso number. */
export function fromCentavos(centavos: number): number {
  return Math.round(centavos) / 100;
}

export function roundMoney(value: number): number {
  return fromCentavos(toCentavos(value));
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

export function parsePagination(query: Record<string, unknown>): {
  limit: number | null;
  offset: number;
} {
  const rawLimit = query.limit;
  const rawOffset = query.offset;
  let limit: number | null = null;
  if (rawLimit !== undefined && rawLimit !== "") {
    const parsed = Number(rawLimit);
    if (Number.isInteger(parsed) && parsed > 0) {
      limit = Math.min(500, parsed);
    }
  }
  let offset = 0;
  if (rawOffset !== undefined && rawOffset !== "") {
    const parsed = Number(rawOffset);
    if (Number.isInteger(parsed) && parsed >= 0) {
      offset = parsed;
    }
  }
  return { limit, offset };
}
