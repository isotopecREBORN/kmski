import { existsSync, readFileSync } from "fs";
import path from "path";

/** Linux/mac: `npm run dev` без `NODE_ENV=...` в shell. Windows: то же. Production-сборка подставляет NODE_ENV при билде. */
if (String(process.env.NODE_ENV ?? "").trim() === "") {
  process.env.NODE_ENV = "development";
}

const loadEnvFile = (process as NodeJS.Process & { loadEnvFile?: (file?: string) => void }).loadEnvFile;
const envPath = path.resolve(process.cwd(), ".env");

function applyEnvFallback(filePath: string): void {
  const raw = readFileSync(filePath, "utf8");
  const lines = raw.split(/\r?\n/);

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;

    const match = /^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(trimmed);
    if (!match) continue;

    const key = match[1];
    let value = match[2] ?? "";
    const hasQuotes =
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"));
    if (hasQuotes && value.length >= 2) {
      value = value.slice(1, -1);
    }

    value = value
      .replace(/\\n/g, "\n")
      .replace(/\\r/g, "\r")
      .replace(/\\t/g, "\t");

    if (typeof process.env[key] === "undefined") {
      process.env[key] = value;
    }
  }
}

if (existsSync(envPath)) {
  if (typeof loadEnvFile === "function") {
    loadEnvFile(envPath);
  } else {
    applyEnvFallback(envPath);
  }
}
