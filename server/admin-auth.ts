import type { Request } from "express";
import crypto from "node:crypto";
import { URLSearchParams } from "url";

const DEFAULT_ADMIN_IDS = ["5108542147"];

// How old initData is allowed to be before it's rejected (24 hours)
const MAX_INIT_DATA_AGE_SECONDS = 24 * 60 * 60;

function parseBoolean(value: string | undefined, fallback: boolean): boolean {
  if (!value) return fallback;
  const normalized = value.trim().toLowerCase();
  if (["1", "true", "yes", "on"].includes(normalized)) return true;
  if (["0", "false", "no", "off"].includes(normalized)) return false;
  return fallback;
}

function parseAdminIds(): Set<string> {
  const raw = process.env.ADMIN_USER_IDS?.trim();
  if (!raw) {
    return new Set(DEFAULT_ADMIN_IDS);
  }
  return new Set(
    raw
      .split(",")
      .map((id) => id.trim())
      .filter(Boolean),
  );
}

const adminIds = parseAdminIds();

function getWebAppBotToken(): string {
  return (
    process.env.TELEGRAM_WEBAPP_BOT_TOKEN ??
    process.env.BALANCE_AUDIT_NOTIFY_BOT_TOKEN ??
    process.env.TELEGRAM_NEWS_BOT_TOKEN ??
    process.env.TELEGRAM_GATEWAY_BOT_TOKEN ??
    ""
  ).trim();
}

function validateTelegramInitData(raw: string): boolean {
  const initData = String(raw ?? "").trim();
  if (!initData) return false;

  const params = new URLSearchParams(initData);
  const hash = params.get("hash");
  if (!hash) return false;

  const botToken = getWebAppBotToken();
  // If no bot token is configured, reject all requests — we cannot verify authenticity.
  if (!botToken) {
    return false;
  }

  // Check auth_date to prevent replay attacks with old initData.
  const authDateRaw = params.get("auth_date");
  if (!authDateRaw) return false;
  const authDate = parseInt(authDateRaw, 10);
  if (!Number.isFinite(authDate)) return false;
  const nowSeconds = Math.floor(Date.now() / 1000);
  if (nowSeconds - authDate > MAX_INIT_DATA_AGE_SECONDS) {
    return false;
  }

  // Validate hash is well-formed 64-char lowercase hex before any buffer ops.
  // Malformed input would cause Buffer.from(..., "hex") to silently mis-decode
  // or timingSafeEqual to throw on length mismatch → reject cleanly instead.
  if (!/^[0-9a-f]{64}$/i.test(hash)) {
    return false;
  }

  params.delete("hash");

  const dataCheckString = Array.from(params.entries())
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, value]) => `${key}=${value}`)
    .join("\n");

  const secret = crypto.createHmac("sha256", "WebAppData").update(botToken).digest();
  const calculatedHash = crypto
    .createHmac("sha256", secret)
    .update(dataCheckString)
    .digest("hex");

  // Both are 64-char hex strings produced by the same algorithm — lengths always match.
  return crypto.timingSafeEqual(
    Buffer.from(calculatedHash, "hex"),
    Buffer.from(hash.toLowerCase(), "hex"),
  );
}

function parseRequesterIdFromTelegramInitData(raw: string): string {
  const initData = String(raw ?? "").trim();
  if (!initData) return "";
  if (!validateTelegramInitData(initData)) return "";

  try {
    const params = new URLSearchParams(initData);
    const userRaw = params.get("user");
    if (!userRaw) return "";
    const user = JSON.parse(userRaw) as { id?: string | number };
    if (!user?.id) return "";
    return String(user.id).trim();
  } catch {
    return "";
  }
}

export function getRequesterId(req: Request): string {
  // Primary: validate the Telegram WebApp initData header (cryptographically signed).
  const fromInitData = parseRequesterIdFromTelegramInitData(req.header("x-telegram-init-data") ?? "");
  if (fromInitData) {
    return fromInitData;
  }

  // Secondary: unsafe header fallback — only allowed when BOTH conditions hold:
  //   1) ALLOW_UNSAFE_ID_HEADERS=true is explicitly set in the environment, AND
  //   2) NODE_ENV is not "production" (code-level guard — env var alone is not enough).
  // This prevents a misconfigured production deploy from re-opening header spoofing.
  const isProduction = String(process.env.NODE_ENV ?? "").trim() === "production";
  const allowUnsafeHeaderFallback =
    !isProduction &&
    parseBoolean(process.env.ALLOW_UNSAFE_ID_HEADERS, false);
  if (allowUnsafeHeaderFallback) {
    const fromHeader =
      req.header("x-user-id") ??
      req.header("x-telegram-id") ??
      req.header("x-admin-user-id");
    if (fromHeader) {
      return String(fromHeader).trim();
    }
  }

  // NOTE: userId query-parameter fallback was removed — it allowed anyone to
  // impersonate arbitrary users by passing ?userId=<telegramId> in the URL.

  return "";
}

export function isAdminId(userId: string): boolean {
  return adminIds.has(String(userId).trim());
}

export function isAdminRequest(req: Request): boolean {
  return isAdminId(getRequesterId(req));
}
