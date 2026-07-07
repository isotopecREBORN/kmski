import { firestore } from "./firebase";
import { storage } from "./storage";
import {
  rewardWalletsCollection,
  taskProgressCollection,
  readWallet,
  toWalletPayload,
  marketRedemptionsCollection,
} from "./rewards-store";

export type TaskPeriod = "daily" | "weekly" | "one_time";

export type TaskDefinition = {
  id: string;
  title: string;
  description: string;
  rewardPoints: number;
  period: TaskPeriod;
  category: "daily" | "weekly" | "milestone";
};

export type TaskStatus = "available" | "claimed" | "locked";

export type TaskView = TaskDefinition & {
  status: TaskStatus;
  nextAvailableAt?: string;
  lastClaimedAt?: string;
  blockedReason?: string;
};

const TASKS: TaskDefinition[] = [
  {
    id: "daily-trade",
    title: "Торговая активность",
    description: "Зафиксируйте хотя бы одну сделку за последние 24 часа.",
    rewardPoints: 15,
    period: "daily",
    category: "daily",
  },
  {
    id: "weekly-market",
    title: "Обмен в маркете",
    description: "Сделайте хотя бы один обмен или покупку в маркете за неделю.",
    rewardPoints: 40,
    period: "weekly",
    category: "weekly",
  },
  {
    id: "milestone-verified",
    title: "Верифицированный аккаунт",
    description: "Пройдите верификацию и держите баланс от $50.",
    rewardPoints: 60,
    period: "one_time",
    category: "milestone",
  },
  {
    id: "milestone-trader",
    title: "Трейдер с историей",
    description: "Наберите 15+ сделок и winrate 55%+.",
    rewardPoints: 80,
    period: "one_time",
    category: "milestone",
  },
];

type TradeStatsSnapshot = {
  uid: string;
  totalTrades: number;
  successfulTrades: number;
  failedTrades: number;
  successRate: number;
  updatedAt: Date | null;
};

type TaskContext = {
  uid: string;
  isVerified: boolean;
  balanceUsd: number;
  tradeStats: TradeStatsSnapshot | null;
  lastMarketRedemptionAt: Date | null;
};

type TaskEligibility = {
  eligible: boolean;
  reason?: string;
};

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

function formatDateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function formatWeekKey(date: Date): string {
  const target = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = (target.getUTCDay() + 6) % 7;
  target.setUTCDate(target.getUTCDate() - day);
  const weekStart = target.toISOString().slice(0, 10);
  return `${target.getUTCFullYear()}-W${weekStart}`;
}

function getPeriodKey(period: TaskPeriod, date: Date): string {
  if (period === "daily") return formatDateKey(date);
  if (period === "weekly") return formatWeekKey(date);
  return "one-time";
}

function getNextAvailableAt(period: TaskPeriod, date: Date): Date | null {
  if (period === "daily") {
    const next = new Date(date);
    next.setUTCDate(next.getUTCDate() + 1);
    return next;
  }
  if (period === "weekly") {
    const next = new Date(date);
    next.setUTCDate(next.getUTCDate() + 7);
    return next;
  }
  return null;
}

async function loadTradeStats(uid: string): Promise<TradeStatsSnapshot | null> {
  if (!uid) return null;
  const snap = await firestore.collection("user_trade_stats").doc(uid).get();
  if (!snap.exists) {
    return {
      uid,
      totalTrades: 0,
      successfulTrades: 0,
      failedTrades: 0,
      successRate: 0,
      updatedAt: null,
    };
  }
  const data = snap.data() as Record<string, unknown>;
  const successful = asNumber(data.successfulTrades);
  const failed = asNumber(data.failedTrades);
  const closed = successful + failed;
  const successRate = closed > 0 ? (successful / closed) * 100 : 0;
  return {
    uid,
    totalTrades: asNumber(data.totalTrades),
    successfulTrades: successful,
    failedTrades: failed,
    successRate: Number(successRate.toFixed(2)),
    updatedAt: asDate(data.updatedAt),
  };
}

async function loadLastMarketRedemption(telegramId: string): Promise<Date | null> {
  try {
    const snap = await marketRedemptionsCollection.where("telegramId", "==", telegramId).limit(25).get();
    if (snap.empty) return null;
    let latest: Date | null = null;
    for (const doc of snap.docs) {
      const data = doc.data() as Record<string, unknown>;
      const createdAt = asDate(data.createdAt);
      if (createdAt && (!latest || createdAt.getTime() > latest.getTime())) {
        latest = createdAt;
      }
    }
    return latest;
  } catch {
    return null;
  }
}

async function buildTaskContext(telegramId: string): Promise<TaskContext> {
  const verified = await storage.getVerifiedUserByTelegramId(telegramId);
  const uid = verified?.uid ?? "";

  const [tradeStats, lastMarketRedemptionAt] = await Promise.all([
    loadTradeStats(uid),
    loadLastMarketRedemption(telegramId),
  ]);

  return {
    uid,
    isVerified: Boolean(verified?.isVerified),
    balanceUsd: asNumber(verified?.balance ?? "0"),
    tradeStats,
    lastMarketRedemptionAt,
  };
}

function isWithinHours(date: Date | null, hours: number, now: Date): boolean {
  if (!date) return false;
  return now.getTime() - date.getTime() <= hours * 60 * 60 * 1000;
}

function getTaskEligibility(task: TaskDefinition, context: TaskContext, now: Date): TaskEligibility {
  switch (task.id) {
    case "daily-trade": {
      if (!context.tradeStats || !isWithinHours(context.tradeStats.updatedAt, 24, now)) {
        return { eligible: false, reason: "Нет свежих сделок за последние 24 часа." };
      }
      if (context.tradeStats.totalTrades <= 0) {
        return { eligible: false, reason: "Не найдено сделок в статистике." };
      }
      return { eligible: true };
    }
    case "weekly-market": {
      if (!context.lastMarketRedemptionAt || !isWithinHours(context.lastMarketRedemptionAt, 24 * 7, now)) {
        return { eligible: false, reason: "Нужна покупка в маркете за последнюю неделю." };
      }
      return { eligible: true };
    }
    case "milestone-verified": {
      if (!context.isVerified) {
        return { eligible: false, reason: "Требуется верификация аккаунта." };
      }
      if (context.balanceUsd < 50) {
        return { eligible: false, reason: "Баланс должен быть не ниже $50." };
      }
      return { eligible: true };
    }
    case "milestone-trader": {
      const stats = context.tradeStats;
      if (!stats || stats.totalTrades < 15) {
        return { eligible: false, reason: "Нужно минимум 15 сделок." };
      }
      if (stats.successRate < 55) {
        return { eligible: false, reason: "Winrate должен быть не ниже 55%." };
      }
      return { eligible: true };
    }
    default:
      return { eligible: true };
  }
}

export async function listTasksForUser(telegramId: string): Promise<TaskView[]> {
  const now = new Date();
  const progressSnap = await taskProgressCollection.where("telegramId", "==", telegramId).get();
  const progressMap = new Map<string, Record<string, unknown>>();
  for (const doc of progressSnap.docs) {
    progressMap.set(doc.id, doc.data() as Record<string, unknown>);
  }

  const context = await buildTaskContext(telegramId);

  const views = await Promise.all(
    TASKS.map(async (task) => {
      const key = `${telegramId}_${task.id}`;
      const progress = progressMap.get(key);
      const lastClaimKey = typeof progress?.lastClaimKey === "string" ? progress.lastClaimKey : "";
      const claimCount = Math.max(0, Math.floor(asNumber(progress?.claimCount)));
      const lastClaimedAt = asDate(progress?.updatedAt);

      const periodKey = getPeriodKey(task.period, now);
      const isClaimed =
        task.period === "one_time"
          ? claimCount > 0
          : Boolean(lastClaimKey) && lastClaimKey === periodKey;

      const nextAvailable = isClaimed ? getNextAvailableAt(task.period, now) : null;
      const eligibility = getTaskEligibility(task, context, now);

      return {
        ...task,
        status: isClaimed ? "claimed" : eligibility.eligible ? "available" : "locked",
        nextAvailableAt: nextAvailable ? nextAvailable.toISOString() : undefined,
        lastClaimedAt: lastClaimedAt ? lastClaimedAt.toISOString() : undefined,
        blockedReason: !eligibility.eligible ? eligibility.reason : undefined,
      };
    }),
  );

  return views;
}

export async function claimTaskReward(telegramId: string, taskId: string) {
  const task = TASKS.find((entry) => entry.id === taskId);
  if (!task) {
    throw new Error("task_not_found");
  }

  const now = new Date();
  const periodKey = getPeriodKey(task.period, now);
  const progressRef = taskProgressCollection.doc(`${telegramId}_${task.id}`);
  const walletRef = rewardWalletsCollection.doc(telegramId);

  const context = await buildTaskContext(telegramId);
  const eligibility = getTaskEligibility(task, context, now);
  if (!eligibility.eligible) {
    throw new Error("task_not_ready");
  }

  return firestore.runTransaction(async (tx) => {
    const [progressSnap, walletSnap] = await Promise.all([tx.get(progressRef), tx.get(walletRef)]);
    const progress = progressSnap.exists ? (progressSnap.data() as Record<string, unknown>) : {};
    const lastClaimKey = typeof progress.lastClaimKey === "string" ? progress.lastClaimKey : "";
    const claimCount = Math.max(0, Math.floor(asNumber(progress.claimCount)));

    const isClaimed =
      task.period === "one_time"
        ? claimCount > 0
        : Boolean(lastClaimKey) && lastClaimKey === periodKey;

    if (isClaimed) {
      throw new Error("task_already_claimed");
    }

    const wallet = readWallet(telegramId, walletSnap.exists ? (walletSnap.data() as Record<string, unknown>) : {});
    const nextWallet = {
      ...wallet,
      points: wallet.points + task.rewardPoints,
    };

    tx.set(walletRef, toWalletPayload(nextWallet, walletSnap.exists), { merge: true });
    tx.set(
      progressRef,
      {
        telegramId,
        taskId: task.id,
        lastClaimKey: periodKey,
        claimCount: claimCount + 1,
        updatedAt: now,
        createdAt: progressSnap.exists ? progress.createdAt ?? now : now,
      },
      { merge: true },
    );

    return {
      task,
      wallet: nextWallet,
    };
  });
}
