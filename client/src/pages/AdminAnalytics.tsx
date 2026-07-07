import { useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import {
  ArrowLeft,
  BarChart3,
  Gauge,
  House,
  Pickaxe,
  Shield,
  Trophy,
  UserRound,
  Users,
} from "lucide-react";
import type { ComponentType } from "react";

import { Layout } from "@/components/Layout";
import { useAdminStatus } from "@/hooks/use-admin-status";
import { getAdminHeaders } from "@/lib/admin";
import NotFound from "@/pages/not-found";

type AnalyticsUser = {
  uid: string;
  telegramId: string;
  username: string;
  firstName: string;
  points: number;
  tournamentScore: number;
  successRate: number;
  netProfitUsd: number;
  balance: number;
  totalTrades: number;
  openTrades: number;
  verificationStatus: "verified" | "unverified";
  accessStatus: string;
};

type TournamentInsight = {
  id: string;
  title: string;
  status: "active" | "upcoming" | "completed";
  prizePool: string;
  periodLabel: string;
  entryRequirement: string;
  startsAt: string;
  endsAt: string;
  participantsCount: number;
  averageTournamentScore: number;
  averageSuccessRate: number;
  scoringFormula: string;
  leaderboard: AnalyticsUser[];
};

type AdminAnalyticsResponse = {
  summary: {
    eligibleTournamentUsers: number;
    averageTournamentScore: number;
    totalBroadcastFailures: number;
    totalBroadcastSends: number;
    lastBroadcastAt: string;
  };
  users: AnalyticsUser[];
  tournaments: TournamentInsight[];
};

async function fetchAnalytics(): Promise<AdminAnalyticsResponse> {
  const res = await fetch("/api/admin/analytics", { headers: getAdminHeaders() });
  if (!res.ok) throw new Error("Не удалось загрузить аналитику");
  return res.json();
}

function formatDate(value: string): string {
  if (!value) return "Нет данных";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("ru-RU", {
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

function getTournamentStatus(status: TournamentInsight["status"]): string {
  if (status === "active") return "Активный";
  if (status === "upcoming") return "Скоро";
  return "Завершен";
}

export default function AdminAnalytics() {
  const [, setLocation] = useLocation();
  const { isAdmin, requesterId, isLoading: isAdminLoading } = useAdminStatus();
  const analytics = useQuery({
    queryKey: ["/api/admin/analytics", requesterId],
    queryFn: fetchAnalytics,
    enabled: isAdmin,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });

  if (isAdminLoading) {
    return (
      <Layout wide>
        <div className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">
          Проверка доступа...
        </div>
      </Layout>
    );
  }

  if (!isAdmin) {
    return <NotFound />;
  }

  const data = analytics.data;

  return (
    <Layout>
      <div className="relative min-h-screen overflow-y-auto custom-scrollbar px-4 pb-[calc(90px+env(safe-area-inset-bottom))] pt-6">
        <header className="mb-4 flex items-center gap-3">
          <button
            onClick={() => setLocation("/admin")}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-card/70 text-primary"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <h1 className="inline-flex items-center gap-2 font-display text-[1.7rem] font-black uppercase tracking-[0.08em] text-white">
              <Gauge className="h-5 w-5 text-primary" />
              Аналитика
            </h1>
            <p className="mt-1 text-xs uppercase tracking-[0.14em] text-primary">Живые данные по турнирам и трейдерам</p>
          </div>
        </header>

        <section className="grid grid-cols-2 gap-3">
          <MetricCard label="Участников турниров" value={String(data?.summary.eligibleTournamentUsers ?? 0)} />
          <MetricCard label="Средний балл" value={String(data?.summary.averageTournamentScore ?? 0)} />
          <MetricCard label="Успешных отправок" value={String(data?.summary.totalBroadcastSends ?? 0)} />
          <MetricCard label="Ошибок доставки" value={String(data?.summary.totalBroadcastFailures ?? 0)} />
        </section>

        <section className="glass-panel mt-4 rounded-[1.6rem] border border-primary/20 p-4 text-left">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-white">Сводка</h2>
            <button
              onClick={() => analytics.refetch()}
              className="inline-flex h-8 items-center gap-2 rounded-full border border-white/10 bg-card/70 px-3 text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground hover:border-primary/30 hover:text-white"
            >
              Обновить
            </button>
          </div>
          <p className="mt-3 text-sm text-muted-foreground">
            Последняя рассылка: {formatDate(data?.summary.lastBroadcastAt ?? "")}
          </p>
          <p className="mt-2 text-sm text-muted-foreground">
            Формула турнира: прибыль * 1.65 + винрейт * 8.5 + сделки * 2.25 + победы * 5 - поражения * 2.75 + бонус за
            баланс
          </p>
        </section>

        <section className="glass-panel mt-4 rounded-[1.6rem] border border-white/10 p-4 text-left">
          <div className="inline-flex items-center gap-2">
            <Users className="h-4 w-4 text-primary" />
            <h2 className="text-base font-bold text-white">Топ трейдеров</h2>
          </div>
          <div className="mt-4 space-y-2">
            {(data?.users ?? []).slice(0, 12).map((user, index) => (
              <div key={user.uid} className="rounded-2xl border border-white/10 bg-card/60 p-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-white">
                      #{index + 1} {user.username}
                    </p>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      UID {user.uid} · {user.totalTrades} сделок · {user.successRate}% побед
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-black text-primary">{user.tournamentScore}</p>
                    <p className="mt-1 text-[11px] text-muted-foreground">турнирные очки</p>
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2 text-[11px] text-muted-foreground">
                  <span>Очки {user.points}</span>
                  <span>Баланс {formatMoney(user.balance)}</span>
                  <span>Чистая {formatMoney(user.netProfitUsd)}</span>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="glass-panel mt-4 rounded-[1.6rem] border border-white/10 p-4 text-left">
          <div className="inline-flex items-center gap-2">
            <Trophy className="h-4 w-4 text-primary" />
            <h2 className="text-base font-bold text-white">Разбор турниров</h2>
          </div>
          <div className="mt-4 space-y-4">
            {(data?.tournaments ?? []).map((item) => (
              <article key={item.id} className="rounded-[1.4rem] border border-white/10 bg-card/60 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[11px] uppercase tracking-[0.14em] text-primary">{item.periodLabel}</p>
                    <h3 className="mt-1 text-base font-bold text-white">{item.title}</h3>
                    <p className="mt-2 text-sm text-muted-foreground">
                      {getTournamentStatus(item.status)} · {item.prizePool}
                    </p>
                  </div>
                  <div className="text-right text-[11px] text-muted-foreground">
                    <p>{item.participantsCount} участников</p>
                    <p className="mt-1">{item.averageSuccessRate}% побед</p>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2">
                  <MiniLine label="Старт" value={formatDate(item.startsAt)} />
                  <MiniLine label="Финиш" value={formatDate(item.endsAt)} />
                  <MiniLine label="Средний балл" value={String(item.averageTournamentScore)} />
                  <MiniLine label="Условия" value={item.entryRequirement} />
                </div>

                <div className="mt-3 rounded-2xl border border-primary/15 bg-primary/5 p-3">
                  <p className="text-[11px] uppercase tracking-[0.12em] text-primary">Текущий рейтинг</p>
                  <div className="mt-2 space-y-2">
                    {item.leaderboard.length > 0 ? (
                      item.leaderboard.map((user, index) => (
                        <div key={`${item.id}-${user.uid}`} className="flex items-center justify-between gap-3 text-sm">
                          <p className="text-white">
                            #{index + 1} {user.username}
                          </p>
                          <p className="text-muted-foreground">
                            очки {user.tournamentScore} · чистая {formatMoney(user.netProfitUsd)}
                          </p>
                        </div>
                      ))
                    ) : (
                      <p className="text-sm text-muted-foreground">Для завершенного турнира живой рейтинг не рассчитывается.</p>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>

        {analytics.isLoading && <p className="mt-4 text-sm text-muted-foreground">Загрузка аналитики...</p>}
        {analytics.isError && (
          <button
            onClick={() => analytics.refetch()}
            className="mt-4 rounded-xl border border-primary/35 px-4 py-2 text-sm font-bold text-primary"
          >
            Ошибка загрузки. Повторить
          </button>
        )}
      </div>

      <nav className="app-nav">
        <NavItem icon={House} label="Главная" onClick={() => setLocation("/dashboard")} />
        <NavItem icon={BarChart3} label="Сигналы" onClick={() => setLocation("/signals")} />
        <NavItem icon={Pickaxe} label="Гермеса" onClick={() => setLocation("/mine")} />
        <NavItem icon={Trophy} label="Турниры" onClick={() => setLocation("/tournaments")} />
        <NavItem icon={Shield} label="Админ" active onClick={() => setLocation("/admin")} />
        <NavItem icon={UserRound} label="Профиль" onClick={() => setLocation("/profile")} />
      </nav>
    </Layout>
  );
}

function MetricCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-card/60 p-3">
      <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">{label}</p>
      <p className="mt-2 text-lg font-black text-white">{value}</p>
    </div>
  );
}

function MiniLine({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-white/10 bg-card/60 px-3 py-2 text-left">
      <p className="text-[10px] uppercase tracking-[0.14em] text-muted-foreground">{label}</p>
      <p className="mt-1 text-xs text-white">{value}</p>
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


