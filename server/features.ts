function parseBoolean(value: string | undefined, fallback: boolean): boolean {
  if (!value) return fallback;
  const normalized = value.trim().toLowerCase();
  if (["1", "true", "yes", "on"].includes(normalized)) return true;
  if (["0", "false", "no", "off"].includes(normalized)) return false;
  return fallback;
}

export function areSignalsEnabled(): boolean {
  return parseBoolean(process.env.SIGNALS_ENABLED, true);
}

/** В development по умолчанию false — без MTProto и без обрывов соединения при вёрстке. */
export function shouldStartTelegramSignalIngest(): boolean {
  if (!areSignalsEnabled()) return false;
  if (process.env.NODE_ENV === "production") return true;
  return parseBoolean(process.env.ENABLE_TELEGRAM_SIGNAL_INGEST, false);
}
