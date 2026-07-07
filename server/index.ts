import "./env";
import express, { type Request, Response, NextFunction } from "express";
import { registerRoutes } from "./routes";
import { serveStatic } from "./static";
import { createServer } from "http";
import { startLeaderboardScheduler } from "./leaderboard";
import { startBalanceAuditScheduler } from "./balance-audit";
import { startRegistrationBot } from "./registration-bot";
import { startGatewayBot, broadcastSignalToSubscribers } from "./bot";
import { startMineSignalRelay, startSignalRelay } from "./telegram";
import { storeRelaySignal } from "./signals-feed";
import { startAutoForexSignals } from "./auto-forex-signals";
import { decodeMojibakeDeep } from "./text-utils";
import { areSignalsEnabled, shouldStartTelegramSignalIngest } from "./features";

const app = express();
const httpServer = createServer(app);

let devTunnelClose: (() => void) | null = null;

app.set("trust proxy", true);

declare module "http" {
  interface IncomingMessage {
    rawBody: unknown;
  }
}

app.use(
  express.json({
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  }),
);

app.use(express.urlencoded({ extended: false }));

// ── Telegram-only API guard ────────────────────────────────────────────────
// All /api/* requests must carry a valid Telegram identity.
// SSE stream endpoints are exempt because EventSource cannot send custom headers;
// they rely on the TelegramGate client-side block instead.
// Note: middleware is mounted on app (not "/api") so req.path == req.originalUrl
// and the full path is always available for comparison.
const SSE_STREAM_PATHS = new Set(["/api/signals/stream", "/api/mine-signals/stream"]);

app.use((req: Request, res: Response, next: NextFunction) => {
  if (!req.path.startsWith("/api/")) return next();
  if (SSE_STREAM_PATHS.has(req.path)) return next();

  const { getRequesterId } = require("./admin-auth") as typeof import("./admin-auth");
  const requesterId = getRequesterId(req);
  if (!requesterId) {
    return res.status(401).json({ message: "Доступ только через Telegram." });
  }
  return next();
});

export function log(message: string, source = "express") {
  const formattedTime = new Date().toLocaleTimeString("ru-RU", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });

  const label = source.toUpperCase();
  console.log(`${formattedTime} [${label}] ${message}`);
}

function normalizeBaseUrl(raw: string): string {
  const value = raw.trim().replace(/\/+$/, "");
  if (!value) return "";
  if (/^https?:\/\//i.test(value)) return value;
  return `https://${value}`;
}

function resolvePort(): number {
  const parsed = Number.parseInt(String(process.env.PORT ?? "").trim(), 10);
  if (Number.isInteger(parsed) && parsed > 0 && parsed <= 65535) {
    return parsed;
  }
  // Nginx проксирует на 5000 — не слушать 80 напрямую (нужны root-права и конфликт с nginx).
  return 5000;
}

app.use((req, res, next) => {
  const start = Date.now();
  const path = req.path;
  let capturedJsonResponse: unknown = undefined;

  const originalResJson = res.json;
  res.json = function (bodyJson, ...args) {
    const sanitizedBody = decodeMojibakeDeep(bodyJson);
    capturedJsonResponse = sanitizedBody;
    return originalResJson.apply(res, [sanitizedBody, ...args]);
  };

  res.on("finish", () => {
    const duration = Date.now() - start;
    if (path.startsWith("/api")) {
      let logLine = `${req.method} ${path} ${res.statusCode} in ${duration}ms`;
      if (capturedJsonResponse) {
        logLine += ` :: ${JSON.stringify(capturedJsonResponse)}`;
      }

      log(logLine);
    }
  });

  next();
});

(async () => {
  await registerRoutes(httpServer, app);
  startLeaderboardScheduler();
  startBalanceAuditScheduler();
  try {
    await startRegistrationBot();
    await startGatewayBot();
    if (!areSignalsEnabled()) {
      log("Сигналы отключены (SIGNALS_ENABLED=false).", "startup");
    } else if (!shouldStartTelegramSignalIngest()) {
      log(
        "Режим вёрстки: живой поток сигналов из Telegram не запускается. API и UI работают. Включить: ENABLE_TELEGRAM_SIGNAL_INGEST=1",
        "startup",
      );
    } else {
      await startMineSignalRelay();
      await startSignalRelay(async (signalText, meta) => {
        const stored = await storeRelaySignal(signalText, meta);
        if (stored) {
          await broadcastSignalToSubscribers(signalText);
        }
      });
      startAutoForexSignals(async (_signal, formattedText) => {
        await broadcastSignalToSubscribers(formattedText);
      });
    }
  } catch (err) {
    log(`Ошибка запуска сигналов: ${String(err)}`, "startup");
  }

  app.use((err: any, _req: Request, res: Response, next: NextFunction) => {
    const status = err.status || err.statusCode || 500;
    const message = err.message || "Internal Server Error";

    console.error("Internal Server Error:", err);

    if (res.headersSent) {
      return next(err);
    }

    return res.status(status).json({ message });
  });

  // importantly only setup vite in development and after
  // setting up all the other routes so the catch-all route
  // doesn't interfere with the other routes
  if (process.env.NODE_ENV === "production") {
    serveStatic(app);
  } else {
    const { setupVite } = await import("./vite");
    await setupVite(httpServer, app);
  }

  const port = resolvePort();
  httpServer.on("error", (err: NodeJS.ErrnoException) => {
    if (err.code === "EADDRINUSE") {
      log(
        `Порт ${port} уже занят. В .env поставь PORT=5000 для разработки (80 на Windows часто занят IIS, Skype или другим процессом).`,
        "startup",
      );
      log(`Кто слушает порт: netstat -ano | findstr :${port}`, "startup");
      process.exit(1);
    }
    log(`Ошибка HTTP-сервера: ${err.message}`, "startup");
    process.exit(1);
  });

  httpServer.listen(
    {
      port,
      host: "0.0.0.0",
    },
    () => {
      void announceListenUrls(port);
    },
  );
})();

async function announceListenUrls(port: number) {
  log(`Сервер запущен на порту ${port}`);
  const publicBaseUrl = normalizeBaseUrl(process.env.PUBLIC_BASE_URL ?? "");
  const localBaseUrl = `http://localhost:${port}`;
  const webAppUrl = publicBaseUrl || localBaseUrl;

  log(`Локальный адрес: ${localBaseUrl}`, "startup");
  log(`PUBLIC_BASE_URL (если задан): ${webAppUrl}`, "startup");

  if (process.env.NODE_ENV !== "production") {
    const { isDevHttpsTunnelEnabled, startLocalHttpsTunnel } = await import("./dev-tunnel");
    if (isDevHttpsTunnelEnabled()) {
      try {
        const tunnel = await startLocalHttpsTunnel(port);
        devTunnelClose = tunnel.close;
        const line = "=".repeat(62);
        console.log(`\n${line}`);
        log("Ссылка для Telegram Mini App (HTTPS) — вставь в @BotFather:", "startup");
        log("  Menu Button / Web App URL; при необходимости задай домен через /setdomain", "startup");
        log(`  ${tunnel.url}`, "startup");
        log(
          "  Если в Telegram пустой экран: один раз открой эту ссылку в браузере и подтверди запрос туннеля (loca.lt).",
          "startup",
        );
        if (publicBaseUrl) {
          log(
            `  В .env указан PUBLIC_BASE_URL=${publicBaseUrl} — для теста из Telegram используй URL выше.`,
            "startup",
          );
        }
        console.log(`${line}\n`);
      } catch (err) {
        log(
          `HTTPS-туннель не поднялся (${String(err)}). Поставь DEV_HTTPS_TUNNEL=0 и прокинь ngrok/cloudflared вручную.`,
          "startup",
        );
      }
    } else {
      log(
        "DEV_HTTPS_TUNNEL выключен: Telegram Mini App принимает только HTTPS — включи DEV_HTTPS_TUNNEL=1 или ngrok.",
        "startup",
      );
    }

    const onShutdown = () => {
      try {
        devTunnelClose?.();
      } finally {
        process.exit(0);
      }
    };
    process.once("SIGINT", onShutdown);
    process.once("SIGTERM", onShutdown);
  }
}
