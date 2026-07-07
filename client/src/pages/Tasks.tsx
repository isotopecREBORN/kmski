import { useEffect, useState } from "react";

import { useLocation } from "wouter";

import { motion } from "framer-motion";

import {

  BarChart3,

  ClipboardCheck,

  House,

  Pickaxe,

  RefreshCcw,

  Shield,

  Sparkles,

  Trophy,

  UserRound,

  Wallet,

} from "lucide-react";

import type { ComponentType } from "react";



import { Layout } from "@/components/Layout";

import { useAdminStatus } from "@/hooks/use-admin-status";

import { useI18n } from "@/lib/i18n";
import { useRewardsSummary } from "@/hooks/use-rewards";

import { useClaimTask, useTasks } from "@/hooks/use-tasks";



const appear = {

  hidden: { opacity: 0, y: 16 },

  show: { opacity: 1, y: 0 },

};


function getLocalizedTaskContent(taskId: string, t: (key: string) => string) {
  switch (taskId) {
    case "daily-trade":
      return {
        title: t("tasks.items.dailyTrade.title"),
        description: t("tasks.items.dailyTrade.description"),
      };
    case "weekly-market":
      return {
        title: t("tasks.items.weeklyMarket.title"),
        description: t("tasks.items.weeklyMarket.description"),
      };
    case "milestone-verified":
      return {
        title: t("tasks.items.milestoneVerified.title"),
        description: t("tasks.items.milestoneVerified.description"),
      };
    case "milestone-trader":
      return {
        title: t("tasks.items.milestoneTrader.title"),
        description: t("tasks.items.milestoneTrader.description"),
      };
    default:
      return { title: "", description: "" };
  }
}

function localizeBlockedReason(reason: string | undefined, t: (key: string) => string): string | undefined {
  if (!reason) return undefined;
  const trimmed = reason.trim();
  const map: Record<string, string> = {
    "Нет свежих сделок за последние 24 часа.": t("tasks.reasons.noRecentTrades"),
    "Не найдено сделок в статистике.": t("tasks.reasons.noTradesInStats"),
    "Нужна покупка в маркете за последнюю неделю.": t("tasks.reasons.needMarketPurchase"),
    "Требуется верификация аккаунта.": t("tasks.reasons.verificationRequired"),
    "Баланс должен быть не ниже $50.": t("tasks.reasons.balanceAtLeast50"),
    "Нужно минимум 15 сделок.": t("tasks.reasons.need15Trades"),
    "Winrate должен быть не ниже 55%.": t("tasks.reasons.needWinrate55"),
  };
  return map[trimmed] ?? reason;
}


function formatShortDate(value: string | undefined, locale: string) {
  if (!value) return "";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "";

  return date.toLocaleString(locale, { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}



export default function Tasks() {

  const [, setLocation] = useLocation();

  const { isAdmin } = useAdminStatus();

  const { t, locale } = useI18n();
  const rewards = useRewardsSummary();

  const tasksQuery = useTasks();

  const claimTask = useClaimTask();

  const [claimError, setClaimError] = useState<string | null>(null);



  useEffect(() => {

    if (claimTask.isError) {

      const error = claimTask.error as Error;

      setClaimError(error?.message ?? t("tasks.claimError"));
    }

  }, [claimTask.isError, claimTask.error, t]);


  const items = tasksQuery.data?.items ?? [];

  const availableCount = items.filter((item) => item.status === "available").length;



  return (

    <Layout>

      <div className="page-fade-in relative flex min-h-screen flex-col overflow-x-hidden overflow-y-auto custom-scrollbar px-4 pb-[calc(84px+env(safe-area-inset-bottom))] pt-7 sm:px-6">
        <motion.header initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1 text-left">

            <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-primary">{t("tasks.kicker")}</p>
            <h1 className="mt-2 inline-flex flex-wrap items-center gap-2 font-display text-[1.8rem] font-black uppercase tracking-[0.08em] text-white sm:text-[2rem]">
              <ClipboardCheck className="h-6 w-6 text-primary" />

              {t("tasks.title")}
            </h1>

            <p className="mt-2 max-w-[28rem] text-sm leading-6 text-muted-foreground">

              {t("tasks.description")}
            </p>

          </div>



          <button

            onClick={() => tasksQuery.refetch()}

            disabled={tasksQuery.isFetching}

            className="inline-flex h-10 shrink-0 items-center gap-2 rounded-2xl border border-white/10 bg-card/70 px-3 text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground hover:border-primary/30 hover:text-white disabled:opacity-60"

          >

            <RefreshCcw className={`h-3.5 w-3.5 ${tasksQuery.isFetching ? "animate-spin" : ""}`} />

            {t("common.refresh")}
          </button>

        </motion.header>



        <motion.section

          variants={appear}

          initial="hidden"

          animate="show"

          transition={{ duration: 0.35 }}

          className="glass-panel relative mt-6 overflow-hidden rounded-[1.8rem] border border-primary/20 px-5 py-5 text-left"

        >

          <div className="pointer-events-none absolute -right-10 top-0 h-28 w-28 rounded-full bg-primary/16 blur-3xl" />

          <div className="relative z-10">

            <div className="inline-flex items-center gap-2 rounded-full border border-primary/35 bg-primary/12 px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-primary">

              <Sparkles className="h-3.5 w-3.5" />

              {t("tasks.rewardFlow")}
            </div>

            <h2 className="mt-4 text-xl font-black text-white">{t("tasks.rewardSystem")}</h2>
            <p className="mt-2 max-w-[28rem] text-sm leading-6 text-muted-foreground">

              {t("tasks.rewardDescription")}
            </p>



            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
              <MetaCard label={t("profile.points")} value={String(rewards.data?.points ?? 0)} icon={Trophy} />
              <MetaCard label={t("profile.balance")} value={`$${(rewards.data?.bonusBalance ?? 0).toFixed(2)}`} icon={Wallet} />
              <MetaCard label={t("tasks.available")} value={String(availableCount)} icon={ClipboardCheck} />
            </div>

          </div>

        </motion.section>



        {claimError ? (

          <motion.div

            variants={appear}

            initial="hidden"

            animate="show"

            className="glass-panel mt-4 rounded-[1.6rem] border border-rose-400/25 bg-rose-500/10 p-4 text-left"

          >

            <p className="text-sm font-semibold text-rose-100">{claimError}</p>

          </motion.div>

        ) : null}



        <section className="mt-6 space-y-3 text-left">

          {tasksQuery.isLoading &&

            Array.from({ length: 3 }).map((_, index) => (

              <div key={index} className="glass-panel rounded-[1.6rem] border border-white/10 p-4">

                <div className="h-3 w-24 rounded-full bg-white/8" />

                <div className="mt-4 h-5 w-4/5 rounded-full bg-white/10" />

                <div className="mt-3 h-4 w-2/3 rounded-full bg-white/6" />

              </div>

            ))}



          {tasksQuery.isError && (

            <motion.div

              variants={appear}

              initial="hidden"

              animate="show"

              className="glass-panel rounded-[1.6rem] border border-rose-400/25 bg-rose-500/10 p-4"

            >

              <p className="text-sm font-semibold text-rose-100">{t("tasks.loadErrorTitle")}</p>
              <p className="mt-1 text-sm text-rose-200/80">{t("tasks.loadErrorDescription")}</p>
            </motion.div>

          )}



          {items.map((task, index) => {

            const isClaimed = task.status === "claimed";

            const isLocked = task.status === "locked";

            const localized = getLocalizedTaskContent(task.id, t);
            return (

              <motion.article

                key={task.id}

                variants={appear}

                initial="hidden"

                animate="show"

                transition={{ delay: Math.min(index * 0.03, 0.16), duration: 0.24 }}

                className={`glass-panel rounded-[1.6rem] p-4 ${

                  isClaimed ? "border border-white/10" : isLocked ? "border border-white/10" : "border border-primary/25"

                }`}

              >

                <div className="flex items-start justify-between gap-3">

                  <div className="min-w-0 flex-1">

                    <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-primary">

                      {task.category === "daily" ? t("tasks.daily") : task.category === "weekly" ? t("tasks.weekly") : t("tasks.milestone")}
                    </p>

                    <h3 className="mt-2 text-lg font-black text-white">{localized.title || task.title}</h3>
                    <p className="mt-2 text-sm leading-6 text-muted-foreground">{localized.description || task.description}</p>
                    {task.blockedReason ? (

                      <p className="mt-2 text-xs uppercase tracking-[0.14em] text-muted-foreground">{localizeBlockedReason(task.blockedReason, t)}</p>
                    ) : null}

                    {isClaimed && task.nextAvailableAt ? (

                      <p className="mt-2 text-xs uppercase tracking-[0.14em] text-muted-foreground">

                        {t("tasks.availableAgain")}: {formatShortDate(task.nextAvailableAt, locale)}
                      </p>

                    ) : null}

                  </div>

                  <div className="rounded-2xl border border-white/10 bg-card/60 px-3 py-2 text-right">

                    <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">{t("tasks.reward")}</p>
                    <p className="mt-2 text-sm font-black text-white">+{task.rewardPoints}</p>

                  </div>

                </div>



                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                  <span

                    className={`rounded-full border px-3 py-1 text-[10px] font-bold uppercase tracking-[0.14em] ${

                      isClaimed

                        ? "border-white/10 text-muted-foreground"

                        : isLocked

                          ? "border-white/10 text-muted-foreground"

                          : "border-primary/40 bg-primary/12 text-primary"

                    }`}

                  >

                    {isClaimed ? t("tasks.claimed") : isLocked ? t("tasks.unavailable") : t("tasks.ready")}
                  </span>

                  <button

                    onClick={() => {

                      setClaimError(null);

                      claimTask.mutate(task.id);

                    }}

                    disabled={isClaimed || isLocked || claimTask.isPending}

                    className={`rounded-full px-4 py-2 text-xs font-bold uppercase tracking-[0.12em] ${

                      isClaimed || isLocked

                        ? "border border-white/10 text-muted-foreground"

                        : "border border-primary/40 bg-primary/15 text-primary"

                    }`}

                  >

                    {isClaimed ? t("tasks.done") : isLocked ? t("tasks.unavailable") : claimTask.isPending ? "..." : t("tasks.claim")}
                  </button>

                </div>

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



function MetaCard({

  label,

  value,

  icon: Icon,

}: {

  label: string;

  value: string;

  icon: ComponentType<{ className?: string }>;

}) {

  return (

    <div className="h-full rounded-2xl border border-white/10 bg-card/60 p-3">
      <div className="flex items-center gap-2 text-muted-foreground">

        <Icon className="h-4 w-4 text-primary" />

        <p className="text-[10px] font-bold uppercase tracking-[0.14em]">{label}</p>

      </div>

      <p className="mt-2 break-words text-base font-black text-white">{value}</p>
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





