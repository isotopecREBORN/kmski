import iconv from "iconv-lite";

const MOJIBAKE_PATTERN = /[РС][Ѐ-ӿ]/;
const MOJIBAKE_PATTERN_GLOBAL = /[РС][Ѐ-ӿ]/g;

export function decodeMojibakeRu(value: string): string {
  const input = String(value ?? "");
  if (!input) return "";
  const hasSuspiciousPattern = MOJIBAKE_PATTERN.test(input);
  if (!hasSuspiciousPattern) return input;

  try {
    const decoded = iconv.decode(iconv.encode(input, "win1251"), "utf8");
    if (!decoded || decoded.includes("�")) return input;
    const before = (input.match(MOJIBAKE_PATTERN_GLOBAL) ?? []).length;
    const after = (decoded.match(MOJIBAKE_PATTERN_GLOBAL) ?? []).length;
    return after < before ? decoded : input;
  } catch {
    return input;
  }
}

export function normalizeDisplayName(value: unknown, fallback: string): string {
  const raw = typeof value === "string" ? value.trim() : "";
  if (!raw) return fallback;
  return decodeMojibakeRu(raw);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== "object") return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function decodeDeep(value: unknown, seen: WeakMap<object, unknown>): unknown {
  if (typeof value === "string") return decodeMojibakeRu(value);
  if (!value || typeof value !== "object") return value;

  if (value instanceof Date) return value;
  if (typeof Buffer !== "undefined" && value instanceof Buffer) return value;
  if (value instanceof ArrayBuffer) return value;
  if (value instanceof Uint8Array) return value;

  if (seen.has(value)) return seen.get(value);

  if (Array.isArray(value)) {
    const next: unknown[] = [];
    seen.set(value, next);
    for (const item of value) {
      next.push(decodeDeep(item, seen));
    }
    return next;
  }

  if (isPlainObject(value)) {
    const next: Record<string, unknown> = {};
    seen.set(value, next);
    for (const [key, item] of Object.entries(value)) {
      next[key] = decodeDeep(item, seen);
    }
    return next;
  }

  return value;
}

export function decodeMojibakeDeep<T>(value: T): T {
  return decodeDeep(value, new WeakMap()) as T;
}
