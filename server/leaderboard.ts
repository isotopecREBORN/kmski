import { firestore } from "./firebase";
import { log } from "./index";
import { parseBalance } from "./balance-utils";
import { normalizeDisplayName } from "./text-utils";

const MSK_OFFSET_MS = 3 * 60 * 60 * 1000;
const LEADERBOARD_COLLECTION = "leaderboards_daily";
const STATS_COLLECTION = "user_trade_stats";
const VERIFIED_USERS_COLLECTION = "verified_users";

type RawStats = {
  uid: string;
  username: string | null;
  totalTrades: number;
  openTrades: number;
  successfulTrades: number;
  failedTrades: number;
  earnedUsd: number;
  lostUsd: number;
};

type BalanceEntry = {
  uid: string;
  username: string | null;
  balance: number;
  verified: boolean;
  updatedAt: number;
};

type LeaderboardRow = {
  rank: number;
  uid: string;
  username: string;
  balance: number;
  verificationStatus: "verified" | "unverified";
};

function toMoscowNow(base = new Date()): Date {
  return new Date(base.getTime() + MSK_OFFSET_MS);
}

function getMoscowDateKey(base = new Date()): string {
  const moscow = toMoscowNow(base);
  const year = moscow.getUTCFullYear();
  const month = String(moscow.getUTCMonth() + 1).padStart(2, "0");
  const day = String(moscow.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getDelayUntilNextMoscowMidnight(now = new Date()): number {
  const moscow = toMoscowNow(now);
  const nextMidnightUtcMs =
    Date.UTC(moscow.getUTCFullYear(), moscow.getUTCMonth(), moscow.getUTCDate() + 1, 0, 0, 0) - MSK_OFFSET_MS;
  return Math.max(1000, nextMidnightUtcMs - now.getTime());
}

function asNumber(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

function readString(data: Record<string, unknown>, ...keys: string[]): string {
  for (const key of keys) {
    const value = data[key];
    if (typeof value === "string" && value.trim()) return value.trim();
    if (typeof value === "number" && Number.isFinite(value)) return String(value);
  }
  return "";
}

function toTimestamp(value: unknown): number {
  if (!value) return 0;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? 0 : value.getTime();
  }
  if (typeof value === "object" && value !== null && "toDate" in value) {
    const maybeFn = (value as { toDate?: () => Date }).toDate;
    if (typeof maybeFn === "function") {
      const date = maybeFn.call(value);
      if (date instanceof Date && !Number.isNaN(date.getTime())) {
        return date.getTime();
      }
    }
  }
  if (typeof value === "string") {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? 0 : parsed.getTime();
  }
  if (typeof value === "number" && Number.isFinite(value)) return value;
  return 0;
}

function isVerifiedUser(data: Record<string, unknown>): boolean {
  return Boolean(data.isVerified ?? data.is_verified ?? data.verifiedAt ?? data.verified_at);
}

function normalizeStats(uid: string, data: Record<string, unknown>): RawStats {
  return {
    uid,
    username: data.username ? String(data.username) : null,
    totalTrades: asNumber(data.totalTrades),
    openTrades: asNumber(data.openTrades),
    successfulTrades: asNumber(data.successfulTrades),
    failedTrades: asNumber(data.failedTrades),
    earnedUsd: asNumber(data.earnedUsd),
    lostUsd: asNumber(data.lostUsd),
  };
}

function normalizeVerifiedUser(docId: string, data: Record<string, unknown>): BalanceEntry {
  const uid = readString(data, "uid", "traderId", "trader_id") || docId;
  const balanceValue = parseBalance(data.balance);
  const balance = Number((balanceValue ?? 0).toFixed(2));
  const updatedAt = Math.max(
    toTimestamp(data.updatedAt ?? data.updated_at),
    toTimestamp(data.verifiedAt ?? data.verified_at),
  );
  return {
    uid,
    username: readString(data, "username") || null,
    balance,
    verified: isVerifiedUser(data),
    updatedAt,
  };
}

function toLeaderboardRow(index: number, entry: BalanceEntry): LeaderboardRow {
  return {
    rank: index + 1,
    uid: entry.uid,
    username: normalizeDisplayName(entry.username, `UID ${entry.uid}`),
    balance: entry.balance,
    verificationStatus: entry.verified ? "verified" : "unverified",
  };
}

async function loadAllBalances(): Promise<BalanceEntry[]> {
  const verifiedSnap = await firestore.collection(VERIFIED_USERS_COLLECTION).get();
  return verifiedSnap.docs
    .map((doc) => normalizeVerifiedUser(doc.id, doc.data() as Record<string, unknown>))
    .filter((entry) => Boolean(entry.uid));
}

async function buildDailySnapshot(dateKey: string) {
  const allBalances = await loadAllBalances();
  const verifiedOnly = allBalances.filter((entry) => entry.verified);
  const source = verifiedOnly.length > 0 ? verifiedOnly : allBalances;
  const sorted = [...source].sort((a, b) => {
    if (a.verified !== b.verified) return Number(b.verified) - Number(a.verified);
    if (Math.abs(b.balance - a.balance) > 0.00001) return b.balance - a.balance;
    if (Math.abs(b.updatedAt - a.updatedAt) > 0.00001) return b.updatedAt - a.updatedAt;
    return a.uid.localeCompare(b.uid);
  });

  const rows = sorted.map((row, index) => toLeaderboardRow(index, row));
  await firestore.collection(LEADERBOARD_COLLECTION).doc(dateKey).set({
    dateKey,
    timezone: "Europe/Moscow",
    generatedAt: new Date(),
    users: rows,
    totalUsers: rows.length,
  });

  log(`Рейтинг пересчитан для даты ${dateKey}, участников: ${rows.length}`, "leaderboard");
  return rows;
}

export async function ensureDailyLeaderboardSnapshot() {
  const dateKey = getMoscowDateKey();
  const ref = firestore.collection(LEADERBOARD_COLLECTION).doc(dateKey);
  const doc = await ref.get();

  if (doc.exists) {
    const data = doc.data() as Record<string, unknown>;
    const users = Array.isArray((data as { users?: unknown[] }).users)
      ? ((data as { users: unknown[] }).users ?? [])
      : [];
    const hasBalance =
      users.length === 0 ||
      users.some((user) => typeof (user as { balance?: unknown }).balance === "number");
    if (hasBalance) {
      return data;
    }
  }

  const rows = await buildDailySnapshot(dateKey);
  return {
    dateKey,
    timezone: "Europe/Moscow",
    users: rows,
    totalUsers: rows.length,
    generatedAt: new Date(),
  };
}

export async function getLeaderboardUser(uid: string) {
  const normalizedUid = String(uid ?? "").trim();
  if (!normalizedUid) return null;

  const strictDoc = await firestore.collection(VERIFIED_USERS_COLLECTION).doc(normalizedUid).get();
  if (strictDoc.exists) {
    const entry = normalizeVerifiedUser(strictDoc.id, strictDoc.data() as Record<string, unknown>);
    return {
      uid: entry.uid,
      username: normalizeDisplayName(entry.username, `UID ${entry.uid}`),
      balance: entry.balance,
      verificationStatus: entry.verified ? "verified" : "unverified",
    };
  }

  const [byUid, byTraderId, byTraderIdSnake] = await Promise.all([
    firestore.collection(VERIFIED_USERS_COLLECTION).where("uid", "==", normalizedUid).limit(1).get(),
    firestore.collection(VERIFIED_USERS_COLLECTION).where("traderId", "==", normalizedUid).limit(1).get(),
    firestore.collection(VERIFIED_USERS_COLLECTION).where("trader_id", "==", normalizedUid).limit(1).get(),
  ]);
  const fallbackDoc = byUid.docs[0] ?? byTraderId.docs[0] ?? byTraderIdSnake.docs[0];
  if (fallbackDoc) {
    const entry = normalizeVerifiedUser(fallbackDoc.id, fallbackDoc.data() as Record<string, unknown>);
    return {
      uid: entry.uid,
      username: normalizeDisplayName(entry.username, `UID ${entry.uid}`),
      balance: entry.balance,
      verificationStatus: entry.verified ? "verified" : "unverified",
    };
  }

  const uidAsNumber = Number.parseInt(normalizedUid, 10);
  if (!Number.isNaN(uidAsNumber)) {
    const [byUidNum, byTraderIdNum, byTraderIdSnakeNum] = await Promise.all([
      firestore.collection(VERIFIED_USERS_COLLECTION).where("uid", "==", uidAsNumber).limit(1).get(),
      firestore.collection(VERIFIED_USERS_COLLECTION).where("traderId", "==", uidAsNumber).limit(1).get(),
      firestore.collection(VERIFIED_USERS_COLLECTION).where("trader_id", "==", uidAsNumber).limit(1).get(),
    ]);
    const numericDoc = byUidNum.docs[0] ?? byTraderIdNum.docs[0] ?? byTraderIdSnakeNum.docs[0];
    if (numericDoc) {
      const entry = normalizeVerifiedUser(numericDoc.id, numericDoc.data() as Record<string, unknown>);
      return {
        uid: entry.uid,
        username: normalizeDisplayName(entry.username, `UID ${entry.uid}`),
        balance: entry.balance,
        verificationStatus: entry.verified ? "verified" : "unverified",
      };
    }
  }

  return null;
}

export async function recordTradeEvent(input: {
  uid: string;
  username?: string;
  status: "open" | "win" | "loss";
  amountUsd: number;
}) {
  const ref = firestore.collection(STATS_COLLECTION).doc(input.uid);
  await firestore.runTransaction(async (transaction) => {
    const snap = await transaction.get(ref);
    const data = snap.exists ? (snap.data() as Record<string, unknown>) : {};

    const current = normalizeStats(input.uid, data);
    const next = { ...current };
    if (input.username && input.username.trim()) {
      next.username = input.username.trim();
    }

    if (input.status === "open") {
      next.totalTrades += 1;
      next.openTrades += 1;
    }

    if (input.status === "win") {
      if (next.openTrades > 0) next.openTrades -= 1;
      else next.totalTrades += 1;
      next.successfulTrades += 1;
      next.earnedUsd += input.amountUsd;
    }

    if (input.status === "loss") {
      if (next.openTrades > 0) next.openTrades -= 1;
      else next.totalTrades += 1;
      next.failedTrades += 1;
      next.lostUsd += input.amountUsd;
    }

    transaction.set(
      ref,
      {
        uid: input.uid,
        username: next.username ?? null,
        totalTrades: next.totalTrades,
        openTrades: next.openTrades,
        successfulTrades: next.successfulTrades,
        failedTrades: next.failedTrades,
        earnedUsd: Number(next.earnedUsd.toFixed(2)),
        lostUsd: Number(next.lostUsd.toFixed(2)),
        updatedAt: new Date(),
      },
      { merge: true },
    );
  });
}

let schedulerStarted = false;

export function startLeaderboardScheduler() {
  if (schedulerStarted) return;
  schedulerStarted = true;

  const scheduleNext = () => {
    const delay = getDelayUntilNextMoscowMidnight();
    setTimeout(async () => {
      try {
        await ensureDailyLeaderboardSnapshot();
      } catch (error) {
        const message = error instanceof Error ? error.message : "Неизвестная ошибка";
        log(`Ошибка ночного пересчета рейтинга: ${message}`, "leaderboard");
      } finally {
        scheduleNext();
      }
    }, delay);
  };

  scheduleNext();
}
