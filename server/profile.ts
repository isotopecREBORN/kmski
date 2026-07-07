import { firestore } from "./firebase";
import { storage } from "./storage";
import { parseBalance } from "./balance-utils";

type TradeStats = {
  totalTrades: number;
  openTrades: number;
  successfulTrades: number;
  failedTrades: number;
  earnedUsd: number;
  lostUsd: number;
  netProfitUsd: number;
  successRate: number;
};

export type ProfileSummary = {
  telegramId: string;
  uid: string;
  username: string;
  firstName: string;
  balance: string;
  points: number;
  rank: number | null;
  accessStatus: string;
  verificationStatus: "verified" | "unverified";
  stats: TradeStats;
};

const MSK_OFFSET_MS = 3 * 60 * 60 * 1000;
const LEADERBOARD_COLLECTION = "leaderboards_daily";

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
    if (typeof value === "string" && value.trim()) {
      return value.trim();
    }
    if (typeof value === "number" && Number.isFinite(value)) {
      return String(value);
    }
  }
  return "";
}

export function calculatePoints(stats: TradeStats, verifiedBalance: number): number {
  const profitBonus = Math.max(0, Math.round(stats.netProfitUsd * 0.45));
  const balanceBonus = Math.max(0, Math.round(verifiedBalance * 0.3));
  const points =
    stats.successfulTrades * 12 +
    stats.openTrades * 3 +
    profitBonus +
    balanceBonus -
    stats.failedTrades * 4;

  return Math.max(0, points);
}

function getMoscowDateKey(base = new Date()): string {
  const moscow = new Date(base.getTime() + MSK_OFFSET_MS);
  const year = moscow.getUTCFullYear();
  const month = String(moscow.getUTCMonth() + 1).padStart(2, "0");
  const day = String(moscow.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

async function getDailyLeaderboardRank(uid: string): Promise<number | null> {
  const normalizedUid = String(uid).trim();
  if (!normalizedUid) return null;

  const dateKey = getMoscowDateKey();
  const doc = await firestore.collection(LEADERBOARD_COLLECTION).doc(dateKey).get();
  if (!doc.exists) return null;

  const data = doc.data() as Record<string, unknown>;
  const users = Array.isArray(data.users) ? (data.users as Array<Record<string, unknown>>) : [];
  const row = users.find((item) => String(item.uid ?? "").trim() === normalizedUid);
  if (!row) return null;

  const rank = asNumber(row.rank);
  return rank > 0 ? rank : null;
}

function buildTradeStats(data: Record<string, unknown>): TradeStats {
  const totalTrades = asNumber(data.totalTrades);
  const openTrades = asNumber(data.openTrades);
  const successfulTrades = asNumber(data.successfulTrades);
  const failedTrades = asNumber(data.failedTrades);
  const earnedUsd = asNumber(data.earnedUsd);
  const lostUsd = asNumber(data.lostUsd);
  const closedTrades = successfulTrades + failedTrades;
  const successRate = closedTrades > 0 ? (successfulTrades / closedTrades) * 100 : 0;

  return {
    totalTrades,
    openTrades,
    successfulTrades,
    failedTrades,
    earnedUsd: Number(earnedUsd.toFixed(2)),
    lostUsd: Number(lostUsd.toFixed(2)),
    netProfitUsd: Number((earnedUsd - lostUsd).toFixed(2)),
    successRate: Number(successRate.toFixed(2)),
  };
}

export async function getProfileByTelegramId(telegramId: string): Promise<ProfileSummary | null> {
  const normalizedTelegramId = String(telegramId).trim();
  if (!normalizedTelegramId) return null;

  const [verified, user] = await Promise.all([
    storage.getVerifiedUserByTelegramId(normalizedTelegramId),
    storage.getUserByTelegramId(normalizedTelegramId),
  ]);

  const uid = verified?.uid ?? "";
  const [statsSnap, rank] = await Promise.all([
    uid ? firestore.collection("user_trade_stats").doc(uid).get() : Promise.resolve(null),
    uid ? getDailyLeaderboardRank(uid) : Promise.resolve(null),
  ]);
  const statsData = statsSnap && statsSnap.exists ? (statsSnap.data() as Record<string, unknown>) : {};
  const stats = buildTradeStats(statsData);
  const parsedBalance = parseBalance(verified?.balance);
  const balanceValue = parsedBalance ?? 0;
  const minBalance = Number(process.env.MIN_REQUIRED_BALANCE ?? 10);
  const isVerified = Boolean(verified?.isVerified);
  const hasStoredBalance = parsedBalance !== null;
  const hasSufficientBalance = hasStoredBalance ? balanceValue >= minBalance : isVerified;
  const accessStatus = isVerified ? (hasSufficientBalance ? "active" : "low_balance") : "not_verified";
  const verificationStatus = isVerified ? "verified" : "unverified";
  const points = calculatePoints(stats, balanceValue);

  return {
    telegramId: normalizedTelegramId,
    uid,
    username: verified?.username ?? user?.username ?? "",
    firstName: user?.firstName ?? "",
    balance: verified?.balance ?? "",
    points,
    rank,
    accessStatus,
    verificationStatus,
    stats,
  };
}
