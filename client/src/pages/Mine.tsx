import { useMemo } from "react";
import { useLocation } from "wouter";
import { motion } from "framer-motion";
import {
  BarChart3,
  ClipboardCheck,
  House,
  Pickaxe,
  RefreshCcw,
  Shield,
  UserRound,
} from "lucide-react";
import type { ComponentType } from "react";

import { Layout } from "@/components/Layout";
import { useAdminStatus } from "@/hooks/use-admin-status";
import { useI18n } from "@/lib/i18n";
import { useMineSignals } from "@/hooks/use-mine-signals";

const appear = {
  hidden: { opacity: 0, y: 16 },
  show: { opacity: 1, y: 0 },
};

function formatTime(value: string, locale: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString(locale, {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function Mine() {
  const [, setLocation] = useLocation();
  const { isAdmin } = useAdminStatus();
  const { data, isLoading, isError, refetch, isFetching, connectionState } = useMineSignals();
  const { t, locale } = useI18n();
  const items = data?.items ?? [];

  const orderedItems = useMemo(() => {
    return [...items]
      .sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime())
      .slice(0, 10);
  }, [items]);

  const connectionLabel =
    connectionState === "live"
      ? t("mine.live")
      : connectionState === "connecting"
        ? t("mine.connecting")
        : t("mine.reconnecting");

  return (
    <Layout>
      <div className="page-fade-in relative flex min-h-screen flex-col overflow-x-hidden overflow-y-auto custom-scrollbar px-4 pb-[calc(84px+env(safe-area-inset-bottom))] pt-7 sm:px-6">
        <motion.header
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex flex-wrap items-start justify-between gap-3"
        >
          <div className="min-w-0 flex-1 text-left">
            <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-primary">
              {t("mine.kicker")}
            </p>
            <h1 className="mt-2 inline-flex flex-wrap items-center gap-2 font-display text-[1.6rem] font-black tracking-[0.04em] text-primary neon-text sm:text-[1.9rem]">
              <Pickaxe className="h-5 w-5 sm:h-6 sm:w-6" />
              {t("mine.title")}
            </h1>
            <div className="mt-3 inline-flex items-center gap-2 rounded-full border border-white/10 bg-card/70 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
              <span
                className={`h-2 w-2 rounded-full ${
                  connectionState === "live"
                    ? "bg-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.75)]"
                    : "bg-amber-400 shadow-[0_0_12px_rgba(251,191,36,0.65)]"
                }`}
              />
              {connectionLabel}
            </div>
          </div>

          <button
            onClick={() => refetch()}
            disabled={isFetching}
            className="inline-flex h-10 shrink-0 items-center gap-2 rounded-2xl border border-white/10 bg-card/70 px-3 text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground hover:border-primary/30 hover:text-white disabled:opacity-60"
          >
            <RefreshCcw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
            {t("common.refresh")}
          </button>
        </motion.header>

        <section className="mt-6 space-y-3 text-left">
          {isLoading &&
            Array.from({ length: 4 }).map((_, index) => (
              <div key={index} className="glass-panel rounded-[1.6rem] border border-white/10 p-4">
                <div className="h-3 w-16 rounded-full bg-white/8" />
                <div className="mt-4 h-6 w-2/3 rounded-full bg-white/10" />
                <div className="mt-3 h-4 w-1/2 rounded-full bg-white/6" />
                <div className="mt-4 h-16 rounded-[1rem] bg-white/6" />
              </div>
            ))}

          {isError && (
            <motion.div
              variants={appear}
              initial="hidden"
              animate="show"
              className="glass-panel rounded-[1.6rem] border border-rose-400/25 bg-rose-500/10 p-4"
            >
              <p className="text-sm font-semibold text-rose-100">{t("mine.unavailableTitle")}</p>
              <p className="mt-1 text-sm text-rose-200/80">
                {t("mine.unavailableDescription")}
              </p>
            </motion.div>
          )}

          {!isLoading && !isError && orderedItems.length === 0 && (
            <motion.div
              variants={appear}
              initial="hidden"
              animate="show"
              className="glass-panel rounded-[1.6rem] border border-white/10 p-5 text-center"
            >
              <p className="text-base font-bold text-white">{t("mine.emptyTitle")}</p>
              <p className="mt-2 text-sm text-muted-foreground">
                {t("mine.emptyDescription")}
              </p>
            </motion.div>
          )}

          {orderedItems.map((item, index) => (
            <article
              key={item.id}
              className={`glass-panel rounded-[1.6rem] p-4 ${
                index === 0 ? "border border-primary/25" : "border border-white/10"
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/12 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-primary">
                    {t("mine.telegram")}
                  </div>
                  {item.author ? (
                    <p className="mt-2 text-xs uppercase tracking-[0.18em] text-muted-foreground">
                      {item.author}
                    </p>
                  ) : null}
                </div>
                <p className="text-[11px] text-muted-foreground">{formatTime(item.publishedAt, locale)}</p>
              </div>

              <div className="mt-3 rounded-2xl border border-white/10 bg-card/60 p-3">
                <p className="whitespace-pre-wrap text-sm leading-6 text-white">{item.text}</p>
              </div>
            </article>
          ))}
        </section>
      </div>

      <nav className="app-nav">
        <NavItem icon={House} label={t("nav.home")} onClick={() => setLocation("/dashboard")} />
        <NavItem icon={BarChart3} label={t("nav.signals")} onClick={() => setLocation("/signals")} />
        <NavItem icon={Pickaxe} label={t("nav.hermes")} active onClick={() => setLocation("/mine")} />
        <NavItem icon={ClipboardCheck} label={t("nav.copytrading")} onClick={() => setLocation("/copytrading")} />
        {isAdmin ? <NavItem icon={Shield} label={t("nav.admin")} onClick={() => setLocation("/admin")} /> : null}
        <NavItem icon={UserRound} label={t("nav.profile")} onClick={() => setLocation("/profile")} />
      </nav>
    </Layout>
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
