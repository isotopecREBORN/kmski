import crypto from "node:crypto";
import { firestore } from "./firebase";
import { log } from "./index";
import { isSignalSupplyEnabled } from "./signal-supply";

export type MineSignal = {
  id: string;
  chatId: number;
  threadId?: number;
  messageId?: number;
  text: string;
  publishedAt: string;
  author?: string;
};

type ParsedMineSignal = {
  asset: string;
  confidence: number;
  candles: number;
  direction: "вверх" | "вниз";
};

const COLLECTION = "mine_signals";
const DEFAULT_MAX_ITEMS = 10;
const listeners = new Set<(items: MineSignal[]) => void | Promise<void>>();

function readNumber(value: unknown, fallback = 0): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function getMaxItems(): number {
  return DEFAULT_MAX_ITEMS;
}

function toTimestamp(value?: string | number | Date): number {
  if (!value) return Date.now();
  if (value instanceof Date) return value.getTime();
  if (typeof value === "number") {
    return value < 1_000_000_000_000 ? value * 1000 : value;
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return Date.now();
  return parsed.getTime();
}

function toIso(value?: string | number | Date): string {
  return new Date(toTimestamp(value)).toISOString();
}

function hashSeed(seed: string): string {
  return crypto.createHash("sha1").update(seed).digest("hex").slice(0, 20);
}

function normalizeAsset(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function formatConfidence(value: number): string {
  const fixed = value.toFixed(2);
  return fixed.endsWith(".00") ? `${Number.parseInt(fixed, 10)}%` : `${fixed}%`;
}

function normalizeDirection(value: string): "вверх" | "вниз" | "" {
  const normalized = value.trim().toLowerCase();
  if (["вверх", "call", "up", "buy", "long"].includes(normalized)) return "вверх";
  if (["вниз", "put", "down", "sell", "short"].includes(normalized)) return "вниз";
  return "";
}

function parseConfidence(value: string): number | undefined {
  const parsed = Number(value.replace(",", ".").trim());
  return Number.isFinite(parsed) ? parsed : undefined;
}

function parsePositiveInt(value: string): number | undefined {
  const parsed = Number.parseInt(value.trim(), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}

function buildCanonicalMineSignalText(input: ParsedMineSignal): string {
  return [
    `[ ${input.asset} - ${formatConfidence(input.confidence)} ]`,
    `Кол-во свечей: ${input.candles}`,
    `Направление: ${input.direction}`,
  ].join("\n");
}

function parseMineSignalText(raw: string): ParsedMineSignal | null {
  const normalized = raw.replace(/\r/g, "").trim();
  if (!normalized) return null;

  const lines = normalized
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length === 0) return null;

  const bracketHeader = lines.find((line) => /^\[\s*.+\s*\]$/.test(line));
  const compactHeader = lines[0]?.match(/^(.+?)\s*[·•]\s*(вверх|вниз|call|put|up|down)$/i);
  const bracketMatch = bracketHeader?.match(/^\[\s*(.+?)\s*-\s*([\d.,]+)%\s*\]$/i);
  const confidenceMatch = normalized.match(/уверенность\s*([\d.,]+)%/i);
  const candlesMatch =
    normalized.match(/кол-во\s+свечей:\s*(\d+)/i) ??
    lines.find((line) => /^m\d+\b/i.test(line))?.match(/^m(\d+)\b/i) ??
    normalized.match(/\bm(\d+)\b/i);
  const directionMatch = normalized.match(/направление:\s*(вверх|вниз|call|put|up|down)/i);

  const asset = normalizeAsset(bracketMatch?.[1] ?? compactHeader?.[1] ?? "");
  const confidence = parseConfidence(bracketMatch?.[2] ?? confidenceMatch?.[1] ?? "");
  const candles = parsePositiveInt(candlesMatch?.[1] ?? "");
  const direction = normalizeDirection(directionMatch?.[1] ?? compactHeader?.[2] ?? "");

  if (!asset || confidence === undefined || candles === undefined || !direction) {
    return null;
  }

  return {
    asset,
    confidence,
    candles,
    direction,
  };
}

function formatMineSignalText(raw: string): string {
  const parsed = parseMineSignalText(raw);
  return parsed ? buildCanonicalMineSignalText(parsed) : "";
}

function buildId(input: {
  chatId: number;
  threadId?: number;
  messageId?: number;
  text: string;
  publishedAt: string;
}): string {
  if (Number.isFinite(input.messageId)) {
    return `tg:${input.chatId}:${input.threadId ?? 0}:${input.messageId}`;
  }
  return `tg:${input.chatId}:${input.threadId ?? 0}:${hashSeed(`${input.publishedAt}|${input.text}`)}`;
}

function normalizeRecord(id: string, data: Record<string, unknown>): MineSignal {
  const chatId = readNumber(data.chatId, 0);
  const threadId = readNumber(data.threadId, 0);
  const messageId = readNumber(data.messageId, 0);
  const text = typeof data.text === "string" ? formatMineSignalText(data.text) : "";
  const author = typeof data.author === "string" ? data.author : "";
  const publishedAt = typeof data.publishedAt === "string" ? data.publishedAt : toIso();
  return {
    id,
    chatId,
    threadId: threadId || undefined,
    messageId: messageId || undefined,
    text,
    publishedAt,
    author: author || undefined,
  };
}

function sortMineSignals(items: MineSignal[]): MineSignal[] {
  return [...items].sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime());
}

export function subscribeMineSignals(listener: (items: MineSignal[]) => void | Promise<void>): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

async function notifyMineSignalListeners(): Promise<void> {
  if (listeners.size === 0) return;
  const items = await listMineSignals(DEFAULT_MAX_ITEMS);
  await Promise.allSettled(Array.from(listeners).map((listener) => Promise.resolve(listener(items))));
}

async function pruneMineSignals(): Promise<void> {
  const maxItems = getMaxItems();

  try {
    const snap = await firestore.collection(COLLECTION).get();
    if (snap.empty) return;

    const items = snap.docs.map((doc) => normalizeRecord(doc.id, doc.data() as Record<string, unknown>));
    const staleIds = new Set<string>();

    for (const item of items) {
      if (!item.text.trim()) {
        staleIds.add(item.id);
      }
    }

    const fresh = items
      .filter((item) => item.text.trim())
      .sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime());

    if (fresh.length > maxItems) {
      for (const item of fresh.slice(maxItems)) {
        staleIds.add(item.id);
      }
    }

    if (staleIds.size === 0) return;
    await Promise.all(Array.from(staleIds).map((id) => firestore.collection(COLLECTION).doc(id).delete()));
  } catch (error) {
    log(`Mine signals prune failed: ${String(error)}`, "mine-signals");
  }
}

export async function storeMineSignal(input: {
  chatId: number;
  threadId?: number;
  messageId?: number;
  text: string;
  publishedAt?: string | number | Date;
  author?: string;
  bypassSupply?: boolean;
}): Promise<MineSignal | null> {
  if (!input.bypassSupply) {
    const allowed = await isSignalSupplyEnabled();
    if (!allowed) return null;
  }

  const text = formatMineSignalText(input.text).trim();
  if (!text) return null;

  const publishedAt = toIso(input.publishedAt);
  const record: MineSignal = {
    id: "",
    chatId: input.chatId,
    threadId: input.threadId,
    messageId: input.messageId,
    text,
    publishedAt,
    author: input.author?.trim() || undefined,
  };

  record.id = buildId({
    chatId: record.chatId,
    threadId: record.threadId,
    messageId: record.messageId,
    text: record.text,
    publishedAt: record.publishedAt,
  });

  await firestore.collection(COLLECTION).doc(record.id).set(record, { merge: true });
  await pruneMineSignals();
  await notifyMineSignalListeners();
  return record;
}

export async function listMineSignals(limit = 60): Promise<MineSignal[]> {
  await pruneMineSignals();
  const snap = await firestore.collection(COLLECTION).get();
  if (snap.empty) return [];

  const items = snap.docs
    .map((doc) => normalizeRecord(doc.id, doc.data() as Record<string, unknown>))
    .filter((item) => item.text.trim());

  return sortMineSignals(items).slice(0, Math.max(1, limit));
}
