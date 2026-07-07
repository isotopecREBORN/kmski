import { firestore } from "./firebase";
import { log } from "./index";
import { storage } from "./storage";
import { withdrawalRequestsCollection, rewardWalletsCollection, readWallet, toWalletPayload } from "./rewards-store";

export type WithdrawalStatus = "pending" | "processed";

export type WithdrawalRequest = {
  id: string;
  telegramId: string;
  uid: string;
  amountUsd: number;
  status: WithdrawalStatus;
  createdAt: string;
  processedAt?: string;
  processedBy?: string;
};

const MIN_WITHDRAW_USD = Number(process.env.MIN_WITHDRAW_USD ?? 10);
const MSK_OFFSET_MS = 3 * 60 * 60 * 1000;

function nowIso() {
  return new Date().toISOString();
}

function toMskDate(date: Date) {
  return new Date(date.getTime() + MSK_OFFSET_MS);
}

function isWithdrawalWindow(date: Date): boolean {
  const msk = toMskDate(date);
  const day = msk.getUTCDay();
  const hours = msk.getUTCHours();
  return day === 3 && hours >= 17 && hours < 19;
}

function roundUsd(value: number): number {
  return Number(Math.max(0, value).toFixed(2));
}

function getBotToken(): string {
  return (
    process.env.BALANCE_AUDIT_NOTIFY_BOT_TOKEN ??
    process.env.TELEGRAM_NEWS_BOT_TOKEN ??
    process.env.TELEGRAM_GATEWAY_BOT_TOKEN ??
    ""
  ).trim();
}

async function sendTelegramMessage(telegramId: string, text: string): Promise<boolean> {
  const token = getBotToken();
  if (!token) return false;
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: Number(telegramId),
        text,
      }),
    });
    const payload = (await res.json()) as { ok?: boolean };
    return Boolean(payload.ok);
  } catch {
    return false;
  }
}

async function hasPendingRequest(telegramId: string): Promise<boolean> {
  const snap = await withdrawalRequestsCollection.where("telegramId", "==", telegramId).limit(20).get();
  for (const doc of snap.docs) {
    const data = doc.data() as Record<string, unknown>;
    if (data.status === "pending") {
      return true;
    }
  }
  return false;
}

export async function listWithdrawalRequests(limit = 50): Promise<WithdrawalRequest[]> {
  const snap = await withdrawalRequestsCollection.limit(Math.max(limit, 1)).get();
  return snap.docs
    .map((doc) => {
      const data = doc.data() as Record<string, unknown>;
      return {
        id: doc.id,
        telegramId: String(data.telegramId ?? ""),
        uid: String(data.uid ?? ""),
        amountUsd: Number(data.amountUsd ?? 0),
        status: data.status === "processed" ? "processed" : "pending",
        createdAt: typeof data.createdAt === "string" ? data.createdAt : nowIso(),
        processedAt: typeof data.processedAt === "string" ? data.processedAt : undefined,
        processedBy: typeof data.processedBy === "string" ? data.processedBy : undefined,
      } satisfies WithdrawalRequest;
    })
    .sort((left, right) => new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime())
    .slice(0, limit);
}

export async function createWithdrawalRequest(telegramId: string, amountUsd: number) {
  const now = new Date();
  if (!isWithdrawalWindow(now)) {
    throw new Error("withdrawal_closed");
  }

  const normalizedAmount = roundUsd(amountUsd);
  if (!Number.isFinite(normalizedAmount) || normalizedAmount <= 0) {
    throw new Error("invalid_amount");
  }
  if (normalizedAmount < MIN_WITHDRAW_USD) {
    throw new Error("min_amount");
  }

  const pending = await hasPendingRequest(telegramId);
  if (pending) {
    throw new Error("pending_exists");
  }

  const verified = await storage.getVerifiedUserByTelegramId(telegramId);
  const uid = verified?.uid ?? "";
  const requestId = `${telegramId}_${Date.now()}`;

  const walletRef = rewardWalletsCollection.doc(telegramId);
  const requestRef = withdrawalRequestsCollection.doc(requestId);

  const result = await firestore.runTransaction(async (tx) => {
    const walletSnap = await tx.get(walletRef);
    const wallet = readWallet(telegramId, walletSnap.exists ? (walletSnap.data() as Record<string, unknown>) : {});
    if (wallet.bonusBalance < normalizedAmount) {
      throw new Error("not_enough_balance");
    }

    const nextWallet = {
      ...wallet,
      bonusBalance: roundUsd(wallet.bonusBalance - normalizedAmount),
    };

    const request: WithdrawalRequest = {
      id: requestId,
      telegramId,
      uid,
      amountUsd: normalizedAmount,
      status: "pending",
      createdAt: nowIso(),
    };

    tx.set(walletRef, toWalletPayload(nextWallet, walletSnap.exists), { merge: true });
    tx.set(requestRef, request, { merge: true });

    return { request, wallet: nextWallet };
  });

  const ok = await sendTelegramMessage(
    telegramId,
    `Заявка на вывод успешно создана.\nСумма: $${result.request.amountUsd.toFixed(2)}.\nОжидайте обработки модератора.`,
  );
  if (!ok) {
    log(`Не удалось отправить уведомление о выводе для TG ${telegramId}`, "withdrawals");
  }

  return result;
}

export async function processWithdrawalRequest(requestId: string, adminId: string) {
  const ref = withdrawalRequestsCollection.doc(requestId);
  const now = nowIso();

  const result = await firestore.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) {
      throw new Error("not_found");
    }
    const data = snap.data() as Record<string, unknown>;
    if (data.status === "processed") {
      throw new Error("already_processed");
    }

    const updated = {
      status: "processed",
      processedAt: now,
      processedBy: adminId,
      updatedAt: now,
    };

    tx.set(ref, updated, { merge: true });

    return {
      telegramId: String(data.telegramId ?? ""),
      amountUsd: Number(data.amountUsd ?? 0),
    };
  });

  if (result.telegramId) {
    const ok = await sendTelegramMessage(
      result.telegramId,
      `Заявка на вывод обработана.\nТорговый счет пополнен на $${result.amountUsd.toFixed(2)}.`,
    );
    if (!ok) {
      log(`Не удалось отправить уведомление об обработке вывода для TG ${result.telegramId}`, "withdrawals");
    }
  }

  return result;
}
