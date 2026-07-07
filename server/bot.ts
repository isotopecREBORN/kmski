import { firestore } from "./firebase";
import { log } from "./index";
import { storeMineSignal } from "./mine-signals";

const botToken = process.env.TELEGRAM_GATEWAY_BOT_TOKEN ?? "";
const subscribersCollection = firestore.collection("signal_subscribers");
const botApiBase = botToken ? `https://api.telegram.org/bot${botToken}` : "";
const mineChatId = Number(process.env.TELEGRAM_SHAKHTA_CHAT_ID ?? "-1003550532232");
const mineTopicId = Number(process.env.TELEGRAM_SHAKHTA_TOPIC_ID ?? "197");
const mineEnabled = Number.isFinite(mineChatId) && mineChatId !== 0;

let pollingStarted = false;
let updateOffset = 0;

type TelegramUpdate = {
  update_id: number;
  message?: {
    message_id?: number;
    message_thread_id?: number;
    date?: number;
    text?: string;
    caption?: string;
    chat?: {
      id?: number;
      type?: string;
      title?: string;
    };
    from?: {
      id?: number;
      is_bot?: boolean;
      first_name?: string;
      last_name?: string;
      username?: string;
    };
    sender_chat?: {
      id?: number;
      title?: string;
      type?: string;
    };
  };
  edited_message?: TelegramUpdate["message"];
  channel_post?: TelegramUpdate["message"];
  edited_channel_post?: TelegramUpdate["message"];
};

type TelegramMessage = NonNullable<TelegramUpdate["message"]>;

function hasBotConfig(): boolean {
  return Boolean(botToken);
}

async function botApiCall<T>(method: string, payload: Record<string, unknown>): Promise<T | null> {
  if (!hasBotConfig()) {
    return null;
  }

  try {
    const response = await fetch(`${botApiBase}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = (await response.json()) as { ok: boolean; result?: T; description?: string };
    if (!data.ok) {
      log(`Bot API ${method} error: ${String(data.description ?? "unknown")}`, "bot");
      return null;
    }
    return (data.result ?? null) as T | null;
  } catch (error) {
    log(`Bot API ${method} request failed: ${String(error)}`, "bot");
    return null;
  }
}

async function sendMainMenu(chatId: number) {
  await botApiCall("sendMessage", {
    chat_id: chatId,
    text: "Выберите действие:",
    reply_markup: {
      keyboard: [[{ text: "Сигналы" }]],
      resize_keyboard: true,
      persistent: true,
    },
  });
}

async function subscribeSignals(chatId: number) {
  await subscribersCollection.doc(String(chatId)).set(
    {
      chatId,
      active: true,
      updatedAt: new Date(),
    },
    { merge: true },
  );
}

async function unsubscribeSignals(chatId: number) {
  await subscribersCollection.doc(String(chatId)).set(
    {
      chatId,
      active: false,
      updatedAt: new Date(),
    },
    { merge: true },
  );
}

async function handleIncomingText(chatId: number, text: string) {
  const normalized = text.trim().toLowerCase();

  if (normalized === "/start") {
    await sendMainMenu(chatId);
    return;
  }

  if (normalized === "сигналы" || normalized === "/signals") {
    await subscribeSignals(chatId);
    await botApiCall("sendMessage", {
      chat_id: chatId,
      text: "Подписка на сигналы включена. Буду пересылать новые сигналы из @sequence_seeker_bot.",
    });
    return;
  }

  if (normalized === "/stop_signals") {
    await unsubscribeSignals(chatId);
    await botApiCall("sendMessage", {
      chat_id: chatId,
      text: "Подписка на сигналы отключена.",
    });
  }
}

function extractMessageText(message: TelegramMessage): string {
  return String(message.text ?? message.caption ?? "").trim();
}

function resolveAuthorLabel(message: TelegramMessage): string | undefined {
  const from = message.from;
  if (from?.username) return `@${from.username}`;
  const fullName = [from?.first_name, from?.last_name].filter(Boolean).join(" ").trim();
  if (fullName) return fullName;
  const senderTitle = message.sender_chat?.title?.trim();
  return senderTitle || undefined;
}

function isMineSignalMessage(message: TelegramMessage): boolean {
  if (!mineEnabled) return false;
  const chatId = Number(message.chat?.id ?? 0);
  if (!chatId || chatId !== mineChatId) return false;
  if (Number.isFinite(mineTopicId) && mineTopicId > 0) {
    return Number(message.message_thread_id ?? 0) === mineTopicId;
  }
  return true;
}

async function handleMineSignalMessage(message: TelegramMessage): Promise<void> {
  const text = extractMessageText(message);
  if (!text) return;

  try {
    await storeMineSignal({
      chatId: Number(message.chat?.id ?? mineChatId),
      threadId: Number.isFinite(message.message_thread_id) ? message.message_thread_id : undefined,
      messageId: Number.isFinite(message.message_id) ? message.message_id : undefined,
      text,
      publishedAt: Number.isFinite(message.date) ? (message.date ?? 0) * 1000 : undefined,
      author: resolveAuthorLabel(message),
    });
  } catch (error) {
    log(`Mine signal store failed: ${String(error)}`, "bot");
  }
}

async function pollUpdatesLoop() {
  while (pollingStarted) {
    const updates = await botApiCall<TelegramUpdate[]>("getUpdates", {
      timeout: 25,
      offset: updateOffset,
      allowed_updates: ["message", "edited_message", "channel_post", "edited_channel_post"],
    });

    if (!updates || updates.length === 0) {
      continue;
    }

    for (const update of updates) {
      updateOffset = update.update_id + 1;
      const message = update.message ?? update.edited_message ?? update.channel_post ?? update.edited_channel_post;
      if (!message) {
        continue;
      }

      if (isMineSignalMessage(message)) {
        await handleMineSignalMessage(message);
        continue;
      }

      const chatId = message.chat?.id;
      const text = message.text;
      if (!chatId || !text) {
        continue;
      }
      if (message.chat?.type && message.chat.type !== "private") {
        continue;
      }
      await handleIncomingText(chatId, text);
    }
  }
}

export async function startGatewayBot(): Promise<void> {
  if (pollingStarted) {
    return;
  }

  if (!hasBotConfig()) {
    log("TELEGRAM_GATEWAY_BOT_TOKEN не задан, polling бота пропущен", "bot");
    return;
  }

  pollingStarted = true;
  void pollUpdatesLoop();
  log("Telegram gateway bot polling started", "bot");
}

export async function broadcastSignalToSubscribers(signalText: string): Promise<void> {
  if (!hasBotConfig()) {
    return;
  }

  const snapshot = await subscribersCollection.where("active", "==", true).get();
  if (snapshot.empty) {
    return;
  }

  for (const doc of snapshot.docs) {
    const chatId = doc.data().chatId;
    if (typeof chatId !== "number") {
      continue;
    }
    await botApiCall("sendMessage", {
      chat_id: chatId,
      text: `Сигнал\n\n${signalText}`,
    });
  }
}
