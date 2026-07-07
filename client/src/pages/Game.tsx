import { useMemo, useState } from "react";
import { useLocation } from "wouter";
import { motion } from "framer-motion";
import {
  ArrowDown,
  ArrowUp,
  BarChart3,
  ClipboardCheck,
  Dice5,
  House,
  Pickaxe,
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
import { usePlayDiceGame } from "@/hooks/use-game";
import { useRewardsSummary } from "@/hooks/use-rewards";

type DiceChoice = "high" | "low";

type DiceResult = {
  roll: number;
  win: boolean;
  delta: number;
  stake: number;
  choice: DiceChoice;
  points: number;
  cooldownMs: number;
};

const appear = {
  hidden: { opacity: 0, y: 16 },
  show: { opacity: 1, y: 0 },
};

const quickStakes = [10, 25, 50, 100, 250];

export default function Game() {
  const [, setLocation] = useLocation();
  const { isAdmin } = useAdminStatus();
  const { t } = useI18n();
  const rewards = useRewardsSummary();
  const playDice = usePlayDiceGame();

  const [stake, setStake] = useState(25);
  const [choice, setChoice] = useState<DiceChoice>("high");
  const [lastResult, setLastResult] = useState<DiceResult | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const balance = rewards.data?.points ?? 0;
  const insufficient = stake > balance;

  const payoutLabel = useMemo(() => {
    if (!Number.isFinite(stake) || stake <= 0) return "-";
    return `+/-${stake} ${t("game.pointsUnit")}`;
  }, [stake, t]);

  async function handlePlay() {
    if (playDice.isPending) return;
    setErrorMessage(null);
    try {
      const result = await playDice.mutateAsync({ stake, choice });
      setLastResult({
        roll: result.roll,
        win: result.win,
        delta: result.delta,
        stake: result.stake,
        choice: result.choice,
        points: result.points,
        cooldownMs: result.cooldownMs,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : t("game.failedRoll");
      const localized =
        message.includes("Слишком часто")
          ? t("game.errors.cooldown")
          : message.includes("Недостаточно баллов")
            ? t("game.errors.notEnoughPoints")
            : message.includes("ниже минимального")
              ? t("game.errors.stakeTooLow")
              : message.includes("превышает допустимый")
                ? t("game.errors.stakeTooHigh")
                : message.includes("Некорректная ставка")
                  ? t("game.errors.invalidStake")
                  : message;
      setErrorMessage(localized);
    }
  }

  return (
    <Layout>
      <div className="page-fade-in relative flex min-h-screen flex-col overflow-x-hidden overflow-y-auto custom-scrollbar px-4 pb-[calc(84px+env(safe-area-inset-bottom))] pt-7 sm:px-6">
        <motion.header initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="text-left">
          <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-primary">{t("game.kicker")}</p>
          <h1 className="mt-2 font-display text-[2rem] font-black uppercase tracking-[0.08em] text-white">{t("game.title")}</h1>
          <p className="mt-2 max-w-[28rem] text-sm leading-6 text-muted-foreground">
            {t("game.description")}
          </p>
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
              <Dice5 className="h-3.5 w-3.5" />
              {t("game.table")}
            </div>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <MetaCard label={t("profile.balance")} value={`${balance}`} icon={Wallet} />
              <MetaCard label={t("game.potential")} value={payoutLabel} icon={Sparkles} />
              <MetaCard label={t("game.stake")} value={`${stake}`} icon={Trophy} />
            </div>
          </div>
        </motion.section>

        <motion.section
          variants={appear}
          initial="hidden"
          animate="show"
          transition={{ delay: 0.04, duration: 0.3 }}
          className="glass-panel mt-4 rounded-[1.8rem] border border-white/10 p-4 text-left"
        >
          <div className="flex flex-col gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-muted-foreground">{t("game.stakeLabel")}</p>
              <div className="mt-2 flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  step={1}
                  value={Number.isFinite(stake) ? stake : 0}
                  onChange={(event) => setStake(Math.max(0, Math.floor(Number(event.target.value))))}
                  className="w-full rounded-2xl border border-white/10 bg-card/70 px-3 py-2 text-sm font-semibold text-white outline-none focus:border-primary/40"
                />
                <span className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">{t("game.pointsUnit")}</span>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {quickStakes.map((value) => (
                  <button
                    key={value}
                    onClick={() => setStake(value)}
                    className="rounded-full border border-white/10 bg-card/70 px-3 py-1.5 text-xs font-bold uppercase tracking-[0.12em] text-muted-foreground hover:border-primary/30 hover:text-white"
                  >
                    {value}
                  </button>
                ))}
                <button
                  onClick={() => setStake(Math.max(1, Math.floor(balance)))}
                  className="rounded-full border border-primary/30 bg-primary/10 px-3 py-1.5 text-xs font-bold uppercase tracking-[0.12em] text-primary"
                >
                  {t("game.allBalance")}
                </button>
              </div>
            </div>

            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-muted-foreground">{t("game.range")}</p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <button
                  onClick={() => setChoice("low")}
                  className={`flex items-center justify-center gap-2 rounded-2xl border px-3 py-2 text-xs font-bold uppercase tracking-[0.14em] transition-all ${
                    choice === "low"
                      ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-200"
                      : "border-white/10 bg-card/70 text-muted-foreground"
                  }`}
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                  {t("game.low")} (1-3)
                </button>
                <button
                  onClick={() => setChoice("high")}
                  className={`flex items-center justify-center gap-2 rounded-2xl border px-3 py-2 text-xs font-bold uppercase tracking-[0.14em] transition-all ${
                    choice === "high"
                      ? "border-rose-400/40 bg-rose-500/15 text-rose-200"
                      : "border-white/10 bg-card/70 text-muted-foreground"
                  }`}
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                  {t("game.high")} (4-6)
                </button>
              </div>
            </div>

            <button
              onClick={handlePlay}
              disabled={playDice.isPending || stake <= 0 || insufficient}
              className="rounded-full border border-primary/40 bg-primary/15 px-4 py-3 text-sm font-black uppercase tracking-[0.12em] text-primary disabled:opacity-50"
            >
              {insufficient ? t("game.notEnough") : playDice.isPending ? t("game.rolling") : t("game.roll")}
            </button>
          </div>
        </motion.section>

        {lastResult && (
          <motion.section
            variants={appear}
            initial="hidden"
            animate="show"
            transition={{ delay: 0.06, duration: 0.3 }}
            className="glass-panel mt-4 rounded-[1.8rem] border border-white/10 p-4 text-left"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-muted-foreground">{t("game.lastRoll")}</p>
                <p className="mt-2 text-2xl font-black text-white">{t("game.rolled")} {lastResult.roll}</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {t("game.choice")}: {lastResult.choice === "high" ? t("game.high") : t("game.low")} · {t("game.stake")} {lastResult.stake}
                </p>
              </div>
              <div className={`w-full rounded-2xl border px-4 py-3 text-center sm:w-auto ${lastResult.win ? "border-emerald-400/40 bg-emerald-500/10" : "border-rose-400/40 bg-rose-500/10"}`}>
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-muted-foreground">{t("game.result")}</p>
                <p className={`mt-2 text-xl font-black ${lastResult.win ? "text-emerald-200" : "text-rose-200"}`}>
                  {lastResult.win ? `+${lastResult.delta}` : lastResult.delta}
                </p>
              </div>
            </div>
          </motion.section>
        )}

        {errorMessage && (
          <motion.div
            variants={appear}
            initial="hidden"
            animate="show"
            className="glass-panel mt-4 rounded-[1.6rem] border border-rose-400/25 bg-rose-500/10 p-4"
          >
            <p className="text-sm font-semibold text-rose-100">{t("game.stakeError")}</p>
            <p className="mt-1 text-sm text-rose-200/80">{errorMessage}</p>
          </motion.div>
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
