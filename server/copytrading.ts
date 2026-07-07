import fs from "node:fs";
import path from "node:path";

export type CopyTradingConfig = {
  id: string;
  startBalanceUsd: number;
  riskMode: string;
  baseTradeUsd: number;
  multiplier: number;
  currency: string;
  windowStart: string;
  windowEnd: string;
  timezone: string;
  status: "connected" | "paused" | "offline";
  statsUrl?: string;
};

const CONFIG_FILE = ".local/copytrading.json";
const CONFIG_PATH = path.resolve(process.cwd(), CONFIG_FILE);

const DEFAULT_CONFIG: CopyTradingConfig = {
  id: "120867787",
  startBalanceUsd: 1000,
  riskMode: "Осторожный",
  baseTradeUsd: 8,
  multiplier: 2.2,
  currency: "USD",
  windowStart: "13:00",
  windowEnd: "21:00",
  timezone: "МСК",
  status: "connected",
  statsUrl:
    "https://docs.google.com/spreadsheets/d/16QuzDDKaJbHT87UJXM2t_Tixs3g1rvlaZBNExhyUvWw/edit?usp=drivesdk",
};

function asNumber(value: unknown, fallback: number): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function asString(value: unknown, fallback: string): string {
  if (typeof value === "string" && value.trim()) return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return fallback;
}

function ensureConfigFile() {
  fs.mkdirSync(path.dirname(CONFIG_PATH), { recursive: true });
  if (!fs.existsSync(CONFIG_PATH)) {
    fs.writeFileSync(CONFIG_PATH, JSON.stringify(DEFAULT_CONFIG, null, 2), "utf8");
  }
}

function readConfigFromDisk(): Partial<CopyTradingConfig> {
  ensureConfigFile();
  try {
    const raw = fs.readFileSync(CONFIG_PATH, "utf8").trim();
    if (!raw) return {};
    return JSON.parse(raw) as Partial<CopyTradingConfig>;
  } catch {
    return {};
  }
}

function normalizeConfig(input: Partial<CopyTradingConfig>): CopyTradingConfig {
  const statusRaw = asString(input.status, DEFAULT_CONFIG.status);
  const status: CopyTradingConfig["status"] =
    statusRaw === "paused" || statusRaw === "offline" ? statusRaw : "connected";

  return {
    id: asString(input.id, DEFAULT_CONFIG.id),
    startBalanceUsd: Math.max(0, asNumber(input.startBalanceUsd, DEFAULT_CONFIG.startBalanceUsd)),
    riskMode: asString(input.riskMode, DEFAULT_CONFIG.riskMode),
    baseTradeUsd: Math.max(0, asNumber(input.baseTradeUsd, DEFAULT_CONFIG.baseTradeUsd)),
    multiplier: Math.max(0, asNumber(input.multiplier, DEFAULT_CONFIG.multiplier)),
    currency: asString(input.currency, DEFAULT_CONFIG.currency),
    windowStart: asString(input.windowStart, DEFAULT_CONFIG.windowStart),
    windowEnd: asString(input.windowEnd, DEFAULT_CONFIG.windowEnd),
    timezone: asString(input.timezone, DEFAULT_CONFIG.timezone),
    status,
    statsUrl: input.statsUrl ? asString(input.statsUrl, DEFAULT_CONFIG.statsUrl ?? "") : DEFAULT_CONFIG.statsUrl,
  };
}

function readConfigFromEnv(): Partial<CopyTradingConfig> {
  const env = process.env;
  return {
    id: env.COPYTRADING_ID,
    startBalanceUsd: env.COPYTRADING_START_BALANCE_USD ? Number(env.COPYTRADING_START_BALANCE_USD) : undefined,
    riskMode: env.COPYTRADING_RISK_MODE,
    baseTradeUsd: env.COPYTRADING_BASE_TRADE_USD ? Number(env.COPYTRADING_BASE_TRADE_USD) : undefined,
    multiplier: env.COPYTRADING_MULTIPLIER ? Number(env.COPYTRADING_MULTIPLIER) : undefined,
    currency: env.COPYTRADING_CURRENCY,
    windowStart: env.COPYTRADING_WINDOW_START,
    windowEnd: env.COPYTRADING_WINDOW_END,
    timezone: env.COPYTRADING_TIMEZONE,
    status: env.COPYTRADING_STATUS as CopyTradingConfig["status"] | undefined,
    statsUrl: env.COPYTRADING_STATS_URL,
  };
}

export function getCopyTradingConfig(): CopyTradingConfig {
  const disk = readConfigFromDisk();
  const env = readConfigFromEnv();
  return normalizeConfig({ ...DEFAULT_CONFIG, ...disk, ...env });
}
