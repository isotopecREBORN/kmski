import crypto from "node:crypto";
import { deleteAllDocuments, firestore } from "./firebase";
import { recordTradeEvent } from "./leaderboard";
import {
  fetchFmpCandles1m,
  findCandleAtOrAfter,
  getFmpApiKey,
  parseTimeframeMinutes,
  toForexSymbol,
} from "./forex-provider";
import { isSignalSupplyEnabled } from "./signal-supply";

export type SignalDirection = "CALL" | "PUT";
export type SignalMarket = "OTC" | "Forex" | "Crypto" | "Manual";
export type SignalSource = "relay" | "admin" | "auto";
export type SignalResultStatus = "pending" | "win" | "loss";
export type SignalFixStatus = "open" | "win" | "loss";

export type SignalRecord = {
  id: string;
  asset: string;
  direction: SignalDirection;
  market: SignalMarket;
  timeframe: string;
  confidence: number;
  source: SignalSource;
  sourceLabel: string;
  note: string;
  rawText: string;
  publishedAt: string;
  resultStatus: SignalResultStatus;
  resolvedAt?: string;
  entryPrice?: number;
  exitPrice?: number;
};

export type SignalFeedItem = SignalRecord & {
  userFixStatus?: SignalFixStatus;
  userFixedAt?: string;
};

type SignalFixRecord = {
  id: string;
  signalId: string;
  telegramId: string;
  uid: string;
  username: string;
  status: SignalFixStatus;
  fixedAt: string;
  updatedAt: string;
  resolvedAt?: string;
  entryPrice?: number;
  exitPrice?: number;
};

const SIGNALS_COLLECTION = "signals_feed";
const FIXES_COLLECTION = "signal_fixes";
const SIGNAL_TRADE_USD = Number(process.env.SIGNAL_TRADE_USD ?? 1);
const listeners = new Set<() => void | Promise<void>>();

function nowIso(): string {
  return new Date().toISOString();
}

function readString(data: Record<string, unknown>, key: string, fallback = ""): string {
  const value = data[key];
  if (typeof value === "string" && value.trim()) return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return fallback;
}

function readNumber(data: Record<string, unknown>, key: string): number | undefined {
  const value = data[key];
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
}

function normalizeSignal(id: string, data: Record<string, unknown>): SignalRecord {
  const directionValue = readString(data, "direction", "CALL").toUpperCase();
  const marketValue = readString(data, "market", "Manual");
  const sourceValue = readString(data, "source", "admin");
  const resultValue = readString(data, "resultStatus", "result_status", "result").toLowerCase();
  const resultStatus: SignalResultStatus =
    resultValue === "win" || resultValue === "loss" ? (resultValue as SignalResultStatus) : "pending";

  return {
    id,
    asset: readString(data, "asset", "EUR/USD"),
    direction: directionValue === "PUT" ? "PUT" : "CALL",
    market:
      marketValue === "OTC" || marketValue === "Forex" || marketValue === "Crypto" || marketValue === "Manual"
        ? marketValue
        : "Manual",
    timeframe: readString(data, "timeframe", "M5"),
    confidence: Number(readString(data, "confidence", "72")) || 72,
    source: sourceValue === "relay" || sourceValue === "auto" ? sourceValue : "admin",
    sourceLabel: readString(
      data,
      "sourceLabel",
      sourceValue === "relay" ? "Поток" : sourceValue === "auto" ? "Автосигнал" : "Ручной",
    ),
    note: readString(data, "note"),
    rawText: readString(data, "rawText"),
    publishedAt: readString(data, "publishedAt", nowIso()),
    resultStatus,
    resolvedAt: readString(data, "resolvedAt", "resolved_at"),
    entryPrice: readNumber(data, "entryPrice") ?? readNumber(data, "entry_price"),
    exitPrice: readNumber(data, "exitPrice") ?? readNumber(data, "exit_price"),
  };
}

function normalizeFix(id: string, data: Record<string, unknown>): SignalFixRecord {
  const statusValue = readString(data, "status", "open").toLowerCase();
  const status: SignalFixStatus = statusValue === "win" || statusValue === "loss" ? (statusValue as SignalFixStatus) : "open";
  return {
    id,
    signalId: readString(data, "signalId"),
    telegramId: readString(data, "telegramId"),
    uid: readString(data, "uid"),
    username: readString(data, "username"),
    status,
    fixedAt: readString(data, "fixedAt"),
    updatedAt: readString(data, "updatedAt", nowIso()),
    resolvedAt: readString(data, "resolvedAt", "resolved_at"),
    entryPrice: readNumber(data, "entryPrice") ?? readNumber(data, "entry_price"),
    exitPrice: readNumber(data, "exitPrice") ?? readNumber(data, "exit_price"),
  };
}

function hashSignal(raw: string): string {
  return crypto.createHash("sha1").update(raw).digest("hex").slice(0, 20);
}

export function subscribeSignalsFeed(listener: () => void | Promise<void>): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

async function notifySignalsFeedListeners(): Promise<void> {
  await Promise.all(
    Array.from(listeners).map(async (listener) => {
      try {
        await listener();
      } catch {
        return;
      }
    }),
  );
}

function extractAsset(rawText: string): string {
  const pairMatch = rawText.match(/\b([A-Z]{3,6}\/[A-Z]{3,6})\b/);
  if (pairMatch) return pairMatch[1];

  const compactMatch = rawText.match(/\b([A-Z]{6})\b/);
  if (compactMatch) {
    const token = compactMatch[1];
    return `${token.slice(0, 3)}/${token.slice(3)}`;
  }

  return "EUR/USD";
}

function extractDirection(rawText: string): SignalDirection {
  const text = rawText.toUpperCase();
  if (/(PUT|SELL|DOWN)/.test(text)) return "PUT";
  return "CALL";
}

function extractTimeframe(rawText: string): string {
  const match = rawText.match(/\b(M1|M3|M5|M10|M15|M30|H1|1M|3M|5M|10M|15M)\b/i);
  if (!match) return "M5";
  const value = match[1].toUpperCase();
  return value.endsWith("M") || value.startsWith("H") ? value : `M${value.replace(/\D/g, "")}`;
}

function extractMarket(rawText: string): SignalMarket {
  const text = rawText.toUpperCase();
  if (text.includes("OTC")) return "OTC";
  if (text.includes("CRYPTO") || text.includes("BTC") || text.includes("ETH")) return "Crypto";
  return "Forex";
}

function extractConfidence(rawText: string): number {
  const match = rawText.match(/(\d{2,3})\s*%/);
  if (!match) return 72;
  const value = Number(match[1]);
  return Math.max(50, Math.min(99, value));
}

export function parseRelaySignal(rawText: string): Omit<SignalRecord, "id" | "publishedAt" | "resultStatus"> {
  return {
    asset: extractAsset(rawText),
    direction: extractDirection(rawText),
    market: extractMarket(rawText),
    timeframe: extractTimeframe(rawText),
    confidence: extractConfidence(rawText),
    source: "relay",
    sourceLabel: "Поток",
    note: rawText.split("\n").slice(0, 3).join(" ").trim(),
    rawText,
  };
}

export async function clearSignalsFeed(): Promise<{
  deletedSignals: number;
  deletedFixes: number;
  remaining: number;
}> {
  const listed = await listSignals(1000);

  if (listed.length > 0) {
    await Promise.all(
      listed.map((signal) => firestore.collection(SIGNALS_COLLECTION).doc(signal.id).delete()),
    );
  }

  const swept = await deleteAllDocuments(SIGNALS_COLLECTION);
  const deletedFixes = await deleteAllDocuments(FIXES_COLLECTION);
  const remaining = (await listSignals(1000)).length;

  await notifySignalsFeedListeners();

  return {
    deletedSignals: Math.max(listed.length, swept),
    deletedFixes,
    remaining,
  };
}

export async function listSignals(limit = 24): Promise<SignalRecord[]> {
  const snap = await firestore
    .collection(SIGNALS_COLLECTION)
    .orderBy("publishedAt", "desc")
    .limit(Math.max(limit, 1))
    .get();
  return snap.docs
    .map((doc) => normalizeSignal(doc.id, doc.data() as Record<string, unknown>))
    .sort((left, right) => new Date(right.publishedAt).getTime() - new Date(left.publishedAt).getTime())
    .slice(0, limit);
}

export async function getSignalById(id: string): Promise<SignalRecord | null> {
  const snap = await firestore.collection(SIGNALS_COLLECTION).doc(id).get();
  if (!snap.exists) return null;
  return normalizeSignal(snap.id, snap.data() as Record<string, unknown>);
}

export async function createSignal(
  input: Partial<SignalRecord> & Pick<SignalRecord, "asset" | "direction" | "market" | "timeframe">,
): Promise<SignalRecord> {
  const publishedAt = input.publishedAt || nowIso();
  const signal: SignalRecord = {
    id: input.id || hashSignal(`${input.asset}|${input.direction}|${input.timeframe}|${publishedAt}|${input.source ?? "admin"}`),
    asset: input.asset,
    direction: input.direction,
    market: input.market,
    timeframe: input.timeframe,
    confidence: Number.isFinite(input.confidence) ? Number(input.confidence) : 72,
    source: input.source === "relay" || input.source === "auto" ? input.source : "admin",
    sourceLabel:
      input.sourceLabel?.trim() ||
      (input.source === "relay" ? "Поток" : input.source === "auto" ? "Автосигнал" : "Ручной"),
    note: input.note?.trim() || "",
    rawText: input.rawText?.trim() || "",
    publishedAt,
    resultStatus: input.resultStatus === "win" || input.resultStatus === "loss" ? input.resultStatus : "pending",
    resolvedAt: input.resolvedAt,
    entryPrice: input.entryPrice,
    exitPrice: input.exitPrice,
  };

  await firestore.collection(SIGNALS_COLLECTION).doc(signal.id).set(signal, { merge: true });
  await notifySignalsFeedListeners();
  return signal;
}

export async function storeRelaySignal(
  rawText: string,
  meta?: { sourceLabel?: string },
): Promise<SignalRecord | null> {
  const allowed = await isSignalSupplyEnabled();
  if (!allowed) return null;
  const parsed = parseRelaySignal(rawText);
  const sourceLabel = meta?.sourceLabel?.trim() || parsed.sourceLabel;
  return createSignal({
    ...parsed,
    source: "relay",
    sourceLabel,
    rawText,
  });
}

export async function storeAutoSignal(input: {
  asset: string;
  direction: SignalDirection;
  timeframe: string;
  confidence: number;
  note: string;
  rawText: string;
  market?: SignalMarket;
  sourceLabel?: string;
  publishedAt?: string;
}): Promise<SignalRecord | null> {
  const allowed = await isSignalSupplyEnabled();
  if (!allowed) return null;
  return createSignal({
    asset: input.asset,
    direction: input.direction,
    market: input.market ?? "Forex",
    timeframe: input.timeframe,
    confidence: input.confidence,
    note: input.note,
    rawText: input.rawText,
    source: "auto",
    sourceLabel: input.sourceLabel ?? undefined,
    publishedAt: input.publishedAt,
  });
}

export async function createSignalFix(input: {
  signal: SignalRecord;
  telegramId: string;
  uid: string;
  username?: string;
}): Promise<{ record: SignalFixRecord; created: boolean }> {
  const fixedAt = nowIso();
  const docId = `${input.signal.id}_${input.telegramId}`;
  const ref = firestore.collection(FIXES_COLLECTION).doc(docId);
  const snap = await ref.get();
  if (snap.exists) {
    return { record: normalizeFix(docId, snap.data() as Record<string, unknown>), created: false };
  }

  const record: SignalFixRecord = {
    id: docId,
    signalId: input.signal.id,
    telegramId: input.telegramId,
    uid: input.uid,
    username: input.username ?? "",
    status: "open",
    fixedAt,
    updatedAt: fixedAt,
  };

  await ref.set(record, { merge: true });
  return { record, created: true };
}

async function settleSignalFixes(signal: SignalRecord, status: SignalResultStatus, resolvedAt: string) {
  if (status !== "win" && status !== "loss") return;
  const snap = await firestore
    .collection(FIXES_COLLECTION)
    .where("signalId", "==", signal.id)
    .where("status", "==", "open")
    .get();
  if (snap.empty) return;

  await Promise.all(
    snap.docs.map(async (doc) => {
      const data = doc.data() as Record<string, unknown>;
      const uid = readString(data, "uid");
      const username = readString(data, "username");
      await doc.ref.set(
        {
          status,
          resolvedAt,
          entryPrice: signal.entryPrice ?? null,
          exitPrice: signal.exitPrice ?? null,
          updatedAt: nowIso(),
        },
        { merge: true },
      );

      if (uid) {
        await recordTradeEvent({
          uid,
          username: username || undefined,
          status: status === "win" ? "win" : "loss",
          amountUsd: Number.isFinite(SIGNAL_TRADE_USD) ? Math.max(0, SIGNAL_TRADE_USD) : 0,
        });
      }
    }),
  );
}

export async function resolveSignalOutcomes(signals: SignalRecord[]): Promise<Map<string, SignalRecord>> {
  const now = new Date();
  const apiKey = getFmpApiKey();
  if (!apiKey) {
    return new Map();
  }

  const pending = signals.filter((signal) => signal.resultStatus === "pending" && signal.market === "Forex");
  if (pending.length === 0) return new Map();

  const bySymbol = new Map<
    string,
    { from: Date; to: Date; signals: Array<{ signal: SignalRecord; resolveAt: Date }> }
  >();

  for (const signal of pending) {
    const timeframeMinutes = parseTimeframeMinutes(signal.timeframe);
    if (!timeframeMinutes) continue;
    if (timeframeMinutes > 30) continue;
    const publishedAt = new Date(signal.publishedAt);
    if (Number.isNaN(publishedAt.getTime())) continue;
    const resolveAt = new Date(publishedAt.getTime() + timeframeMinutes * 60 * 1000);
    if (now.getTime() < resolveAt.getTime()) continue;
    const symbol = toForexSymbol(signal.asset);
    if (!symbol) continue;

    const entry = bySymbol.get(symbol);
    const from = new Date(publishedAt.getTime() - 10 * 60 * 1000);
    const to = new Date(resolveAt.getTime() + 10 * 60 * 1000);
    if (!entry) {
      bySymbol.set(symbol, { from, to, signals: [{ signal, resolveAt }] });
    } else {
      entry.from = entry.from.getTime() > from.getTime() ? from : entry.from;
      entry.to = entry.to.getTime() < to.getTime() ? to : entry.to;
      entry.signals.push({ signal, resolveAt });
    }
  }

  const updated = new Map<string, SignalRecord>();

  for (const [symbol, payload] of bySymbol.entries()) {
    let candles: Awaited<ReturnType<typeof fetchFmpCandles1m>> = [];
    try {
      candles = await fetchFmpCandles1m(symbol, payload.from, payload.to, apiKey);
    } catch {
      continue;
    }
    if (candles.length === 0) continue;

    for (const item of payload.signals) {
      const entryCandle = findCandleAtOrAfter(candles, new Date(item.signal.publishedAt));
      const exitCandle = findCandleAtOrAfter(candles, item.resolveAt);
      if (!entryCandle || !exitCandle) continue;

      const entryPrice = entryCandle.close;
      const exitPrice = exitCandle.close;
      const status: SignalResultStatus =
        item.signal.direction === "CALL" ? (exitPrice > entryPrice ? "win" : "loss") : exitPrice < entryPrice ? "win" : "loss";

      const resolvedAt = item.resolveAt.toISOString();
      const nextSignal: SignalRecord = {
        ...item.signal,
        resultStatus: status,
        resolvedAt,
        entryPrice,
        exitPrice,
      };

      await firestore
        .collection(SIGNALS_COLLECTION)
        .doc(item.signal.id)
        .set(
          {
            resultStatus: status,
            resolvedAt,
            entryPrice,
            exitPrice,
            resultComputedAt: nowIso(),
          },
          { merge: true },
        );

      await settleSignalFixes(nextSignal, status, resolvedAt);
      updated.set(item.signal.id, nextSignal);
    }
  }

  if (updated.size > 0) {
    await notifySignalsFeedListeners();
  }

  return updated;
}

export async function attachSignalFixes(signals: SignalRecord[], telegramId?: string): Promise<SignalFeedItem[]> {
  if (!telegramId) return signals;
  const fixesSnap = await firestore.collection(FIXES_COLLECTION).where("telegramId", "==", telegramId).get();
  const fixes = new Map<string, SignalFixRecord>();
  fixesSnap.docs.forEach((doc) => {
    const fix = normalizeFix(doc.id, doc.data() as Record<string, unknown>);
    if (fix.signalId) {
      fixes.set(fix.signalId, fix);
    }
  });

  return signals.map((signal) => {
    const fix = fixes.get(signal.id);
    if (!fix) return signal;
    return {
      ...signal,
      userFixStatus: fix.status,
      userFixedAt: fix.fixedAt,
    };
  });
}
