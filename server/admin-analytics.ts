import { firestore } from "./firebase";
import { listBroadcastLogs } from "./admin-broadcast";
import { calculatePoints } from "./profile";
import type { TournamentRecord } from "./tournaments";
import { listTournaments } from "./tournaments";
import { normalizeDisplayName } from "./text-utils";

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

export type TournamentLeaderboardEntry = {
  uid: string;
  telegramId: string;
  username: string;
  firstName: string;
  points: number;
  tournamentScore: number;
  successRate: number;
  netProfitUsd: number;
  balance: number;
  totalTrades: number;
  openTrades: number;
  verificationStatus: "verified" | "unverified";
  accessStatus: string;
};

export type TournamentInsight = {
  id: string;
  title: string;
  status: TournamentRecord["status"];
  prizePool: string;
  periodLabel: string;
  entryRequirement: string;
  startsAt: string;
  endsAt: string;
  participantsCount: number;
  averageTournamentScore: number;
  averageSuccessRate: number;
  scoringFormula: string;
  leaderboard: TournamentLeaderboardEntry[];
};

export type AdminAnalytics = {
  summary: {
    eligibleTournamentUsers: number;
    averageTournamentScore: number;
    totalBroadcastFailures: number;
    totalBroadcastSends: number;
    lastBroadcastAt: string;
  };
  users: TournamentLeaderboardEntry[];
  tournaments: TournamentInsight[];
};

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

export function calculateTournamentScore(stats: TradeStats, balance: number): number {
  const profitWeight = stats.netProfitUsd * 1.65;
  const accuracyWeight = stats.successRate * 8.5;
  const volumeWeight = stats.totalTrades * 2.25;
  const stabilityWeight = stats.successfulTrades * 5 - stats.failedTrades * 2.75;
  const capitalWeight = Math.min(balance, 500) * 0.18;
  const score = profitWeight + accuracyWeight + volumeWeight + stabilityWeight + capitalWeight;
  return Math.max(0, Number(score.toFixed(2)));
}

async function loadUsersBase() {
  const [verifiedSnap, usersSnap, allUsersSnap, tradeStatsSnap] = await Promise.all([
    firestore.collection("verified_users").get(),
    firestore.collection("users").get(),
    firestore.collection("all_users").get(),
    firestore.collection("user_trade_stats").get(),
  ]);

  const verifiedByUid = new Map<string, Record<string, unknown>>();
  for (const doc of verifiedSnap.docs) {
    const data = doc.data() as Record<string, unknown>;
    const uid = readString(data, "uid", "traderId", "trader_id") || doc.id;
    verifiedByUid.set(uid, data);
  }

  const userProfiles = new Map<string, Record<string, unknown>>();
  for (const doc of usersSnap.docs) {
    const data = doc.data() as Record<string, unknown>;
    const telegramId = readString(data, "telegramId", "telegram_id");
    if (telegramId) userProfiles.set(telegramId, data);
  }
  for (const doc of allUsersSnap.docs) {
    const data = doc.data() as Record<string, unknown>;
    const telegramId = readString(data, "telegramId", "telegram_id") || doc.id;
    if (telegramId && !userProfiles.has(telegramId)) {
      userProfiles.set(telegramId, data);
    }
  }

  const users = tradeStatsSnap.docs
    .map((doc) => {
      const uid = doc.id;
      const stats = buildTradeStats(doc.data() as Record<string, unknown>);
      const verified = verifiedByUid.get(uid) ?? {};
      const telegramId = readString(verified, "telegramId", "telegram_id");
      const profile = (telegramId ? userProfiles.get(telegramId) : undefined) ?? {};
      const balance = asNumber(verified.balance);
      const points = calculatePoints(stats, balance);
      const tournamentScore = calculateTournamentScore(stats, balance);
      const username = normalizeDisplayName(
        readString(verified, "username") || readString(profile, "username"),
        `UID ${uid}`,
      );
      const firstName = readString(profile, "firstName", "first_name");
      const isVerified = Boolean(verified.isVerified ?? verified.is_verified ?? telegramId);
      return {
        uid,
        telegramId,
        username,
        firstName,
        points,
        tournamentScore,
        successRate: stats.successRate,
        netProfitUsd: stats.netProfitUsd,
        balance: Number(balance.toFixed(2)),
        totalTrades: stats.totalTrades,
        openTrades: stats.openTrades,
        verificationStatus: isVerified ? "verified" : "unverified",
        accessStatus: isVerified ? "active" : "unverified",
      } satisfies TournamentLeaderboardEntry;
    })
    .sort((left, right) => {
      if (left.tournamentScore !== right.tournamentScore) {
        return right.tournamentScore - left.tournamentScore;
      }
      if (left.points !== right.points) {
        return right.points - left.points;
      }
      if (left.netProfitUsd !== right.netProfitUsd) {
        return right.netProfitUsd - left.netProfitUsd;
      }
      return right.successRate - left.successRate;
    });

  return users;
}

function buildTournamentInsight(
  tournament: TournamentRecord,
  leaderboard: TournamentLeaderboardEntry[],
): TournamentInsight {
  const activeEntries =
    tournament.status === "completed"
      ? []
      : leaderboard.filter((item) => item.verificationStatus === "verified" && item.balance >= 10);

  const averageTournamentScore =
    activeEntries.length > 0
      ? Number(
          (activeEntries.reduce((sum, item) => sum + item.tournamentScore, 0) / activeEntries.length).toFixed(2),
        )
      : 0;
  const averageSuccessRate =
    activeEntries.length > 0
      ? Number((activeEntries.reduce((sum, item) => sum + item.successRate, 0) / activeEntries.length).toFixed(2))
      : 0;

  return {
    id: tournament.id,
    title: tournament.title,
    status: tournament.status,
    prizePool: tournament.prizePool,
    periodLabel: tournament.periodLabel,
    entryRequirement: tournament.entryRequirement,
    startsAt: tournament.startsAt,
    endsAt: tournament.endsAt,
    participantsCount: activeEntries.length,
    averageTournamentScore,
    averageSuccessRate,
    scoringFormula:
      "Score = profit * 1.65 + winrate * 8.5 + trades * 2.25 + wins * 5 - losses * 2.75 + balance bonus",
    leaderboard: activeEntries.slice(0, tournament.status === "active" ? 10 : 5),
  };
}

export async function listTournamentInsights(
  inputTournaments?: TournamentRecord[],
): Promise<TournamentInsight[]> {
  const [users, tournaments] = await Promise.all([loadUsersBase(), inputTournaments ? Promise.resolve(inputTournaments) : listTournaments()]);
  return tournaments.map((item) => buildTournamentInsight(item, users));
}

export async function buildAdminAnalytics(): Promise<AdminAnalytics> {
  const [users, tournaments, broadcasts] = await Promise.all([
    loadUsersBase(),
    listTournaments(),
    listBroadcastLogs(50),
  ]);

  const tournamentInsights = tournaments.map((item) => buildTournamentInsight(item, users));
  const eligibleTournamentUsers = users.filter(
    (item) => item.verificationStatus === "verified" && item.balance >= 10 && item.totalTrades > 0,
  );
  const totalBroadcastFailures = broadcasts.reduce((sum, item) => sum + item.failedCount, 0);
  const totalBroadcastSends = broadcasts.reduce((sum, item) => sum + item.sentCount, 0);
  const averageTournamentScore =
    eligibleTournamentUsers.length > 0
      ? Number(
          (
            eligibleTournamentUsers.reduce((sum, item) => sum + item.tournamentScore, 0) /
            eligibleTournamentUsers.length
          ).toFixed(2),
        )
      : 0;

  return {
    summary: {
      eligibleTournamentUsers: eligibleTournamentUsers.length,
      averageTournamentScore,
      totalBroadcastFailures,
      totalBroadcastSends,
      lastBroadcastAt: broadcasts[0]?.createdAt ?? "",
    },
    users: users.slice(0, 50),
    tournaments: tournamentInsights,
  };
}
