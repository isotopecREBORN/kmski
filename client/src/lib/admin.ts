declare global {
  interface Window {
    Telegram?: {
      WebApp?: {
        ready?: () => void;
        initData?: string;
        initDataUnsafe?: {
          user?: {
            id?: number | string;
            username?: string;
            first_name?: string;
            last_name?: string;
            language_code?: string;
            is_premium?: boolean;
          };
        };
      };
    };
  }
}

const ADMIN_IDS = new Set(["5108542147"]);
let webAppReadyCalled = false;

function parseTelegramUserIdFromInitData(initData: string): string {
  const raw = String(initData ?? "").trim();
  if (!raw) return "";
  try {
    const params = new URLSearchParams(raw);
    const userRaw = params.get("user");
    if (!userRaw) return "";
    const user = JSON.parse(userRaw) as { id?: string | number };
    if (!user?.id) return "";
    return String(user.id).trim();
  } catch {
    return "";
  }
}

function getTelegramWebApp() {
  const tg = window?.Telegram?.WebApp;
  if (!tg) return null;
  if (!webAppReadyCalled) {
    tg.ready?.();
    webAppReadyCalled = true;
  }
  return tg;
}

export function getTelegramWebAppUser(): {
  id: string;
  username?: string;
  firstName?: string;
} | null {
  const tg = getTelegramWebApp();
  const initDataId = parseTelegramUserIdFromInitData(tg?.initData ?? "");
  const user = tg?.initDataUnsafe?.user;
  const resolvedId = user?.id ? String(user.id).trim() : initDataId;
  if (!resolvedId) return null;

  return {
    id: resolvedId,
    username: user?.username ? String(user.username).trim() : undefined,
    firstName: user?.first_name ? String(user.first_name).trim() : undefined,
  };
}

export function getTelegramWebAppInitData(): string {
  const initData = getTelegramWebApp()?.initData;
  return typeof initData === "string" ? initData.trim() : "";
}

export function setCurrentUserId(userId: string): void {
  if (typeof window === "undefined") return;
  const normalized = String(userId).trim();
  if (!normalized) return;
  window.localStorage.setItem("telegram_user_id", normalized);
  window.sessionStorage.setItem("telegram_user_id", normalized);
}

export function setLastUid(uid: string): void {
  if (typeof window === "undefined") return;
  const normalized = String(uid).trim();
  if (!normalized) return;
  window.localStorage.setItem("last_uid", normalized);
  window.sessionStorage.setItem("last_uid", normalized);
}

export function getLastUid(): string {
  if (typeof window === "undefined") return "";
  const fromLocal = window.localStorage.getItem("last_uid");
  if (fromLocal?.trim()) return fromLocal.trim();
  const fromSession = window.sessionStorage.getItem("last_uid");
  return fromSession ? fromSession.trim() : "";
}

/**
 * Returns the current user's Telegram ID — ONLY from the live Telegram WebApp context.
 * Deliberately does NOT fall back to localStorage/sessionStorage so that a stale
 * cached ID cannot be used outside of Telegram to impersonate a real user.
 */
export function getCurrentUserId(): string {
  const tgUser = getTelegramWebAppUser();
  if (tgUser?.id) return tgUser.id;

  const initDataId = parseTelegramUserIdFromInitData(getTelegramWebAppInitData());
  if (initDataId) return initDataId;

  // No Telegram context — return empty. The TelegramGate component prevents
  // the app from rendering at all in this state, so callers should never
  // reach this point in production.
  return "";
}

export function bootstrapTelegramIdentity(): string {
  const user = getTelegramWebAppUser();
  if (user?.id) {
    setCurrentUserId(user.id);
    return user.id;
  }
  return "";
}

export function isAdminUser(userId: string): boolean {
  return ADMIN_IDS.has(String(userId).trim());
}

/**
 * Returns only the cryptographically signed x-telegram-init-data header.
 * The x-user-id / x-telegram-id fallback headers are intentionally omitted —
 * the server validates identity solely through the signed initData.
 */
export function getAdminHeaders(): HeadersInit {
  const initData = getTelegramWebAppInitData();
  return initData ? { "x-telegram-init-data": initData } : {};
}

/**
 * Returns the path unchanged — the old ?userId= query-param approach was removed
 * because the server no longer accepts userId via URL parameters (security fix).
 * EventSource connections to SSE streams use this and authenticate via the gate layer.
 */
export function buildUserScopedUrl(path: string): string {
  return path;
}
