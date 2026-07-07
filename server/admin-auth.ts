import type { Request } from "express";
import crypto from "node:crypto";
import { URLSearchParams } from "url";

const DEFAULT_ADMIN_IDS = ["5108542147"];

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
  if (!botToken) {
    return true;
  }

  params.delete("hash");

  const dataCheckString = Array.from(params.entries())
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, value]) => `${key}=${value}`)
    .join("\n");

  const secret = crypto.createHmac("sha256", "WebAppData").update(botToken).digest();
  const calculatedHash = crypto.createHmac("sha256", secret).update(dataCheckString).digest("hex");
  if (hash.length !== calculatedHash.length) {
    return false;
  }

  return crypto.timingSafeEqual(Buffer.from(calculatedHash, "hex"), Buffer.from(hash, "hex"));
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
  const fromInitData = parseRequesterIdFromTelegramInitData(req.header("x-telegram-init-data") ?? "");
  if (fromInitData) {
    return fromInitData;
  }

  const allowUnsafeHeaderFallback = parseBoolean(
    process.env.ALLOW_UNSAFE_ID_HEADERS,
    String(process.env.NODE_ENV ?? "").trim() !== "production",
  );
  if (allowUnsafeHeaderFallback) {
    const fromHeader =
      req.header("x-user-id") ??
      req.header("x-telegram-id") ??
      req.header("x-admin-user-id");
    if (fromHeader) {
      return String(fromHeader).trim();
    }
  }

  const fromQuery = req.query.userId;
  if (typeof fromQuery === "string") {
    return fromQuery.trim();
  }
  return "";
}

export function isAdminId(userId: string): boolean {
  return adminIds.has(String(userId).trim());
}

export function isAdminRequest(req: Request): boolean {
  return isAdminId(getRequesterId(req));
}
