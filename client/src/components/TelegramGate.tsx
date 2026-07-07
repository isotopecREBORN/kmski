import type { ReactNode } from "react";

/**
 * Returns true only when the app is running inside a real Telegram WebApp context.
 * window.Telegram.WebApp is injected by Telegram — it is absent in regular browsers.
 */
function isInsideTelegramWebApp(): boolean {
  try {
    const initData = window?.Telegram?.WebApp?.initData;
    return typeof initData === "string" && initData.trim().length > 0;
  } catch {
    return false;
  }
}

/**
 * Blocks the entire app unless it is opened inside Telegram.
 * Renders a full-screen lock page for any other context (regular browser, curl, etc.).
 */
export function TelegramGate({ children }: { children: ReactNode }) {
  if (!isInsideTelegramWebApp()) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-background px-6 text-center">
        <div className="flex flex-col items-center gap-6 max-w-[280px]">
          {/* Telegram logo */}
          <div className="flex h-24 w-24 items-center justify-center rounded-[2rem] border border-primary/30 bg-primary/10 text-primary">
            <svg viewBox="0 0 240 240" className="h-12 w-12" fill="currentColor">
              <path d="M120 0C53.73 0 0 53.73 0 120s53.73 120 120 120 120-53.73 120-120S186.27 0 120 0zm58.86 81.87-19.9 93.77c-1.5 6.6-5.4 8.22-10.93 5.12l-30.15-22.21-14.56 14.02c-1.6 1.6-2.96 2.95-6.07 2.95l2.16-30.8 56.11-50.67c2.44-2.16-.53-3.37-3.78-1.21L77.5 139.4l-29.64-9.27c-6.44-2.01-6.57-6.44 1.34-9.54l115.5-44.54c5.37-1.95 10.07 1.31 8.16 5.82z" />
            </svg>
          </div>

          <div className="space-y-2">
            <h1 className="font-display text-2xl font-black uppercase tracking-[0.08em] text-white">
              Telegram Only
            </h1>
            <p className="text-sm leading-6 text-muted-foreground">
              This service is only available inside the Telegram app.
            </p>
            <p className="text-xs text-muted-foreground/50">
              Этот сервис доступен только через Telegram Mini App.
            </p>
          </div>

          <div className="rounded-2xl border border-white/10 bg-card/60 px-4 py-3 text-left w-full">
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
              How to open
            </p>
            <p className="mt-1 text-sm text-white">
              Find the bot in Telegram and open the app through the bot menu.
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground/60">
              Найдите бота в Telegram и откройте приложение через меню бота.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
