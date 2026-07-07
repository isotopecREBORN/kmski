import WebSocket from "ws";
import {
  storeAutoSignal,
  type SignalDirection,
  type SignalMarket,
  type SignalRecord,
} from "./signals-feed";

type ExternalSignalDirection = "CALL" | "PUT" | "WAIT";

type ExternalOrderBlock = {
  high?: number;
  low?: number;
  index?: number;
};

type ExternalSignal = {
  pair: string;
  timeframe: string;
  direction: ExternalSignalDirection;
  confidence: number;
  score?: number;
  trend?: string;
  rsi?: number;
  price?: number;
  patterns?: string[];
  order_blocks?: {
    bullish_ob?: ExternalOrderBlock | null;
    bearish_ob?: ExternalOrderBlock | null;
  };
  levels?: {
    support?: number[];
    resistance?: number[];
  };
  candles_used?: number;
  generated_at?: string;
  expiry_seconds?: number;
};

type WsMessage =
  | ({ type: "signal" } & ExternalSignal)
  | { type: "subscribed"; pair?: string; timeframe?: string }
  | { type: "unsubscribed"; pair?: string; timeframe?: string }
  | { type: "pong" }
  | { type: "error"; message?: string };

type Subscription = {
  pair: string;
  timeframe: string;
};

type MappedSignal = {
  pair: string;
  asset: string;
  market: SignalMarket;
  direction: SignalDirection;
  timeframe: string;
  confidence: number;
  note: string;
  rawText: string;
  publishedAt: string;
  expirySeconds?: number;
  signature: string;
};

type MapOptions = {
  minConfidence: number;
  directionFilter: SignalDirection | null;
};

type StoreOptions = {
  minConfidence?: number;
  directionFilter?: SignalDirection | null;
  skipDedup?: boolean;
  onPublish?: (signal: SignalRecord, text: string) => Promise<void>;
};

const DEFAULT_WS_PATH = "/ws/signals";
const REQUEST_TIMEOUT_MS = 10_000;
const RECONNECT_BASE_MS = 3_000;
const RECONNECT_MAX_MS = 60_000;
const PING_INTERVAL_MS = 20_000;
const DEFAULT_MIN_CONFIDENCE = 60;
const DEFAULT_DEDUP_MS = 30_000;
const SUPPLY_DISABLED_LOG_TTL_MS = 60_000;
const PERMANENT_WS_HTTP_STATUSES = new Set([400, 401, 403, 404, 410]);
const SIGNAL_SERVICE_CONFIG_HINT =
  "Set FOREX_SIGNAL_API_BASE_URL and optionally FOREX_SIGNAL_WS_URL to your external signal service.";

const DEFAULT_BASE_PAIRS = [
  "EURUSD",
  "GBPUSD",
  "USDJPY",
  "USDCHF",
  "AUDUSD",
  "USDCAD",
  "NZDUSD",
  "EURJPY",
  "GBPJPY",
  "EURGBP",
  "XAUUSD",
];

const DEFAULT_TIMEFRAMES = ["M1"];

let ws: WebSocket | null = null;
let reconnectTimer: NodeJS.Timeout | null = null;
let pingTimer: NodeJS.Timeout | null = null;
let reconnectAttempts = 0;
let started = false;
let lastSupplyDisabledAt = 0;
let permanentStopReason: string | null = null;
const lastSignalByKey = new Map<string, { signature: string; at: number }>();
let activeSubscriptions: Subscription[] = [];
let activePublishHandler: ((signal: SignalRecord, text: string) => Promise<void>) | undefined;

type SignalServiceErrorCode =
  | "signal_service_not_configured"
  | "signal_service_unavailable";

class SignalServiceError extends Error {
  readonly code: SignalServiceErrorCode;
  readonly statusCode: number;

  constructor(code: SignalServiceErrorCode, message: string, statusCode = 503) {
    super(message);
    this.name = "SignalServiceError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

export function isSignalServiceError(error: unknown): error is SignalServiceError {
  return error instanceof SignalServiceError;
}

function log(message: string) {
  const formattedTime = new Date().toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
  console.log(`${formattedTime} [auto-forex] ${message}`);
}

function isEnabled(): boolean {
  return String(process.env.AUTO_FOREX_SIGNALS_ENABLED ?? "true").trim().toLowerCase() !== "false";
}

function normalizeBaseUrl(value: string): string {
  const trimmed = String(value ?? "").trim().replace(/\/+$/, "");
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

function resolveBaseUrl(): string {
  const envValue =
    process.env.FOREX_SIGNAL_API_BASE_URL ??
    process.env.SIGNAL_API_BASE_URL ??
    "";
  return normalizeBaseUrl(envValue);
}

function createSignalServiceConfigError(): SignalServiceError {
  return new SignalServiceError(
    "signal_service_not_configured",
    `Auto forex signal service is not configured. ${SIGNAL_SERVICE_CONFIG_HINT}`,
    503,
  );
}

function createSignalServiceUnavailableError(message: string, statusCode = 503): SignalServiceError {
  return new SignalServiceError("signal_service_unavailable", message, statusCode);
}

function requireBaseUrl(): string {
  const baseUrl = resolveBaseUrl();
  if (!baseUrl) {
    throw createSignalServiceConfigError();
  }
  return baseUrl;
}

function hasSignalServiceConfig(): boolean {
  return Boolean(resolveBaseUrl() || String(process.env.FOREX_SIGNAL_WS_URL ?? process.env.SIGNAL_WS_URL ?? "").trim());
}

function resolveWsUrl(): string {
  const envValue = String(process.env.FOREX_SIGNAL_WS_URL ?? process.env.SIGNAL_WS_URL ?? "").trim();
  if (envValue) {
    if (/^wss?:\/\//i.test(envValue)) return envValue;
    return `wss://${envValue.replace(/\/+$/, "")}`;
  }

  const base = resolveBaseUrl();
  if (!base) return "";
  const url = new URL(DEFAULT_WS_PATH, base.endsWith("/") ? base : `${base}/`);
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  return url.toString();
}

function parseCsv(value: string): string[] {
  return String(value ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function parseBool(value: string, fallback = false): boolean {
  if (!value) return fallback;
  const normalized = value.trim().toLowerCase();
  if (["1", "true", "yes", "on"].includes(normalized)) return true;
  if (["0", "false", "no", "off"].includes(normalized)) return false;
  return fallback;
}

function normalizePair(value: string): string {
  const raw = String(value ?? "").trim();
  if (!raw) return "";
  const lower = raw.toLowerCase();
  const isOtc = lower.includes("otc");
  const base = raw.replace(/[^a-zA-Z]/g, "").replace(/otc/gi, "").toUpperCase();
  if (!base) return "";
  return isOtc ? `${base}_otc` : base;
}

function normalizeTimeframe(value: string): string {
  const raw = String(value ?? "").trim().toUpperCase();
  if (!raw) return "";
  if (/^\d+$/.test(raw)) return `M${raw}`;
  if (/^\d+M$/.test(raw)) return `M${raw.replace(/\D/g, "")}`;
  if (/^\d+H$/.test(raw)) return `H${raw.replace(/\D/g, "")}`;
  if (/^[SMH]\d+$/.test(raw)) return raw;
  return raw;
}

function resolveTimeframes(): string[] {
  const list = parseCsv(process.env.AUTO_FOREX_SIGNAL_TIMEFRAMES ?? "");
  if (list.length) {
    return list.map(normalizeTimeframe).filter(Boolean);
  }
  const single = normalizeTimeframe(process.env.AUTO_FOREX_SIGNAL_TIMEFRAME ?? "");
  if (single) return [single];
  return DEFAULT_TIMEFRAMES;
}

async function requestJson<T>(path: string, params?: Record<string, string>): Promise<T> {
  const base = requireBaseUrl();
  const url = new URL(path, base);
  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      if (value) url.searchParams.set(key, value);
    });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    if (!response.ok) {
      throw createSignalServiceUnavailableError(`Signal service responded with ${response.status}.`, response.status);
    }
    return (await response.json()) as T;
  } catch (error) {
    if (isSignalServiceError(error)) {
      throw error;
    }
    if (error instanceof Error && error.name === "AbortError") {
      throw createSignalServiceUnavailableError("Signal service request timed out.", 504);
    }
    const message = error instanceof Error ? error.message : String(error);
    throw createSignalServiceUnavailableError(`Signal service request failed: ${message}`);
  } finally {
    clearTimeout(timeout);
  }
}

export async function fetchForexPairs(type?: "otc" | "regular"): Promise<string[]> {
  const payload = await requestJson<{ pairs?: string[] }>("/pairs", type ? { type } : undefined);
  if (!payload || !Array.isArray(payload.pairs)) return [];
  return payload.pairs.map(normalizePair).filter(Boolean);
}

async function resolvePairs(): Promise<string[]> {
  const raw = String(process.env.AUTO_FOREX_SIGNAL_PAIRS ?? "").trim();
  if (raw) {
    const lowered = raw.toLowerCase();
    if (lowered === "all" || lowered === "all_otc" || lowered === "all_regular") {
      try {
        const pairs =
          lowered === "all"
            ? await fetchForexPairs()
            : lowered === "all_otc"
              ? await fetchForexPairs("otc")
              : await fetchForexPairs("regular");
        if (pairs.length) return pairs;
      } catch (error) {
        log(`Failed to fetch pairs list: ${String(error)}`);
      }
    } else {
      const parsed = parseCsv(raw).map(normalizePair).filter(Boolean);
      if (parsed.length) return parsed;
    }
  }

  const includeOtc = parseBool(process.env.AUTO_FOREX_SIGNAL_INCLUDE_OTC ?? "true", true);
  const basePairs = [...DEFAULT_BASE_PAIRS];
  if (!includeOtc) return basePairs;
  return [...basePairs, ...basePairs.map((pair) => `${pair}_otc`)];
}

function resolveDirectionFilter(): SignalDirection | null {
  const raw = String(process.env.AUTO_FOREX_SIGNAL_DIRECTION ?? "").trim().toUpperCase();
  if (raw === "CALL" || raw === "PUT") return raw as SignalDirection;
  return null;
}

function resolveMinConfidence(): number {
  const value = Number(process.env.AUTO_FOREX_SIGNAL_MIN_CONFIDENCE ?? DEFAULT_MIN_CONFIDENCE);
  if (!Number.isFinite(value)) return DEFAULT_MIN_CONFIDENCE;
  return Math.max(0, Math.min(100, value));
}

function resolveDedupMs(expirySeconds?: number): number {
  if (Number.isFinite(expirySeconds) && (expirySeconds ?? 0) > 0) {
    return Math.max(1_000, Math.floor((expirySeconds ?? 0) * 1000));
  }
  const value = Number(process.env.AUTO_FOREX_SIGNAL_DEDUP_MS ?? DEFAULT_DEDUP_MS);
  if (!Number.isFinite(value) || value <= 0) return DEFAULT_DEDUP_MS;
  return value;
}

function resolveSubscriptions(pairs: string[], timeframes: string[]): Subscription[] {
  const subscriptions: Subscription[] = [];
  const unique = new Set<string>();
  for (const pair of pairs) {
    for (const timeframe of timeframes) {
      if (!pair || !timeframe) continue;
      const key = `${pair}|${timeframe}`;
      if (unique.has(key)) continue;
      unique.add(key);
      subscriptions.push({ pair, timeframe });
    }
  }
  return subscriptions;
}

function formatAsset(pair: string): string {
  const base = pair.replace(/_otc$/i, "");
  const cleaned = base.replace(/[^A-Z]/gi, "").toUpperCase();
  if (cleaned.length === 6) {
    return `${cleaned.slice(0, 3)}/${cleaned.slice(3)}`;
  }
  return cleaned || base;
}

function detectMarket(pair: string): SignalMarket {
  const lower = pair.toLowerCase();
  if (lower.includes("_otc")) return "OTC";
  if (/(btc|eth|usdt|xrp|ltc|bnb)/i.test(pair)) return "Crypto";
  return "Forex";
}

function formatNumber(value: number | undefined, digits = 5): string {
  if (!Number.isFinite(value)) return "";
  const abs = Math.abs(value as number);
  if (abs >= 1000) return (value as number).toFixed(2);
  if (abs >= 100) return (value as number).toFixed(3);
  if (abs >= 10) return (value as number).toFixed(4);
  return (value as number).toFixed(digits);
}

function formatNumberList(values?: number[]): string {
  if (!values || values.length === 0) return "";
  const formatted = values
    .filter((value) => Number.isFinite(value))
    .map((value) => formatNumber(value, 5))
    .filter(Boolean);
  return formatted.join(", ");
}

function formatPatterns(patterns?: string[]): string {
  if (!patterns || patterns.length === 0) return "";
  return patterns.filter(Boolean).join(", ");
}

function resolvePublishedAt(value?: string): string {
  if (value) {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString();
    }
  }
  return new Date().toISOString();
}

function buildSignature(signal: ExternalSignal, mapped: MappedSignal): string {
  const patterns = formatPatterns(signal.patterns);
  const trend = signal.trend ?? "";
  const rsi = Number.isFinite(signal.rsi) ? (signal.rsi as number).toFixed(1) : "";
  const score = Number.isFinite(signal.score) ? String(signal.score) : "";
  return [mapped.direction, mapped.confidence, trend, rsi, score, patterns].join("|");
}

function buildNote(signal: ExternalSignal): string {
  const lines: string[] = [];
  const summary: string[] = [];

  if (signal.trend) summary.push(`trend ${signal.trend}`);
  if (Number.isFinite(signal.rsi)) summary.push(`RSI ${(signal.rsi as number).toFixed(1)}`);
  if (Number.isFinite(signal.score)) summary.push(`score ${signal.score}`);

  if (summary.length) {
    lines.push(summary.join(" | "));
  }

  const patterns = formatPatterns(signal.patterns);
  if (patterns) {
    lines.push(`patterns: ${patterns}`);
  }

  const support = formatNumberList(signal.levels?.support);
  const resistance = formatNumberList(signal.levels?.resistance);
  if (support || resistance) {
    const parts: string[] = [];
    if (support) parts.push(`S ${support}`);
    if (resistance) parts.push(`R ${resistance}`);
    lines.push(`levels: ${parts.join(" | ")}`);
  }

  return lines.join("\n");
}

function buildRawText(signal: ExternalSignal, mapped: MappedSignal): string {
  const lines: string[] = [
    "AUTO SIGNAL",
    `Pair: ${mapped.asset}${mapped.market === "OTC" ? " OTC" : ""}`,
    `Direction: ${mapped.direction}`,
    `Timeframe: ${mapped.timeframe}${mapped.expirySeconds ? ` (${mapped.expirySeconds}s)` : ""}`,
    `Confidence: ${mapped.confidence}%`,
  ];

  if (Number.isFinite(signal.price)) {
    const formatted = formatNumber(signal.price, 5);
    if (formatted) lines.push(`Price: ${formatted}`);
  }

  if (signal.generated_at) {
    lines.push(`Generated: ${signal.generated_at}`);
  }

  if (mapped.note) {
    lines.push(mapped.note);
  }

  return lines.join("\n");
}

function mapExternalSignal(signal: ExternalSignal, options: MapOptions): { mapped?: MappedSignal; reason?: string } {
  const pair = normalizePair(signal.pair);
  if (!pair) return { reason: "pair_missing" };

  const timeframe = normalizeTimeframe(signal.timeframe);
  if (!timeframe) return { reason: "timeframe_missing" };

  const direction = String(signal.direction ?? "").toUpperCase() as ExternalSignalDirection;
  if (direction === "WAIT") return { reason: "wait" };
  if (direction !== "CALL" && direction !== "PUT") return { reason: "direction_invalid" };
  if (options.directionFilter && direction !== options.directionFilter) {
    return { reason: "direction_filtered" };
  }

  const confidenceRaw = Number(signal.confidence ?? 0);
  const confidence = Number.isFinite(confidenceRaw)
    ? Math.max(0, Math.min(100, Math.round(confidenceRaw)))
    : 0;
  if (confidence < options.minConfidence) return { reason: "low_confidence" };

  const asset = formatAsset(pair);
  const market = detectMarket(pair);
  const publishedAt = resolvePublishedAt(signal.generated_at);
  const note = buildNote(signal);

  const mapped: MappedSignal = {
    pair,
    asset,
    market,
    direction: direction as SignalDirection,
    timeframe,
    confidence,
    note,
    rawText: "",
    publishedAt,
    expirySeconds: signal.expiry_seconds,
    signature: "",
  };

  mapped.rawText = buildRawText(signal, mapped);
  mapped.signature = buildSignature(signal, mapped);

  return { mapped };
}

function isDuplicate(mapped: MappedSignal): boolean {
  const key = `${mapped.pair}|${mapped.timeframe}`;
  const last = lastSignalByKey.get(key);
  if (!last) return false;
  const dedupMs = resolveDedupMs(mapped.expirySeconds);
  return last.signature === mapped.signature && Date.now() - last.at < dedupMs;
}

function markStored(mapped: MappedSignal): void {
  const key = `${mapped.pair}|${mapped.timeframe}`;
  lastSignalByKey.set(key, { signature: mapped.signature, at: Date.now() });
}

function formatBroadcastText(signal: SignalRecord): string {
  return [
    "AUTO SIGNAL",
    `${signal.asset} ${signal.direction}`,
    `${signal.timeframe} - ${signal.confidence}%`,
    signal.note,
  ]
    .filter(Boolean)
    .join("\n");
}

async function storeMappedSignal(mapped: MappedSignal, options: StoreOptions): Promise<{ stored: SignalRecord | null; skipped?: string }> {
  if (!options.skipDedup && isDuplicate(mapped)) {
    return { stored: null, skipped: "duplicate" };
  }

  const stored = await storeAutoSignal({
    asset: mapped.asset,
    direction: mapped.direction,
    timeframe: mapped.timeframe,
    confidence: mapped.confidence,
    note: mapped.note,
    rawText: mapped.rawText,
    market: mapped.market,
    publishedAt: mapped.publishedAt,
  });

  if (!stored) {
    const now = Date.now();
    if (!lastSupplyDisabledAt || now - lastSupplyDisabledAt > SUPPLY_DISABLED_LOG_TTL_MS) {
      lastSupplyDisabledAt = now;
      log("Signal supply disabled: auto signal not stored.");
    }
    return { stored: null, skipped: "supply_disabled" };
  }

  markStored(mapped);

  if (options.onPublish) {
    await options.onPublish(stored, formatBroadcastText(stored));
  }

  log(`Published signal: ${stored.asset} ${stored.direction} ${stored.timeframe}.`);
  return { stored };
}

function getMessageText(data: WebSocket.RawData): string {
  if (typeof data === "string") return data;
  if (Buffer.isBuffer(data)) return data.toString("utf8");
  if (Array.isArray(data)) return Buffer.concat(data).toString("utf8");
  if (data instanceof ArrayBuffer) return Buffer.from(data).toString("utf8");
  return "";
}

async function handleExternalSignal(signal: ExternalSignal, options: StoreOptions): Promise<void> {
  try {
    const mapping = mapExternalSignal(signal, {
      minConfidence: options.minConfidence ?? resolveMinConfidence(),
      directionFilter: options.directionFilter ?? resolveDirectionFilter(),
    });

    if (!mapping.mapped) {
      return;
    }

    await storeMappedSignal(mapping.mapped, options);
  } catch (error) {
    log(`Signal handling failed: ${String(error)}`);
  }
}

function sendJson(payload: Record<string, unknown>): void {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  try {
    ws.send(JSON.stringify(payload));
  } catch (error) {
    log(`WebSocket send failed: ${String(error)}`);
  }
}

function subscribeAll(): void {
  for (const sub of activeSubscriptions) {
    sendJson({ action: "subscribe", pair: sub.pair, timeframe: sub.timeframe });
  }
}

function startPing(): void {
  stopPing();
  pingTimer = setInterval(() => {
    sendJson({ action: "ping" });
  }, PING_INTERVAL_MS);
}

function stopPing(): void {
  if (!pingTimer) return;
  clearInterval(pingTimer);
  pingTimer = null;
}

function stopReconnectTimer(): void {
  if (!reconnectTimer) return;
  clearTimeout(reconnectTimer);
  reconnectTimer = null;
}

function terminateSocket(): void {
  if (!ws) return;
  try {
    ws.removeAllListeners();
    ws.terminate();
  } catch {
    // ignore
  }
  ws = null;
}

function stopAutoForex(reason: string): void {
  permanentStopReason = reason;
  stopPing();
  stopReconnectTimer();
  terminateSocket();
  log(reason);
}

function scheduleReconnect(): void {
  if (reconnectTimer || !isEnabled() || permanentStopReason) return;
  const delay = Math.min(RECONNECT_BASE_MS * 2 ** reconnectAttempts, RECONNECT_MAX_MS);
  reconnectAttempts += 1;
  log(`Reconnecting WebSocket in ${Math.round(delay / 1000)}s.`);
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    connectWebSocket();
  }, delay);
}

function connectWebSocket(): void {
  if (!isEnabled() || permanentStopReason) return;

  const url = resolveWsUrl();
  if (!url) {
    stopAutoForex(`WebSocket URL is empty. ${SIGNAL_SERVICE_CONFIG_HINT}`);
    return;
  }

  terminateSocket();

  log(`Connecting WebSocket: ${url}`);
  ws = new WebSocket(url, { handshakeTimeout: REQUEST_TIMEOUT_MS });

  ws.on("open", () => {
    reconnectAttempts = 0;
    log("WebSocket connected.");
    subscribeAll();
    startPing();
  });

  ws.on("message", (data) => {
    const text = getMessageText(data);
    if (!text) return;
    let parsed: WsMessage | null = null;
    try {
      parsed = JSON.parse(text) as WsMessage;
    } catch {
      return;
    }
    if (!parsed || typeof parsed !== "object") return;

    if ((parsed as WsMessage).type === "signal") {
      void handleExternalSignal(parsed as WsMessage & ExternalSignal, {
        onPublish: activePublishHandler,
      });
      return;
    }

    if ((parsed as WsMessage).type === "error") {
      const message = (parsed as { message?: string }).message ?? "Unknown error";
      log(`Signal service error: ${message}`);
      return;
    }
  });

  ws.on("unexpected-response", (_request, response) => {
    stopPing();
    const statusCode = Number(response.statusCode ?? 0);
    if (PERMANENT_WS_HTTP_STATUSES.has(statusCode)) {
      stopAutoForex(
        `WebSocket endpoint responded with HTTP ${statusCode}. Auto forex signals paused until the signal service URL is corrected.`,
      );
      return;
    }
    log(`Unexpected WebSocket response: HTTP ${statusCode || "unknown"}.`);
  });

  ws.on("close", (code, reason) => {
    stopPing();
    const detail = reason ? ` (${reason.toString()})` : "";
    log(`WebSocket closed ${code}${detail}.`);
    scheduleReconnect();
  });

  ws.on("error", (error) => {
    log(`WebSocket error: ${String(error)}`);
  });
}

export async function fetchForexSignal(pair: string, timeframe?: string): Promise<ExternalSignal> {
  const normalizedPair = normalizePair(pair);
  if (!normalizedPair) {
    throw new Error("pair_required");
  }

  const resolvedTimeframe = normalizeTimeframe(timeframe ?? "") || resolveTimeframes()[0] || "M1";
  return requestJson<ExternalSignal>("/signal", {
    pair: normalizedPair,
    timeframe: resolvedTimeframe,
  });
}

export async function fetchForexSignalsBatch(pairs: string[], timeframe?: string): Promise<ExternalSignal[]> {
  const normalizedPairs = pairs.map(normalizePair).filter(Boolean);
  if (normalizedPairs.length === 0) {
    throw new Error("pairs_required");
  }

  const resolvedTimeframe = normalizeTimeframe(timeframe ?? "") || resolveTimeframes()[0] || "M1";
  const payload = await requestJson<{ signals?: ExternalSignal[] }>("/signal/batch", {
    pairs: normalizedPairs.join(","),
    timeframe: resolvedTimeframe,
  });
  if (!payload || !Array.isArray(payload.signals)) return [];
  return payload.signals.map((signal) => ({
    ...signal,
    timeframe: signal.timeframe ?? resolvedTimeframe,
  }));
}

export async function requestForexSignalAndStore(input: {
  pair: string;
  timeframe?: string;
  minConfidence?: number;
  directionFilter?: SignalDirection | null;
  skipDedup?: boolean;
  onPublish?: (signal: SignalRecord, text: string) => Promise<void>;
}): Promise<{ external: ExternalSignal; stored: SignalRecord | null; skipped?: string }> {
  const external = await fetchForexSignal(input.pair, input.timeframe);
  const mapping = mapExternalSignal(external, {
    minConfidence: input.minConfidence ?? resolveMinConfidence(),
    directionFilter: input.directionFilter ?? resolveDirectionFilter(),
  });

  if (!mapping.mapped) {
    return { external, stored: null, skipped: mapping.reason ?? "skipped" };
  }

  const storedResult = await storeMappedSignal(mapping.mapped, {
    minConfidence: input.minConfidence,
    directionFilter: input.directionFilter,
    skipDedup: input.skipDedup,
    onPublish: input.onPublish,
  });

  return { external, stored: storedResult.stored, skipped: storedResult.skipped };
}

export function startAutoForexSignals(onPublish?: (signal: SignalRecord, text: string) => Promise<void>): void {
  if (started) return;
  started = true;

  if (!isEnabled()) {
    log("Auto forex signals disabled (AUTO_FOREX_SIGNALS_ENABLED=false).");
    return;
  }

  activePublishHandler = onPublish;
  permanentStopReason = null;

  if (!hasSignalServiceConfig()) {
    log(`Auto forex signal service is not configured. ${SIGNAL_SERVICE_CONFIG_HINT}`);
    return;
  }

  void (async () => {
    try {
      const [pairs, timeframes] = await Promise.all([resolvePairs(), Promise.resolve(resolveTimeframes())]);
      activeSubscriptions = resolveSubscriptions(pairs, timeframes);

      if (!activeSubscriptions.length) {
        log("No subscriptions configured for auto forex signals.");
        return;
      }

      log(
        `Auto forex subscriptions: ${activeSubscriptions.length} (${pairs.length} pairs, ${timeframes.length} timeframes).`,
      );
      connectWebSocket();
    } catch (error) {
      log(`Auto forex init failed: ${String(error)}`);
    }
  })();
}
