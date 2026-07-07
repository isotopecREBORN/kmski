import fs from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { Api, TelegramClient } from "telegram";
import { NewMessage } from "telegram/events";
import type { NewMessageEvent } from "telegram/events/NewMessage";
import { StringSession } from "telegram/sessions";
import { log } from "./index";
import { storeMineSignal } from "./mine-signals";

const TELEGRAM_CONFIG = {
  apiId: 28214167,
  apiHash: "034598a392eaf62b5fe4f65d30f75d6a",
  sessionFile: ".local/telegram-session.txt",
  targetBot: "AffiliatePocketBot",
  responseTimeoutMs: 15000,
  pollIntervalMs: 1000,
  defaultPhone: "+998885673336",
} as const;

const apiId = Number(process.env.TELEGRAM_API_ID ?? TELEGRAM_CONFIG.apiId);
const apiHash = process.env.TELEGRAM_API_HASH ?? TELEGRAM_CONFIG.apiHash;
const recipientUsername = process.env.TELEGRAM_TARGET_BOT ?? TELEGRAM_CONFIG.targetBot;
const responseTimeoutMs = Number(process.env.TELEGRAM_RESPONSE_TIMEOUT_MS ?? TELEGRAM_CONFIG.responseTimeoutMs);
const pollIntervalMs = Number(process.env.TELEGRAM_POLL_INTERVAL_MS ?? TELEGRAM_CONFIG.pollIntervalMs);
const defaultPhone = process.env.TELEGRAM_LOGIN_PHONE ?? TELEGRAM_CONFIG.defaultPhone;
const sessionStringFromEnv = process.env.TELEGRAM_SESSION_STRING ?? "";
const sessionFilePath = path.resolve(process.cwd(), TELEGRAM_CONFIG.sessionFile);
const signalSourceBot = process.env.TELEGRAM_SIGNAL_SOURCE_BOT ?? "sequence_seeker_bot";
const signalPollIntervalMs = Math.max(250, Number(process.env.TELEGRAM_SIGNAL_POLL_INTERVAL_MS ?? 800));
const mineSignalPollIntervalMs = Math.max(250, Number(process.env.TELEGRAM_MINE_SIGNAL_POLL_INTERVAL_MS ?? 1200));
const signalStateFilePath = path.resolve(process.cwd(), ".local/sequence-signals-state.json");

const relayTopicFilterRaw = String(process.env.TELEGRAM_SIGNAL_RELAY_TOPIC_ID ?? "").trim();
const relayTopicFilterId =
  relayTopicFilterRaw && Number.isFinite(Number(relayTopicFilterRaw)) ? Number(relayTopicFilterRaw) : 0;
const mineTopicFilterRaw = String(process.env.TELEGRAM_SHAKHTA_TOPIC_ID ?? "").trim();
const mineTopicFilterId =
  mineTopicFilterRaw && Number.isFinite(Number(mineTopicFilterRaw)) ? Number(mineTopicFilterRaw) : 0;

const relayGroupSourceLabel =
  String(process.env.TELEGRAM_SIGNAL_RELAY_SOURCE_LABEL ?? "Гермес").trim() || "Гермес";
const relayBotSourceLabel =
  String(process.env.TELEGRAM_SIGNAL_BOT_SOURCE_LABEL ?? "Поток").trim() || "Поток";

let sessionInitPromise: Promise<string> | null = null;
let signalRelayStarted = false;
let mineSignalRelayStarted = false;
let signalRelayPollTimer: NodeJS.Timeout | null = null;
let signalRelayTickInProgress = false;
let signalRelayLastId = 0;
let mineSignalPollTimer: NodeJS.Timeout | null = null;
let mineSignalPollInProgress = false;
let mineSignalLastId = 0;

const oneShotClientOptions = {
  connectionRetries: 2,
  autoReconnect: false,
} as const;

type SignalRelayState = {
  source: string;
  lastMessageId: number;
  updatedAt: string;
};

type SignalRelayHandler = (text: string, meta?: { sourceLabel?: string }) => Promise<void>;

function ensureSessionFileExists() {
  fs.mkdirSync(path.dirname(sessionFilePath), { recursive: true });

  if (!fs.existsSync(sessionFilePath)) {
    fs.writeFileSync(sessionFilePath, "", "utf8");
    log(`Создан файл Telegram-сессии: ${sessionFilePath}`, "telegram");
  }
}

function readSessionFile(): string {
  ensureSessionFileExists();
  return fs.readFileSync(sessionFilePath, "utf8").trim();
}

function writeSessionFile(value: string) {
  ensureSessionFileExists();
  fs.writeFileSync(sessionFilePath, value.trim(), "utf8");
}

function saveSessionToFile(session: StringSession) {
  const value = session.save();
  if (value && typeof value === "string") {
    writeSessionFile(value);
  }
}

function ensureSignalStateFileExists() {
  fs.mkdirSync(path.dirname(signalStateFilePath), { recursive: true });

  if (!fs.existsSync(signalStateFilePath)) {
    const initialState: SignalRelayState = {
      source: signalSourceBot.toLowerCase(),
      lastMessageId: 0,
      updatedAt: new Date().toISOString(),
    };
    fs.writeFileSync(signalStateFilePath, JSON.stringify(initialState, null, 2), "utf8");
  }
}

function readSignalState(): SignalRelayState {
  ensureSignalStateFileExists();
  try {
    const raw = fs.readFileSync(signalStateFilePath, "utf8").trim();
    if (!raw) {
      return {
        source: signalSourceBot.toLowerCase(),
        lastMessageId: 0,
        updatedAt: new Date().toISOString(),
      };
    }

    const parsed = JSON.parse(raw) as Partial<SignalRelayState>;
    return {
      source: String(parsed.source ?? signalSourceBot).toLowerCase(),
      lastMessageId: Number.isFinite(parsed.lastMessageId) ? Number(parsed.lastMessageId) : 0,
      updatedAt: String(parsed.updatedAt ?? new Date().toISOString()),
    };
  } catch (error) {
    log(`Не удалось прочитать state сигналов: ${String(error)}`, "telegram");
    return {
      source: signalSourceBot.toLowerCase(),
      lastMessageId: 0,
      updatedAt: new Date().toISOString(),
    };
  }
}

function writeSignalState(lastMessageId: number) {
  ensureSignalStateFileExists();
  const state: SignalRelayState = {
    source: signalSourceBot.toLowerCase(),
    lastMessageId,
    updatedAt: new Date().toISOString(),
  };
  fs.writeFileSync(signalStateFilePath, JSON.stringify(state, null, 2), "utf8");
}

function validateBaseTelegramConfig() {
  if (!apiId || Number.isNaN(apiId)) {
    throw new Error("Не настроен Telegram apiId");
  }
  if (!apiHash) {
    throw new Error("Не настроен Telegram apiHash");
  }
}

function parseChatIdFromEnv(envKey: string, label: string): string | null {
  const raw = String(process.env[envKey] ?? "").trim();
  if (!raw) return null;
  if (!/^-?\d+$/.test(raw)) {
    log(`${label} некорректен: ${raw}`, "telegram");
    return null;
  }
  return raw;
}

async function promptText(question: string): Promise<string> {
  const rl = createInterface({ input, output });
  try {
    const answer = await rl.question(question);
    return answer.trim();
  } finally {
    rl.close();
  }
}

async function initializeSessionInteractive(): Promise<string> {
  validateBaseTelegramConfig();

  if (!input.isTTY || !output.isTTY) {
    throw new Error(
      `Telegram-сессия пуста, а интерактивный вход недоступен. Заполните ${TELEGRAM_CONFIG.sessionFile} вручную.`,
    );
  }

  const session = new StringSession("");
  const client = new TelegramClient(session, apiId, apiHash, oneShotClientOptions);

  log("Telegram-сессия не найдена. Запускаю одноразовую интерактивную авторизацию...", "telegram");

  try {
    await client.start({
      phoneNumber: async () => {
        if (defaultPhone) {
          return defaultPhone;
        }
        return promptText("Введите номер Telegram (пример: +79990001122): ");
      },
      phoneCode: async (isCodeViaApp) => {
        const source = isCodeViaApp ? "приложения Telegram" : "СМС";
        return promptText(`Введите код входа из ${source}: `);
      },
      password: async (hint) => {
        const suffix = hint ? ` (подсказка: ${hint})` : "";
        return promptText(`Введите пароль 2FA${suffix}: `);
      },
      onError: async (err) => {
        log(`Ошибка интерактивной авторизации: ${String(err)}`, "telegram");
        return false;
      },
    });

    saveSessionToFile(session);
    const saved = readSessionFile();

    if (!saved) {
      throw new Error("Не удалось сохранить Telegram-сессию после авторизации");
    }

    log(`Telegram-сессия инициализирована и сохранена в ${TELEGRAM_CONFIG.sessionFile}`, "telegram");
    return saved;
  } finally {
    await client.disconnect();
    await client.destroy();
  }
}

async function getSessionString(): Promise<string> {
  const sessionFromFile = readSessionFile();
  if (sessionFromFile) {
    return sessionFromFile;
  }

  if (sessionStringFromEnv) {
    writeSessionFile(sessionStringFromEnv);
    return readSessionFile();
  }

  if (!sessionInitPromise) {
    sessionInitPromise = initializeSessionInteractive();
  }

  try {
    return await sessionInitPromise;
  } finally {
    sessionInitPromise = null;
  }
}

function extractVerificationData(responseText: string): { verified: boolean; balance: number } {
  if (!responseText.includes("UID:")) {
    return { verified: false, balance: 0 };
  }

  const lines = responseText.split("\n");
  const data: Record<string, string> = {};

  for (const line of lines) {
    if (!line.includes(":")) continue;
    const [key, ...valueParts] = line.split(":");
    data[key.trim().toLowerCase()] = valueParts.join(":").trim();
  }

  const verifiedValue = data.verified?.toLowerCase();
  const verified = verifiedValue === "yes" || verifiedValue === "true" || verifiedValue === "verified";
  const balanceStr = (data.balance ?? "0").replace(/[^\d.,-]/g, "").replace(",", ".");
  const balance = Number.parseFloat(balanceStr);

  return {
    verified,
    balance: Number.isFinite(balance) ? balance : 0,
  };
}

export async function checkUidStatus(uid: string): Promise<{ verified: boolean; balance: number }> {
  validateBaseTelegramConfig();

  const sessionString = await getSessionString();
  const session = new StringSession(sessionString);
  const client = new TelegramClient(session, apiId, apiHash, oneShotClientOptions);

  try {
    await client.connect();
    saveSessionToFile(session);

    log(`Отправка UID ${uid} боту ${recipientUsername}`, "telegram");
    await client.sendMessage(recipientUsername, { message: uid });

    const startedAt = Date.now();
    while (Date.now() - startedAt < responseTimeoutMs) {
      const messages = await client.getMessages(recipientUsername, { limit: 10 });

      const incoming = messages.find((msg) => {
        const text = msg.message ?? "";
        return Boolean(text) && text !== uid && !msg.out;
      });

      if (incoming?.message) {
        log(`Получен ответ Telegram по UID ${uid}`, "telegram");
        return extractVerificationData(incoming.message);
      }

      await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
    }

    throw new Error(`Тайм-аут ожидания ответа от ${recipientUsername}`);
  } catch (error) {
    log(`Ошибка Telegram: ${String(error)}`, "telegram");
    throw error;
  } finally {
    saveSessionToFile(session);
    await client.disconnect();
    await client.destroy();
  }
}

function extractApiMessageText(message: Api.Message | Api.MessageService): string {
  if (!message || message.className !== "Message") return "";
  const body = (message as Api.Message).message;
  return typeof body === "string" ? body.trim() : "";
}

function messageMatchesTopicFilter(
  message: Api.Message | Api.MessageService,
  topicId: number,
  allowMessagesWithoutTopic = false,
): boolean {
  if (topicId <= 0) return true;
  if (message.className !== "Message") return false;
  const rt = (message as Api.Message).replyTo;
  if (!rt || rt.className !== "MessageReplyHeader") {
    return allowMessagesWithoutTopic;
  }
  const topId = (rt as Api.MessageReplyHeader).replyToTopId;
  if (typeof topId !== "number") {
    return allowMessagesWithoutTopic;
  }
  return topId === topicId;
}

function extractMineAuthor(message: Api.Message | Api.MessageService): string | undefined {
  if (message.className !== "Message") return undefined;
  const msg = message as Api.Message;
  if (typeof msg.postAuthor === "string" && msg.postAuthor.trim()) {
    return msg.postAuthor.trim();
  }
  return undefined;
}

async function ingestMineMessage(chatId: string, message: Api.Message | Api.MessageService): Promise<void> {
  if (message.className !== "Message") return;
  const text = extractApiMessageText(message);
  if (!text) return;

  await storeMineSignal({
    chatId: Number(chatId),
    threadId: mineTopicFilterId > 0 ? mineTopicFilterId : undefined,
    messageId: typeof message.id === "number" ? message.id : undefined,
    text,
    publishedAt: typeof message.date === "number" ? message.date * 1000 : undefined,
    author: extractMineAuthor(message),
  });

  if (typeof message.id === "number") {
    mineSignalLastId = Math.max(mineSignalLastId, message.id);
  }
}

async function syncMineSignalsFromChat(client: TelegramClient, chatId: string): Promise<void> {
  if (mineSignalPollInProgress) return;
  mineSignalPollInProgress = true;

  try {
    const messages = await client.getMessages(chatId, { limit: 25 });
    const freshMessages = messages
      .filter((message) => !message.out)
      .filter((message) => messageMatchesTopicFilter(message, mineTopicFilterId, true))
      .filter((message) => Boolean(extractApiMessageText(message)))
      .filter((message) => typeof message.id === "number" && message.id > mineSignalLastId)
      .sort((a, b) => (a.id ?? 0) - (b.id ?? 0));

    for (const message of freshMessages) {
      await ingestMineMessage(chatId, message);
    }
  } catch (error) {
    log(`Hermes poll ingest failed: ${String(error)}`, "telegram");
  } finally {
    mineSignalPollInProgress = false;
  }
}

export async function startMineSignalRelay(): Promise<void> {
  if (mineSignalRelayStarted) {
    return;
  }
  mineSignalRelayStarted = true;

  validateBaseTelegramConfig();

  const mineChatId = parseChatIdFromEnv("TELEGRAM_SHAKHTA_CHAT_ID", "TELEGRAM_SHAKHTA_CHAT_ID");
  if (!mineChatId) {
    log("Hermes relay skipped: TELEGRAM_SHAKHTA_CHAT_ID not configured.", "telegram");
    return;
  }

  const sessionString = await getSessionString();
  const session = new StringSession(sessionString);
  const client = new TelegramClient(session, apiId, apiHash, {
    connectionRetries: 5,
  });

  await client.connect();
  saveSessionToFile(session);

  try {
    const bootstrap = await client.getMessages(mineChatId, { limit: 100 });
    const recentMineMessages = bootstrap
      .filter((message) => !message.out)
      .filter((message) => messageMatchesTopicFilter(message, mineTopicFilterId, true))
      .filter((message) => Boolean(extractApiMessageText(message)))
      .sort((a, b) => (a.date ?? 0) - (b.date ?? 0))
      .slice(-10);

    for (const message of recentMineMessages) {
      await ingestMineMessage(mineChatId, message);
    }

    const lastBootstrapMessage = recentMineMessages[recentMineMessages.length - 1];
    if (typeof lastBootstrapMessage?.id === "number") {
      mineSignalLastId = Math.max(mineSignalLastId, lastBootstrapMessage.id);
    }

    log(
      `Hermes preload: ${recentMineMessages.length} messages from chat ${mineChatId}${mineTopicFilterId > 0 ? `, topic ${mineTopicFilterId}` : ""}.`,
      "telegram",
    );
  } catch (error) {
    log(`Hermes preload failed: ${String(error)}`, "telegram");
  }

  client.addEventHandler(
    async (event: NewMessageEvent) => {
      try {
        const msg = event.message;
        if (!messageMatchesTopicFilter(msg, mineTopicFilterId, true)) return;
        if (!extractApiMessageText(msg)) return;
        await ingestMineMessage(mineChatId, msg);
      } catch (error) {
        log(`Hermes realtime ingest failed: ${String(error)}`, "telegram");
      }
    },
    new NewMessage({ chats: [mineChatId], incoming: true }),
  );

  mineSignalPollTimer = setInterval(() => {
    void syncMineSignalsFromChat(client, mineChatId);
  }, mineSignalPollIntervalMs);

  void syncMineSignalsFromChat(client, mineChatId);

  log(
    `Hermes chat relay started: chat ${mineChatId}${mineTopicFilterId > 0 ? `, topic ${mineTopicFilterId}` : ""}.`,
    "telegram",
  );
  log(`Hermes fallback polling enabled: every ${mineSignalPollIntervalMs} ms.`, "telegram");
}

export async function startSignalRelay(onSignal: SignalRelayHandler): Promise<void> {
  if (signalRelayStarted) {
    return;
  }
  signalRelayStarted = true;

  validateBaseTelegramConfig();

  const savedState = readSignalState();
  signalRelayLastId = savedState.lastMessageId;

  const sessionString = await getSessionString();
  const session = new StringSession(sessionString);
  const client = new TelegramClient(session, apiId, apiHash, {
    connectionRetries: 5,
  });

  await client.connect();
  saveSessionToFile(session);

  const relayChatId = parseChatIdFromEnv("TELEGRAM_SIGNAL_RELAY_CHAT_ID", "TELEGRAM_SIGNAL_RELAY_CHAT_ID");

  if (relayChatId) {
    client.addEventHandler(
      async (event: NewMessageEvent) => {
        try {
          const msg = event.message;
          if (!messageMatchesTopicFilter(msg, relayTopicFilterId)) return;
          const text = extractApiMessageText(msg);
          if (!text) return;
          await onSignal(text, { sourceLabel: relayGroupSourceLabel });
        } catch (error) {
          log(`Ошибка обработки сообщения группы (сигнал): ${String(error)}`, "telegram");
        }
      },
      new NewMessage({ chats: [relayChatId], incoming: true }),
    );
    log(
      `Сигналы «${relayGroupSourceLabel}»: мгновенный поток из чата ${relayChatId}${relayTopicFilterId > 0 ? `, топик ${relayTopicFilterId}` : ""}`,
      "telegram",
    );
    return;
  }

  const tick = async () => {
    if (signalRelayTickInProgress) {
      return;
    }
    signalRelayTickInProgress = true;

    try {
      const messages = await client.getMessages(signalSourceBot, { limit: 25 });
      const freshSignals = messages
        .filter((msg) => !msg.out)
        .filter((msg) => typeof msg.id === "number" && msg.id > signalRelayLastId)
        .sort((a, b) => (a.id ?? 0) - (b.id ?? 0));

      for (const msg of freshSignals) {
        const text = (msg.message ?? "").trim();
        if (!text) {
          signalRelayLastId = Math.max(signalRelayLastId, msg.id ?? signalRelayLastId);
          writeSignalState(signalRelayLastId);
          continue;
        }

        await onSignal(text, { sourceLabel: relayBotSourceLabel });
        signalRelayLastId = Math.max(signalRelayLastId, msg.id ?? signalRelayLastId);
        writeSignalState(signalRelayLastId);
      }
    } catch (error) {
      log(`Ошибка релея сигналов: ${String(error)}`, "telegram");
    } finally {
      signalRelayTickInProgress = false;
    }
  };

  signalRelayPollTimer = setInterval(() => {
    void tick();
  }, signalPollIntervalMs);

  void tick();
  log(`Ретрансляция сигналов (бот, опрос ${signalPollIntervalMs} мс): @${signalSourceBot}`, "telegram");
}
