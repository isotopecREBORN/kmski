type Candle = {
  time: Date;
  open: number;
  high: number;
  low: number;
  close: number;
};

const FMP_BASE_URL = "https://financialmodelingprep.com/stable";
const CACHE_TTL_MS = 20_000;
const candleCache = new Map<string, { fetchedAt: number; candles: Candle[] }>();

function toDateOnly(value: Date): string {
  return value.toISOString().slice(0, 10);
}

function toNumber(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function parseFmpDate(value: string): Date | null {
  const trimmed = String(value ?? "").trim();
  if (!trimmed) return null;
  if (/\d{2}:\d{2}:\d{2}/.test(trimmed) && !/[Z+-]\d{2}/.test(trimmed)) {
    const utc = trimmed.replace(" ", "T") + "Z";
    const parsed = new Date(utc);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function getFmpApiKey(): string {
  return String(process.env.FMP_API_KEY ?? "").trim();
}

export function parseTimeframeMinutes(value: string): number | null {
  const normalized = String(value ?? "").trim().toUpperCase();
  if (!normalized) return null;
  if (normalized.startsWith("S")) {
    return null;
  }
  if (normalized.startsWith("H")) {
    const hours = Number(normalized.replace(/[^\d]/g, ""));
    return Number.isFinite(hours) && hours > 0 ? hours * 60 : null;
  }
  const minutes = Number(normalized.replace(/[^\d]/g, ""));
  return Number.isFinite(minutes) && minutes > 0 ? minutes : null;
}

export function toForexSymbol(value: string): string | null {
  const normalized = String(value ?? "").trim().toUpperCase();
  if (!normalized) return null;
  const compact = normalized.replace("/", "").replace(/\s+/g, "");
  if (/^[A-Z]{6}$/.test(compact)) return compact;
  return null;
}

export async function fetchFmpCandles1m(
  symbol: string,
  from: Date,
  to: Date,
  apiKey: string,
): Promise<Candle[]> {
  const key = `${symbol}_${toDateOnly(from)}_${toDateOnly(to)}`;
  const cached = candleCache.get(key);
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return cached.candles;
  }

  const url = `${FMP_BASE_URL}/historical-chart/1min?symbol=${encodeURIComponent(
    symbol,
  )}&from=${toDateOnly(from)}&to=${toDateOnly(to)}&apikey=${encodeURIComponent(apiKey)}`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`FMP responded with ${response.status} for ${symbol}`);
  }
  const payload = (await response.json()) as Array<Record<string, unknown>>;
  const candles = payload
    .map((item) => {
      const time = parseFmpDate(String(item.date ?? ""));
      if (!time) return null;
      return {
        time,
        open: toNumber(item.open),
        high: toNumber(item.high),
        low: toNumber(item.low),
        close: toNumber(item.close),
      } as Candle;
    })
    .filter((item): item is Candle => Boolean(item && item.close > 0))
    .sort((left, right) => left.time.getTime() - right.time.getTime());

  candleCache.set(key, { fetchedAt: Date.now(), candles });
  return candles;
}

export function aggregateCandles(candles: Candle[], timeframeMinutes: number): Candle[] {
  if (timeframeMinutes <= 1) return candles;
  const bucketMs = timeframeMinutes * 60 * 1000;
  const aggregated: Candle[] = [];
  let currentBucket = -1;
  let current: Candle | null = null;

  for (const candle of candles) {
    const bucket = Math.floor(candle.time.getTime() / bucketMs);
    if (bucket !== currentBucket) {
      if (current) {
        aggregated.push(current);
      }
      currentBucket = bucket;
      current = {
        time: new Date(bucket * bucketMs),
        open: candle.open,
        high: candle.high,
        low: candle.low,
        close: candle.close,
      };
      continue;
    }
    if (!current) continue;
    current.high = Math.max(current.high, candle.high);
    current.low = Math.min(current.low, candle.low);
    current.close = candle.close;
  }

  if (current) aggregated.push(current);
  return aggregated;
}

export function findCandleAtOrAfter(candles: Candle[], target: Date): Candle | null {
  const targetMs = target.getTime();
  for (const candle of candles) {
    if (candle.time.getTime() >= targetMs) {
      return candle;
    }
  }
  return candles.length ? candles[candles.length - 1] : null;
}

export type { Candle };
