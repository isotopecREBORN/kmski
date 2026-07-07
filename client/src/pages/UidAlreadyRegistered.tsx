import { useMemo } from "react";
import { useLocation } from "wouter";
import { motion } from "framer-motion";
import { AlertTriangle, ArrowLeft, LogIn, UserPlus } from "lucide-react";

import { Layout } from "@/components/Layout";
import { NeonButton } from "@/components/NeonButton";
import { getLastUid } from "@/lib/admin";
import { useI18n } from "@/lib/i18n";

export default function UidAlreadyRegistered() {
  const [, setLocation] = useLocation();
  const uid = useMemo(() => getLastUid(), []);
  const { t } = useI18n();

  return (
    <Layout>
      <div className="page-fade-in relative flex min-h-screen flex-col overflow-y-auto custom-scrollbar px-4 pb-10 pt-7 sm:px-6">
        <motion.button
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          onClick={() => setLocation("/login")}
          className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-white/10 bg-card/70 text-primary transition-colors hover:border-primary/30"
        >
          <ArrowLeft className="h-4 w-4" />
        </motion.button>

        <motion.section
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
          className="glass-panel relative mt-6 overflow-hidden rounded-[2rem] border border-primary/20 px-5 py-6 text-center"
        >
          <div className="pointer-events-none absolute left-1/2 top-0 h-32 w-32 -translate-x-1/2 rounded-full bg-primary/14 blur-3xl" />
          <div className="relative z-10">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-[1.4rem] border border-primary/30 bg-primary/10 text-primary">
              <AlertTriangle className="h-7 w-7" />
            </div>
            <p className="mt-4 text-[11px] font-bold uppercase tracking-[0.22em] text-primary">{t("uidRegistered.badge")}</p>
            <h1 className="mt-3 font-display text-[2rem] font-black uppercase tracking-[0.08em] text-white">{t("uidRegistered.title")}</h1>
            <p className="mx-auto mt-3 max-w-[27rem] text-sm leading-6 text-muted-foreground">
              {t("uidRegistered.description")}
            </p>
            {uid ? (
              <div className="mt-5 inline-flex rounded-full border border-primary/35 bg-primary/12 px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-primary">
                UID {uid}
              </div>
            ) : null}
          </div>
        </motion.section>

        <motion.section
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.06, duration: 0.3 }}
          className="glass-panel mt-4 rounded-[1.8rem] border border-white/10 p-4 text-left"
        >
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted-foreground">{t("uidRegistered.optionsTitle")}</p>
          <div className="mt-4 space-y-3">
            <StatusRow
              title={t("uidRegistered.newAccountTitle")}
              text={t("uidRegistered.newAccountText")}
            />
            <StatusRow
              title={t("uidRegistered.otherUidTitle")}
              text={t("uidRegistered.otherUidText")}
            />
          </div>
        </motion.section>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.12, duration: 0.3 }}
          className="mt-auto pt-6 space-y-3"
        >
          <NeonButton onClick={() => setLocation("/country")} className="h-14 text-sm">
            {t("uidRegistered.registerNew")}
            <UserPlus className="h-4 w-4" />
          </NeonButton>
          <NeonButton variant="outline" onClick={() => setLocation("/login")} className="h-14 text-sm">
            {t("uidRegistered.useAnotherUid")}
            <LogIn className="h-4 w-4" />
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
