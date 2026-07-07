import { useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import {
  ArrowRight,
  BarChart3,
  ClipboardCheck,
  GraduationCap,
  House,
  ListChecks,
  Newspaper,
  Pickaxe,
  Sparkles,
  Shield,
  Trophy,
  UserRound,
  Wallet,
} from "lucide-react";
import type { ComponentType } from "react";

import { Layout } from "@/components/Layout";
import { useAdminStatus } from "@/hooks/use-admin-status";
import { useProfileSummary } from "@/hooks/use-profile";
import { useRewardsSummary } from "@/hooks/use-rewards";
import { useI18n } from "@/lib/i18n";

type Tournament = {
  id: string;
  title: string;
  status: "active" | "upcoming" | "completed";
  prizePool: string;
  periodLabel: string;
  startsAt: string;
};

const appear = {
  hidden: { opacity: 0, y: 16 },
  show: { opacity: 1, y: 0 },
};

async function fetchTournaments(): Promise<{ items: Tournament[] }> {
  const res = await fetch("/api/tournaments");
  if (!res.ok) throw new Error("Failed to load tournaments");
  return res.json();
}

export default function Dashboard() {
  const [, setLocation] = useLocation();
  const { isAdmin } = useAdminStatus();
  const profile = useProfileSummary();
  const rewards = useRewardsSummary();
  const { t } = useI18n();
  const tournaments = useQuery({
    queryKey: ["/api/tournaments", "dashboard"],
    queryFn: fetchTournaments,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });

  const activeOrUpcoming =
    tournaments.data?.items.find((item) => item.status === "active") ??
    tournaments.data?.items.find((item) => item.status === "upcoming");
  const dashboardActions = [
    { icon: Newspaper, title: t("dashboard.news"), path: "/news" },
    { icon: GraduationCap, title: t("dashboard.education"), path: "/education" },
    { icon: ListChecks, title: t("dashboard.profile"), path: "/profile" },
    { icon: ClipboardCheck, title: t("dashboard.tasks"), path: "/tasks" },
    { icon: Wallet, title: t("dashboard.market"), path: "/market" },
    { icon: Sparkles, title: t("dashboard.game"), path: "/game" },
  ];

  return (
    <Layout>
      <div className="page-fade-in relative flex min-h-screen flex-col overflow-x-hidden overflow-y-auto custom-scrollbar px-4 pb-[calc(84px+env(safe-area-inset-bottom))] pt-7 sm:px-6">
        <motion.header initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} className="mb-5 text-center">
          <h1 className="font-display text-[1.8rem] font-black uppercase tracking-[0.12em] text-white sm:text-[2rem]">
            KAMSKI <span className="text-primary neon-text">TRADE</span>
          </h1>
        </motion.header>

        <motion.section
          variants={appear}
          initial="hidden"
          animate="show"
          transition={{ duration: 0.35 }}
          className="glass-panel relative rounded-[1.8rem] border border-primary/20 px-5 py-5"
        >
          <div className="pointer-events-none absolute -right-10 -top-10 h-24 w-24 rounded-full bg-primary/10 blur-2xl" />
          <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-muted-foreground">{t("dashboard.points")}</p>

          <div className="mt-3 flex items-center justify-center gap-2">
            <Wallet className="h-4 w-4 text-primary" />
            <span className="font-display text-3xl font-black leading-none text-white">
              {rewards.data ? rewards.data.points : "..."}
            </span>
            <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">{t("dashboard.pointsSuffix")}</span>
          </div>

          {profile.data?.uid ? (
            <p className="mt-3 text-center text-xs font-semibold uppercase tracking-[0.16em] text-primary">
              UID {profile.data.uid}
            </p>
          ) : null}
        </motion.section>

        <motion.section
          variants={appear}
          initial="hidden"
          animate="show"
          transition={{ delay: 0.08, duration: 0.35 }}
          className="mt-4 grid grid-cols-2 gap-3 min-[390px]:grid-cols-3"
        >
          {dashboardActions.map((action) => (
            <ActionCard key={action.path} icon={action.icon} title={action.title} onClick={() => setLocation(action.path)} />
          ))}
        </motion.section>

        <motion.button
          variants={appear}
          initial="hidden"
          animate="show"
          transition={{ delay: 0.12, duration: 0.35 }}
          onClick={() => setLocation("/leaderboard")}
          className="glass-panel mt-4 inline-flex w-full items-center justify-between rounded-2xl border border-primary/25 px-4 py-3 text-left"
        >
          <span className="inline-flex min-w-0 items-center gap-2 text-sm font-bold text-white">
            <Trophy className="h-4 w-4 text-primary" />
            {t("dashboard.topTraders")}
          </span>
          <ArrowRight className="h-4 w-4 text-primary" />
        </motion.button>

        <motion.button
          variants={appear}
          initial="hidden"
          animate="show"
          transition={{ delay: 0.16, duration: 0.35 }}
          onClick={() => setLocation("/tournaments")}
          className="glass-panel mt-5 relative overflow-hidden rounded-[1.8rem] border border-primary/20 p-5 text-left"
        >
          <div className="pointer-events-none absolute -right-16 -top-6 h-40 w-44 rotate-12 bg-primary/10 blur-2xl" />

          <div className="relative z-10">
            <div className="inline-flex items-center gap-2 rounded-full border border-primary/35 bg-primary/12 px-3 py-1.5 text-[11px] font-bold text-primary">
              <Trophy className="h-4 w-4" />
              {activeOrUpcoming?.status === "active" ? t("dashboard.activeTournament") : t("dashboard.upcomingTournament")}
            </div>

            <p className="mt-4 text-xl font-black text-white">
              {activeOrUpcoming?.title ?? t("dashboard.tournamentSoon")}
            </p>

            <p className="mt-2 text-sm text-muted-foreground">
              {activeOrUpcoming?.prizePool
                ? `${t("dashboard.prizePool")} ${activeOrUpcoming.prizePool}`
                : t("dashboard.followUpdates")}
            </p>

            <p className="mt-2 text-xs uppercase tracking-[0.2em] text-muted-foreground">
              {activeOrUpcoming?.periodLabel ?? t("dashboard.soon")}
            </p>

            <span className="mt-6 flex w-full items-center justify-between rounded-2xl border border-white/10 bg-white/95 px-5 py-3 text-xs font-black uppercase tracking-[0.14em] text-black transition-all hover:bg-primary">
              {t("dashboard.openTournamentCenter")}
              <ArrowRight className="h-4 w-4" />
            </span>
          </div>
        </motion.button>
      </div>

      <nav className="app-nav">
        <NavItem icon={House} label={t("nav.home")} active onClick={() => setLocation("/dashboard")} />
        <NavItem icon={BarChart3} label={t("nav.signals")} onClick={() => setLocation("/signals")} />
        <NavItem icon={Pickaxe} label={t("nav.hermes")} onClick={() => setLocation("/mine")} />
        <NavItem icon={ClipboardCheck} label={t("nav.copytrading")} onClick={() => setLocation("/copytrading")} />
        {isAdmin ? <NavItem icon={Shield} label={t("nav.admin")} onClick={() => setLocation("/admin")} /> : null}
        <NavItem icon={UserRound} label={t("nav.profile")} onClick={() => setLocation("/profile")} />
      </nav>
    </Layout>
  );
}

function ActionCard({
  icon: Icon,
  title,
  onClick,
}: {
  icon: ComponentType<{ className?: string }>;
  title: string;
  onClick?: () => void;
}) {
  return (
    <motion.button
      whileTap={{ scale: 0.98 }}
      onClick={onClick}
      className="glass-panel dashboard-action-card min-h-[96px] rounded-[1.35rem] border border-white/10 px-2 py-3 text-center transition-all hover:-translate-y-0.5 hover:border-primary/30 min-[390px]:min-h-[104px]"
    >
      <div className="mx-auto mb-2.5 flex h-9 w-9 items-center justify-center rounded-xl border border-primary/25 bg-primary/10">
        <Icon className="h-4 w-4 text-primary" />
      </div>

      <span className="block truncate whitespace-nowrap px-1 text-[9px] font-semibold leading-none text-white min-[390px]:text-[10px]">
        {title}
      </span>
    </motion.button>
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
