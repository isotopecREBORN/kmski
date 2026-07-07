import type { Express } from "express";
import type { Server } from "http";
import { ZodError } from "zod";
import { firestore } from "./firebase";

import { api } from "@shared/routes";
import { log } from "./index";
import { storage } from "./storage";
import { checkUidStatus } from "./telegram";
import {
  ensureDailyLeaderboardSnapshot,
  getLeaderboardUser,
  recordTradeEvent,
} from "./leaderboard";
import { getNews, refreshNewsFeed } from "./news";
import { getEducationArticles } from "./education";
import { getRequesterId, isAdminRequest } from "./admin-auth";
import {
  applyBalanceCheckResult,
  notifySessionExpiredIfNeeded,
  sendBalanceAuditLog,
} from "./balance-audit";
import {
  listBroadcastLogs,
  sendAdminBroadcast,
} from "./admin-broadcast";
import {
  buildAdminAnalytics,
  listTournamentInsights,
} from "./admin-analytics";
import {
  createTournament,
  finalizeTournament,
  listTournaments,
  updateTournament,
  type TournamentPayout,
  type TournamentWinner,
} from "./tournaments";
import {
  attachSignalFixes,
  clearSignalsFeed,
  createSignal,
  createSignalFix,
  getSignalById,
  listSignals,
  resolveSignalOutcomes,
  subscribeSignalsFeed,
} from "./signals-feed";
import { fetchForexPairs, fetchForexSignal, requestForexSignalAndStore } from "./auto-forex-signals";
import { listMineSignals, storeMineSignal, subscribeMineSignals } from "./mine-signals";
import { getSignalSupplyState, setSignalSupplyState } from "./signal-supply";
import { normalizeDisplayName } from "./text-utils";
import { getProfileByTelegramId } from "./profile";
import { parseBalance } from "./balance-utils";
import { claimTaskReward, listTasksForUser } from "./tasks";
import { MARKET_ITEMS, purchaseMarketItem } from "./market";
import { playDiceGame } from "./game";
import { getCopyTradingConfig } from "./copytrading";
import { createWithdrawalRequest, listWithdrawalRequests, processWithdrawalRequest } from "./withdrawals";
import { areSignalsEnabled } from "./features";
import {
  getRewardWallet,
  inventoryToList,
  readWallet,
  rewardWalletsCollection,
  toWalletPayload,
} from "./rewards-store";

function asNumber(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

function isServiceConfigError(message: string): boolean {
  const normalized = message.toLowerCase();
  return (
    normalized.includes("telegram session is empty") ||
    normalized.includes("telegram api") ||
    normalized.includes("firebase service account file not found") ||
    normalized.includes("could not load the default credentials") ||
    normalized.includes("permission_denied") ||
    normalized.includes("telegram-сессия пуста") ||
    normalized.includes("не настроен telegram") ||
    normalized.includes("firebase")
  );
}

function isQuotaExceededError(message: string): boolean {
  const normalized = message.toLowerCase();
  return normalized.includes("resource_exhausted") || normalized.includes("quota exceeded");
}

function normalizeAdminSignalAsset(value: string): string {
  const normalized = String(value ?? "").trim().toUpperCase();
  if (!normalized) return "EUR/USD";
  if (/^[A-Z]{6}$/.test(normalized)) {
    return `${normalized.slice(0, 3)}/${normalized.slice(3)}`;
  }
  return normalized;
}

function normalizeAdminSignalDirection(value: string): "CALL" | "PUT" {
  return String(value ?? "").trim().toUpperCase() === "PUT" ? "PUT" : "CALL";
}

function normalizeAdminSignalTimeframe(value: string): string {
  const normalized = String(value ?? "").trim().toUpperCase();
  if (!normalized) return "M1";
  if (/^\d+$/.test(normalized)) return `M${normalized}`;
  if (/^M\d+$/.test(normalized)) return normalized;
  return normalized;
}

async function buildSignalsResponse(telegramId?: string) {
  const items = await listSignals(300);
  const updated = await resolveSignalOutcomes(items);
  const merged = items.map((item) => updated.get(item.id) ?? item);
  return attachSignalFixes(merged, telegramId || undefined);
}

const POINTS_PER_USD = Number(process.env.POINTS_PER_USD ?? 100);
const MIN_EXCHANGE_POINTS = Number(process.env.MIN_EXCHANGE_POINTS ?? 100);
const SIGNAL_TRADE_USD = Number(process.env.SIGNAL_TRADE_USD ?? 1);
const SESSION_BALANCE_COOLDOWN_MS = Number(process.env.SESSION_BALANCE_COOLDOWN_MS ?? 60_000);
const sessionBalanceChecks = new Map<string, number>();
const SIGNALS_DISABLED_MESSAGE = "Сигналы временно отключены.";

export async function registerRoutes(httpServer: Server, app: Express): Promise<Server> {
  app.get(api.session.current.path, async (req, res) => {
    try {
      const telegramId = getRequesterId(req);
      if (!telegramId) {
        return res.status(200).json({ authenticated: false });
      }

      const username = req.query.username ? String(req.query.username) : undefined;
      const firstName = req.query.firstName ? String(req.query.firstName) : undefined;
      await storage.ensureTelegramUserProfile({ telegramId, username, firstName });

      let verified = await storage.getVerifiedUserByTelegramId(telegramId);
      if (!verified) {
        return res.status(200).json({
          authenticated: false,
          telegramId,
        });
      }

      let freshBalance: number | null = null;
      let freshVerified: boolean | null = null;
      let accessAllowed: boolean | null = null;
      let lastBalanceNotify: "low_balance" | "access_restored" | "session_expired" | null = null;

      try {
        if (verified.uid) {
          const lastCheck = sessionBalanceChecks.get(telegramId) ?? 0;
          const shouldCheck =
            !Number.isFinite(SESSION_BALANCE_COOLDOWN_MS) ||
            SESSION_BALANCE_COOLDOWN_MS <= 0 ||
            Date.now() - lastCheck >= SESSION_BALANCE_COOLDOWN_MS;

          if (shouldCheck) {
            const status = await checkUidStatus(verified.uid);
            freshBalance = status.balance;
            freshVerified = status.verified;
            try {
              const access = await applyBalanceCheckResult({
                uid: verified.uid,
                telegramId: verified.telegramId ?? telegramId,
                username: username ?? verified.username ?? undefined,
                firstName: firstName ?? undefined,
                verified: status.verified,
                balance: status.balance,
                source: "session",
              });
              accessAllowed = access.allowed;
              lastBalanceNotify = access.notified;
              const refreshed = await storage.getVerifiedUserByTelegramId(telegramId);
              if (refreshed) {
                verified = refreshed;
              }
            } catch (error) {
              const message = error instanceof Error ? error.message : "Unknown error";
              log(`Session balance sync skipped: ${message}`, "api");
              verified = {
                ...verified,
                balance: status.balance.toString(),
                isVerified: status.verified,
              };
            } finally {
              sessionBalanceChecks.set(telegramId, Date.now());
            }
          }
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : "Unknown error";
        log(`Session balance refresh error: ${message}`, "api");
      }

      const parsedBalance = parseBalance(verified.balance);
      const numericBalance = freshBalance ?? parsedBalance ?? 0;
      const minBalance = Number(process.env.MIN_REQUIRED_BALANCE ?? 10);
      const isVerified = freshVerified ?? Boolean(verified.isVerified);
      const hasSufficientBalance = isVerified && Number.isFinite(numericBalance) && numericBalance >= minBalance;
      const hasAccess = accessAllowed ?? hasSufficientBalance;
      const failureCode: "low_balance" | "not_verified" = isVerified ? "low_balance" : "not_verified";

      const skipSessionExpiredNotice =
        lastBalanceNotify === "low_balance" || lastBalanceNotify === "access_restored";

      if (!hasAccess && !skipSessionExpiredNotice) {
        await notifySessionExpiredIfNeeded({
          uid: verified.uid,
          telegramId: verified.telegramId ?? telegramId,
          reason: failureCode,
          balance: freshBalance ?? parsedBalance ?? undefined,
        });
      }

      return res.status(200).json({
        authenticated: hasAccess,
        telegramId,
        uid: verified.uid,
        balance: verified.balance ?? "",
        isVerified,
        code: hasAccess ? "ok" : failureCode,
        message: hasAccess
          ? "Доступ активен"
          : failureCode === "not_verified"
            ? "Аккаунт не прошел проверку. Пройдите верификацию заново."
            : `Баланс ниже минимального ($${minBalance}). Пополните счет и повторно пройдите проверку.`,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      log(`Session current error: ${message}`, "api");
      if (isQuotaExceededError(message)) {
        return res.status(200).json({
          authenticated: false,
          message: "Сервис временно недоступен. Повторите попытку позже.",
        });
      }
      return res.status(500).json({ message: "Не удалось получить сессию" });
    }
  });

  app.get(api.admin.me.path, async (req, res) => {
    const requesterId = getRequesterId(req);
    return res.status(200).json({
      isAdmin: isAdminRequest(req),
      requesterId,
    });
  });

  app.post(api.verify.check.path, async (req, res) => {
    try {
      const input = api.verify.check.input.parse(req.body);
      const uid = input.uid.trim();
      const requesterTelegramId = getRequesterId(req);
      const telegramId = input.telegramId?.trim() || requesterTelegramId || undefined;

      if (!/^\d{8,9}$/.test(uid)) {
        return res.status(400).json({
          message: "UID должен содержать 8-9 цифр",
          field: "uid",
        });
      }

      const existing = await storage.getVerifiedUserByUid(uid);

      // Block: UID already claimed by a different Telegram account.
      // A UID with no telegramId linked yet is also protected — any attempt by a
      // different Telegram user to claim it is rejected until the original owner links it.
      if (existing && existing.telegramId && telegramId && String(existing.telegramId) !== telegramId) {
        return res.status(200).json({
          success: false,
          message:
            "Этот UID уже зарегистрирован в базе. Зарегистрируйте новый аккаунт на новую почту и пройдите проверку снова.",
          code: "uid_already_registered",
          uid,
          telegramId: existing.telegramId,
        });
      }

      if (telegramId) {
        await storage.ensureTelegramUserProfile({
          telegramId,
          username: input.username,
          firstName: input.firstName,
        });
      }

      const status = await checkUidStatus(uid);
      const minBalance = Number(process.env.MIN_REQUIRED_BALANCE ?? 10);
      let access = { allowed: status.verified && status.balance >= minBalance, balance: status.balance };
      try {
        access = await applyBalanceCheckResult({
          uid,
          telegramId: telegramId ?? existing?.telegramId ?? undefined,
          username: input.username ?? existing?.username ?? undefined,
          firstName: input.firstName ?? undefined,
          verified: status.verified,
          balance: status.balance,
          source: "manual",
        });
      } catch (error) {
        const errMessage = error instanceof Error ? error.message : String(error);
        if (!isQuotaExceededError(errMessage)) {
          throw error;
        }
        log(`Verification balance sync skipped: ${errMessage}`, "api");
      }

      if (telegramId) {
        await storage.linkVerifiedUserToTelegram(uid, {
          telegramId,
          username: input.username,
          firstName: input.firstName,
        });
      }

      if (access.allowed) {
        if (!existing) {
          await storage.createVerifiedUser({
            uid,
            telegramId: telegramId ?? null,
            username: input.username ?? null,
            balance: status.balance.toString(),
            isVerified: true,
          });
        }

        return res.status(200).json({
          success: true,
          message: "Верификация успешно выполнена",
          code: "verified",
          uid,
          telegramId,
        });
      }

      if (!status.verified) {
        if (telegramId) {
          await storage.saveNonVerifiedUser({
            telegramId,
            firstName: input.firstName ?? null,
            traderId: uid,
            status: "pending",
          });
        }
        if (telegramId) {
          await notifySessionExpiredIfNeeded({
            uid,
            telegramId,
            reason: "not_verified",
            cooldownMinutes: 60,
          });
        }
        await sendBalanceAuditLog({
          level: "warn",
          title: "Проверка не пройдена",
          uid,
          telegramId: telegramId ?? undefined,
          reason: "аккаунт не верифицирован",
          source: "manual",
        });
        return res.status(200).json({
          success: false,
          message: "Аккаунт не верифицирован или зарегистрирован не по вашей реферальной ссылке",
          code: "not_verified",
          uid,
          telegramId,
        });
      }

      await sendBalanceAuditLog({
        level: "alert",
        title: "Ограничение доступа (ручная проверка)",
        uid,
        telegramId: telegramId ?? undefined,
        balance: status.balance,
        reason: "ниже минимального",
        source: "manual",
      });
      if (telegramId) {
        await storage.saveNonVerifiedUser({
          telegramId,
          firstName: input.firstName ?? null,
          traderId: uid,
          status: "pending",
        });
      }
      return res.status(200).json({
        success: false,
        message: `Текущий баланс: $${status.balance}. Минимальный баланс: $${minBalance}. Пополните счет и повторно пройдите проверку для восстановления доступа.`,
        code: "low_balance",
        uid,
        telegramId,
      });
    } catch (err) {
      if (err instanceof ZodError) {
        return res.status(400).json({
          message: "Некорректные данные запроса",
          field: err.issues[0]?.path?.[0] ? String(err.issues[0].path[0]) : undefined,
        });
      }

      const errorMessage = err instanceof Error ? err.message : "Неизвестная ошибка сервера";
      log(`Ошибка API верификации: ${errorMessage}`, "api");

      if (isQuotaExceededError(errorMessage)) {
        return res.status(200).json({
          success: false,
          message: "Верификация временно недоступна. Повторите попытку позже.",
          code: "verification_unavailable",
        });
      }

      if (isServiceConfigError(errorMessage)) {
        return res.status(200).json({
          success: false,
          message: "Сервис верификации пока не настроен. Проверьте Telegram-сессию и Firebase-ключ.",
          code: "service_not_configured",
        });
      }

      return res.status(500).json({ message: "Внутренняя ошибка сервера при верификации" });
    }
  });

  app.get(api.leaderboard.list.path, async (_req, res) => {
    try {
      const snapshot = await ensureDailyLeaderboardSnapshot();
      const users = Array.isArray((snapshot as { users?: unknown[] }).users)
        ? ((snapshot as { users: Array<Record<string, unknown>> }).users ?? []).map((user) => ({
            ...user,
            username: normalizeDisplayName(user.username, `UID ${String(user.uid ?? "").trim()}`),
          }))
        : [];
      return res.status(200).json({
        ...(snapshot as Record<string, unknown>),
        users,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Неизвестная ошибка";
      log(`Ошибка загрузки рейтинга: ${message}`, "api");
      return res.status(500).json({ message: "Не удалось загрузить рейтинг" });
    }
  });

  app.get(api.leaderboard.detail.path, async (req, res) => {
    try {
      const uid = String(req.params.uid ?? "").trim();
      if (!uid) {
        return res.status(400).json({ message: "UID обязателен" });
      }

      const user = await getLeaderboardUser(uid);
      if (!user) {
        return res.status(404).json({ message: "Пользователь не найден" });
      }

      return res.status(200).json({
        ...user,
        username: normalizeDisplayName(user.username, `UID ${uid}`),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Неизвестная ошибка";
      log(`Ошибка загрузки карточки трейдера: ${message}`, "api");
      return res.status(500).json({ message: "Не удалось загрузить данные трейдера" });
    }
  });

  app.post(api.leaderboard.recordTrade.path, async (req, res) => {
    try {
      const input = api.leaderboard.recordTrade.input.parse(req.body);
      const uid = input.uid.trim();
      if (!uid) {
        return res.status(400).json({ message: "UID обязателен" });
      }

      await recordTradeEvent({
        uid,
        username: input.username,
        status: input.status,
        amountUsd: input.amountUsd,
      });

      return res.status(200).json({
        success: true,
        message: "Сделка учтена в статистике",
      });
    } catch (err) {
      if (err instanceof ZodError) {
        return res.status(400).json({
          message: "Некорректные данные запроса",
          field: err.issues[0]?.path?.[0] ? String(err.issues[0].path[0]) : undefined,
        });
      }

      const message = err instanceof Error ? err.message : "Неизвестная ошибка";
      log(`Ошибка записи сделки: ${message}`, "api");
      return res.status(500).json({ message: "Не удалось учесть сделку" });
    }
  });

  app.get(api.news.list.path, async (_req, res) => {
    try {
      await refreshNewsFeed();
      return res.status(200).json({
        items: getNews(40),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      log(`News fetch error: ${message}`, "api");
      return res.status(500).json({ message: "Не удалось загрузить новости" });
    }
  });

  app.get(api.education.list.path, async (_req, res) => {
    try {
      const items = await getEducationArticles();
      return res.status(200).json({ items });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      log(`Education fetch error: ${message}`, "api");
      return res.status(500).json({ message: "Не удалось загрузить обучение" });
    }
  });

  app.get(api.copytrading.info.path, async (_req, res) => {
    const info = getCopyTradingConfig();
    return res.status(200).json(info);
  });

  app.get(api.tournaments.list.path, async (_req, res) => {
    try {
      const items = await listTournaments();
      const insights = await listTournamentInsights(items);
      const itemsWithLiveData = items.map((item) => {
        const insight = insights.find((entry) => entry.id === item.id);
        return {
          ...item,
          liveParticipantsCount: insight?.participantsCount ?? 0,
          liveLeaderboard: insight?.leaderboard ?? [],
        };
      });
      return res.status(200).json({ items: itemsWithLiveData });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      log(`Tournament list error: ${message}`, "api");
      return res.status(500).json({ message: "Не удалось загрузить турниры" });
    }
  });

  app.get(api.signals.list.path, async (req, res) => {
    if (!areSignalsEnabled()) {
      return res.status(200).json({ items: [] });
    }
    try {
      const telegramId = getRequesterId(req);
      const withFixes = await buildSignalsResponse(telegramId);
      return res.status(200).json({ items: withFixes });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      log(`Signals list error: ${message}`, "api");
      return res.status(500).json({ message: "Не удалось загрузить сигналы" });
    }
  });

  app.get(api.signals.stream.path, async (req, res) => {
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders?.();

    let closed = false;

    const sendItems = async () => {
      if (closed) return;
      const telegramId = getRequesterId(req);
      const items = areSignalsEnabled() ? await buildSignalsResponse(telegramId) : [];
      if (closed) return;
      res.write(`data: ${JSON.stringify({ items })}\n\n`);
    };

    const keepAlive = setInterval(() => {
      if (!closed) {
        res.write(": keep-alive\n\n");
      }
    }, 15_000);

    try {
      await sendItems();
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      log(`Signals stream bootstrap error: ${message}`, "api");
    }

    const unsubscribe = subscribeSignalsFeed(() => {
      void sendItems();
    });

    res.on("close", () => {
      closed = true;
      clearInterval(keepAlive);
      unsubscribe();
      res.end();
    });
  });

  app.get(api.signals.pairs.path, async (req, res) => {
    if (!areSignalsEnabled()) {
      return res.status(200).json({ pairs: [], count: 0 });
    }
    try {
      const rawType = String(req.query.type ?? "").trim().toLowerCase();
      const type = rawType === "otc" || rawType === "regular" ? rawType : undefined;
      const pairs = await fetchForexPairs(type);
      return res.status(200).json({ pairs, count: pairs.length });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      log(`Signal pairs error: ${message}`, "api");
      return res.status(500).json({ message: "Failed to load pairs" });
    }
  });

  app.get(api.signals.request.path, async (req, res) => {
    if (!areSignalsEnabled()) {
      return res.status(503).json({ message: SIGNALS_DISABLED_MESSAGE });
    }
    try {
      const pair = String(req.query.pair ?? "").trim();
      if (!pair) {
        return res.status(400).json({ message: "pair is required" });
      }

      const timeframe = req.query.timeframe ? String(req.query.timeframe) : undefined;
      const storeRaw = String(req.query.store ?? "").trim().toLowerCase();
      const shouldStore = ["1", "true", "yes", "on"].includes(storeRaw);

      if (!shouldStore) {
        const external = await fetchForexSignal(pair, timeframe);
        return res.status(200).json({ external });
      }

      if (!isAdminRequest(req)) {
        return res.status(403).json({ message: "Доступ запрещен" });
      }

      const result = await requestForexSignalAndStore({ pair, timeframe });
      return res.status(200).json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      log(`Signal request error: ${message}`, "api");
      return res.status(500).json({ message: "Failed to request signal" });
    }
  });

  app.get(api.mineSignals.list.path, async (_req, res) => {
    try {
      const items = (await listMineSignals(10)).map((item) => ({
        id: item.id,
        text: item.text,
        publishedAt: item.publishedAt,
        author: item.author,
      }));
      return res.status(200).json({ items });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      log(`Mine signals list error: ${message}`, "api");
      return res.status(500).json({ message: "Не удалось загрузить сигналы шахты" });
    }
  });

  app.get(api.mineSignals.stream.path, async (_req, res) => {
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders?.();
    const flushResponse = () => {
      (res as typeof res & { flush?: () => void }).flush?.();
    };

    const sendItems = (items: Awaited<ReturnType<typeof listMineSignals>>) => {
      res.write(
        `data: ${JSON.stringify({
          items: items.map((item) => ({
            id: item.id,
            text: item.text,
            publishedAt: item.publishedAt,
            author: item.author,
          })),
        })}\n\n`,
      );
      flushResponse();
    };

    const keepAlive = setInterval(() => {
      res.write(": keep-alive\n\n");
      flushResponse();
    }, 15_000);

    try {
      sendItems(await listMineSignals(10));
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      log(`Mine signals stream bootstrap error: ${message}`, "api");
    }

    const unsubscribe = subscribeMineSignals((items) => {
      sendItems(items);
    });

    res.on("close", () => {
      clearInterval(keepAlive);
      unsubscribe();
      res.end();
    });
  });

  app.get(api.admin.signals.state.path, async (req, res) => {

    if (!isAdminRequest(req)) {
      return res.status(403).json({ message: "Доступ запрещен" });
    }
    if (!areSignalsEnabled()) {
      return res.status(200).json({
        enabled: false,
        updatedAt: new Date().toISOString(),
        updatedBy: "system",
      });
    }
    try {
      const state = await getSignalSupplyState();
      return res.status(200).json(state);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      log(`Signal supply state error: ${message}`, "api");
      return res.status(500).json({ message: "Не удалось получить статус сигналов" });
    }
  });

  app.post(api.admin.signals.setState.path, async (req, res) => {
    if (!isAdminRequest(req)) {
      return res.status(403).json({ message: "Доступ запрещен" });
    }
    if (!areSignalsEnabled()) {
      return res.status(200).json({
        enabled: false,
        updatedAt: new Date().toISOString(),
        updatedBy: "system",
      });
    }
    try {
      const raw = (req.body as { enabled?: unknown }).enabled;
      const enabled =
        raw === true ||
        raw === "true" ||
        raw === 1 ||
        raw === "1";
      const adminId = getRequesterId(req) || "admin";
      const state = await setSignalSupplyState(enabled, adminId);
      return res.status(200).json(state);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      log(`Signal supply update error: ${message}`, "api");
      return res.status(500).json({ message: "Не удалось обновить статус сигналов" });
    }
  });

  app.post(api.admin.signals.clear.path, async (req, res) => {
    if (!isAdminRequest(req)) {
      return res.status(403).json({ message: "Доступ запрещен" });
    }
    if (!areSignalsEnabled()) {
      return res.status(503).json({ message: SIGNALS_DISABLED_MESSAGE });
    }
    try {
      const result = await clearSignalsFeed();
      log(
        `Signals feed cleared: deleted=${result.deletedSignals}, fixes=${result.deletedFixes}, remaining=${result.remaining}`,
        "api",
      );
      if (result.remaining > 0) {
        return res.status(500).json({
          message: `Не все сигналы удалены (осталось: ${result.remaining})`,
          ...result,
        });
      }
      return res.status(200).json({
        ...result,
        storage: String(process.env.USE_LOCAL_DB ?? "").trim().toLowerCase() === "true" ? "local" : "firebase",
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      log(`Admin signals clear error: ${message}`, "api");
      return res.status(500).json({ message: "Не удалось очистить сигналы" });
    }
  });

  app.post(api.signals.fix.path, async (req, res) => {
    if (!areSignalsEnabled()) {
      return res.status(503).json({ message: SIGNALS_DISABLED_MESSAGE });
    }
    try {
      const telegramId = getRequesterId(req);
      if (!telegramId) {
        return res.status(401).json({ message: "Пользователь не определен" });
      }

      const signalId = String(req.params.id ?? "").trim();
      if (!signalId) {
        return res.status(400).json({ message: "Не указан идентификатор сигнала" });
      }

      const signal = await getSignalById(signalId);
      if (!signal) {
        return res.status(404).json({ message: "Сигнал не найден" });
      }

      if (signal.resultStatus !== "pending") {
        return res.status(400).json({ message: "Сигнал уже завершен" });
      }

      const publishedAt = new Date(signal.publishedAt);
      if (Number.isNaN(publishedAt.getTime())) {
        return res.status(400).json({ message: "Некорректное время сигнала" });
      }
      const ageMs = Date.now() - publishedAt.getTime();
      if (ageMs > 24 * 60 * 60 * 1000) {
        return res.status(400).json({ message: "Сигнал устарел" });
      }

      const verified = await storage.getVerifiedUserByTelegramId(telegramId);
      if (!verified?.uid) {
        return res.status(403).json({ message: "Профиль не верифицирован" });
      }

      const result = await createSignalFix({
        signal,
        telegramId,
        uid: verified.uid,
        username: verified.username ?? undefined,
      });

      if (result.created) {
        await recordTradeEvent({
          uid: verified.uid,
          username: verified.username ?? undefined,
          status: "open",
          amountUsd: Number.isFinite(SIGNAL_TRADE_USD) ? Math.max(0, SIGNAL_TRADE_USD) : 0,
        });
      }

      return res.status(200).json({
        success: true,
        signalId,
        status: result.record.status,
        fixedAt: result.record.fixedAt,
        created: result.created,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      log(`Signal fix error: ${message}`, "api");
      return res.status(500).json({ message: "Не удалось зафиксировать сигнал" });
    }
  });

  app.get(api.profile.me.path, async (req, res) => {
    try {
      const telegramId = getRequesterId(req);
      if (!telegramId) {
        return res.status(401).json({ message: "Пользователь не определен" });
      }

      const profile = await getProfileByTelegramId(telegramId);
      if (!profile) {
        return res.status(404).json({ message: "Профиль не найден" });
      }

      return res.status(200).json(profile);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      log(`Profile me error: ${message}`, "api");
      return res.status(500).json({ message: "Не удалось загрузить профиль" });
    }
  });

  app.get(api.rewards.summary.path, async (req, res) => {
    try {
      const telegramId = getRequesterId(req);
      if (!telegramId) {
        return res.status(401).json({ message: "Пользователь не определен" });
      }
      const wallet = await getRewardWallet(telegramId);
      return res.status(200).json({
        points: wallet.points,
        bonusBalance: wallet.bonusBalance,
        pointsPerUsd: POINTS_PER_USD,
        inventory: inventoryToList(wallet.inventory),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      log(`Rewards summary error: ${message}`, "api");
      return res.status(500).json({ message: "Не удалось загрузить баланс наград" });
    }
  });

  app.post(api.rewards.exchange.path, async (req, res) => {
    try {
      const telegramId = getRequesterId(req);
      if (!telegramId) {
        return res.status(401).json({ message: "Пользователь не определен" });
      }

      const input = api.rewards.exchange.input.parse(req.body);
      const requestedPoints = Math.floor(input.points);

      if (requestedPoints < MIN_EXCHANGE_POINTS) {
        return res.status(400).json({
          message: `Минимальный обмен: ${MIN_EXCHANGE_POINTS} очков`,
        });
      }

      const walletRef = rewardWalletsCollection.doc(telegramId);
      const result = await firestore.runTransaction(async (tx) => {
        const walletSnap = await tx.get(walletRef);
        const wallet = readWallet(telegramId, walletSnap.exists ? (walletSnap.data() as Record<string, unknown>) : {});

        if (wallet.points < requestedPoints) {
          throw new Error("not_enough_points");
        }

        const rawUsd = requestedPoints / POINTS_PER_USD;
        const exchangedUsd = Number(Math.floor(rawUsd * 100) / 100);
        const pointsUsed = Math.round(exchangedUsd * POINTS_PER_USD);

        if (exchangedUsd <= 0 || pointsUsed <= 0) {
          throw new Error("exchange_too_small");
        }

        const nextWallet = {
          ...wallet,
          points: wallet.points - pointsUsed,
          bonusBalance: Number((wallet.bonusBalance + exchangedUsd).toFixed(2)),
        };

        tx.set(walletRef, toWalletPayload(nextWallet, walletSnap.exists), { merge: true });
        return { wallet: nextWallet, exchangedUsd, pointsUsed };
      });

      return res.status(200).json({
        success: true,
        exchangedUsd: result.exchangedUsd,
        pointsUsed: result.pointsUsed,
        points: result.points,
        bonusBalance: result.bonusBalance,
      });
    } catch (err) {
      if (err instanceof ZodError) {
        return res.status(400).json({ message: "Некорректные данные запроса" });
      }
      const message = err instanceof Error ? err.message : "Unknown error";
      if (message === "not_enough_points") {
        return res.status(400).json({ message: "Недостаточно очков для обмена" });
      }
      if (message === "exchange_too_small") {
        return res.status(400).json({ message: "Слишком маленькая сумма для обмена" });
      }
      log(`Rewards exchange error: ${message}`, "api");
      return res.status(500).json({ message: "Не удалось выполнить обмен" });
    }
  });

  app.post(api.withdrawals.request.path, async (req, res) => {
    try {
      const telegramId = getRequesterId(req);
      if (!telegramId) {
        return res.status(401).json({ message: "Пользователь не определен" });
      }
      const input = api.withdrawals.request.input.parse(req.body);
      const result = await createWithdrawalRequest(telegramId, input.amountUsd);
      return res.status(200).json({
        success: true,
        requestId: result.request.id,
        amountUsd: result.request.amountUsd,
        bonusBalance: result.wallet.bonusBalance,
        status: "pending",
      });
    } catch (err) {
      if (err instanceof ZodError) {
        return res.status(400).json({ message: "Некорректные данные запроса" });
      }
      const message = err instanceof Error ? err.message : "Unknown error";
      if (message === "withdrawal_closed") {
        return res.status(400).json({ message: "Вывод доступен по средам с 17:00 до 19:00 МСК" });
      }
      if (message === "min_amount") {
        return res.status(400).json({ message: "Сумма ниже минимального лимита" });
      }
      if (message === "invalid_amount") {
        return res.status(400).json({ message: "Некорректная сумма" });
      }
      if (message === "pending_exists") {
        return res.status(409).json({ message: "У вас уже есть заявка в обработке" });
      }
      if (message === "not_enough_balance") {
        return res.status(400).json({ message: "Недостаточно средств на бонусном балансе" });
      }
      log(`Withdrawals request error: ${message}`, "api");
      return res.status(500).json({ message: "Не удалось создать заявку на вывод" });
    }
  });

  app.get(api.tasks.list.path, async (req, res) => {
    try {
      const telegramId = getRequesterId(req);
      if (!telegramId) {
        return res.status(401).json({ message: "Пользователь не определен" });
      }
      const items = await listTasksForUser(telegramId);
      return res.status(200).json({ items });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      log(`Tasks list error: ${message}`, "api");
      return res.status(500).json({ message: "Не удалось загрузить задания" });
    }
  });

  app.post(api.tasks.claim.path, async (req, res) => {
    try {
      const telegramId = getRequesterId(req);
      if (!telegramId) {
        return res.status(401).json({ message: "Пользователь не определен" });
      }

      const taskId = String(req.params.id ?? "").trim();
      if (!taskId) {
        return res.status(400).json({ message: "ID задания обязателен" });
      }

      const result = await claimTaskReward(telegramId, taskId);
      return res.status(200).json({
        success: true,
        taskId,
        awardedPoints: result.task.rewardPoints,
        points: result.wallet.points,
        bonusBalance: result.wallet.bonusBalance,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      if (message === "task_not_found") {
        return res.status(404).json({ message: "Задание не найдено" });
      }
      if (message === "task_already_claimed") {
        return res.status(409).json({ message: "Награда уже получена" });
      }
      if (message === "task_not_ready") {
        return res.status(400).json({ message: "Условия задания не выполнены" });
      }
      log(`Tasks claim error: ${message}`, "api");
      return res.status(500).json({ message: "Не удалось получить награду" });
    }
  });

  app.get(api.market.items.path, async (_req, res) => {
    return res.status(200).json({ items: MARKET_ITEMS });
  });

  app.post(api.market.purchase.path, async (req, res) => {
    try {
      const telegramId = getRequesterId(req);
      if (!telegramId) {
        return res.status(401).json({ message: "Пользователь не определен" });
      }
      const input = api.market.purchase.input.parse(req.body);
      const result = await purchaseMarketItem(telegramId, input.itemId);
      return res.status(200).json({
        success: true,
        itemId: result.item.id,
        points: result.wallet.points,
        bonusBalance: result.wallet.bonusBalance,
        inventory: inventoryToList(result.wallet.inventory),
      });
    } catch (err) {
      if (err instanceof ZodError) {
        return res.status(400).json({ message: "Некорректные данные запроса" });
      }
      const message = err instanceof Error ? err.message : "Unknown error";
      if (message === "item_not_found") {
        return res.status(404).json({ message: "Товар не найден" });
      }
      if (message === "not_enough_points") {
        return res.status(400).json({ message: "Недостаточно очков для покупки" });
      }
      log(`Market purchase error: ${message}`, "api");
      return res.status(500).json({ message: "Не удалось выполнить покупку" });
    }
  });

  app.post(api.game.play.path, async (req, res) => {
    try {
      const telegramId = getRequesterId(req);
      if (!telegramId) {
        return res.status(401).json({ message: "Пользователь не определен" });
      }
      const input = api.game.play.input.parse(req.body);
      const result = await playDiceGame(telegramId, input);
      return res.status(200).json({
        success: true,
        roll: result.roll,
        win: result.win,
        delta: result.delta,
        stake: result.stake,
        choice: result.choice,
        points: result.points,
        bonusBalance: result.bonusBalance,
        cooldownMs: result.cooldownMs,
        nextAllowedAt: result.nextAllowedAt,
      });
    } catch (err) {
      if (err instanceof ZodError) {
        return res.status(400).json({ message: "Некорректные данные запроса" });
      }
      const message = err instanceof Error ? err.message : "Unknown error";
      if (message === "cooldown") {
        return res.status(429).json({ message: "Слишком часто. Подождите несколько секунд перед следующим броском." });
      }
      if (message === "not_enough_points") {
        return res.status(400).json({ message: "Недостаточно баллов для ставки." });
      }
      if (message === "stake_too_low") {
        return res.status(400).json({ message: "Ставка ниже минимального лимита." });
      }
      if (message === "stake_too_high") {
        return res.status(400).json({ message: "Ставка превышает допустимый лимит." });
      }
      if (message === "invalid_stake") {
        return res.status(400).json({ message: "Некорректная ставка." });
      }
      if (message === "invalid_choice") {
        return res.status(400).json({ message: "Некорректный выбор." });
      }
      log(`Game play error: ${message}`, "api");
      return res.status(500).json({ message: "Не удалось выполнить бросок" });
    }
  });

  app.get(api.admin.stats.path, async (req, res) => {
    if (!isAdminRequest(req)) {
      return res.status(403).json({ message: "Доступ запрещен" });
    }

    try {
      const [usersSnap, fallbackUsersSnap, verifiedSnap, nonVerifiedSnap, tradeStatsSnap, tournaments, signalItems, broadcastLogs] = await Promise.all([
        firestore.collection("all_users").get(),
        firestore.collection("users").get(),
        firestore.collection("verified_users").get(),
        firestore.collection("non_verified_users").get(),
        firestore.collection("user_trade_stats").get(),
        listTournaments(),
        listSignals(100),
        listBroadcastLogs(100),
      ]);

      const topUsers = verifiedSnap.docs
        .map((doc) => {
          const data = doc.data() as Record<string, unknown>;
          const uid = String(data.uid ?? data.traderId ?? data.trader_id ?? doc.id ?? "").trim();
          if (!uid) return null;
          const username = normalizeDisplayName(String(data.username ?? "").trim(), `UID ${uid}`);
          const balanceValue = parseBalance(data.balance) ?? 0;
          return {
            uid,
            username,
            balance: Number(balanceValue.toFixed(2)),
          };
        })
        .filter((item): item is { uid: string; username: string; balance: number } => Boolean(item))
        .sort((a, b) => b.balance - a.balance)
        .slice(0, 12);

      const totals = tradeStatsSnap.docs.reduce(
        (acc, doc) => {
          const data = doc.data() as Record<string, unknown>;
          acc.totalTrades += asNumber(data.totalTrades);
          acc.totalNetProfitUsd += asNumber(data.earnedUsd) - asNumber(data.lostUsd);
          return acc;
        },
        { totalTrades: 0, totalNetProfitUsd: 0 },
      );

      return res.status(200).json({
        totalUsers: Math.max(usersSnap.size, fallbackUsersSnap.size),
        verifiedUsers: verifiedSnap.size,
        nonVerifiedUsers: nonVerifiedSnap.size,
        tradersWithStats: tradeStatsSnap.size,
        totalTrades: totals.totalTrades,
        totalNetProfitUsd: Number(totals.totalNetProfitUsd.toFixed(2)),
        signalsCount: signalItems.length,
        activeTournaments: tournaments.filter((item) => item.status === "active").length,
        upcomingTournaments: tournaments.filter((item) => item.status === "upcoming").length,
        completedTournaments: tournaments.filter((item) => item.status === "completed").length,
        broadcastsCount: broadcastLogs.length,
        topUsers,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      log(`Admin stats error: ${message}`, "api");
      return res.status(500).json({ message: "Не удалось загрузить статистику админа" });
    }
  });

  app.get(api.admin.analytics.detail.path, async (req, res) => {
    if (!isAdminRequest(req)) {
      return res.status(403).json({ message: "Доступ запрещен" });
    }

    try {
      const analytics = await buildAdminAnalytics();
      return res.status(200).json(analytics);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      log(`Admin analytics error: ${message}`, "api");
      return res.status(500).json({ message: "Не удалось загрузить аналитику" });
    }
  });

  app.get(api.admin.withdrawals.list.path, async (req, res) => {
    if (!isAdminRequest(req)) {
      return res.status(403).json({ message: "Доступ запрещен" });
    }
    try {
      const items = await listWithdrawalRequests(100);
      return res.status(200).json({ items });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      log(`Admin withdrawals list error: ${message}`, "api");
      return res.status(500).json({ message: "Не удалось загрузить заявки" });
    }
  });

  app.post(api.admin.withdrawals.process.path, async (req, res) => {
    if (!isAdminRequest(req)) {
      return res.status(403).json({ message: "Доступ запрещен" });
    }
    try {
      const id = String(req.params.id ?? "").trim();
      if (!id) {
        return res.status(400).json({ message: "ID заявки обязателен" });
      }
      const adminId = getRequesterId(req) || "admin";
      await processWithdrawalRequest(id, adminId);
      return res.status(200).json({ success: true, id, status: "processed" });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      if (message === "not_found") {
        return res.status(404).json({ message: "Заявка не найдена" });
      }
      if (message === "already_processed") {
        return res.status(409).json({ message: "Заявка уже обработана" });
      }
      log(`Admin withdrawals process error: ${message}`, "api");
      return res.status(500).json({ message: "Не удалось обработать заявку" });
    }
  });

  app.get(api.admin.tournaments.list.path, async (req, res) => {
    if (!isAdminRequest(req)) {
      return res.status(403).json({ message: "Доступ запрещен" });
    }
    try {
      const items = await listTournaments();
      return res.status(200).json({ items });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      log(`Admin tournaments list error: ${message}`, "api");
      return res.status(500).json({ message: "Не удалось загрузить турниры" });
    }
  });

  app.post(api.admin.tournaments.create.path, async (req, res) => {
    if (!isAdminRequest(req)) {
      return res.status(403).json({ message: "Доступ запрещен" });
    }
    try {
      const created = await createTournament(req.body as Record<string, unknown>);
      return res.status(200).json(created);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      log(`Admin tournament create error: ${message}`, "api");
      return res.status(500).json({ message: "Не удалось создать турнир" });
    }
  });

  app.put(api.admin.tournaments.update.path, async (req, res) => {
    if (!isAdminRequest(req)) {
      return res.status(403).json({ message: "Доступ запрещен" });
    }
    try {
      const id = String(req.params.id ?? "").trim();
      if (!id) {
        return res.status(400).json({ message: "ID турнира обязателен" });
      }
      const updated = await updateTournament(id, req.body as Record<string, unknown>);
      return res.status(200).json(updated);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      log(`Admin tournament update error: ${message}`, "api");
      return res.status(500).json({ message: "Не удалось обновить турнир" });
    }
  });

  app.post(api.admin.tournaments.finalize.path, async (req, res) => {
    if (!isAdminRequest(req)) {
      return res.status(403).json({ message: "Доступ запрещен" });
    }
    try {
      const id = String(req.params.id ?? "").trim();
      if (!id) {
        return res.status(400).json({ message: "ID турнира обязателен" });
      }

      const body = req.body as {
        summaryText?: string;
        sourceLink?: string;
        winners?: TournamentWinner[];
        payouts?: TournamentPayout[];
      };
      const finalized = await finalizeTournament(id, {
        summaryText: String(body.summaryText ?? ""),
        sourceLink: body.sourceLink ? String(body.sourceLink) : "",
        winners: Array.isArray(body.winners) ? body.winners : [],
        payouts: Array.isArray(body.payouts) ? body.payouts : [],
      });
      return res.status(200).json(finalized);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      log(`Admin tournament finalize error: ${message}`, "api");
      return res.status(500).json({ message: "Не удалось подвести итоги турнира" });
    }
  });

  app.get(api.admin.broadcasts.list.path, async (req, res) => {
    if (!isAdminRequest(req)) {
      return res.status(403).json({ message: "Доступ запрещен" });
    }
    try {
      const items = await listBroadcastLogs(12);
      return res.status(200).json({ items });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      log(`Admin broadcasts list error: ${message}`, "api");
      return res.status(500).json({ message: "Не удалось загрузить историю рассылок" });
    }
  });

  app.post(api.admin.broadcasts.create.path, async (req, res) => {
    if (!isAdminRequest(req)) {
      return res.status(403).json({ message: "Доступ запрещен" });
    }
    try {
      const body = req.body as { segment?: string; text?: string; mediaType?: string; mediaUrl?: string };
      const segment =
        body.segment === "verified" || body.segment === "non_verified" || body.segment === "all"
          ? body.segment
          : "all";
      const text = String(body.text ?? "").trim();
      const mediaType =
        body.mediaType === "photo" || body.mediaType === "video" || body.mediaType === "document"
          ? body.mediaType
          : "text";
      const mediaUrl = String(body.mediaUrl ?? "").trim();
      const result = await sendAdminBroadcast({ segment, text, mediaType, mediaUrl });
      return res.status(200).json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      log(`Admin broadcast create error: ${message}`, "api");
      return res.status(500).json({ message: "Не удалось выполнить рассылку" });
    }
  });

  app.post(api.admin.signals.create.path, async (req, res) => {
    if (!isAdminRequest(req)) {
      return res.status(403).json({ message: "Доступ запрещен" });
    }
    if (!areSignalsEnabled()) {
      return res.status(503).json({ message: SIGNALS_DISABLED_MESSAGE });
    }
    try {
      const body = req.body as {
        asset?: string;
        direction?: string;
        market?: string;
        timeframe?: string;
        confidence?: number;
        note?: string;
        rawText?: string;
        publishedAt?: string;
        signals?: Array<{
          asset?: string;
          direction?: string;
          market?: string;
          timeframe?: string;
          confidence?: number;
          note?: string;
          rawText?: string;
          publishedAt?: string;
        }>;
      };
      const signal = await createSignal({
        asset: normalizeAdminSignalAsset(String(body.asset ?? "EUR/USD")),
        direction: normalizeAdminSignalDirection(String(body.direction ?? "CALL")),
        market:
          body.market === "OTC" || body.market === "Forex" || body.market === "Crypto"
            ? body.market
            : "Forex",
        timeframe: normalizeAdminSignalTimeframe(String(body.timeframe ?? "M5")),
        confidence: asNumber(body.confidence || 72),
        note: String(body.note ?? ""),
        rawText: String(body.rawText ?? ""),
        publishedAt: body.publishedAt ? String(body.publishedAt) : undefined,
        source: "admin",
        sourceLabel: "Ручной",
      });
      return res.status(200).json(signal);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      log(`Admin signal create error: ${message}`, "api");
      return res.status(500).json({ message: "Не удалось опубликовать сигнал" });
    }
  });

  app.post("/api/admin/signals/batch", async (req, res) => {
    if (!isAdminRequest(req)) {
      return res.status(403).json({ message: "Доступ запрещён" });
    }
    if (!areSignalsEnabled()) {
      return res.status(503).json({ message: SIGNALS_DISABLED_MESSAGE });
    }
    try {
      const body = req.body as {
        signals?: Array<{
          asset?: string;
          direction?: string;
          market?: string;
          timeframe?: string;
          confidence?: number;
          note?: string;
          rawText?: string;
          publishedAt?: string;
        }>;
      };

      if (!Array.isArray(body.signals) || body.signals.length === 0) {
        return res.status(400).json({ message: "Список сигналов пуст" });
      }

      const created = await Promise.all(
        body.signals.map((entry) =>
          createSignal({
            asset: normalizeAdminSignalAsset(String(entry.asset ?? "EUR/USD")),
            direction: normalizeAdminSignalDirection(String(entry.direction ?? "CALL")),
            market:
              entry.market === "OTC" || entry.market === "Forex" || entry.market === "Crypto"
                ? entry.market
                : "Forex",
            timeframe: normalizeAdminSignalTimeframe(String(entry.timeframe ?? "M1")),
            confidence: asNumber(entry.confidence || 72),
            note: String(entry.note ?? ""),
            rawText: String(entry.rawText ?? ""),
            publishedAt: entry.publishedAt ? String(entry.publishedAt) : undefined,
            source: "admin",
            sourceLabel: "Поток",
          }),
        ),
      );

      return res.status(200).json({
        success: true,
        count: created.length,
        items: created,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      log(`Admin signals batch create error: ${message}`, "api");
      return res.status(500).json({ message: "Не удалось опубликовать список сигналов" });
    }
  });

  app.post(api.admin.mineSignals.create.path, async (req, res) => {
    if (!isAdminRequest(req)) {
      return res.status(403).json({ message: "Доступ запрещен" });
    }
    try {
      const body = req.body as { text?: string; author?: string };
      const text = String(body.text ?? "").trim();
      if (!text) {
        return res.status(400).json({ message: "Текст обязателен" });
      }
      const chatId = Number(process.env.TELEGRAM_SHAKHTA_CHAT_ID ?? "-1003550532232");
      const threadId = Number(process.env.TELEGRAM_SHAKHTA_TOPIC_ID ?? "197");
      const record = await storeMineSignal({
        chatId,
        threadId: Number.isFinite(threadId) && threadId > 0 ? threadId : undefined,
        text,
        author: body.author ? String(body.author) : undefined,
        bypassSupply: true,
      });
      if (!record) {
        return res.status(400).json({ message: "Не удалось сохранить сигнал шахты" });
      }
      return res.status(200).json({
        id: record.id,
        text: record.text,
        publishedAt: record.publishedAt,
        author: record.author,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      log(`Admin mine signal create error: ${message}`, "api");
      return res.status(500).json({ message: "Не удалось опубликовать сигнал шахты" });
    }
  });

  return httpServer;
}
