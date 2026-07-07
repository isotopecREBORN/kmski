import { useState } from "react";
import { useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  BarChart3,
  Check,
  ClipboardCheck,
  Clock3,
  Copy,
  DollarSign,
  House,
  Link2,
  Pickaxe,
  Shield,
  Sparkles,
  UserRound,
} from "lucide-react";
import type { ComponentType } from "react";

import { Layout } from "@/components/Layout";
import { useAdminStatus } from "@/hooks/use-admin-status";
import { useI18n } from "@/lib/i18n";
import { api } from "@shared/routes";

type CopyTradingInfo = {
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

const fallbackInfo: CopyTradingInfo = {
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

const appear = {
  hidden: { opacity: 0, y: 16 },
  show: { opacity: 1, y: 0 },
};

async function fetchCopyTrading(): Promise<CopyTradingInfo> {
  const res = await fetch(api.copytrading.info.path);
  if (!res.ok) {
    throw new Error("Failed to load copytrading settings");
  }
  return res.json();
}

function formatUsd(value: number): string {
  return `$${value.toLocaleString("en-US", {
    minimumFractionDigits: value % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

function statusLabel(status: CopyTradingInfo["status"], t: (key: string) => string): string {
  if (status === "paused") return t("copytrading.paused");
  if (status === "offline") return t("copytrading.offline");
  return t("copytrading.connected");
}

export default function CopyTrading() {
  const [, setLocation] = useLocation();
  const { isAdmin } = useAdminStatus();
  const { t } = useI18n();
  const [isCopied, setIsCopied] = useState(false);
  const { data, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: [api.copytrading.info.path],
    queryFn: fetchCopyTrading,
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
  });

  const info = data ?? fallbackInfo;
  const copyTradingId = info.id;

  async function copyId() {
    if (!copyTradingId) return;
    try {
      await navigator.clipboard.writeText(copyTradingId);
      setIsCopied(true);
      window.setTimeout(() => setIsCopied(false), 1800);
    } catch {
      setIsCopied(false);
    }
  }

  return (
    <Layout>
      <div className="page-fade-in relative flex min-h-screen flex-col overflow-x-hidden overflow-y-auto custom-scrollbar px-4 pb-[calc(84px+env(safe-area-inset-bottom))] pt-6 sm:px-6 sm:pt-7">
        <motion.header
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex items-start gap-2 text-left sm:gap-3"
        >
          <button
            onClick={() => setLocation("/dashboard")}
            className="mt-1 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-white/10 bg-card/70 text-primary transition-colors hover:border-primary/30 sm:h-11 sm:w-11"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>

          <div className="min-w-0 flex-1 pr-1">
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-primary sm:text-[11px]">
              {t("copytrading.kicker")}
            </p>
            <h1 className="mt-2 font-display text-[clamp(1.05rem,5.4vw,1.65rem)] font-black leading-[1.05] tracking-[0.02em] text-white [overflow-wrap:normal] break-normal sm:tracking-[0.04em]">
              {t("copytrading.title")}
            </h1>
          </div>
        </motion.header>

        {isError && (
          <motion.div
            variants={appear}
            initial="hidden"
            animate="show"
            className="glass-panel mt-4 rounded-[1.6rem] border border-rose-400/25 bg-rose-500/10 p-4 text-left"
          >
            <p className="text-sm font-semibold text-rose-100">
              {t("copytrading.loadErrorTitle")}
            </p>
            <p className="mt-1 text-sm text-rose-200/80">
              {t("copytrading.loadErrorDescription")}
            </p>
            <button
              onClick={() => refetch()}
              disabled={isFetching}
              className="mt-3 inline-flex h-9 items-center gap-2 rounded-2xl border border-primary/30 bg-primary/10 px-3 text-xs font-bold uppercase tracking-[0.12em] text-primary disabled:opacity-60"
            >
              {t("common.refresh")}
            </button>
          </motion.div>
        )}

        <motion.section
          variants={appear}
          initial="hidden"
          animate="show"
          transition={{ duration: 0.35 }}
          className="glass-panel relative mt-6 overflow-hidden rounded-[1.8rem] border border-primary/20 px-4 py-4 text-left sm:px-5 sm:py-5"
        >
          <div className="pointer-events-none absolute -right-10 -top-4 h-28 w-28 rounded-full bg-primary/16 blur-3xl" />
          <div className="relative z-10">
            <div className="inline-flex items-center gap-2 rounded-full border border-primary/35 bg-primary/12 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-primary sm:text-[11px]">
              <Link2 className="h-3.5 w-3.5" />
              {statusLabel(info.status, t)}
            </div>
            <h2 className="mt-4 text-base font-black leading-tight text-white sm:text-xl">
              {t("copytrading.heroTitle")}
            </h2>
            <p className="mt-2 max-w-[28rem] text-[13px] leading-6 text-muted-foreground sm:text-sm">
              {t("copytrading.heroDescription")}
            </p>

            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <MetricCard icon={DollarSign} label={t("copytrading.start")} value={formatUsd(info.startBalanceUsd)} />
              <MetricCard icon={Sparkles} label={t("copytrading.mode")} value={info.riskMode === "Осторожный" ? t("copytrading.cautious") : info.riskMode} />
            </div>
          </div>
        </motion.section>

        <motion.section
          variants={appear}
          initial="hidden"
          animate="show"
          transition={{ delay: 0.06, duration: 0.32 }}
          className="glass-panel mt-4 rounded-[1.8rem] border border-white/10 p-4 text-left"
        >
          <div className="flex flex-col items-start justify-between gap-3 sm:flex-row">
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground sm:text-[11px]">
                {t("copytrading.connectionParams")}
              </p>
              <h3 className="mt-2 text-[15px] font-black text-white sm:text-lg">{t("copytrading.keyValues")}</h3>
            </div>
            <button
              onClick={copyId}
              disabled={!copyTradingId}
              className="inline-flex min-h-10 w-full shrink-0 items-center justify-center gap-2 rounded-2xl border border-primary/30 bg-primary/10 px-3 text-center text-[10px] font-bold uppercase tracking-[0.06em] text-primary disabled:opacity-60 sm:h-10 sm:w-auto sm:text-xs sm:tracking-[0.12em]"
            >
              {isCopied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {isCopied ? t("copytrading.copied") : t("copytrading.copyIdAction")}
            </button>
          </div>

          <div className="mt-4 space-y-3">
            {isLoading ? (
              <div className="rounded-2xl border border-white/8 bg-card/45 px-3 py-3 text-sm text-muted-foreground">
                {t("copytrading.loading")}
              </div>
            ) : (
              <>
                <Row
                  label={t("copytrading.tradeAmount")}
                  value={formatUsd(info.baseTradeUsd)}
                  icon={DollarSign}
                />
                <Row
                  label={t("copytrading.multiplier")}
                  value={String(info.multiplier)}
                  icon={Sparkles}
                />
                <Row label={t("copytrading.currency")} value={info.currency} icon={BarChart3} />
                <Row label={t("copytrading.connectId")} value={copyTradingId || "—"} icon={Copy} highlight />
              </>
            )}
          </div>
        </motion.section>

        <motion.section
          variants={appear}
          initial="hidden"
          animate="show"
          transition={{ delay: 0.14, duration: 0.32 }}
          className="glass-panel mt-4 rounded-[1.8rem] border border-white/10 p-4 text-left"
        >
          <p className="inline-flex items-center gap-2 text-sm font-bold text-white">
            <Clock3 className="h-4 w-4 text-primary" />
            {t("copytrading.entryWindow")}
          </p>
          <p className="mt-2 text-[13px] leading-6 text-muted-foreground sm:text-sm">
            {t("copytrading.entryWindowDescription")
              .replace("{start}", info.windowStart)
              .replace("{end}", info.windowEnd)
              .replace("{timezone}", info.timezone === "МСК" ? t("copytrading.moscow") : info.timezone)}
          </p>
        </motion.section>

        <motion.div
          variants={appear}
          initial="hidden"
          animate="show"
          transition={{ delay: 0.18, duration: 0.32 }}
          className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2"
        >
          <button
            onClick={copyId}
            disabled={!copyTradingId}
            className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-2xl border border-primary/40 bg-primary/12 px-3 py-3 text-[10px] font-black uppercase tracking-[0.04em] text-white disabled:opacity-60 sm:min-h-[56px] sm:text-sm sm:tracking-[0.08em]"
          >
            {isCopied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {isCopied ? t("copytrading.idCopied") : t("copytrading.copyIdAction")}
          </button>

          {info.statsUrl ? (
            <a
              href={info.statsUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-2xl border border-white/10 bg-card/70 px-3 py-3 text-[10px] font-black uppercase tracking-[0.04em] text-white hover:border-primary/30 sm:min-h-[56px] sm:text-sm sm:tracking-[0.08em]"
            >
              <ClipboardCheck className="h-4 w-4" />
              {t("copytrading.fullStats")}
            </a>
          ) : null}
        </motion.div>
      </div>

      <nav className="app-nav">
        <NavItem icon={House} label={t("nav.home")} onClick={() => setLocation("/dashboard")} />
        <NavItem icon={BarChart3} label={t("nav.signals")} onClick={() => setLocation("/signals")} />
        <NavItem icon={Pickaxe} label={t("nav.hermes")} onClick={() => setLocation("/mine")} />
        <NavItem icon={ClipboardCheck} label={t("nav.copytrading")} active onClick={() => setLocation("/copytrading")} />
        {isAdmin && <NavItem icon={Shield} label={t("nav.admin")} onClick={() => setLocation("/admin")} />}
        <NavItem icon={UserRound} label={t("nav.profile")} onClick={() => setLocation("/profile")} />
      </nav>
    </Layout>
  );
}

function MetricCard({
  icon: Icon,
  label,
  value,
}: {
  icon: ComponentType<{ className?: string }>;
  label: string;
  value: string;
}) {
  return (
    <div className="h-full min-h-[94px] rounded-2xl border border-white/10 bg-card/60 p-3">
      <div className="flex items-center gap-2 text-muted-foreground">
        <Icon className="h-4 w-4 text-primary" />
        <p className="text-[10px] font-bold uppercase tracking-[0.12em]">{label}</p>
      </div>
      <p className="mt-2 text-[1.05rem] font-black leading-tight text-white [overflow-wrap:normal] break-normal sm:text-lg">
        {value}
      </p>
    </div>
  );
}

function Row({
  icon: Icon,
  label,
  value,
  highlight,
}: {
  icon: ComponentType<{ className?: string }>;
  label: string;
  value: string;
  highlight?: boolean;
}) {
  return (
    <div className="flex flex-col items-start gap-2 rounded-2xl border border-white/8 bg-card/45 px-3 py-3 sm:flex-row sm:flex-nowrap sm:items-center sm:justify-between sm:gap-3">
      <span className="inline-flex min-w-0 flex-1 flex-wrap items-start gap-2 text-[12px] text-muted-foreground sm:text-sm">
        <Icon className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
        {label}
      </span>
      <span
        className={`w-full max-w-full break-words text-left text-[12px] font-bold sm:w-auto sm:max-w-[45%] sm:text-right sm:text-sm ${
          highlight ? "text-primary" : "text-white"
        }`}
      >
        {value}
      </span>
    </div>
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
    <button onClick={onClick} className="app-nav-item">
      <div className={`app-nav-icon ${active ? "app-nav-icon-active" : ""}`}>
        <Icon className="h-4 w-4" />
      </div>
      <span className={`app-nav-label ${active ? "app-nav-label-active" : ""}`}>{label}</span>
    </button>
  );
}
