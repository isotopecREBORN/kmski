import { useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { Layout } from "@/components/Layout";
import { api } from "@shared/routes";
import { ArrowLeft, ChevronRight, Medal, UserRound, Wallet } from "lucide-react";
import { useI18n } from "@/lib/i18n";

type LeaderboardRow = {
  rank: number;
  uid: string;
  username: string;
  balance: number;
  verificationStatus: "verified" | "unverified";
};

type LeaderboardResponse = {
  dateKey: string;
  timezone: string;
  totalUsers: number;
  users: LeaderboardRow[];
};

async function fetchLeaderboard(): Promise<LeaderboardResponse> {
  const res = await fetch(api.leaderboard.list.path);
  if (!res.ok) {
    throw new Error("Failed to load leaderboard");
  }
  return res.json();
}

export default function Leaderboard() {
  const [, setLocation] = useLocation();
  const { t } = useI18n();
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: [api.leaderboard.list.path],
    queryFn: fetchLeaderboard,
    refetchOnWindowFocus: false,
    staleTime: 60_000,
  });

  return (
    <Layout>
      <div className="relative min-h-screen overflow-y-auto custom-scrollbar px-4 pb-6 pt-6">
        <header className="mb-4 flex items-center gap-3">
          <button
            onClick={() => setLocation("/dashboard")}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-card/70 text-primary"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <h1 className="font-display text-[1.7rem] font-black uppercase tracking-[0.08em] text-white">
            {t("leaderboard.title")}
          </h1>
        </header>

        <section className="glass-panel rounded-2xl border border-primary/20 p-4 text-left">
          <p className="text-xs uppercase tracking-[0.12em] text-muted-foreground">
            {t("leaderboard.updateDaily")}
          </p>
          <p className="mt-2 text-sm text-white">
            {t("leaderboard.date")}: <span className="font-bold text-primary">{data?.dateKey ?? "-"}</span>
          </p>
          <p className="mt-1 text-sm text-white">
            {t("leaderboard.participants")}: <span className="font-bold">{data?.totalUsers ?? 0}</span>
          </p>
        </section>

        {isLoading && <p className="mt-6 text-sm text-muted-foreground">{t("leaderboard.loading")}</p>}
        {isError && (
          <div className="mt-6">
            <p className="text-sm text-rose-300">{t("leaderboard.errorTitle")}</p>
            <button onClick={() => refetch()} className="mt-2 rounded-xl border border-primary/30 px-3 py-2 text-xs font-bold text-primary">
              {t("common.retry")}
            </button>
          </div>
        )}

        <div className="mt-4 space-y-3">
          {data?.users?.map((user) => (
            <button
              key={user.uid}
              onClick={() => setLocation(`/leaderboard/${user.uid}`)}
              className="glass-panel flex w-full items-center justify-between rounded-2xl border border-white/10 p-3 text-left transition-all hover:border-primary/30"
            >
              <div className="flex items-center gap-3">
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-primary/30 bg-primary/10 text-primary">
                  {user.rank <= 3 ? <Medal className="h-4 w-4" /> : <UserRound className="h-4 w-4" />}
                </div>
                <div>
                  <p className="text-sm font-bold text-white">
                    #{user.rank} {user.username}
                  </p>
                  <p className="text-xs text-muted-foreground">UID: {user.uid}</p>
                </div>
              </div>

              <div className="text-right">
                <p className="inline-flex items-center gap-1 text-xs font-bold text-emerald-400">
                  <Wallet className="h-3.5 w-3.5" />
                  ${user.balance.toFixed(2)}
                </p>
                <p className="mt-1 text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                  {user.verificationStatus === "verified" ? t("leaderboard.verified") : t("leaderboard.unverified")}
                </p>
              </div>

              <ChevronRight className="ml-2 h-4 w-4 text-muted-foreground" />
            </button>
          ))}
        </div>
      </div>
    </Layout>
  );
}
