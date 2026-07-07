import fs from "node:fs";
import path from "node:path";

export type EducationArticle = {
  id: string;
  title: string;
  publishedAt: string;
  html: string;
  sourceUrl: string;
};

type EducationCache = {
  updatedAt: string;
  items: EducationArticle[];
};

const EDUCATION_CONFIG = {
  cacheFile: ".local/education-cache.json",
  cacheTtlMs: 1000 * 60 * 60,
  urls: [
    "https://telegra.ph/KURS-Impulsnaya-Matematika-OTC-Hermes-02-11",
    "https://telegra.ph/Kak-podklyuchitsya-k-kopitrejdingu-02-23-2",
    "https://telegra.ph/Almaznaya-tochka-vhoda-chto-takoe-02-23",
  ],
} as const;

const cacheFilePath = path.resolve(process.cwd(), EDUCATION_CONFIG.cacheFile);
let inMemoryCache: EducationCache | null = null;
let refreshPromise: Promise<EducationCache> | null = null;

function decodeEntities(input: string): string {
  return input
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

function stripDangerousTags(html: string): string {
  return html
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "")
    .replace(/<iframe[\s\S]*?>[\s\S]*?<\/iframe>/gi, "");
}

function ensureCacheFileExists() {
  fs.mkdirSync(path.dirname(cacheFilePath), { recursive: true });
  if (!fs.existsSync(cacheFilePath)) {
    const empty: EducationCache = { updatedAt: new Date(0).toISOString(), items: [] };
    fs.writeFileSync(cacheFilePath, JSON.stringify(empty, null, 2), "utf8");
  }
}

function loadCacheFromDisk(): EducationCache {
  ensureCacheFileExists();
  const raw = fs.readFileSync(cacheFilePath, "utf8").trim();
  if (!raw) {
    return { updatedAt: new Date(0).toISOString(), items: [] };
  }
  const parsed = JSON.parse(raw) as Partial<EducationCache>;
  return {
    updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : new Date(0).toISOString(),
    items: Array.isArray(parsed.items) ? parsed.items : [],
  };
}

function saveCacheToDisk(cache: EducationCache) {
  ensureCacheFileExists();
  fs.writeFileSync(cacheFilePath, JSON.stringify(cache, null, 2), "utf8");
}

function parseTelegraphArticle(html: string, sourceUrl: string): EducationArticle {
  const articleMatch = html.match(/<article id="_tl_editor" class="tl_article_content">([\s\S]*?)<\/article>/i);
  const titleMatch = html.match(/<meta property="og:title" content="([^"]+)"/i);
  const publishedMatch = html.match(/<meta property="article:published_time" content="([^"]+)"/i);

  const articleHtmlRaw = articleMatch?.[1]?.trim() ?? "<p>Контент не найден.</p>";
  const title = decodeEntities(titleMatch?.[1]?.trim() ?? "Обучение");
  const publishedAt = publishedMatch?.[1] ?? new Date().toISOString();

  return {
    id: sourceUrl,
    title,
    publishedAt: new Date(publishedAt).toISOString(),
    html: stripDangerousTags(articleHtmlRaw),
    sourceUrl,
  };
}

async function fetchEducationArticles(): Promise<EducationArticle[]> {
  const chunks = await Promise.all(
    EDUCATION_CONFIG.urls.map(async (url) => {
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`Failed to load article: ${url}`);
      }
      const html = await response.text();
      return parseTelegraphArticle(html, url);
    }),
  );

  return chunks.sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime());
}

function isFresh(cache: EducationCache): boolean {
  const updated = new Date(cache.updatedAt).getTime();
  return Number.isFinite(updated) && Date.now() - updated < EDUCATION_CONFIG.cacheTtlMs && cache.items.length > 0;
}

export async function getEducationArticles(): Promise<EducationArticle[]> {
  if (inMemoryCache && isFresh(inMemoryCache)) {
    return inMemoryCache.items;
  }

  const diskCache = inMemoryCache ?? loadCacheFromDisk();
  if (!inMemoryCache) {
    inMemoryCache = diskCache;
  }

  if (isFresh(diskCache)) {
    return diskCache.items;
  }

  if (!refreshPromise) {
    refreshPromise = (async () => {
      const items = await fetchEducationArticles();
      const updated: EducationCache = {
        updatedAt: new Date().toISOString(),
        items,
      };
      inMemoryCache = updated;
      saveCacheToDisk(updated);
      return updated;
    })().finally(() => {
      refreshPromise = null;
    });
  }

  try {
    const refreshed = await refreshPromise;
    return refreshed.items;
  } catch {
    return diskCache.items;
  }
}
