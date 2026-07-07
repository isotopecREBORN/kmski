import { firestore } from "./firebase";
import { checkUidStatus } from "./telegram";
import { log } from "./index";
import { PE, pe } from "./telegram-premium";

const MSK_OFFSET_MS = 3 * 60 * 60 * 1000;
const VERIFIED_USERS_COLLECTION = "verified_users";
const MIN_REQUIRED_BALANCE = Number(process.env.MIN_REQUIRED_BALANCE ?? 10);
const CHANNEL_ID =
  process.env.BALANCE_AUDIT_CHANNEL_ID ??
  process.env.TELEGRAM_NEWS_CHANNEL_ID ??
  "-1003217608026";
const LOG_CHANNEL_ID = process.env.BALANCE_AUDIT_LOG_CHANNEL_ID ?? "-1003783582583";
const BOT_TOKENS = [
  process.env.BALANCE_AUDIT_LOG_BOT_TOKEN,
  process.env.BALANCE_AUDIT_NOTIFY_BOT_TOKEN,
  process.env.TELEGRAM_NEWS_BOT_TOKEN,
  process.env.TELEGRAM_GATEWAY_BOT_TOKEN,
]
  .filter((value): value is string => Boolean(value && value.trim()))
  .map((value) => value.trim());
const AUDIT_ENABLED = (process.env.BALANCE_AUDIT_ENABLED ?? "true").toLowerCase() !== "false";
const STEP_DELAY_MS = Number(process.env.BALANCE_AUDIT_STEP_DELAY_MS ?? 1200);
const USER_NOTIFY_COOLDOWN_MS = Math.max(
  60_000,
  Number(process.env.BALANCE_USER_NOTIFY_COOLDOWN_MS ?? 30 * 60 * 1000),
);

type UserNotifyKind = "low_balance" | "access_restored" | "session_expired";

const balanceCheckLocks = new Map<string, Promise<{ allowed: boolean; balance: number; notified: UserNotifyKind | null }>>();

type BalanceCheckSource = "audit" | "manual" | "session";

type AuditLogLevel = "ok" | "info" | "warn" | "alert";

type AuditLogEvent = {
  level: AuditLogLevel;
  title: string;
  uid?: string;
  telegramId?: string;
  balance?: number;
  reason?: string;
  source?: BalanceCheckSource | string;
  details?: string[];
};

function toMoscowNow(base = new Date()): Date {
  return new Date(base.getTime() + MSK_OFFSET_MS);
}

function getDelayUntilNextMoscowMidnight(now = new Date()): number {
  const moscow = toMoscowNow(now);
  const nextMidnightUtcMs =
    Date.UTC(moscow.getUTCFullYear(), moscow.getUTCMonth(), moscow.getUTCDate() + 1, 0, 0, 0) - MSK_OFFSET_MS;
  return Math.max(1000, nextMidnightUtcMs - now.getTime());
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function formatAuditSource(source?: BalanceCheckSource | string): string | null {
  if (!source) return null;
  if (source === "manual") return "ручная проверка";
  if (source === "audit") return "ежедневный аудит";
  if (source === "session") return "проверка сессии";
  return String(source);
}

function formatAuditTime(base = new Date()): string {
  const moscow = toMoscowNow(base);
  return moscow.toLocaleString("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}

function formatAuditEvent(event: AuditLogEvent): string {
  const labelMap: Record<AuditLogLevel, string> = {
    ok: "✅ [OK]",
    info: "ℹ️ [INFO]",
    warn: "⚠️ [WARN]",
    alert: "🚨 [ALERT]",
  };

  const lines: string[] = [];
  const title = `${labelMap[event.level]} ${event.title}`;
  lines.push(`<b>${escapeHtml(title)}</b>`);

  const uid = event.uid?.trim() || "-";
  const telegramId = event.telegramId?.trim() || "-";
  lines.push(`UID: <code>${escapeHtml(uid)}</code>`);
  lines.push(`TG: <code>${escapeHtml(telegramId)}</code>`);

  if (typeof event.balance === "number" && Number.isFinite(event.balance)) {
    lines.push(`Баланс: <b>$${event.balance.toFixed(2)}</b>`);
  }

  if (event.reason) {
    lines.push(`Причина: ${escapeHtml(event.reason)}`);
  }

  const source = formatAuditSource(event.source);
  if (source) {
    lines.push(`Источник: ${escapeHtml(source)}`);
  }

  if (event.details && event.details.length > 0) {
    lines.push("Детали:");
    event.details.forEach((item) => {
      lines.push(`- ${escapeHtml(item)}`);
    });
  }

  lines.push(`Время: ${escapeHtml(formatAuditTime())} МСК`);
  return lines.join("\n");
}

async function botApiCall(
  method: string,
  payload: Record<string, unknown>,
  token: string,
): Promise<boolean> {
  try {
    const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = (await response.json()) as { ok: boolean; description?: string };
    if (!data.ok) {
      log(`Bot API ${method} error: ${String(data.description ?? "unknown")}`, "balance-audit");
      return false;
    }
    return true;
  } catch (error) {
    log(`Bot API ${method} failed: ${String(error)}`, "balance-audit");
    return false;
  }
}

async function botApiCallAnyToken(method: string, payload: Record<string, unknown>): Promise<boolean> {
  if (BOT_TOKENS.length === 0) return false;
  for (const token of BOT_TOKENS) {
    const ok = await botApiCall(method, payload, token);
    if (ok) return true;
  }
  return false;
}

export async function sendBalanceAuditLog(event: AuditLogEvent): Promise<void> {
  if (BOT_TOKENS.length === 0) {
    log("No Telegram bot tokens configured for balance audit logs", "balance-audit");
    return;
  }
  const message = formatAuditEvent(event);
  const chatIds = [LOG_CHANNEL_ID, CHANNEL_ID].filter(Boolean);
  const uniqueChatIds = Array.from(new Set(chatIds));
  for (const chatId of uniqueChatIds) {
    const delivered = await botApiCallAnyToken("sendMessage", {
      chat_id: chatId,
      text: message,
      parse_mode: "HTML",
      disable_web_page_preview: true,
    });
    if (!delivered) {
      log(`Failed to deliver balance audit log to chat ${chatId}`, "balance-audit");
    }
  }
}

async function shouldSendUserNotify(
  uid: string,
  telegramId: string,
  kind: UserNotifyKind,
): Promise<boolean> {
  const docRef = firestore.collection(VERIFIED_USERS_COLLECTION).doc(uid);
  const snap = await docRef.get();
  const current = snap.exists ? (snap.data() as Record<string, unknown>) : {};
  const lastKind = String(current.lastUserNotifyKind ?? "");
  const lastAtRaw = current.lastUserNotifyAt;
  const lastAt =
    lastAtRaw instanceof Date
      ? lastAtRaw
      : typeof lastAtRaw === "object" && lastAtRaw && "toDate" in lastAtRaw
        ? (lastAtRaw as { toDate: () => Date }).toDate()
        : null;

  if (lastKind === kind && lastAt && Date.now() - lastAt.getTime() < USER_NOTIFY_COOLDOWN_MS) {
    return false;
  }

  if (
    kind === "low_balance" &&
    lastKind === "access_restored" &&
    lastAt &&
    Date.now() - lastAt.getTime() < 5 * 60 * 1000
  ) {
    return false;
  }

  if (
    kind === "access_restored" &&
    lastKind === "low_balance" &&
    lastAt &&
    Date.now() - lastAt.getTime() < 2 * 60 * 1000
  ) {
    return false;
  }

  await docRef.set(
    {
      lastUserNotifyKind: kind,
      lastUserNotifyAt: new Date(),
      lastUserNotifyTelegramId: telegramId,
      updatedAt: new Date(),
    },
    { merge: true },
  );
  return true;
}

async function notifyLowBalance(telegramId: string, balance: number, uid: string) {
  if (!(await shouldSendUserNotify(uid, telegramId, "low_balance"))) return;

  const text =
    `<b>${pe(PE.lockClosed, "🔒")} Доступ к Kamski Trade временно приостановлен</b>\n\n` +
    `${pe(PE.wallet, "👛")} Ваш текущий баланс: <b>$${balance.toFixed(2)}</b>\n` +
    `${pe(PE.money, "🪙")} Минимальный баланс для доступа: <b>$${MIN_REQUIRED_BALANCE.toFixed(2)}</b>\n\n` +
    `${pe(PE.refresh, "🔄")} Пополните счёт и повторно пройдите проверку в боте, чтобы восстановить доступ.`;

  await botApiCallAnyToken("sendMessage", {
    chat_id: Number(telegramId),
    text,
    parse_mode: "HTML",
    disable_web_page_preview: true,
  });
}

async function notifyAccessRestored(telegramId: string, balance: number, uid: string) {
  if (!(await shouldSendUserNotify(uid, telegramId, "access_restored"))) return;

  const text =
    `<b>${pe(PE.lockOpen, "🔓")} Доступ к Kamski Trade восстановлен</b>\n\n` +
    `${pe(PE.check, "✅")} Текущий подтвержденный баланс: <b>$${balance.toFixed(2)}</b>\n` +
    `${pe(PE.bot, "🤖")} Вы снова можете пользоваться WebApp и доступом к каналу.`;

  await botApiCallAnyToken("sendMessage", {
    chat_id: Number(telegramId),
    text,
    parse_mode: "HTML",
    disable_web_page_preview: true,
  });
}

async function removeFromChannel(telegramId: string) {
  if (BOT_TOKENS.length === 0) return;
  await botApiCallAnyToken("banChatMember", {
    chat_id: CHANNEL_ID,
    user_id: Number(telegramId),
    revoke_messages: false,
  });
}

async function allowChannelAccess(telegramId: string) {
  if (BOT_TOKENS.length === 0) return;
  await botApiCallAnyToken("unbanChatMember", {
    chat_id: CHANNEL_ID,
    user_id: Number(telegramId),
    only_if_banned: true,
  });
}

export async function notifySessionExpiredIfNeeded(input: {
  uid: string;
  telegramId?: string;
  reason: "low_balance" | "not_verified" | "session_expired";
  balance?: number;
  cooldownMinutes?: number;
}): Promise<void> {
  const uid = String(input.uid).trim();
  const telegramId = input.telegramId ? String(input.telegramId).trim() : "";
  if (!uid || !telegramId) return;

  const cooldownMs = Math.max(1, input.cooldownMinutes ?? 180) * 60 * 1000;
  const docRef = firestore.collection(VERIFIED_USERS_COLLECTION).doc(uid);
  const snap = await docRef.get();
  const current = snap.exists ? (snap.data() as Record<string, unknown>) : {};
  const lastAtRaw = current.lastSessionExpiredNoticeAt;
  const lastAt =
    lastAtRaw instanceof Date
      ? lastAtRaw
      : typeof lastAtRaw === "object" && lastAtRaw && "toDate" in lastAtRaw
        ? (lastAtRaw as { toDate: () => Date }).toDate()
        : null;

  if (lastAt && Date.now() - lastAt.getTime() < cooldownMs) {
    return;
  }

  if (!(await shouldSendUserNotify(uid, telegramId, "session_expired"))) {
    return;
  }

  const balanceLine =
    typeof input.balance === "number" && Number.isFinite(input.balance)
      ? `\n${pe(PE.wallet, "👛")} Баланс: <b>$${input.balance.toFixed(2)}</b>`
      : "";
  const reasonText =
    input.reason === "low_balance"
      ? "баланс ниже минимального"
      : input.reason === "not_verified"
        ? "аккаунт не прошёл проверку"
        : "сессия истекла";

  const message =
    `<b>${pe(PE.bell, "🔔")} Сессия доступа в Kamski Trade завершена</b>\n` +
    `${pe(PE.info, "ℹ")} Причина: ${reasonText}${balanceLine}\n\n` +
    `${pe(PE.bot, "🤖")} Откройте WebApp и пройдите проверку заново.`;

  await botApiCallAnyToken("sendMessage", {
    chat_id: Number(telegramId),
    text: message,
    parse_mode: "HTML",
    disable_web_page_preview: true,
  });

  await sendBalanceAuditLog({
    level: "info",
    title: "Уведомление о завершении сессии",
    uid,
    telegramId,
    balance: typeof input.balance === "number" ? input.balance : undefined,
    reason: reasonText,
    source: "session",
  });

  await docRef.set(
    {
      lastSessionExpiredNoticeAt: new Date(),
      lastSessionExpiredReason: input.reason,
      updatedAt: new Date(),
    },
    { merge: true },
  );
}

export async function applyBalanceCheckResult(input: {
  uid: string;
  telegramId?: string;
  username?: string;
  firstName?: string;
  verified: boolean;
  balance: number;
  source: BalanceCheckSource;
}): Promise<{ allowed: boolean; balance: number; notified: UserNotifyKind | null }> {
  const uid = String(input.uid).trim();
  if (!uid) {
    return { allowed: false, balance: 0, notified: null };
  }

  const existingLock = balanceCheckLocks.get(uid);
  if (existingLock) {
    return existingLock;
  }

  const task = applyBalanceCheckResultInner(input);
  balanceCheckLocks.set(uid, task);
  try {
    return await task;
  } finally {
    if (balanceCheckLocks.get(uid) === task) {
      balanceCheckLocks.delete(uid);
    }
  }
}

async function applyBalanceCheckResultInner(input: {
  uid: string;
  telegramId?: string;
  username?: string;
  firstName?: string;
  verified: boolean;
  balance: number;
  source: BalanceCheckSource;
}): Promise<{ allowed: boolean; balance: number; notified: UserNotifyKind | null }> {
  const uid = String(input.uid).trim();
  const balance = Number.isFinite(input.balance) ? input.balance : 0;
  const docRef = firestore.collection(VERIFIED_USERS_COLLECTION).doc(uid);
  const snap = await docRef.get();
  const current = snap.exists ? (snap.data() as Record<string, unknown>) : {};
  const currentStatus = String(current.accessStatus ?? "active");
  const resolvedTelegramId = input.telegramId
    ? String(input.telegramId).trim()
    : current.telegramId ?? current.telegram_id
      ? String(current.telegramId ?? current.telegram_id)
      : "";

  const isVerifiedAccount = Boolean(input.verified);
  const meetsBalanceRequirement = isVerifiedAccount && balance >= MIN_REQUIRED_BALANCE;
  const allowUnblock = input.source === "manual" || input.source === "session";
  const allowed = allowUnblock
    ? meetsBalanceRequirement
    : meetsBalanceRequirement && currentStatus !== "blocked_low_balance";
  const nextAccessStatus = allowed
    ? "active"
    : isVerifiedAccount
      ? "blocked_low_balance"
      : "blocked_not_verified";
  const blockedReason = allowed
    ? null
    : isVerifiedAccount
      ? "balance_below_minimum"
      : "not_verified";

  const nextPayload: Record<string, unknown> = {
    uid,
    telegramId: resolvedTelegramId || null,
    username: input.username ?? current.username ?? null,
    firstName: input.firstName ?? current.firstName ?? null,
    balance: balance.toFixed(2),
    lastKnownBalance: balance,
    lastBalanceCheckAt: new Date(),
    lastBalanceCheckSource: input.source,
    updatedAt: new Date(),
  };

  if (allowed) {
    nextPayload.isVerified = true;
    nextPayload.accessStatus = "active";
    nextPayload.accessBlockedReason = null;
    nextPayload.accessBlockedAt = null;
    nextPayload.accessRestoredAt = new Date();
  } else {
    nextPayload.isVerified = isVerifiedAccount;
    nextPayload.accessStatus = nextAccessStatus;
    nextPayload.accessBlockedReason = blockedReason;
    nextPayload.accessBlockedAt = current.accessBlockedAt ?? new Date();
  }

  await docRef.set(nextPayload, { merge: true });

  let notified: UserNotifyKind | null = null;

  if (resolvedTelegramId) {
    const becameBlockedLowBalance = currentStatus !== "blocked_low_balance" && nextAccessStatus === "blocked_low_balance";
    const restoredNow = currentStatus === "blocked_low_balance" && nextAccessStatus === "active" && allowUnblock;

    if (becameBlockedLowBalance) {
      await removeFromChannel(resolvedTelegramId);
      await notifyLowBalance(resolvedTelegramId, balance, uid);
      notified = "low_balance";
      await sendBalanceAuditLog({
        level: "alert",
        title: "Доступ ограничен (баланс ниже минимума)",
        uid,
        telegramId: resolvedTelegramId,
        balance,
        reason: "ниже минимального",
        source: input.source,
      });
    }

    if (restoredNow) {
      await allowChannelAccess(resolvedTelegramId);
      await notifyAccessRestored(resolvedTelegramId, balance, uid);
      notified = "access_restored";
      await sendBalanceAuditLog({
        level: "ok",
        title: "Доступ восстановлен",
        uid,
        telegramId: resolvedTelegramId,
        balance,
        source: input.source,
      });
    }
  }

  if (input.source === "manual" && allowed) {
    await sendBalanceAuditLog({
      level: "ok",
      title: "Верификация пройдена",
      uid,
      telegramId: resolvedTelegramId || undefined,
      balance,
      source: input.source,
    });
  }

  return { allowed, balance, notified };
}

export async function runDailyBalanceAuditOnce(): Promise<void> {
  if (!AUDIT_ENABLED) return;

  const snap = await firestore.collection(VERIFIED_USERS_COLLECTION).get();
  const docs = snap.docs;
  log(`Старт ежедневного балансового аудита. Пользователей: ${docs.length}`, "balance-audit");

  for (const doc of docs) {
    const data = doc.data() as Record<string, unknown>;
    const uid = String(data.uid ?? doc.id ?? "").trim();
    if (!uid) continue;

    try {
      const status = await checkUidStatus(uid);
      await applyBalanceCheckResult({
        uid,
        telegramId: data.telegramId ?? data.telegram_id ? String(data.telegramId ?? data.telegram_id) : undefined,
        username: data.username ? String(data.username) : undefined,
        firstName: data.firstName ?? data.first_name ? String(data.firstName ?? data.first_name) : undefined,
        verified: status.verified,
        balance: status.balance,
        source: "audit",
      });
      log(`UID ${uid} проверен. Баланс: ${status.balance}`, "balance-audit");
    } catch (error) {
      log(`UID ${uid} check failed: ${String(error)}`, "balance-audit");
    }

    if (STEP_DELAY_MS > 0) {
      await sleep(STEP_DELAY_MS);
    }
  }

  log("Ежедневный балансовый аудит завершен", "balance-audit");
}

let balanceAuditSchedulerStarted = false;

export function startBalanceAuditScheduler() {
  if (balanceAuditSchedulerStarted || !AUDIT_ENABLED) return;
  balanceAuditSchedulerStarted = true;

  const scheduleNext = () => {
    const delay = getDelayUntilNextMoscowMidnight();
    setTimeout(async () => {
      try {
        await runDailyBalanceAuditOnce();
      } catch (error) {
        log(`Ошибка балансового аудита: ${String(error)}`, "balance-audit");
      } finally {
        scheduleNext();
      }
    }, delay);
  };

  scheduleNext();
}


