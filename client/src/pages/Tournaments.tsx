import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import {
  ArrowLeft,
  BarChart3,
  CalendarDays,
  ChevronDown,
  ClipboardCheck,
  ExternalLink,
  House,
  Pickaxe,
  RefreshCcw,
  Shield,
  Trophy,
  UserRound,
} from "lucide-react";
import { motion } from "framer-motion";
import type { ComponentType } from "react";

import { Layout } from "@/components/Layout";
import { useAdminStatus } from "@/hooks/use-admin-status";
import { useI18n } from "@/lib/i18n";

type TournamentStatus = "active" | "upcoming" | "completed";

type Tournament = {
  id: string;
  title: string;
  status: TournamentStatus;
  prizePool: string;
  periodLabel: string;
  description: string;
  sourceLink: string;
  startsAt: string;
  endsAt: string;
  entryRequirement: string;
  rules: string;
  liveParticipantsCount?: number;
  liveLeaderboard?: Array<{
    uid: string;
    username: string;
    points: number;
    tournamentScore: number;
    successRate: number;
    netProfitUsd: number;
    balance: number;
    totalTrades: number;
  }>;
  summaryText: string;
  winners: Array<{ place: number; name: string; userId: string; prize: string }>;
  payouts: Array<{ payoutId: string; userId: string; amount: string; status: string }>;
};

const appear = {
  hidden: { opacity: 0, y: 16 },
  show: { opacity: 1, y: 0 },
};

async function fetchTournaments(): Promise<{ items: Tournament[] }> {
  const res = await fetch("/api/tournaments");
  if (!res.ok) {
    throw new Error("Failed to load tournaments");
  }
  return res.json();
}

function formatDate(value: string, locale: string, emptyLabel: string): string {
  if (!value) return emptyLabel;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString(locale, {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatMoney(value: number): string {
  return `$${value.toFixed(2)}`;
}

export default function Tournaments() {
  const [, setLocation] = useLocation();
  const { isAdmin } = useAdminStatus();
  const { t, locale } = useI18n();
  const [status, setStatus] = useState<TournamentStatus>("active");
  const [openedId, setOpenedId] = useState("");
  const { data, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["/api/tournaments"],
    queryFn: fetchTournaments,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });

  const tournaments = data?.items ?? [];
  const filtered = useMemo(() => tournaments.filter((item) => item.status === status), [status, tournaments]);
  const leadTournament = filtered[0];

  return (
    <Layout>
      <div className="page-fade-in relative min-h-screen overflow-x-hidden overflow-y-auto custom-scrollbar px-4 pb-[calc(84px+env(safe-area-inset-bottom))] pt-6 sm:px-6 sm:pt-7">
        <motion.header
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex flex-wrap items-start gap-2 text-left sm:gap-3"
        >
          <button
            onClick={() => setLocation("/dashboard")}
            className="mt-1 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-white/10 bg-card/70 text-primary transition-colors hover:border-primary/30 sm:h-11 sm:w-11"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>

          <div className="min-w-0 flex-1 pr-1">
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-primary sm:text-[11px]">
              {t("tournaments.kicker")}
            </p>
            <h1 className="mt-2 inline-flex items-center gap-2 font-display text-[clamp(1.05rem,5.4vw,1.65rem)] font-black leading-[1.05] tracking-[0.02em] text-white [overflow-wrap:normal] break-normal sm:tracking-[0.04em]">
              <Trophy className="h-5 w-5 shrink-0 text-primary sm:h-6 sm:w-6" />
              {t("tournaments.title")}
            </h1>
            <p className="mt-2 max-w-[22rem] text-[13px] leading-6 text-muted-foreground sm:max-w-[28rem] sm:text-sm">
              {t("tournaments.description")}
            </p>
          </div>

          <button
            onClick={() => refetch()}
            disabled={isFetching}
            className="inline-flex h-10 shrink-0 items-center gap-2 rounded-2xl border border-white/10 bg-card/70 px-3 text-[10px] font-bold uppercase tracking-[0.08em] text-muted-foreground hover:border-primary/30 hover:text-white disabled:opacity-60 sm:text-[11px] sm:tracking-[0.12em]"
          >
            <RefreshCcw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
            {t("common.refresh")}
          </button>
        </motion.header>

        <motion.section
          variants={appear}
          initial="hidden"
          animate="show"
          transition={{ duration: 0.35 }}
          className="glass-panel relative mt-6 overflow-hidden rounded-[1.8rem] border border-primary/20 px-4 py-4 text-left sm:px-5 sm:py-5"
        >
          <div className="pointer-events-none absolute -right-10 top-0 h-28 w-28 rounded-full bg-primary/16 blur-3xl" />
          <div className="relative z-10">
            <div className="inline-flex items-center gap-2 rounded-full border border-primary/35 bg-primary/12 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-primary sm:text-[11px]">
              <Trophy className="h-3.5 w-3.5" />
              {status === "active" ? t("tournaments.active") : status === "upcoming" ? t("tournaments.soon") : t("tournaments.results")}
            </div>
            <h2 className="mt-4 text-base font-black leading-tight text-white sm:text-xl">
              {leadTournament?.title ?? t("tournaments.fallbackTitle")}
            </h2>
            <p className="mt-2 max-w-[28rem] text-[13px] leading-6 text-muted-foreground sm:text-sm">
              {leadTournament?.description ?? t("tournaments.fallbackDescription")}
            </p>

            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <MetaCard label={t("tournaments.inSection")} value={String(filtered.length)} />
              <MetaCard label={t("tournaments.fund")} value={leadTournament?.prizePool ?? "-"} />
            </div>
          </div>
        </motion.section>

        <motion.section
          variants={appear}
          initial="hidden"
          animate="show"
          transition={{ delay: 0.05, duration: 0.28 }}
          className="mt-4 flex flex-wrap gap-2"
        >
          <StatusChip active={status === "active"} label={t("tournaments.active")} onClick={() => setStatus("active")} />
          <StatusChip active={status === "upcoming"} label={t("tournaments.soon")} onClick={() => setStatus("upcoming")} />
          <StatusChip active={status === "completed"} label={t("tournaments.results")} onClick={() => setStatus("completed")} />
        </motion.section>

        <section className="mt-6 space-y-3">
          {isLoading &&
            Array.from({ length: 3 }).map((_, index) => (
              <div key={index} className="glass-panel rounded-[1.6rem] border border-white/10 p-4">
                <div className="h-3 w-20 rounded-full bg-white/8" />
                <div className="mt-4 h-6 w-4/5 rounded-full bg-white/10" />
                <div className="mt-3 h-4 w-full rounded-full bg-white/6" />
                <div className="mt-4 h-24 rounded-[1rem] bg-white/6" />
              </div>
            ))}

          {isError && (
            <motion.div
              variants={appear}
              initial="hidden"
              animate="show"
              className="glass-panel rounded-[1.6rem] border border-rose-400/25 bg-rose-500/10 p-4"
            >
              <p className="text-sm font-semibold text-rose-100">{t("tournaments.loadErrorTitle")}</p>
              <p className="mt-1 text-sm text-rose-200/80">{t("tournaments.loadErrorDescription")}</p>
            </motion.div>
          )}

          {!isLoading && !isError && filtered.length === 0 && (
            <motion.div
              variants={appear}
              initial="hidden"
              animate="show"
              className="glass-panel rounded-[1.6rem] border border-white/10 p-5 text-center"
            >
              <CalendarDays className="mx-auto h-5 w-5 text-primary" />
              <p className="mt-3 text-base font-bold text-white">{t("tournaments.emptyTitle")}</p>
            </motion.div>
          )}

          {filtered.map((item, index) => {
            const isOpen = openedId === item.id;
            return (
              <motion.article
                key={item.id}
                variants={appear}
                initial="hidden"
                animate="show"
                transition={{ delay: Math.min(index * 0.03, 0.16), duration: 0.24 }}
                className={`glass-panel rounded-[1.6rem] p-4 text-left ${
                  index === 0 ? "border border-primary/25" : "border border-white/10"
                }`}
              >
                <button
                  onClick={() => setOpenedId(isOpen ? "" : item.id)}
                  className="flex w-full flex-wrap items-start justify-between gap-3 text-left sm:flex-nowrap"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-primary sm:text-[11px]">
                      {item.periodLabel}
                    </p>
                    <h2 className="mt-2 text-[1rem] font-black leading-tight text-white sm:text-lg">
                      {item.title}
                    </h2>
                    <p className="mt-2 text-[13px] leading-6 text-muted-foreground sm:text-sm">
                      {item.description}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Chip text={`${t("tournaments.fundPrefix")}: ${item.prizePool}`} primary />
                      {item.status !== "completed" ? (
                        <Chip text={`${t("tournaments.participantsPrefix")}: ${item.liveParticipantsCount ?? 0}`} success />
                      ) : null}
                    </div>
                  </div>
                  <ChevronDown
                    className={`mt-1 h-4 w-4 shrink-0 text-primary transition-transform ${
                      isOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>

                {isOpen && (
                  <div className="mt-4 space-y-4 rounded-[1.4rem] border border-primary/20 bg-primary/5 p-4">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <InfoBlock label={t("tournaments.start")} value={formatDate(item.startsAt, locale, t("tournaments.notSpecified"))} />
                      <InfoBlock label={t("tournaments.finish")} value={formatDate(item.endsAt, locale, t("tournaments.notSpecified"))} />
                    </div>

                    <InfoBlock
                      label={t("tournaments.entry")}
                      value={item.entryRequirement || t("tournaments.entryTbd")}
                    />
                    <InfoBlock
                      label={t("tournaments.rules")}
                      value={item.rules || t("tournaments.rulesTbd")}
                    />

                    {item.liveLeaderboard && item.liveLeaderboard.length > 0 && item.status !== "completed" && (
                      <div className="rounded-2xl border border-emerald-400/20 bg-emerald-500/10 p-3">
                        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-emerald-200">
                          {t("tournaments.liveLeaderboard")}
                        </p>
                        <div className="mt-2 space-y-2">
                          {item.liveLeaderboard.slice(0, 5).map((leader, leaderIndex) => (
                            <div
                              key={`${item.id}-${leader.uid}`}
                              className="flex flex-col gap-1 text-sm sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-3"
                            >
                              <p className="text-emerald-50">
                                #{leaderIndex + 1} {leader.username}
                              </p>
                              <p className="text-emerald-100/80">
                                {t("tournaments.pointsLabel")} {leader.tournamentScore} · {leader.successRate}% · {t("tournaments.netLabel")}{" "}
                                {formatMoney(leader.netProfitUsd)}
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {item.summaryText ? (
                      <InfoBlock label={t("tournaments.summary")} value={item.summaryText} multiline />
                    ) : null}

                    {item.winners.length > 0 && (
                      <div className="rounded-2xl border border-white/10 bg-card/60 p-3">
                        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-primary">
                          {t("tournaments.winners")}
                        </p>
                        <div className="mt-2 space-y-2">
                          {item.winners
                            .slice()
                            .sort((left, right) => left.place - right.place)
                            .map((winner) => (
                              <p key={`${item.id}-${winner.place}`} className="text-sm leading-6 text-white">
                                {winner.place} {t("tournaments.place")}: {winner.name} · UID {winner.userId} · {winner.prize}
                              </p>
                            ))}
                        </div>
                      </div>
                    )}

                    {item.payouts.length > 0 && (
                      <div className="rounded-2xl border border-emerald-400/25 bg-emerald-500/10 p-3">
                        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-emerald-200">
                          {t("tournaments.payouts")}
                        </p>
                        <div className="mt-2 space-y-2">
                          {item.payouts.map((payout) => (
                            <p key={`${item.id}-${payout.payoutId}`} className="text-sm leading-6 text-emerald-50">
                              {payout.payoutId}: UID {payout.userId} · {payout.amount} · {payout.status}
                            </p>
                          ))}
                        </div>
                      </div>
                    )}

                    {item.sourceLink && (
                      <a
                        href={item.sourceLink}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-2 text-sm font-semibold text-primary underline"
                      >
                        {t("tournaments.openPost")}
                        <ExternalLink className="h-4 w-4" />
                      </a>
                    )}
                  </div>
                )}
              </motion.article>
            );
          })}
        </section>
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

function MetaCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="h-full min-h-[94px] rounded-2xl border border-white/10 bg-card/60 p-3">
      <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground">{label}</p>
      <p className="mt-2 text-[1.05rem] font-black leading-tight text-white [overflow-wrap:normal] break-normal sm:text-lg">
        {value}
      </p>
    </div>
  );
}

function StatusChip({ active, label, onClick }: { active?: boolean; label: string; onClick?: () => void }) {
  return (
    <button
      onClick={onClick}
      className={`rounded-full border px-3 py-2 text-[10px] font-bold uppercase tracking-[0.08em] sm:text-xs sm:tracking-[0.12em] ${
        active ? "border-primary/40 bg-primary/18 text-primary" : "border-white/10 bg-card/70 text-muted-foreground"
      }`}
    >
      {label}
    </button>
  );
}

function Chip({ text, primary, success }: { text: string; primary?: boolean; success?: boolean }) {
  return (
    <span
      className={`rounded-full px-2.5 py-1 text-xs font-bold ${
        success
          ? "border border-emerald-400/20 bg-emerald-500/10 text-emerald-200"
          : primary
            ? "border border-primary/35 bg-primary/12 text-primary"
            : "border border-white/10 bg-card/70 text-white"
      }`}
    >
      {text}
    </span>
  );
}

function InfoBlock({ label, value, multiline }: { label: string; value: string; multiline?: boolean }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-card/60 p-3">
      <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground">{label}</p>
      <p className={`mt-2 text-[13px] text-white sm:text-sm ${multiline ? "whitespace-pre-wrap leading-6" : ""}`}>
        {value}
      </p>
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
