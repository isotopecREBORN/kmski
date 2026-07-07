import { useMemo, useState } from "react";
import { useLocation } from "wouter";
import { motion } from "framer-motion";
import {
  BarChart3,
  ClipboardCheck,
  Coins,
  House,
  Pickaxe,
  RefreshCcw,
  Shield,
  Sparkles,
  Store,
  Trophy,
  UserRound,
  Wallet,
} from "lucide-react";
import type { ComponentType } from "react";

import { Layout } from "@/components/Layout";
import { useAdminStatus } from "@/hooks/use-admin-status";
import { useI18n } from "@/lib/i18n";
import { useMarketItems, useMarketPurchase } from "@/hooks/use-market";
import { useExchangePoints, useRewardsSummary } from "@/hooks/use-rewards";
import { getAdminHeaders } from "@/lib/admin";

const appear = {
  hidden: { opacity: 0, y: 16 },
  show: { opacity: 1, y: 0 },
};

function getMarketTypeLabel(type: "balance" | "perk" | "cosmetic"): string {
  if (type === "balance") return "Баланс";
  if (type === "perk") return "Привилегия";
  return "Косметика";
}

function getBadgeLabel(badge?: string): string {
  if (!badge) return "";
  if (badge === "VIP") return "ВИП";
  if (badge === "PRO") return "ПРО";
  if (badge === "NEON") return "НЕОН";
  return badge;
}

function getLocalizedItemContent(itemId: string, t: (key: string) => string) {
  switch (itemId) {
    case "balance-10":
      return { title: t("market.items.balance10.title"), description: t("market.items.balance10.description") };
    case "balance-20":
      return { title: t("market.items.balance20.title"), description: t("market.items.balance20.description") };
    case "balance-25":
      return { title: t("market.items.balance25.title"), description: t("market.items.balance25.description") };
    case "balance-50":
      return { title: t("market.items.balance50.title"), description: t("market.items.balance50.description") };
    case "balance-75":
      return { title: t("market.items.balance75.title"), description: t("market.items.balance75.description") };
    case "balance-100":
      return { title: t("market.items.balance100.title"), description: t("market.items.balance100.description") };
    case "balance-200":
      return { title: t("market.items.balance200.title"), description: t("market.items.balance200.description") };
    case "vip-signals-7d":
      return { title: t("market.items.vipSignals7d.title"), description: t("market.items.vipSignals7d.description") };
    case "tournament-pass":
      return { title: t("market.items.tournamentPass.title"), description: t("market.items.tournamentPass.description") };
    case "profile-badge":
      return { title: t("market.items.profileBadge.title"), description: t("market.items.profileBadge.description") };
    default:
      return { title: "", description: "" };
  }
}

type WithdrawNotice = {
  type: "success" | "error";
  text: string;
};

export default function Market() {
  const [, setLocation] = useLocation();
  const { isAdmin } = useAdminStatus();
  const { t } = useI18n();
  const rewards = useRewardsSummary();
  const market = useMarketItems();
  const purchase = useMarketPurchase();
  const exchange = useExchangePoints();
  const pointsPerUsd = rewards.data?.pointsPerUsd ?? 100;

  const maxPoints = Math.max(0, rewards.data?.points ?? 0);
  const [exchangePoints, setExchangePoints] = useState(pointsPerUsd);
  const safeExchangePoints = Math.min(exchangePoints, maxPoints);
  const exchangeUsd = useMemo(() => safeExchangePoints / pointsPerUsd, [safeExchangePoints, pointsPerUsd]);

  const maxWithdrawUsd = Math.max(0, rewards.data?.bonusBalance ?? 0);
  const [withdrawAmount, setWithdrawAmount] = useState(10);
  const [withdrawNotice, setWithdrawNotice] = useState<WithdrawNotice | null>(null);
  const [withdrawPending, setWithdrawPending] = useState(false);
  const safeWithdrawAmount = Number.isFinite(withdrawAmount) ? Math.max(0, withdrawAmount) : 0;

  const requestWithdrawal = async () => {
    setWithdrawNotice(null);
    if (safeWithdrawAmount <= 0) {
      setWithdrawNotice({ type: "error", text: t("market.enterWithdraw") });
      return;
    }
    setWithdrawPending(true);
    try {
      const res = await fetch("/api/withdrawals/request", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAdminHeaders() },
        body: JSON.stringify({ amountUsd: safeWithdrawAmount }),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(payload.message || "Не удалось создать заявку на вывод");
      }
      setWithdrawNotice({ type: "success", text: t("market.withdrawalCreated") });
      await rewards.refetch();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Не удалось создать заявку на вывод";
      setWithdrawNotice({ type: "error", text: message });
    } finally {
      setWithdrawPending(false);
    }
  };

  const inventory = rewards.data?.inventory ?? [];
  const inventoryItems = useMemo(() => {
    const marketItems = market.data?.items ?? [];
    return inventory.map((entry) => ({
      ...entry,
      item: marketItems.find((item) => item.id === entry.itemId),
    }));
  }, [inventory, market.data?.items]);

  return (
    <Layout>
      <div className="page-fade-in relative flex min-h-screen flex-col overflow-x-hidden overflow-y-auto custom-scrollbar px-4 pb-[calc(84px+env(safe-area-inset-bottom))] pt-7 sm:px-6">
        <motion.header initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1 text-left">
            <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-primary">Неоновый маркет</p>
            <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-primary">{t("market.kicker")}</p>
            <h1 className="mt-2 inline-flex flex-wrap items-center gap-2 font-display text-[1.8rem] font-black uppercase tracking-[0.08em] text-white sm:text-[2rem]">
              <Store className="h-6 w-6 text-primary" />
              {t("market.title")}
            </h1>
            <p className="mt-2 max-w-[28rem] text-sm leading-6 text-muted-foreground">
              {t("market.description")}
            </p>
          </div>

          <button
            onClick={() => rewards.refetch()}
            disabled={rewards.isFetching}
            className="inline-flex h-10 shrink-0 items-center gap-2 rounded-2xl border border-white/10 bg-card/70 px-3 text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground hover:border-primary/30 hover:text-white disabled:opacity-60"
          >
            <RefreshCcw className={`h-3.5 w-3.5 ${rewards.isFetching ? "animate-spin" : ""}`} />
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
              {t("market.walletKicker")}
            </div>
            <h2 className="mt-4 text-xl font-black text-white">{t("market.balanceTitle")}</h2>
            <p className="mt-2 max-w-[28rem] text-sm leading-6 text-muted-foreground">
              {t("market.balanceDescription")}
            </p>

            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
              <MetaCard label={t("market.pointsLabel")} value={String(rewards.data?.points ?? 0)} icon={Trophy} />
              <MetaCard label={t("profile.balance")} value={`$${(rewards.data?.bonusBalance ?? 0).toFixed(2)}`} icon={Wallet} />
              <MetaCard label={t("market.rate")} value={`${pointsPerUsd} / $1`} icon={Coins} />
            </div>
          </div>
        </motion.section>

        <motion.section
          variants={appear}
          initial="hidden"
          animate="show"
          transition={{ delay: 0.06, duration: 0.3 }}
          className="glass-panel mt-4 rounded-[1.8rem] border border-white/10 p-4 text-left"
        >
          <div className="flex items-center gap-2">
            <Coins className="h-4 w-4 text-primary" />
            <p className="text-sm font-black text-white">{t("market.exchangeTitle")}</p>
          </div>
          <p className="mt-2 text-sm text-muted-foreground">
            {t("market.exchangeDescription").replaceAll("{rate}", String(pointsPerUsd))}
          </p>

          <div className="mt-4 space-y-3">
            <div className="rounded-2xl border border-white/10 bg-card/70 p-3">
              <label className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">{t("market.pointsLabel")}</label>
              <input
                type="number"
                min={pointsPerUsd}
                max={maxPoints}
                step={pointsPerUsd}
                value={safeExchangePoints}
                onChange={(event) => setExchangePoints(Math.max(pointsPerUsd, Number(event.target.value)))}
                className="mt-2 w-full bg-transparent text-lg font-black text-white outline-none"
              />
              <input
                type="range"
                min={pointsPerUsd}
                max={Math.max(pointsPerUsd, maxPoints)}
                step={pointsPerUsd}
                value={safeExchangePoints}
                onChange={(event) => setExchangePoints(Number(event.target.value))}
                className="mt-3 w-full accent-primary"
              />
            </div>
            <div className="flex items-center justify-between rounded-2xl border border-white/10 bg-card/60 px-4 py-3 text-sm">
              <span className="text-muted-foreground">{t("market.youGet")}</span>
              <span className="font-bold text-white">${exchangeUsd.toFixed(2)}</span>
            </div>
            <button
              onClick={() => exchange.mutate(safeExchangePoints)}
              disabled={exchange.isPending || safeExchangePoints < pointsPerUsd || safeExchangePoints > maxPoints}
              className="w-full rounded-2xl border border-primary/40 bg-primary/15 px-4 py-3 text-sm font-black uppercase tracking-[0.1em] text-primary disabled:opacity-50"
            >
              {exchange.isPending ? t("market.exchangePending") : t("market.exchange")}
            </button>
          </div>
        </motion.section>

        <motion.section
          variants={appear}
          initial="hidden"
          animate="show"
          transition={{ delay: 0.09, duration: 0.3 }}
          className="glass-panel mt-4 rounded-[1.8rem] border border-white/10 p-4 text-left"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <Wallet className="h-4 w-4 text-primary" />
                <p className="text-sm font-black text-white">{t("market.withdrawTitle")}</p>
              </div>
              <p className="mt-2 text-sm text-muted-foreground">
                {t("market.withdrawDescription")}
              </p>
            </div>
            <span className="rounded-full border border-primary/35 bg-primary/12 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-primary">
              {t("market.window")}
            </span>
          </div>

          <div className="mt-4 grid gap-3 md:grid-cols-[1fr_auto]">
            <div className="rounded-2xl border border-white/10 bg-card/70 p-3">
              <label className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">{t("market.amountLabel")}</label>
              <input
                type="number"
                min={1}
                step={1}
                value={withdrawAmount}
                onChange={(event) => {
                  setWithdrawAmount(Number(event.target.value));
                  if (withdrawNotice) {
                    setWithdrawNotice(null);
                  }
                }}
                className="mt-2 w-full bg-transparent text-lg font-black text-white outline-none"
              />
              <p className="mt-2 text-[11px] text-muted-foreground">{t("market.availableToWithdraw")}: ${maxWithdrawUsd.toFixed(2)}</p>
            </div>
            <button
              onClick={() => void requestWithdrawal()}
              disabled={withdrawPending || safeWithdrawAmount <= 0 || safeWithdrawAmount > maxWithdrawUsd}
              className="w-full rounded-2xl border border-primary/40 bg-primary/15 px-4 py-3 text-xs font-black uppercase tracking-[0.12em] text-primary disabled:opacity-50 md:w-auto"
            >
              {withdrawPending ? t("market.sending") : t("market.withdrawAction")}
            </button>
          </div>

          {withdrawNotice ? (
            <p className={`mt-3 text-sm ${withdrawNotice.type === "success" ? "text-primary" : "text-rose-300"}`}>
              {withdrawNotice.text}
            </p>
          ) : null}
        </motion.section>

        <motion.section
          variants={appear}
          initial="hidden"
          animate="show"
          transition={{ delay: 0.12, duration: 0.3 }}
          className="mt-4 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-black text-white">{t("market.catalogTitle")}</p>
            <span className="text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
              {market.data?.items.length ?? 0} {t("market.positions")}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {market.data?.items.map((item) => {
              const disabled = (rewards.data?.points ?? 0) < item.pricePoints || purchase.isPending;
              const localized = getLocalizedItemContent(item.id, t);
              return (
                <div key={item.id} className="glass-panel rounded-[1.6rem] border border-white/10 p-4 text-left">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-primary">
                        {item.type === "balance" ? t("market.typeBalance") : item.type === "perk" ? t("market.typePerk") : t("market.typeCosmetic")}
                      </p>
                      <h3 className="mt-2 text-lg font-black text-white">{localized.title || item.title}</h3>
                      <p className="mt-2 text-sm leading-6 text-muted-foreground">{localized.description || item.description}</p>
                    </div>
                    {item.badge ? (
                      <span className="rounded-full border border-primary/40 bg-primary/12 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-primary">
                        {getBadgeLabel(item.badge)}
                      </span>
                    ) : null}
                  </div>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                    <span className="text-sm font-bold text-white">{item.pricePoints} {t("market.pointsLabel").toLowerCase()}</span>
                    <button
                      onClick={() => purchase.mutate(item.id)}
                      disabled={disabled}
                      className={`rounded-full px-3 py-2 text-xs font-bold uppercase tracking-[0.12em] ${
                        disabled ? "border border-white/10 text-muted-foreground" : "border border-primary/40 bg-primary/15 text-primary"
                      }`}
                    >
                      {disabled ? t("tasks.unavailable") : t("market.buy")}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </motion.section>

        <motion.section
          variants={appear}
          initial="hidden"
          animate="show"
          transition={{ delay: 0.16, duration: 0.3 }}
          className="glass-panel mt-4 rounded-[1.8rem] border border-white/10 p-4 text-left"
        >
          <p className="text-sm font-black text-white">{t("market.ownedTitle")}</p>
          {inventoryItems.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">{t("market.ownedEmpty")}</p>
          ) : (
            <div className="mt-4 space-y-2">
              {inventoryItems.map((entry) => (
                <div key={entry.itemId} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-card/60 px-3 py-2 text-sm">
                  <span className="text-white">{(entry.item && getLocalizedItemContent(entry.item.id, t).title) || entry.item?.title || entry.itemId}</span>
                  <span className="text-primary">x{entry.count}</span>
                </div>
              ))}
            </div>
          )}
        </motion.section>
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


