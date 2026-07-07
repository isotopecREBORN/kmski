import fs from "node:fs";
import path from "node:path";
import { log } from "./index";

export type NewsItem = {
  id: string;
  title: string;
  body: string;
  publishedAt: string;
};

type TelegramBotUpdate = {
  update_id: number;
  channel_post?: {
    message_id?: number;
    text?: string;
    caption?: string;
    date?: number;
    chat?: {
      id?: number;
    };
  };
};

type NewsCacheState = {
  items: NewsItem[];
  lastBotUpdateId: number;
};

const NEWS_CONFIG = {
  cacheFile: ".local/news-cache.json",
  maxItems: 120,
  maxTelegramItemsPerRefresh: 25,
  maxWebItemsPerRefresh: 20,
  telegramChannelId: process.env.TELEGRAM_NEWS_CHANNEL_ID ?? "-1003217608026",
  telegramBotToken:
    process.env.TELEGRAM_NEWS_BOT_TOKEN ??
    process.env.TELEGRAM_GATEWAY_BOT_TOKEN ??
    "",
  webFeeds: [
    "https://ru.investing.com/rss/news_1.rss",
    "https://ru.investing.com/rss/news_12.rss",
    "https://ru.investing.com/rss/news_14.rss",
    "https://rssexport.rbc.ru/rbcnews/news/30/full.rss",
    "https://www.cbr.ru/rss/RssNews",
  ],
} as const;

const cacheFilePath = path.resolve(process.cwd(), NEWS_CONFIG.cacheFile);

let cacheLoaded = false;
let cache: NewsCacheState = {
  items: [],
  lastBotUpdateId: 0,
};
let refreshInFlight: Promise<void> | null = null;

function ensureCacheFileExists() {
  fs.mkdirSync(path.dirname(cacheFilePath), { recursive: true });
  if (!fs.existsSync(cacheFilePath)) {
    fs.writeFileSync(cacheFilePath, JSON.stringify(cache, null, 2), "utf8");
  }
}

function loadCache() {
  if (cacheLoaded) {
    return;
  }
  ensureCacheFileExists();
  try {
    const raw = fs.readFileSync(cacheFilePath, "utf8").trim();
    if (!raw) {
      cacheLoaded = true;
      return;
    }
    const parsed = JSON.parse(raw) as Partial<NewsCacheState>;
    cache = {
      items: Array.isArray(parsed.items) ? parsed.items : [],
      lastBotUpdateId: Number.isFinite(parsed.lastBotUpdateId) ? Number(parsed.lastBotUpdateId) : 0,
    };
  } catch (error) {
    log(`News cache read failed: ${String(error)}`, "news");
  } finally {
    cacheLoaded = true;
  }
}

function saveCache() {
  ensureCacheFileExists();
  fs.writeFileSync(cacheFilePath, JSON.stringify(cache, null, 2), "utf8");
}

function stripHtml(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gi, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function safeDate(value: string | number | Date | undefined): string {
  if (!value) {
    return new Date().toISOString();
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return new Date().toISOString();
  }
  return date.toISOString();
}

function hashId(seed: string): string {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h >>> 0).toString(16);
}

function upsertNews(items: NewsItem[]) {
  const map = new Map<string, NewsItem>();
  for (const item of cache.items) {
    map.set(item.id, item);
  }
  for (const item of items) {
    if (!item.title && !item.body) {
      continue;
    }
    map.set(item.id, item);
  }
  cache.items = Array.from(map.values())
    .sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime())
    .slice(0, NEWS_CONFIG.maxItems);
}

async function fetchTelegramChannelNews(): Promise<NewsItem[]> {
  if (!NEWS_CONFIG.telegramBotToken) {
    return [];
  }

  const url = `https://api.telegram.org/bot${NEWS_CONFIG.telegramBotToken}/getUpdates`;
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        timeout: 0,
        offset: cache.lastBotUpdateId ? cache.lastBotUpdateId + 1 : 0,
        allowed_updates: ["channel_post"],
      }),
    });

    const data = (await response.json()) as {
      ok: boolean;
      result?: TelegramBotUpdate[];
      description?: string;
    };

    if (!data.ok) {
      log(`Telegram getUpdates failed: ${String(data.description ?? "unknown error")}`, "news");
      return [];
    }

    const updates = data.result ?? [];
    if (updates.length === 0) {
      return [];
    }

    const prepared: NewsItem[] = [];
    let maxUpdateId = cache.lastBotUpdateId;
    const expectedChannelId = Number(NEWS_CONFIG.telegramChannelId);

    for (const update of updates) {
      maxUpdateId = Math.max(maxUpdateId, update.update_id);
      const post = update.channel_post;
      if (!post) {
        continue;
      }
      const chatId = Number(post.chat?.id ?? 0);
      if (chatId !== expectedChannelId) {
        continue;
      }
      const textRaw = (post.text ?? post.caption ?? "").trim();
      if (!textRaw) {
        continue;
      }
      const normalizedText = stripHtml(textRaw);
      const [firstLine, ...rest] = normalizedText.split("\n");
      const title = firstLine.trim().slice(0, 180);
      const body = rest.join("\n").trim() || normalizedText;
      const messageId = Number(post.message_id ?? 0);

      prepared.push({
        id: `tg:${chatId}:${messageId || hashId(normalizedText)}`,
        title: title || "Market Update",
        body: body.slice(0, 1200),
        publishedAt: safeDate((post.date ?? 0) * 1000),
      });
    }

    cache.lastBotUpdateId = maxUpdateId;
    return prepared
      .sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime())
      .slice(0, NEWS_CONFIG.maxTelegramItemsPerRefresh);
  } catch (error) {
    log(`Telegram channel fetch failed: ${String(error)}`, "news");
    return [];
  }
}

function pickTagValue(xml: string, tag: string): string {
  const match = xml.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, "i"));
  return match?.[1]?.trim() ?? "";
}

async function fetchWebFeed(url: string): Promise<NewsItem[]> {
  try {
    const response = await fetch(url);
    if (!response.ok) {
      return [];
    }
    const xml = await response.text();
    const itemMatches = xml.match(/<item[\s\S]*?<\/item>/gi) ?? [];
    const result: NewsItem[] = [];

    for (const rawItem of itemMatches) {
      const title = stripHtml(pickTagValue(rawItem, "title")).slice(0, 180);
      const description =
        stripHtml(pickTagValue(rawItem, "description")) ||
        stripHtml(pickTagValue(rawItem, "content:encoded"));
      const pubDate = pickTagValue(rawItem, "pubDate");
      const guid = pickTagValue(rawItem, "guid");
      const link = pickTagValue(rawItem, "link");
      if (!title && !description) {
        continue;
      }

      result.push({
        id: `web:${hashId(`${guid}|${link}|${title}`)}`,
        title: title || "Forex Market Update",
        body: description.slice(0, 1200),
        publishedAt: safeDate(pubDate),
      });
    }

    return result;
  } catch {
    return [];
  }
}

async function fetchWebForexNews(): Promise<NewsItem[]> {
  const chunks = await Promise.all(NEWS_CONFIG.webFeeds.map((feed) => fetchWebFeed(feed)));
  return chunks
    .flat()
    .sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime())
    .slice(0, NEWS_CONFIG.maxWebItemsPerRefresh);
}

export async function refreshNewsFeed(): Promise<void> {
  loadCache();

  if (refreshInFlight) {
    return refreshInFlight;
  }

  refreshInFlight = (async () => {
    const [telegramItems, webItems] = await Promise.all([fetchTelegramChannelNews(), fetchWebForexNews()]);
    upsertNews([...telegramItems, ...webItems]);
    saveCache();
  })();

  try {
    await refreshInFlight;
  } finally {
    refreshInFlight = null;
  }
}

export function getNews(limit = 40): NewsItem[] {
  loadCache();
  return cache.items.slice(0, Math.max(1, Math.min(limit, 100)));
}
