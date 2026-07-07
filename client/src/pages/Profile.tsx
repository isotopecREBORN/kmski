import { useLocation } from "wouter";

import { motion } from "framer-motion";

import {

  BarChart3,

  ClipboardCheck,

  House,

  Pickaxe,

  Shield,

  Trophy,

  UserRound,

  Wallet,

} from "lucide-react";

import type { ComponentType } from "react";



import { Layout } from "@/components/Layout";
import { Switch } from "@/components/ui/switch";

import { useAdminStatus } from "@/hooks/use-admin-status";

import { useProfileSummary } from "@/hooks/use-profile";

import { useRewardsSummary } from "@/hooks/use-rewards";
import { useI18n } from "@/lib/i18n";



function formatMoney(value: number): string {

  return `$${value.toFixed(2)}`;

}



const appear = {

  hidden: { opacity: 0, y: 16 },

  show: { opacity: 1, y: 0 },

};



export default function Profile() {

  const [, setLocation] = useLocation();
  const { isAdmin } = useAdminStatus();
  const { data, isLoading, isError, refetch, isFetching } = useProfileSummary();
  const rewards = useRewardsSummary();
  const { t, language, setLanguage } = useI18n();

  const statusLabel =

    data?.accessStatus === "active"

      ? t("profile.accessActive")

      : data?.accessStatus === "low_balance"

        ? t("profile.accessLimited")

        : t("profile.accessVerification");

  const statusTone =

    data?.accessStatus === "active"

      ? "text-emerald-300"

      : data?.accessStatus === "low_balance"

        ? "text-amber-300"

        : "text-rose-300";



  return (

    <Layout>

      <div className="page-fade-in relative flex min-h-screen flex-col overflow-x-hidden overflow-y-auto custom-scrollbar px-4 pb-[calc(84px+env(safe-area-inset-bottom))] pt-7 sm:px-6">

        <motion.header initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="text-left">

          <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-primary">{t("profile.kicker")}</p>

          <h1 className="mt-2 font-display text-[2rem] font-black uppercase tracking-[0.08em] text-white">{t("profile.title")}</h1>

          <p className="mt-2 max-w-[28rem] text-sm leading-6 text-muted-foreground">

            {t("profile.description")}

          </p>

        </motion.header>



        {isLoading && (

          <section className="mt-6 space-y-3">

            <div className="glass-panel rounded-[1.8rem] border border-white/10 p-5">

              <div className="h-5 w-36 rounded-full bg-white/10" />

              <div className="mt-4 h-20 rounded-[1.4rem] bg-white/6" />

              <div className="mt-4 grid grid-cols-2 gap-3">

                <div className="h-20 rounded-2xl bg-white/6" />

                <div className="h-20 rounded-2xl bg-white/6" />

              </div>

            </div>

          </section>

        )}



        {isError && (

          <motion.div

            variants={appear}

            initial="hidden"

            animate="show"

            className="glass-panel mt-6 rounded-[1.8rem] border border-rose-400/25 bg-rose-500/10 p-4 text-left"

          >

            <p className="text-sm font-semibold text-rose-100">{t("profile.loadError")}</p>

            <button

              onClick={() => refetch()}

              disabled={isFetching}

              className="mt-3 rounded-2xl border border-primary/35 bg-primary/10 px-4 py-2 text-xs font-bold uppercase tracking-[0.12em] text-primary disabled:opacity-60"

            >

              {t("common.retry")}

            </button>

          </motion.div>

        )}



        {data && (

          <>

            <motion.section

              variants={appear}

              initial="hidden"

              animate="show"

              transition={{ duration: 0.35 }}

              className="glass-panel relative mt-6 overflow-hidden rounded-[1.8rem] border border-primary/20 px-5 py-5"

            >

              <div className="pointer-events-none absolute -right-10 top-0 h-28 w-28 rounded-full bg-primary/16 blur-3xl" />

              <div className="relative z-10">

                <div className="flex flex-wrap items-start justify-between gap-3">

                  <div className="flex min-w-0 items-center gap-3">

                    <div className="flex h-14 w-14 items-center justify-center rounded-full border border-primary/30 bg-primary/10 text-sm font-black text-white">

                      {(data.firstName || data.username || "KT").slice(0, 3).toUpperCase()}

                    </div>

                    <div className="min-w-0 text-left">

                      <p className="text-lg font-black text-white">{data.firstName || data.username || t("profile.userFallback")}</p>

                      <p className="text-[11px] text-muted-foreground">

                        {data.username ? `@${data.username}` : t("profile.telegramFallback")}

                      </p>

                      <p className="mt-1 text-[11px] font-bold uppercase tracking-[0.12em] text-primary">

                        {data.uid ? `UID ${data.uid}` : t("profile.uidMissing")}

                      </p>

                    </div>

                  </div>



                  <div className="w-full max-w-full rounded-2xl border border-white/10 bg-card/60 px-3 py-2 text-left sm:max-w-[12rem] sm:text-right sm:w-auto">

                    <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">{t("profile.accountStatus")}</p>

                    <p className={`mt-2 text-xs font-black leading-tight ${statusTone} break-words`}>

                      {statusLabel}

                    </p>

                    <p className="mt-1 text-[10px] uppercase tracking-[0.12em] text-muted-foreground">

                      {data.verificationStatus === "verified" ? t("profile.verificationCompleted") : t("profile.verificationRequired")}

                    </p>

                  </div>

                </div>



                <div className="mt-5 grid grid-cols-2 gap-3">

                  <MetricCard icon={Wallet} label={t("profile.balance")} value={data.balance ? `$${data.balance}` : "—"} />

                  <MetricCard

                    icon={Trophy}

                    label={t("profile.points")}

                    value={rewards.data ? String(rewards.data.points) : String(data.points)}

                  />

                  <MetricCard label={t("profile.rank")} value={data.rank ? `#${data.rank}` : t("profile.noRank")} />

                  <MetricCard label={t("profile.successRate")} value={`${data.stats.successRate}%`} />

                </div>

              </div>

            </motion.section>



            <motion.section

              variants={appear}

              initial="hidden"

              animate="show"

              transition={{ delay: 0.06, duration: 0.3 }}

              className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3"

            >

              <SummaryCard label={t("profile.total")} value={String(data.stats.totalTrades)} />

              <SummaryCard label={t("profile.wins")} value={String(data.stats.successfulTrades)} positive />

              <SummaryCard label={t("profile.losses")} value={String(data.stats.failedTrades)} negative />

            </motion.section>



            <motion.section

              variants={appear}

              initial="hidden"

              animate="show"

              transition={{ delay: 0.1, duration: 0.3 }}

              className="glass-panel mt-4 rounded-[1.8rem] border border-white/10 p-4 text-left"

            >

              <h2 className="text-lg font-black text-white">{t("profile.statsTitle")}</h2>

              <div className="mt-4 space-y-3">

                <StatRow label={t("profile.totalTrades")} value={String(data.stats.totalTrades)} />

                <StatRow label={t("profile.openTrades")} value={String(data.stats.openTrades)} />

                <StatRow label={t("profile.successfulTrades")} value={String(data.stats.successfulTrades)} positive />

                <StatRow label={t("profile.failedTrades")} value={String(data.stats.failedTrades)} negative />

                <StatRow label={t("profile.earned")} value={formatMoney(data.stats.earnedUsd)} positive />

                <StatRow label={t("profile.lost")} value={formatMoney(data.stats.lostUsd)} negative />

                <StatRow

                  label={t("profile.netProfit")}

                  value={formatMoney(data.stats.netProfitUsd)}

                  positive={data.stats.netProfitUsd >= 0}

                  negative={data.stats.netProfitUsd < 0}

                />

              </div>

            </motion.section>

            <motion.section
              variants={appear}
              initial="hidden"
              animate="show"
              transition={{ delay: 0.12, duration: 0.3 }}
              className="glass-panel mt-4 rounded-[1.8rem] border border-white/10 p-4 text-left"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-black text-white">{t("language.title")}</p>
                  <p className="mt-2 text-sm leading-6 text-muted-foreground">{t("language.description")}</p>
                  <p className="mt-3 text-[11px] font-bold uppercase tracking-[0.14em] text-primary">
                    {t("language.current")}: {language === "ru" ? t("language.russian") : t("language.english")}
                  </p>
                </div>
                <Switch checked={language === "ru"} onCheckedChange={(checked) => setLanguage(checked ? "ru" : "en")} />
              </div>
              <div className="mt-4 flex items-center justify-between rounded-2xl border border-white/10 bg-card/60 px-3 py-3 text-sm">
                <span className={`${language === "en" ? "text-white" : "text-muted-foreground"}`}>{t("language.english")}</span>
                <span className={`${language === "ru" ? "text-white" : "text-muted-foreground"}`}>{t("language.russian")}</span>
              </div>
            </motion.section>


            <motion.button


              variants={appear}


              animate="show"

              transition={{ delay: 0.14, duration: 0.3 }}

              onClick={() => setLocation("/risk-management")}

              className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-primary/40 bg-primary/12 px-5 py-3 text-sm font-black uppercase tracking-[0.1em] text-white"

            >

              <Shield className="h-4 w-4" />

              {t("profile.riskManagement")}

            </motion.button>

          </>

        )}

      </div>



      <nav className="app-nav">

        <NavItem icon={House} label={t("nav.home")} onClick={() => setLocation("/dashboard")} />

        <NavItem icon={BarChart3} label={t("nav.signals")} onClick={() => setLocation("/signals")} />

        <NavItem icon={Pickaxe} label={t("nav.hermes")} onClick={() => setLocation("/mine")} />

        <NavItem icon={ClipboardCheck} label={t("nav.copytrading")} onClick={() => setLocation("/copytrading")} />

        {isAdmin && <NavItem icon={Shield} label={t("nav.admin")} onClick={() => setLocation("/admin")} />}

        <NavItem icon={UserRound} label={t("nav.profile")} active onClick={() => setLocation("/profile")} />

      </nav>

    </Layout>

  );

}



function MetricCard({

  icon: Icon,

  label,

  value,

}: {

  icon?: ComponentType<{ className?: string }>;

  label: string;

  value: string;

}) {

  return (

    <div className="h-full rounded-2xl border border-white/10 bg-card/60 p-3 text-left">

      <div className="flex items-center gap-2 text-muted-foreground">

        {Icon ? <Icon className="h-4 w-4 text-primary" /> : null}

        <p className="text-[10px] font-bold uppercase tracking-[0.14em]">{label}</p>

      </div>

      <p className="mt-2 break-words text-base font-black text-white">{value}</p>

    </div>

  );

}



function SummaryCard({

  label,

  value,

  positive,

  negative,

}: {

  label: string;

  value: string;

  positive?: boolean;

  negative?: boolean;

}) {

  return (

    <div className="h-full rounded-2xl border border-white/10 bg-card/60 p-3 text-center">

      <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">{label}</p>

      <p className={`mt-2 break-words text-lg font-black ${positive ? "text-emerald-300" : negative ? "text-rose-300" : "text-white"}`}>{value}</p>

    </div>

  );

}



function StatRow({

  label,

  value,

  positive,

  negative,

}: {

  label: string;

  value: string;

  positive?: boolean;

  negative?: boolean;

}) {

  return (

    <div className="flex flex-wrap items-start justify-between gap-2 border-b border-white/5 pb-2 last:border-0 last:pb-0 sm:flex-nowrap sm:items-center">

      <span className="min-w-0 flex-1 text-sm text-muted-foreground">{label}</span>

      <span className={`text-left text-sm font-bold sm:text-right ${positive ? "text-emerald-400" : negative ? "text-rose-400" : "text-white"}`}>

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





