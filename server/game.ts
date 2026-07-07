import crypto from "node:crypto";
import { firestore } from "./firebase";
import { gameSessionsCollection, rewardWalletsCollection, readWallet, toWalletPayload } from "./rewards-store";

export type DiceChoice = "high" | "low";

type GamePlayInput = {
  stake: number;
  choice: DiceChoice;
};

type GameSession = {
  totalPlays: number;
  totalWins: number;
  totalLosses: number;
  totalWagered: number;
  lastPlayedAt: Date | null;
  lastRoll: number;
  lastChoice: DiceChoice | null;
  lastStake: number;
  lastDelta: number;
};

const DEFAULT_COOLDOWN_MS = Number(process.env.GAME_PLAY_COOLDOWN_MS ?? 8000);
const DEFAULT_MIN_STAKE = Number(process.env.GAME_MIN_STAKE ?? 10);
const DEFAULT_MAX_STAKE = Number(process.env.GAME_MAX_STAKE ?? 1000);

function asNumber(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

function asDate(value: unknown): Date | null {
  if (!value) return null;
  if (value instanceof Date) return value;
  if (typeof value === "object" && value !== null && "toDate" in value) {
    const maybeFn = (value as { toDate?: () => Date }).toDate;
    if (typeof maybeFn === "function") {
      return maybeFn.call(value);
    }
  }
  return null;
}

function getLimits(): { min: number; max: number } {
  const minCandidate = Number.isFinite(DEFAULT_MIN_STAKE) ? Math.floor(DEFAULT_MIN_STAKE) : 10;
  const min = minCandidate > 0 ? minCandidate : 10;
  const maxCandidate = Number.isFinite(DEFAULT_MAX_STAKE) ? Math.floor(DEFAULT_MAX_STAKE) : 1000;
  const max = Math.max(min, maxCandidate > 0 ? maxCandidate : 1000);
  return { min, max };
}

function getCooldownMs(): number {
  const value = Number.isFinite(DEFAULT_COOLDOWN_MS) ? Math.floor(DEFAULT_COOLDOWN_MS) : 8000;
  return value >= 0 ? value : 8000;
}

function normalizeChoice(value: unknown): DiceChoice | null {
  if (value === "high" || value === "low") return value;
  return null;
}

function readSession(data?: Record<string, unknown>): GameSession {
  return {
    totalPlays: Math.max(0, Math.floor(asNumber(data?.totalPlays))),
    totalWins: Math.max(0, Math.floor(asNumber(data?.totalWins))),
    totalLosses: Math.max(0, Math.floor(asNumber(data?.totalLosses))),
    totalWagered: Math.max(0, Math.floor(asNumber(data?.totalWagered))),
    lastPlayedAt: asDate(data?.lastPlayedAt),
    lastRoll: Math.max(0, Math.floor(asNumber(data?.lastRoll))),
    lastChoice: normalizeChoice(data?.lastChoice) ?? null,
    lastStake: Math.max(0, Math.floor(asNumber(data?.lastStake))),
    lastDelta: Math.floor(asNumber(data?.lastDelta)),
  };
}

export async function playDiceGame(telegramId: string, input: GamePlayInput) {
  const stake = Math.floor(asNumber(input.stake));
  const choice = normalizeChoice(input.choice);
  if (!Number.isFinite(stake) || stake <= 0) {
    throw new Error("invalid_stake");
  }
  if (!choice) {
    throw new Error("invalid_choice");
  }

  const { min, max } = getLimits();
  if (stake < min) {
    throw new Error("stake_too_low");
  }
  if (stake > max) {
    throw new Error("stake_too_high");
  }

  const now = new Date();
  const cooldownMs = getCooldownMs();
  const sessionRef = gameSessionsCollection.doc(telegramId);
  const walletRef = rewardWalletsCollection.doc(telegramId);

  return firestore.runTransaction(async (tx) => {
    const [sessionSnap, walletSnap] = await Promise.all([tx.get(sessionRef), tx.get(walletRef)]);
    const session = readSession(sessionSnap.exists ? (sessionSnap.data() as Record<string, unknown>) : undefined);

    if (session.lastPlayedAt && cooldownMs > 0 && now.getTime() - session.lastPlayedAt.getTime() < cooldownMs) {
      throw new Error("cooldown");
    }

    const wallet = readWallet(telegramId, walletSnap.exists ? (walletSnap.data() as Record<string, unknown>) : {});
    if (wallet.points < stake) {
      throw new Error("not_enough_points");
    }

    const roll = crypto.randomInt(1, 7);
    const isHigh = roll >= 4;
    const win = choice === "high" ? isHigh : !isHigh;
    const delta = win ? stake : -stake;

    const nextWallet = {
      ...wallet,
      points: wallet.points + delta,
    };

    const nextSession = {
      totalPlays: session.totalPlays + 1,
      totalWins: session.totalWins + (win ? 1 : 0),
      totalLosses: session.totalLosses + (win ? 0 : 1),
      totalWagered: session.totalWagered + stake,
      lastPlayedAt: now,
      lastRoll: roll,
      lastChoice: choice,
      lastStake: stake,
      lastDelta: delta,
    };

    tx.set(walletRef, toWalletPayload(nextWallet, walletSnap.exists), { merge: true });
    tx.set(sessionRef, { ...nextSession, updatedAt: now }, { merge: true });

    return {
      roll,
      win,
      delta,
      stake,
      choice,
      points: nextWallet.points,
      bonusBalance: nextWallet.bonusBalance,
      cooldownMs,
      nextAllowedAt: cooldownMs > 0 ? new Date(now.getTime() + cooldownMs).toISOString() : undefined,
    };
  });
}
