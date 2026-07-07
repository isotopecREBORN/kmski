import { useMemo, useState } from "react";
import { useLocation } from "wouter";
import { Layout } from "@/components/Layout";
import { useAdminStatus } from "@/hooks/use-admin-status";
import { useI18n } from "@/lib/i18n";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  BarChart3,
  ClipboardCheck,
  House,
  Pickaxe,
  Shield,
  Scale,
  UserRound,
} from "lucide-react";
import type { ComponentType } from "react";

type RiskLevel = {
  level: string;
  percentLabel: string;
  percentValue: number;
};

const levels: RiskLevel[] = [
  { level: "1 ступень", percentLabel: "1%", percentValue: 1 },
  { level: "2 ступень", percentLabel: "1.5%", percentValue: 1.5 },
  { level: "3 ступень", percentLabel: "3.5%", percentValue: 3.5 },
  { level: "4 ступень", percentLabel: "8%", percentValue: 8 },
  { level: "5 ступень", percentLabel: "20%", percentValue: 20 },
  { level: "6 ступень", percentLabel: "60%", percentValue: 60 },
];

const quickAmounts = [100, 500, 1000];

function parseAmount(input: string): number {
  if (!input.trim()) return 0;
  const normalized = input.replace(/,/g, ".").replace(/[^\d.]/g, "");
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}

function formatCurrency(value: number): string {
  return `$${value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export default function RiskManagement() {
  const [, setLocation] = useLocation();
  const { isAdmin } = useAdminStatus();
  const { t } = useI18n();
  const [amountInput, setAmountInput] = useState("");

  const totalAmount = useMemo(() => parseAmount(amountInput), [amountInput]);

  const calculatedRows = useMemo(
    () =>
      levels.map((row) => ({
        ...row,
        amount: (totalAmount * row.percentValue) / 100,
      })),
    [totalAmount],
  );

  return (
    <Layout>
      <div className="page-fade-in relative flex min-h-screen flex-col overflow-x-hidden overflow-y-auto custom-scrollbar pb-[calc(90px+env(safe-area-inset-bottom))] px-4 pt-6 sm:px-6">
        <motion.header initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="mb-5 flex items-center gap-3">
          <button
            onClick={() => setLocation("/profile")}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-card/70 text-primary"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <h1 className="font-display text-[1.55rem] font-black uppercase tracking-[0.08em] text-white sm:text-[1.75rem]">
            {t("riskManagement.title")}
          </h1>
        </motion.header>

        <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="text-left">
          <p className="mb-2 inline-flex items-center gap-2 text-sm font-semibold text-white">
            <Scale className="h-4 w-4 text-primary" />
            {t("riskManagement.balanceDistribution")}
          </p>

          <div className="glass-panel rounded-[1.2rem] border border-white/10 p-3">
            <p className="text-xs text-muted-foreground">{t("riskManagement.totalAmount")}</p>
            <input
              value={amountInput}
              onChange={(event) => setAmountInput(event.target.value)}
              inputMode="decimal"
              placeholder={t("riskManagement.enterAmount")}
              className="mt-2 h-10 w-full rounded-xl border border-white/10 bg-secondary/40 px-3 text-sm text-white outline-none placeholder:text-muted-foreground"
            />

            <div className="mt-3 grid grid-cols-3 gap-2">
              {quickAmounts.map((amount) => {
                const active = totalAmount === amount;
                return (
                  <button
                    key={amount}
                    onClick={() => setAmountInput(String(amount))}
                    className={`h-8 rounded-lg text-xs font-bold transition-colors ${
                      active
                        ? "bg-emerald-500/45 text-emerald-100"
                        : "bg-emerald-500/25 text-emerald-300"
                    }`}
                  >
                    ${amount}
                  </button>
                );
              })}
            </div>
          </div>
        </motion.section>

        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.06 }}
          className="glass-panel mt-4 rounded-[1.2rem] border border-white/10 p-3 text-left"
        >
          <p className="text-sm font-semibold text-white">{t("riskManagement.scheme")}</p>
          <p className="mt-1 text-[11px] text-muted-foreground">1% · 1.5% · 3.5% · 8% · 20% · 60%</p>
          <div className="mt-3 h-1.5 rounded-full bg-[linear-gradient(90deg,#ff446b_0%,#f59e0b_45%,#22c55e_100%)]" />
        </motion.section>

        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.12 }}
          className="glass-panel mt-4 rounded-[1.2rem] border border-white/10 p-3"
        >
          <div className="grid grid-cols-[minmax(0,1.2fr)_minmax(0,0.7fr)_minmax(0,1fr)] gap-2 border-b border-white/10 pb-2 text-left text-[11px] font-bold uppercase tracking-[0.08em] text-white">
            <span>{t("riskManagement.level")}</span>
            <span>{t("riskManagement.percent")}</span>
            <span className="text-right">{t("riskManagement.amount")}</span>
          </div>

          <div className="mt-2 space-y-2">
            {calculatedRows.map((row) => (
              <div key={row.level} className="grid grid-cols-[minmax(0,1.2fr)_minmax(0,0.7fr)_minmax(0,1fr)] gap-2 text-left text-[13px] sm:text-sm">
                <span className="text-rose-300">{row.level}</span>
                <span className="text-white">{row.percentLabel}</span>
                <span className="text-right font-semibold text-emerald-400">{formatCurrency(row.amount)}</span>
              </div>
            ))}
          </div>
        </motion.section>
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







