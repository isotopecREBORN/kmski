import { useLocation } from "wouter";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  BarChart3,
  ClipboardCheck,
  House,
  Pickaxe,
  Pin,
  RefreshCcw,
  Shield,
  UserRound,
} from "lucide-react";
import type { ComponentType } from "react";

import { Layout } from "@/components/Layout";
import { useAdminStatus } from "@/hooks/use-admin-status";
import { useSignalsFeed, type SignalRecord } from "@/hooks/use-signals-feed";
import { getAdminHeaders } from "@/lib/admin";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { api } from "@shared/routes";

type CompactSignalRow = {
  time: string;
  asset: string;
  direction: "CALL" | "PUT";
  timeframe: string;
};

function formatFeedTime(iso: string, locale: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString(locale, {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatShortTime(iso: string, locale: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleTimeString(locale, {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatResultLabel(signal: SignalRecord, t: (key: string) => string): string {
  if (signal.userFixStatus === "open") return t("signals.pinned");
  if (signal.resultStatus === "win") return t("signals.win");
  if (signal.resultStatus === "loss") return t("signals.loss");
  return t("signals.open");
}

function getResultTone(signal: SignalRecord): string {
  if (signal.userFixStatus === "open") return "border-sky-400/20 bg-sky-500/10 text-sky-100";
  if (signal.resultStatus === "win") return "border-emerald-400/20 bg-emerald-500/10 text-emerald-100";
  if (signal.resultStatus === "loss") return "border-rose-400/20 bg-rose-500/10 text-rose-100";
  return "border-amber-300/20 bg-amber-400/10 text-amber-50";
}

function getDirectionTone(direction: CompactSignalRow["direction"]): string {
  return direction === "PUT"
    ? "border-rose-400/20 bg-rose-500/10 text-rose-100"
    : "border-emerald-400/20 bg-emerald-500/10 text-emerald-100";
}

function normalizeTimeframe(value: string): string {
  const normalized = value.trim().toUpperCase();
  if (!normalized) return "M1";
  if (/^\d+$/.test(normalized)) return `M${normalized}`;
  if (/^M\d+$/.test(normalized)) return normalized;
  return normalized;
}

function normalizeAsset(value: string): string {
  const normalized = value.trim().toUpperCase();
  if (/^[A-Z]{6}$/.test(normalized)) {
    return `${normalized.slice(0, 3)}/${normalized.slice(3)}`;
  }
  return normalized;
}

function parseDirection(value: string): "CALL" | "PUT" | null {
  const normalized = value.trim().toUpperCase();
  if (["CALL", "UP", "BUY", "LONG", "ВВЕРХ"].includes(normalized)) return "CALL";
  if (["PUT", "DOWN", "SELL", "SHORT", "ВНИЗ"].includes(normalized)) return "PUT";
  return null;
}

function parseCompactRows(signal: SignalRecord, locale: string): CompactSignalRow[] {
  const sourceText = `${signal.note ?? ""}\n${signal.rawText ?? ""}`.trim();
  const rows = sourceText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const parts = line.split(";").map((part) => part.trim());
      if (parts.length < 4) return null;
      const direction = parseDirection(parts[2]);
      if (!direction) return null;

      return {
        time: parts[0],
        asset: normalizeAsset(parts[1]),
        direction,
        timeframe: normalizeTimeframe(parts[3]),
      } satisfies CompactSignalRow;
    })
    .filter((row): row is CompactSignalRow => Boolean(row));

  if (rows.length > 0) return rows;

  return [
    {
      time: formatShortTime(signal.publishedAt, locale),
      asset: normalizeAsset(signal.asset),
      direction: signal.direction,
      timeframe: normalizeTimeframe(signal.timeframe),
    },
  ];
}

function getSourceLabel(signal: SignalRecord, t: (key: string) => string): string {
  const label = signal.sourceLabel?.trim();
  if (label) return label;
  if (signal.source === "auto") return t("signals.sourceAuto");
  if (signal.source === "relay" || signal.source === "admin") return t("signals.sourceStream");
  return signal.source;
}

export default function Signals() {
  const [, setLocation] = useLocation();
  const { isAdmin } = useAdminStatus();
  const queryClient = useQueryClient();
  const feed = useSignalsFeed();
  const { t, locale } = useI18n();

  const fixMutation = useMutation({
    mutationFn: async (signalId: string) => {
      const path = api.signals.fix.path.replace(":id", signalId);
      const res = await fetch(path, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAdminHeaders() },
        body: "{}",
      });
      const data = (await res.json().catch(() => ({}))) as { message?: string };
      if (!res.ok) {
        throw new Error(data.message || "Ошибка");
      }
      return data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: [api.signals.list.path] });
    },
  });

  const items = feed.data?.items ?? [];
  const totalRows = items.reduce((sum, item) => sum + parseCompactRows(item).length, 0);
  const openSignals = items.filter((item) => item.resultStatus === "pending").length;

  return (
    <Layout>
      <div className="page-fade-in relative flex min-h-screen flex-col overflow-y-auto custom-scrollbar px-4 pb-[calc(84px+env(safe-area-inset-bottom))] pt-6 sm:px-5 sm:pt-7">
        <header className="mx-auto w-full max-w-md text-left">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-primary sm:text-[11px]">
                {t("signals.kicker")}
              </p>
              <h1 className="mt-2 font-display text-[clamp(1.1rem,4.8vw,1.55rem)] font-black leading-[1.05] tracking-[0.03em] text-white">
                {t("signals.title")}
              </h1>
              <p className="mt-2 max-w-[22rem] text-[13px] leading-6 text-muted-foreground sm:max-w-[28rem] sm:text-sm">
                {t("signals.description")}
              </p>
            </div>

            <button
              type="button"
              onClick={() => void feed.refetch()}
              disabled={feed.isFetching}
              className="inline-flex h-10 shrink-0 items-center gap-2 rounded-2xl border border-white/10 bg-card/70 px-3 text-[10px] font-bold uppercase tracking-[0.08em] text-muted-foreground transition-colors hover:border-primary/30 hover:text-white disabled:opacity-60 sm:text-[11px] sm:tracking-[0.12em]"
            >
              <RefreshCcw className={`h-3.5 w-3.5 ${feed.isFetching ? "animate-spin" : ""}`} />
              {t("common.refresh")}
            </button>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3">
            <HeaderMetric label={t("signals.blocks")} value={String(items.length)} />
            <HeaderMetric label={t("signals.rows")} value={String(totalRows)} />
          </div>
        </header>

        <div className="mx-auto mt-5 w-full max-w-md">
          {feed.isLoading ? (
            <div className="flex flex-col gap-3">
              {Array.from({ length: 3 }).map((_, index) => (
                <div key={index} className="glass-panel rounded-[1.5rem] border border-white/10 p-4">
                  <div className="h-4 w-24 rounded-full bg-white/8" />
                  <div className="mt-4 h-16 rounded-[1rem] bg-white/6" />
                  <div className="mt-2 h-16 rounded-[1rem] bg-white/6" />
                </div>
              ))}
            </div>
          ) : feed.isError ? (
            <div className="glass-panel rounded-[1.5rem] border border-rose-400/25 bg-rose-500/10 p-4 text-center">
              <p className="text-sm font-semibold text-rose-100">{(feed.error as Error).message}</p>
            </div>
          ) : items.length === 0 ? (
            <div className="glass-panel rounded-[1.5rem] border border-white/10 px-4 py-10 text-center">
              <p className="text-base font-bold text-white">{t("signals.emptyTitle")}</p>
              <p className="mt-2 text-sm text-muted-foreground">
                {t("signals.emptyDescription")}
              </p>
            </div>
          ) : (
            <ul className="flex flex-col gap-3">
              {items.map((signal) => (
                <SignalListCard
                  key={signal.id}
                  signal={signal}
                  locale={locale}
                  t={t}
                  onFix={() => fixMutation.mutate(signal.id)}
                  fixing={fixMutation.isPending && fixMutation.variables === signal.id}
                />
              ))}
            </ul>
          )}
        </div>

        <div className="mx-auto mt-4 w-full max-w-md">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-card/70 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground sm:text-[11px]">
            {t("signals.openSignals")}: {openSignals}
          </div>
        </div>
      </div>

      <nav className="app-nav">
        <NavItem icon={House} label={t("nav.home")} onClick={() => setLocation("/dashboard")} />
        <NavItem icon={BarChart3} label={t("nav.signals")} active onClick={() => setLocation("/signals")} />
        <NavItem icon={Pickaxe} label={t("nav.hermes")} onClick={() => setLocation("/mine")} />
        <NavItem icon={ClipboardCheck} label={t("nav.copytrading")} onClick={() => setLocation("/copytrading")} />
        {isAdmin && <NavItem icon={Shield} label={t("nav.admin")} onClick={() => setLocation("/admin")} />}
        <NavItem icon={UserRound} label={t("nav.profile")} onClick={() => setLocation("/profile")} />
      </nav>
    </Layout>
  );
}

function HeaderMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-card/60 p-3">
      <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground">{label}</p>
      <p className="mt-2 text-[1rem] font-black leading-tight text-white sm:text-lg">{value}</p>
    </div>
  );
}

function SignalListCard({
  signal,
  locale,
  t,
  onFix,
  fixing,
}: {
  signal: SignalRecord;
  locale: string;
  t: (key: string) => string;
  onFix: () => void;
  fixing: boolean;
}) {
  const rows = parseCompactRows(signal, locale);
  const canFix = signal.resultStatus === "pending" && signal.userFixStatus !== "open";

  return (
    <li className="glass-panel rounded-[1.5rem] border border-white/10 p-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="border-white/10 bg-card/70 text-muted-foreground">{getSourceLabel(signal, t)}</Badge>
            <Badge tone={getResultTone(signal)}>{formatResultLabel(signal, t)}</Badge>
          </div>
          <p className="mt-2 text-[11px] text-muted-foreground">{formatFeedTime(signal.publishedAt, locale)}</p>
        </div>

        {signal.resultStatus === "pending" ? (
          <button
            type="button"
            disabled={!canFix || fixing}
            onClick={onFix}
            className={cn(
              "inline-flex min-h-9 shrink-0 items-center gap-2 rounded-2xl border px-3 py-2 text-[10px] font-bold uppercase tracking-[0.08em] transition-colors sm:text-[11px] sm:tracking-[0.12em]",
              canFix
                ? "border-primary/30 bg-primary/12 text-white hover:border-primary/50 hover:bg-primary/18"
                : "cursor-not-allowed border-white/10 bg-card/55 text-muted-foreground opacity-60",
            )}
          >
            <Pin className="h-3.5 w-3.5" />
            {signal.userFixStatus === "open" ? t("signals.pinned") : fixing ? t("signals.save") : t("signals.pin")}
          </button>
        ) : null}
      </div>

      <div className="mt-3 overflow-hidden rounded-[1.2rem] border border-white/10 bg-card/45">
        {rows.map((row, index) => (
          <div
            key={`${signal.id}-${index}-${row.time}-${row.asset}`}
            className={cn("flex items-center gap-2 px-3 py-3", index > 0 && "border-t border-white/8")}
          >
            <div className="w-12 shrink-0 text-[12px] font-semibold tabular-nums text-primary">{row.time}</div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[14px] font-black text-white">{row.asset}</p>
            </div>
            <Badge tone={getDirectionTone(row.direction)}>{row.direction}</Badge>
            <Badge tone="border-white/10 bg-card/70 text-muted-foreground">{row.timeframe}</Badge>
          </div>
        ))}
      </div>
    </li>
  );
}

function Badge({ children, tone }: { children: string; tone: string }) {
  return (
    <span className={cn("rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.08em]", tone)}>
      {children}
    </span>
  );
}

function NavItem({
  icon: Icon,
  label,
  active,
  onClick,
}: {
  icon: ComponentType<{ className?: string }>;
  label: string;
  active?: boolean;
  onClick?: () => void;
}) {
  return (
    <button type="button" onClick={onClick} className="app-nav-item">
      <div className={`app-nav-icon ${active ? "app-nav-icon-active" : ""}`}>
        <Icon className="h-4 w-4" />
      </div>
      <span className={`app-nav-label ${active ? "app-nav-label-active" : ""}`}>{label}</span>
    </button>
  );
}
