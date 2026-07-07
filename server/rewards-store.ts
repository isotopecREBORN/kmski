import { firestore } from "./firebase";

export const rewardWalletsCollection = firestore.collection("reward_wallets");
export const taskProgressCollection = firestore.collection("task_progress");
export const marketRedemptionsCollection = firestore.collection("market_redemptions");
export const gameSessionsCollection = firestore.collection("game_sessions");
export const withdrawalRequestsCollection = firestore.collection("withdrawal_requests");

type InventoryMap = Record<string, number>;

export type RewardWallet = {
  telegramId: string;
  points: number;
  bonusBalance: number;
  inventory: InventoryMap;
  createdAt: Date;
  updatedAt: Date;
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

function normalizeInventory(value: unknown): InventoryMap {
  if (!value || typeof value !== "object") return {};
  const result: InventoryMap = {};
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    const count = Math.max(0, Math.floor(asNumber(raw)));
    if (count > 0) {
      result[key] = count;
    }
  }
  return result;
}

export function readWallet(telegramId: string, data?: Record<string, unknown> | null): RewardWallet {
  const createdAt = asDate(data?.createdAt) ?? new Date();
  return {
    telegramId,
    points: Math.max(0, Math.floor(asNumber(data?.points))),
    bonusBalance: Math.max(0, Number(asNumber(data?.bonusBalance).toFixed(2))),
    inventory: normalizeInventory(data?.inventory),
    createdAt,
    updatedAt: asDate(data?.updatedAt) ?? createdAt,
  };
}

export function toWalletPayload(wallet: RewardWallet, hasExisting: boolean): Record<string, unknown> {
  return {
    telegramId: wallet.telegramId,
    points: wallet.points,
    bonusBalance: Number(wallet.bonusBalance.toFixed(2)),
    inventory: wallet.inventory,
    createdAt: hasExisting ? wallet.createdAt : new Date(),
    updatedAt: new Date(),
  };
}

export async function getRewardWallet(telegramId: string): Promise<RewardWallet> {
  const ref = rewardWalletsCollection.doc(telegramId);
  const snap = await ref.get();
  if (!snap.exists) {
    const wallet = readWallet(telegramId, {});
    await ref.set(toWalletPayload(wallet, false), { merge: true });
    return wallet;
  }
  return readWallet(telegramId, snap.data() as Record<string, unknown>);
}

export function inventoryToList(inventory: InventoryMap): Array<{ itemId: string; count: number }> {
  return Object.entries(inventory)
    .map(([itemId, count]) => ({ itemId, count }))
    .filter((entry) => entry.count > 0);
}
