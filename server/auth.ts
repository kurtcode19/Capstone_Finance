import crypto from "crypto";
import { promisify } from "util";
import jwt from "jsonwebtoken";
import type { Request, Response, NextFunction } from "express";
import { getDb } from "./db.js";

const scryptAsync = promisify(crypto.scrypt);

export const AUTH_COOKIE_NAME = "cf_session";
const TOKEN_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days
export const MAX_PASSWORD_LENGTH = 128;

// Precomputed dummy salt so non-existent email logins spend equal scrypt time
const DUMMY_SALT = "00000000000000000000000000000000";

export interface AuthUser {
  id: number;
  email: string;
  tokenVersion: number;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthUser;
}

let cachedDevSecret: string | null = null;

function getJwtSecret(): string {
  const envSecret = process.env.JWT_SECRET?.trim();
  if (envSecret && envSecret.length >= 16) {
    return envSecret;
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "JWT_SECRET (at least 16 characters) is required in production."
    );
  }

  if (!cachedDevSecret) {
    cachedDevSecret = "dev-only-capstone-finance-secret-change-in-prod";
    console.warn(
      "[auth] JWT_SECRET not set; using development fallback secret."
    );
  }
  return cachedDevSecret;
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = (await scryptAsync(password, salt, 64)) as Buffer;
  return `${salt}:${derived.toString("hex")}`;
}

export async function verifyPassword(
  password: string,
  storedHash: string
): Promise<boolean> {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const derived = (await scryptAsync(password, salt, 64)) as Buffer;
  const storedKey = Buffer.from(keyHex, "hex");
  if (derived.length !== storedKey.length) return false;
  return crypto.timingSafeEqual(derived, storedKey);
}

export async function verifyDummyPassword(password: string): Promise<void> {
  await scryptAsync(password.slice(0, MAX_PASSWORD_LENGTH), DUMMY_SALT, 64);
}

export function signAuthToken(user: AuthUser): string {
  return jwt.sign(
    { sub: user.id, email: user.email, tv: user.tokenVersion },
    getJwtSecret(),
    { algorithm: "HS256", expiresIn: TOKEN_TTL_SECONDS }
  );
}

export function verifyAuthToken(token: string): AuthUser | null {
  try {
    const payload = jwt.verify(token, getJwtSecret(), {
      algorithms: ["HS256"],
    }) as jwt.JwtPayload;
    const id = Number(payload.sub);
    const email = typeof payload.email === "string" ? payload.email : "";
    const tv =
      typeof payload.tv === "number" && Number.isInteger(payload.tv)
        ? payload.tv
        : 1;
    if (!Number.isInteger(id) || !email) return null;
    return { id, email, tokenVersion: tv };
  } catch {
    return null;
  }
}

export function setAuthCookie(res: Response, user: AuthUser): void {
  const token = signAuthToken(user);
  const isProd = process.env.NODE_ENV === "production";
  res.cookie(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax",
    maxAge: TOKEN_TTL_SECONDS * 1000,
    path: "/",
  });
}

export function clearAuthCookie(res: Response): void {
  const isProd = process.env.NODE_ENV === "production";
  res.clearCookie(AUTH_COOKIE_NAME, {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax",
    path: "/",
  });
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const token = req.cookies?.[AUTH_COOKIE_NAME];
  if (!token || typeof token !== "string") {
    res.status(401).json({ error: "Authentication required" });
    return;
  }

  const user = verifyAuthToken(token);
  if (!user) {
    clearAuthCookie(res);
    res.status(401).json({ error: "Invalid or expired session" });
    return;
  }

  try {
    const db = getDb();
    const resUser = await db.execute({
      sql: "SELECT token_version FROM users WHERE id = ?",
      args: [user.id],
    });
    if (resUser.rows.length === 0) {
      clearAuthCookie(res);
      res.status(401).json({ error: "Session is no longer valid" });
      return;
    }
    const currentVersion = Number(resUser.rows[0].token_version ?? 1);
    if (currentVersion !== user.tokenVersion) {
      clearAuthCookie(res);
      res.status(401).json({ error: "Session was revoked. Please sign in again." });
      return;
    }
  } catch (err) {
    console.error("Auth version check error:", err);
    res.status(503).json({ error: "Authentication service unavailable" });
    return;
  }

  req.user = user;
  next();
}

export function createRateLimiter({
  windowMs,
  max,
  message,
}: {
  windowMs: number;
  max: number;
  message: string;
}) {
  const buckets = new Map<string, { count: number; resetAt: number }>();

  return (req: Request, res: Response, next: NextFunction): void => {
    if (process.env.DISABLE_RATE_LIMIT === "1") {
      next();
      return;
    }

    const now = Date.now();
    if (buckets.size > 1000) {
      for (const [k, v] of buckets) {
        if (v.resetAt <= now) buckets.delete(k);
      }
    }

    const ip =
      (typeof req.ip === "string" && req.ip) ||
      req.socket.remoteAddress ||
      "unknown";
    const key = `${ip}:${req.path}`;
    const current = buckets.get(key);

    if (!current || current.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }

    if (current.count >= max) {
      const retryAfterSec = Math.max(
        1,
        Math.ceil((current.resetAt - now) / 1000)
      );
      res.setHeader("Retry-After", String(retryAfterSec));
      res.status(429).json({ error: message });
      return;
    }

    current.count += 1;
    next();
  };
}
