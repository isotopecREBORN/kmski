import { useLocation } from "wouter";
import { motion } from "framer-motion";
import { ArrowLeft, ExternalLink, Globe2, ShieldCheck, Sparkles } from "lucide-react";

import { Layout } from "@/components/Layout";
import { NeonButton } from "@/components/NeonButton";
import { useI18n } from "@/lib/i18n";

const registrationUrl =
  "https://u2.shortink.io/register?utm_campaign=5982&utm_source=affiliate&utm_medium=sr&a=xWoVsrBgDIPDkj&ac=rabotaet";

export default function RegisterOther() {
  const [, setLocation] = useLocation();
  const { t } = useI18n();
  const steps = [t("registerOther.steps.first"), t("registerOther.steps.second"), t("registerOther.steps.third")];

  function handleRegisterClick() {
    window.open(registrationUrl, "_blank", "noopener,noreferrer");
  }

  return (
    <Layout>
      <div className="page-fade-in relative flex min-h-screen flex-col overflow-y-auto custom-scrollbar px-4 pb-10 pt-7 sm:px-6">
        <motion.button
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          onClick={() => setLocation("/country")}
          className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-white/10 bg-card/70 text-primary transition-colors hover:border-primary/30"
        >
          <ArrowLeft className="h-4 w-4" />
        </motion.button>

        <motion.section
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
          className="glass-panel relative mt-6 overflow-hidden rounded-[2rem] border border-primary/20 px-5 py-6 text-left"
        >
          <div className="pointer-events-none absolute -right-8 top-0 h-28 w-28 rounded-full bg-primary/14 blur-3xl" />
          <div className="relative z-10">
            <div className="inline-flex items-center gap-2 rounded-full border border-primary/35 bg-primary/12 px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-primary">
              <Globe2 className="h-3.5 w-3.5" />
              {t("registerOther.badge")}
            </div>
            <h1 className="mt-4 font-display text-[2rem] font-black uppercase tracking-[0.08em] text-white">
              {t("registerOther.title")}
              <span className="block text-primary neon-text">{t("registerOther.accent")}</span>
            </h1>
            <p className="mt-3 max-w-[27rem] text-sm leading-6 text-muted-foreground">
              {t("registerOther.description")}
            </p>
          </div>
        </motion.section>

        <motion.section
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.06, duration: 0.3 }}
          className="glass-panel mt-4 rounded-[1.8rem] border border-white/10 p-4 text-left"
        >
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-primary" />
            <p className="text-sm font-black text-white">{t("registerOther.stepsTitle")}</p>
          </div>
          <div className="mt-4 space-y-3">
            {steps.map((step, index) => (
              <div key={step} className="rounded-2xl border border-white/8 bg-card/45 p-3">
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-primary">{t("registerOther.stepPrefix")} {index + 1}</p>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">{step}</p>
              </div>
            ))}
          </div>
        </motion.section>

        <motion.section
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1, duration: 0.3 }}
          className="mt-4 grid grid-cols-2 gap-3"
        >
          <InfoCard label={t("registerOther.brokerLabel")} value={t("registerOther.brokerValue")} />
          <InfoCard label={t("registerOther.nextLabel")} value={t("registerOther.nextValue")} />
        </motion.section>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.14, duration: 0.3 }}
          className="mt-auto pt-6 space-y-3"
        >
          <NeonButton onClick={handleRegisterClick} className="h-14 text-sm">
            {t("registerOther.openRegistration")}
            <ExternalLink className="h-4 w-4" />
          </NeonButton>
          <NeonButton variant="outline" onClick={() => setLocation("/login")} className="h-14 text-sm">
            {t("registerOther.hasUid")}
          </NeonButton>
          <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-card/45 px-3 py-2 text-[11px] font-semibold text-muted-foreground">
            <Sparkles className="h-3.5 w-3.5 text-primary" />
            {t("registerOther.backHint")}
          </div>
        </motion.div>
      </div>
    </Layout>
  );
}

function InfoCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-card/60 p-3">
      <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">{label}</p>
      <p className="mt-2 text-base font-black text-white">{value}</p>
    </div>
  );
}
