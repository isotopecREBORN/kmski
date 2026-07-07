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

function readStorage(key: string): string {
  if (typeof window === "undefined") return "";

  const fromLocal = window.localStorage.getItem(key);
  if (fromLocal && fromLocal.trim()) {
    return fromLocal.trim();
  }

  const fromSession = window.sessionStorage.getItem(key);
  return fromSession ? fromSession.trim() : "";
}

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

function writeStorage(key: string, value: string): void {
  if (typeof window === "undefined") return;
  const normalized = String(value).trim();
  if (!normalized) return;

  window.localStorage.setItem(key, normalized);
  window.sessionStorage.setItem(key, normalized);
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
  writeStorage("telegram_user_id", userId);
  writeStorage("current_user_id", userId);
}

export function setLastUid(uid: string): void {
  writeStorage("last_uid", uid);
}

export function getLastUid(): string {
  return readStorage("last_uid");
}

export function getCurrentUserId(): string {
  const tgUser = getTelegramWebAppUser();
  if (tgUser?.id) {
    setCurrentUserId(tgUser.id);
    return tgUser.id;
  }

  const initDataId = parseTelegramUserIdFromInitData(getTelegramWebAppInitData());
  if (initDataId) {
    setCurrentUserId(initDataId);
    return initDataId;
  }

  const fromSession = readStorage("telegram_user_id") || readStorage("current_user_id");

  return String(fromSession).trim();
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

export function getAdminHeaders(): HeadersInit {
  const initData = getTelegramWebAppInitData();
  const initDataId = parseTelegramUserIdFromInitData(initData);
  const fallbackUserId = readStorage("telegram_user_id") || readStorage("current_user_id");
  const userId = initDataId || getTelegramWebAppUser()?.id || fallbackUserId || "";
  return {
    ...(userId ? { "x-user-id": userId, "x-telegram-id": userId } : {}),
    ...(initData ? { "x-telegram-init-data": initData } : {}),
  };
}

export function buildUserScopedUrl(path: string): string {
  if (typeof window === "undefined") return path;

  const url = new URL(path, window.location.origin);
  const userId = getCurrentUserId();

  if (userId) {
    url.searchParams.set("userId", userId);
  }

  return url.toString();
}
