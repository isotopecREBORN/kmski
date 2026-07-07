import { firestore } from "./firebase";
import { rewardWalletsCollection, marketRedemptionsCollection, readWallet, toWalletPayload } from "./rewards-store";

export type MarketItemType = "balance" | "perk" | "cosmetic";

export type MarketItem = {
  id: string;
  title: string;
  description: string;
  pricePoints: number;
  type: MarketItemType;
  valueUsd?: number;
  badge?: string;
};

export const MARKET_ITEMS: MarketItem[] = [
  {
    id: "balance-10",
    title: "Баланс +$10",
    description: "Мгновенное пополнение внутреннего баланса.",
    pricePoints: 1000,
    type: "balance",
    valueUsd: 10,
  },
  {
    id: "balance-20",
    title: "Баланс +$20",
    description: "Подходит для длинной серии сделок.",
    pricePoints: 2000,
    type: "balance",
    valueUsd: 20,
  },
  {
    id: "balance-25",
    title: "Баланс +$25",
    description: "Усиленный пакет пополнения.",
    pricePoints: 2500,
    type: "balance",
    valueUsd: 25,
  },
  {
    id: "balance-50",
    title: "Баланс +$50",
    description: "Пополнение для уверенного разгона.",
    pricePoints: 5000,
    type: "balance",
    valueUsd: 50,
  },
  {
    id: "balance-75",
    title: "Баланс +$75",
    description: "Повышенный лимит для рабочего дня.",
    pricePoints: 7500,
    type: "balance",
    valueUsd: 75,
  },
  {
    id: "balance-100",
    title: "Баланс +$100",
    description: "Премиальный пакет пополнения.",
    pricePoints: 10000,
    type: "balance",
    valueUsd: 100,
  },
  {
    id: "balance-200",
    title: "Баланс +$200",
    description: "Максимальный пакет пополнения.",
    pricePoints: 20000,
    type: "balance",
    valueUsd: 200,
  },
  {
    id: "vip-signals-7d",
    title: "VIP сигналы 7 дней",
    description: "Доступ к расширенным сигналам на неделю.",
    pricePoints: 1800,
    type: "perk",
    badge: "VIP",
  },
  {
    id: "tournament-pass",
    title: "Турнирный пропуск",
    description: "Пропуск в закрытый турнирный поток.",
    pricePoints: 1400,
    type: "perk",
    badge: "PRO",
  },
  {
    id: "profile-badge",
    title: "Неоновый бейдж",
    description: "Кастомный бейдж в профиле и лидерборде.",
    pricePoints: 900,
    type: "cosmetic",
    badge: "NEON",
  },
];

export async function purchaseMarketItem(telegramId: string, itemId: string) {
  const item = MARKET_ITEMS.find((entry) => entry.id === itemId);
  if (!item) {
    throw new Error("item_not_found");
  }

  const walletRef = rewardWalletsCollection.doc(telegramId);
  const redemptionRef = marketRedemptionsCollection.doc(`${telegramId}_${Date.now()}`);

  return firestore.runTransaction(async (tx) => {
    const walletSnap = await tx.get(walletRef);
    const wallet = readWallet(telegramId, walletSnap.exists ? (walletSnap.data() as Record<string, unknown>) : {});

    if (wallet.points < item.pricePoints) {
      throw new Error("not_enough_points");
    }

    const nextInventory = { ...wallet.inventory };
    let nextBalance = wallet.bonusBalance;

    if (item.type === "balance" && item.valueUsd) {
      nextBalance = Number((wallet.bonusBalance + item.valueUsd).toFixed(2));
    } else {
      nextInventory[item.id] = (nextInventory[item.id] ?? 0) + 1;
    }

    const nextWallet = {
      ...wallet,
      points: wallet.points - item.pricePoints,
      bonusBalance: nextBalance,
      inventory: nextInventory,
    };

    tx.set(walletRef, toWalletPayload(nextWallet, walletSnap.exists), { merge: true });
    tx.set(
      redemptionRef,
      {
        telegramId,
        itemId: item.id,
        pricePoints: item.pricePoints,
        type: item.type,
        valueUsd: item.valueUsd ?? null,
        createdAt: new Date(),
      },
      { merge: true },
    );

    return { item, wallet: nextWallet };
  });
}
