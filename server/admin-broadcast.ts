import { firestore } from "./firebase";

export type BroadcastSegment = "all" | "verified" | "non_verified";
export type BroadcastMediaType = "text" | "photo" | "video" | "document";

export type BroadcastLog = {
  id: string;
  segment: BroadcastSegment;
  text: string;
  mediaType: BroadcastMediaType;
  mediaUrl: string;
  sentCount: number;
  failedCount: number;
  createdAt: string;
};

const BROADCASTS_COLLECTION = "admin_broadcasts";

function getBotToken(): string {
  return (
    process.env.BALANCE_AUDIT_NOTIFY_BOT_TOKEN ??
    process.env.TELEGRAM_NEWS_BOT_TOKEN ??
    process.env.TELEGRAM_GATEWAY_BOT_TOKEN ??
    ""
  ).trim();
}

function nowIso(): string {
  return new Date().toISOString();
}

function readTelegramId(data: Record<string, unknown>): string {
  const value = data.telegramId ?? data.telegram_id;
  if (typeof value === "string" && value.trim()) return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return "";
}

async function sendBotMessage(
  chatId: string,
  input: { text: string; mediaType: BroadcastMediaType; mediaUrl?: string },
): Promise<boolean> {
  const token = getBotToken();
  if (!token) {
    return false;
  }

  try {
    const mediaType = input.mediaType;
    const mediaUrl = String(input.mediaUrl ?? "").trim();
    const method =
      mediaType === "photo"
        ? "sendPhoto"
        : mediaType === "video"
          ? "sendVideo"
          : mediaType === "document"
            ? "sendDocument"
            : "sendMessage";

    const body =
      method === "sendMessage"
        ? {
            chat_id: Number(chatId),
            text: input.text,
          }
        : {
            chat_id: Number(chatId),
            caption: input.text || undefined,
            [mediaType]: mediaUrl,
          };

    const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const payload = (await response.json()) as { ok?: boolean };
    return Boolean(payload.ok);
  } catch {
    return false;
  }
}

async function listTargetIds(segment: BroadcastSegment): Promise<string[]> {
  const collectionName =
    segment === "all" ? "all_users" : segment === "verified" ? "verified_users" : "non_verified_users";
  const snap = await firestore.collection(collectionName).get();
  return Array.from(
    new Set(
      snap.docs
        .map((doc) => readTelegramId(doc.data() as Record<string, unknown>))
        .filter(Boolean),
    ),
  );
}

export async function sendAdminBroadcast(input: {
  segment: BroadcastSegment;
  text: string;
  mediaType?: BroadcastMediaType;
  mediaUrl?: string;
}): Promise<BroadcastLog> {
  const segment = input.segment;
  const normalizedText = input.text.trim();
  const mediaType = input.mediaType ?? "text";
  const mediaUrl = String(input.mediaUrl ?? "").trim();

  if (!normalizedText && mediaType === "text") {
    throw new Error("Текст рассылки пустой");
  }

  if (mediaType !== "text" && !mediaUrl) {
    throw new Error("Для медиа-рассылки нужно указать ссылку или file_id");
  }

  const targetIds = await listTargetIds(segment);
  let sentCount = 0;
  let failedCount = 0;

  for (const chatId of targetIds) {
    const ok = await sendBotMessage(chatId, {
      text: normalizedText,
      mediaType,
      mediaUrl,
    });
    if (ok) {
      sentCount += 1;
    } else {
      failedCount += 1;
    }
  }

  const log: BroadcastLog = {
    id: `${segment}-${Date.now()}`,
    segment,
    text: normalizedText,
    mediaType,
    mediaUrl,
    sentCount,
    failedCount,
    createdAt: nowIso(),
  };

  await firestore.collection(BROADCASTS_COLLECTION).doc(log.id).set(log, { merge: true });
  return log;
}

export async function listBroadcastLogs(limit = 8): Promise<BroadcastLog[]> {
  const snap = await firestore.collection(BROADCASTS_COLLECTION).limit(Math.max(limit, 1)).get();
  return snap.docs
    .map((doc) => {
      const data = doc.data() as Record<string, unknown>;
      return {
        id: doc.id,
        segment:
          data.segment === "verified" || data.segment === "non_verified" || data.segment === "all"
            ? data.segment
            : "all",
        text: typeof data.text === "string" ? data.text : "",
        mediaType:
          data.mediaType === "photo" || data.mediaType === "video" || data.mediaType === "document"
            ? data.mediaType
            : "text",
        mediaUrl: typeof data.mediaUrl === "string" ? data.mediaUrl : "",
        sentCount: typeof data.sentCount === "number" ? data.sentCount : 0,
        failedCount: typeof data.failedCount === "number" ? data.failedCount : 0,
        createdAt: typeof data.createdAt === "string" ? data.createdAt : nowIso(),
      } satisfies BroadcastLog;
    })
    .sort((left, right) => new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime())
    .slice(0, limit);
}
