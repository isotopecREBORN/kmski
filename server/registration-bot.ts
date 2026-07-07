import { log } from "./index";
import { inlineButton, PE, pe } from "./telegram-premium";

const botToken = (process.env.BALANCE_AUDIT_NOTIFY_BOT_TOKEN ?? "").trim();
const botApiBase = botToken ? `https://api.telegram.org/bot${botToken}` : "";
const enabled = (process.env.REGISTRATION_BOT_ENABLED ?? "true").toLowerCase() !== "false";

const CHANNEL_URL = (process.env.TELEGRAM_TRADE_CHANNEL_URL ?? "https://t.me/churkatrade").trim();
const ADMIN_URL = (process.env.TELEGRAM_ADMIN_CONTACT_URL ?? "https://t.me/deadinstside").trim();
const WEBAPP_URL = (process.env.PUBLIC_BASE_URL ?? "https://app.kamski.pro/").trim().replace(/\/+$/, "/");

let pollingStarted = false;
let updateOffset = 0;

type TelegramUpdate = {
  update_id: number;
  message?: {
    text?: string;
    chat?: { id?: number };
    from?: { id?: number; first_name?: string };
  };
  callback_query?: {
    id?: string;
    data?: string;
    message?: { chat?: { id?: number }; message_id?: number };
    from?: { id?: number };
  };
};

function hasConfig(): boolean {
  return Boolean(botToken);
}

async function botApiCall<T>(method: string, payload: Record<string, unknown>): Promise<T | null> {
  if (!hasConfig()) return null;

  try {
    const response = await fetch(`${botApiBase}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = (await response.json()) as { ok: boolean; result?: T; description?: string };
    if (!data.ok) {
      log(`Registration bot ${method}: ${String(data.description ?? "unknown")}`, "registration-bot");
      return null;
    }
    return (data.result ?? null) as T | null;
  } catch (error) {
    log(`Registration bot ${method} failed: ${String(error)}`, "registration-bot");
    return null;
  }
}

function mainMenuMarkup() {
  return {
    inline_keyboard: [
      [inlineButton({ text: "Открыть Kamski Trade", web_app: { url: WEBAPP_URL }, icon: "bot" })],
      [inlineButton({ text: "Канал с сигналами", url: CHANNEL_URL, icon: "megaphone" })],
      [inlineButton({ text: "Связь с админом", url: ADMIN_URL, icon: "profile" })],
      [
        inlineButton({ text: "Как получить доступ", callback_data: "how_access", icon: "info" }),
        inlineButton({ text: "Минимальный депозит", callback_data: "min_balance", icon: "money" }),
      ],
    ],
  };
}

function buildWelcomeText(firstName?: string): string {
  const name = firstName?.trim();
  const greeting = name ? `${pe(PE.party, "🎉")} <b>Добро пожаловать, ${name}!</b>` : `${pe(PE.party, "🎉")} <b>Добро пожаловать в Kamski Trade</b>`;

  return (
    `${greeting}\n\n` +
    `${pe(PE.bot, "🤖")} Это официальный бот регистрации и доступа к экосистеме <b>Kamski Trade</b>.\n\n` +
    `${pe(PE.chartUp, "📊")} <b>Что доступно после проверки:</b>\n` +
    `• WebApp с сигналами, заданиями и аналитикой\n` +
    `• Закрытый канал с торговыми идеями\n` +
    `• Автоматический контроль баланса для сохранения доступа\n\n` +
    `${pe(PE.wallet, "👛")} Для входа нужен подтверждённый UID и баланс от <b>$10</b>.\n\n` +
    `${pe(PE.link, "🔗")} Нажмите <b>«Открыть Kamski Trade»</b>, пройдите проверку UID в WebApp — и доступ откроется автоматически.`
  );
}

async function sendWelcome(chatId: number, firstName?: string) {
  await botApiCall("sendMessage", {
    chat_id: chatId,
    text: buildWelcomeText(firstName),
    parse_mode: "HTML",
    disable_web_page_preview: true,
    reply_markup: mainMenuMarkup(),
  });
}

async function answerCallback(callbackId: string, text?: string) {
  await botApiCall("answerCallbackQuery", {
    callback_query_id: callbackId,
    text,
    show_alert: Boolean(text),
  });
}

async function handleCallback(chatId: number, messageId: number, callbackId: string, data: string) {
  if (data === "main_menu") {
    await botApiCall("editMessageText", {
      chat_id: chatId,
      message_id: messageId,
      text: buildWelcomeText(),
      parse_mode: "HTML",
      disable_web_page_preview: true,
      reply_markup: mainMenuMarkup(),
    });
    await answerCallback(callbackId);
    return;
  }

  if (data === "how_access") {
    const text =
      `<b>${pe(PE.info, "ℹ")} Как получить доступ</b>\n\n` +
      `1. ${pe(PE.link, "🔗")} Зарегистрируйтесь по партнёрской ссылке из WebApp\n` +
      `2. ${pe(PE.profile, "👤")} Скопируйте UID (8–9 цифр) в профиле платформы\n` +
      `3. ${pe(PE.bot, "🤖")} Откройте WebApp и пройдите проверку UID\n` +
      `4. ${pe(PE.check, "✅")} При балансе от $10 доступ к каналу откроется автоматически`;

    await botApiCall("editMessageText", {
      chat_id: chatId,
      message_id: messageId,
      text,
      parse_mode: "HTML",
      disable_web_page_preview: true,
      reply_markup: {
        inline_keyboard: [[inlineButton({ text: "Назад", callback_data: "main_menu", icon: "back" })]],
      },
    });
    await answerCallback(callbackId);
    return;
  }

  if (data === "min_balance") {
    const minBalance = Number(process.env.MIN_REQUIRED_BALANCE ?? 10);
    const text =
      `<b>${pe(PE.money, "🪙")} Минимальный баланс</b>\n\n` +
      `Для сохранения доступа к WebApp и каналу баланс должен быть не ниже <b>$${minBalance.toFixed(2)}</b>.\n\n` +
      `${pe(PE.bell, "🔔")} Если баланс падает ниже порога, доступ временно приостанавливается. После пополнения снова пройдите проверку в WebApp.`;

    await botApiCall("editMessageText", {
      chat_id: chatId,
      message_id: messageId,
      text,
      parse_mode: "HTML",
      disable_web_page_preview: true,
      reply_markup: {
        inline_keyboard: [[inlineButton({ text: "Назад", callback_data: "main_menu", icon: "back" })]],
      },
    });
    await answerCallback(callbackId);
  }
}

async function handleUpdate(update: TelegramUpdate) {
  if (update.callback_query) {
    const cq = update.callback_query;
    const chatId = Number(cq.message?.chat?.id ?? 0);
    const messageId = Number(cq.message?.message_id ?? 0);
    const callbackId = String(cq.id ?? "");
    const data = String(cq.data ?? "");
    if (chatId && messageId && callbackId && data) {
      await handleCallback(chatId, messageId, callbackId, data);
    }
    return;
  }

  const message = update.message;
  if (!message?.chat?.id) return;

  const chatId = Number(message.chat.id);
  const text = String(message.text ?? "").trim().toLowerCase();
  if (text === "/start" || text.startsWith("/start ")) {
    await sendWelcome(chatId, message.from?.first_name);
  }
}

async function pollLoop() {
  while (pollingStarted) {
    const updates = await botApiCall<TelegramUpdate[]>("getUpdates", {
      offset: updateOffset,
      timeout: 25,
      allowed_updates: ["message", "callback_query"],
    });

    if (!updates?.length) continue;

    for (const update of updates) {
      updateOffset = Math.max(updateOffset, update.update_id + 1);
      try {
        await handleUpdate(update);
      } catch (error) {
        log(`Registration bot update error: ${String(error)}`, "registration-bot");
      }
    }
  }
}

export async function startRegistrationBot(): Promise<void> {
  if (!enabled) {
    log("Registration bot disabled (REGISTRATION_BOT_ENABLED=false)", "registration-bot");
    return;
  }
  if (!hasConfig()) {
    log("BALANCE_AUDIT_NOTIFY_BOT_TOKEN не задан — бот регистрации не запущен", "registration-bot");
    return;
  }
  if (pollingStarted) return;

  await botApiCall("deleteWebhook", { drop_pending_updates: false });
  pollingStarted = true;
  void pollLoop();
  log("Registration bot polling started", "registration-bot");
}
