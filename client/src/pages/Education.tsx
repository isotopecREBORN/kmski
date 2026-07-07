import { useState } from "react";
import { useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  BarChart3,
  ChevronRight,
  ClipboardCheck,
  ExternalLink,
  GraduationCap,
  House,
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

type EducationItem = {
  id: string;
  title: string;
  publishedAt: string;
  html: string;
  sourceUrl: string;
};

type EducationResponse = {
  items: EducationItem[];
};

const appear = {
  hidden: { opacity: 0, y: 16 },
  show: { opacity: 1, y: 0 },
};

async function fetchEducation(): Promise<EducationResponse> {
  const res = await fetch(api.education.list.path);
  if (!res.ok) {
    throw new Error("Не удалось загрузить обучение");
  }
  return res.json();
}

function formatDate(dateIso: string, locale: string): string {
  const date = new Date(dateIso);
  if (Number.isNaN(date.getTime())) {
    return "";
  }

  return new Intl.DateTimeFormat(locale, {
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(date);
}

export default function Education() {
  const [, setLocation] = useLocation();
  const { isAdmin } = useAdminStatus();
  const { t, locale } = useI18n();
  const { data, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: [api.education.list.path],
    queryFn: fetchEducation,
    staleTime: 10 * 60_000,
    refetchOnWindowFocus: false,
  });

  const items = data?.items ?? [];
  const [activeId, setActiveId] = useState<string | null>(null);

  const activeItem = activeId ? items.find((item) => item.id === activeId) ?? null : null;
  const latestDate = items[0] ? formatDate(items[0].publishedAt, locale) : t("education.soon");

  return (
    <Layout>
      <div className="page-fade-in relative flex min-h-screen flex-col overflow-y-auto custom-scrollbar px-4 pb-[calc(84px+env(safe-area-inset-bottom))] pt-7 sm:px-6">
        <motion.header
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex flex-wrap items-start gap-3 text-left sm:flex-nowrap"
        >
          <button
            onClick={() => (activeItem ? setActiveId(null) : setLocation("/dashboard"))}
            className="mt-1 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-white/10 bg-card/70 text-primary transition-colors hover:border-primary/30"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>

          <div className="order-3 min-w-0 basis-full sm:order-none sm:basis-auto sm:flex-1">
            <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-primary">{t("education.kicker")}</p>
            <h1 className="mt-2 flex items-center gap-2 whitespace-nowrap font-display text-[1.8rem] font-black uppercase tracking-[0.08em] text-white min-[390px]:text-[2rem]">
              <GraduationCap className="h-5 w-5 shrink-0 text-primary min-[390px]:h-6 min-[390px]:w-6" />
              {activeItem ? t("education.lesson") : t("education.title")}
            </h1>
            <p className="mt-2 max-w-[26rem] text-sm leading-6 text-muted-foreground">
              {activeItem
                ? t("education.activeDescription")
                : t("education.description")}
            </p>
          </div>

          {activeItem ? (
            <a
              href={activeItem.sourceUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-11 shrink-0 items-center gap-2 rounded-2xl border border-primary/30 bg-primary/10 px-3 text-xs font-bold uppercase tracking-[0.12em] text-primary"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              {t("education.source")}
            </a>
          ) : (
            <button
              onClick={() => refetch()}
              disabled={isFetching}
              className="inline-flex h-10 shrink-0 items-center gap-2 rounded-2xl border border-white/10 bg-card/70 px-3 text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground hover:border-primary/30 hover:text-white disabled:opacity-60"
            >
              <Sparkles className={`h-3.5 w-3.5 ${isFetching ? "animate-pulse" : ""}`} />
              {t("education.refresh")}
            </button>
          )}
        </motion.header>

        {!activeItem && (
          <>
            <motion.section
              variants={appear}
              initial="hidden"
              animate="show"
              transition={{ duration: 0.35 }}
              className="glass-panel relative mt-6 overflow-hidden rounded-[1.8rem] border border-primary/20 px-5 py-5 text-left"
            >
              <div className="pointer-events-none absolute -right-10 -top-6 h-28 w-28 rounded-full bg-primary/18 blur-3xl" />
              <div className="relative z-10">
                <div className="inline-flex items-center gap-2 rounded-full border border-primary/35 bg-primary/12 px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-primary">
                  <Sparkles className="h-3.5 w-3.5" />
                  {t("education.system")}
                </div>
                <h2 className="mt-4 text-xl font-black text-white">{t("education.heroTitle")}</h2>
                <p className="mt-2 max-w-[28rem] text-sm leading-6 text-muted-foreground">
                  {t("education.heroDescription")}
                </p>

                <div className="mt-5 grid grid-cols-2 gap-3">
                  <MetaCard label={t("education.materials")} value={String(items.length)} />
                  <MetaCard label={t("education.latest")} value={latestDate} compact />
                </div>
              </div>
            </motion.section>

            <section className="mt-6 space-y-3">
              {isLoading &&
                Array.from({ length: 3 }).map((_, index) => (
                  <div key={index} className="glass-panel rounded-[1.6rem] border border-white/10 p-4 text-left">
                    <div className="h-3 w-20 rounded-full bg-white/8" />
                    <div className="mt-4 h-5 w-4/5 rounded-full bg-white/10" />
                    <div className="mt-3 h-4 w-1/2 rounded-full bg-white/6" />
                  </div>
                ))}

              {isError && (
                <motion.div
                  variants={appear}
                  initial="hidden"
                  animate="show"
                  className="glass-panel rounded-[1.6rem] border border-rose-400/25 bg-rose-500/10 p-4 text-left"
                >
                  <p className="text-sm font-semibold text-rose-100">{t("education.loadErrorTitle")}</p>
                  <p className="mt-1 text-sm text-rose-200/80">{t("education.loadErrorDescription")}</p>
                </motion.div>
              )}

              {!isLoading && !isError && items.length === 0 && (
                <motion.div variants={appear} initial="hidden" animate="show" className="glass-panel rounded-[1.6rem] border border-white/10 p-5 text-center">
                  <p className="text-base font-bold text-white">{t("education.emptyTitle")}</p>
                  <p className="mt-2 text-sm text-muted-foreground">{t("education.emptyDescription")}</p>
                </motion.div>
              )}

              {items.map((item, index) => (
                <motion.button
                  key={item.id}
                  variants={appear}
                  initial="hidden"
                  animate="show"
                  transition={{ delay: Math.min(index * 0.04, 0.18), duration: 0.28 }}
                  onClick={() => setActiveId(item.id)}
                  className={`glass-panel w-full rounded-[1.6rem] p-4 text-left transition-colors ${
                    index === 0 ? "border border-primary/25" : "border border-white/10 hover:border-primary/25"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-primary">
                        <Sparkles className="h-3.5 w-3.5" />
                        {t("education.lessonPrefix")} {index + 1}
                      </p>
                      <h3 className="mt-3 text-base font-black leading-6 text-white">{item.title}</h3>
                      <p className="mt-2 text-xs uppercase tracking-[0.12em] text-muted-foreground">{formatDate(item.publishedAt, locale)}</p>
                    </div>
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-white/10 bg-white/5 text-primary">
                      <ChevronRight className="h-4 w-4" />
                    </div>
                  </div>
                </motion.button>
              ))}
            </section>
          </>
        )}

        {activeItem && (
          <>
            <motion.section
              variants={appear}
              initial="hidden"
              animate="show"
              transition={{ duration: 0.35 }}
              className="glass-panel relative mt-6 overflow-hidden rounded-[1.8rem] border border-primary/20 px-5 py-5 text-left"
            >
              <div className="pointer-events-none absolute -right-8 top-0 h-24 w-24 rounded-full bg-primary/16 blur-3xl" />
              <div className="relative z-10">
                <p className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-primary">
                  <Sparkles className="h-3.5 w-3.5" />
                  {formatDate(activeItem.publishedAt, locale)}
                </p>
                <h2 className="mt-4 text-2xl font-black leading-tight text-white">{activeItem.title}</h2>
                <p className="mt-3 max-w-[28rem] text-sm leading-6 text-muted-foreground">
                  {t("education.activeItemDescription")}
                </p>
              </div>
            </motion.section>

            <motion.section
              variants={appear}
              initial="hidden"
              animate="show"
              transition={{ delay: 0.06, duration: 0.3 }}
              className="glass-panel mt-4 rounded-[1.8rem] border border-white/10 p-5 text-left"
            >
              <div className="education-content" dangerouslySetInnerHTML={{ __html: activeItem.html }} />
            </motion.section>
          </>
        )}
      </div>

      <nav className="app-nav">
        <NavItem icon={House} label={t("nav.home")} onClick={() => setLocation("/dashboard")} />
        <NavItem icon={BarChart3} label={t("nav.signals")} onClick={() => setLocation("/signals")} />
        <NavItem icon={Pickaxe} label={t("nav.hermes")} onClick={() => setLocation("/mine")} />
        <NavItem icon={ClipboardCheck} label={t("nav.copytrading")} onClick={() => setLocation("/copytrading")} />
        {isAdmin && <NavItem icon={Shield} label={t("nav.admin")} onClick={() => setLocation("/admin")} />}
        <NavItem icon={UserRound} label={t("nav.profile")} onClick={() => setLocation("/profile")} />
      </nav>
    </Layout>
  );
}

function MetaCard({
  label,
  value,
  compact,
}: {
  label: string;
  value: string;
  compact?: boolean;
}) {
  return (
    <div className="rounded-2xl border border-white/10 bg-card/60 p-3">
      <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground">{label}</p>
      <p className={`mt-2 font-black text-white ${compact ? "text-sm leading-5" : "text-lg"}`}>{value}</p>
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


