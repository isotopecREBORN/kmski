import { useLocation } from "wouter";
import { motion } from "framer-motion";
import { AlertCircle, ArrowLeft, Compass } from "lucide-react";

import { Layout } from "@/components/Layout";
import { NeonButton } from "@/components/NeonButton";
import { useI18n } from "@/lib/i18n";

export default function NotFound() {
  const [, setLocation] = useLocation();
  const { t } = useI18n();

  return (
    <Layout>
      <div className="page-fade-in flex min-h-screen flex-col justify-center px-4 py-10 sm:px-6">
        <motion.section
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
          className="glass-panel relative overflow-hidden rounded-[2rem] border border-primary/20 px-5 py-8 text-center"
        >
          <div className="pointer-events-none absolute left-1/2 top-0 h-32 w-32 -translate-x-1/2 rounded-full bg-primary/14 blur-3xl" />
          <div className="relative z-10">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-[1.4rem] border border-primary/30 bg-primary/10 text-primary">
              <AlertCircle className="h-7 w-7" />
            </div>
            <p className="mt-4 text-[11px] font-bold uppercase tracking-[0.22em] text-primary">{t("notFound.badge")}</p>
            <h1 className="mt-3 font-display text-[2rem] font-black uppercase tracking-[0.08em] text-white">{t("notFound.title")}</h1>
            <p className="mx-auto mt-3 max-w-[26rem] text-sm leading-6 text-muted-foreground">
              {t("notFound.description")}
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
            <Compass className="h-4 w-4 text-primary" />
            <p className="text-sm font-black text-white">{t("notFound.whatCanDo")}</p>
          </div>
          <div className="mt-4 space-y-3">
            <StatusRow title={t("notFound.homeTitle")} text={t("notFound.homeText")} />
            <StatusRow
              title={t("notFound.dashboardTitle")}
              text={t("notFound.dashboardText")}
            />
          </div>
        </motion.section>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.12, duration: 0.3 }}
          className="mt-4 space-y-3"
        >
          <NeonButton onClick={() => setLocation("/")} className="h-14 text-sm">
            {t("notFound.home")}
          </NeonButton>
          <NeonButton variant="outline" onClick={() => setLocation("/dashboard")} className="h-14 text-sm">
            <ArrowLeft className="h-4 w-4" />
            {t("notFound.dashboard")}
          </NeonButton>
        </motion.div>
      </div>
    </Layout>
  );
}

function StatusRow({ title, text }: { title: string; text: string }) {
  return (
    <div className="rounded-2xl border border-white/8 bg-card/45 p-3">
      <p className="text-sm font-black text-white">{title}</p>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">{text}</p>
    </div>
  );
}
