import { useState } from "react";
import { useLocation } from "wouter";
import { motion } from "framer-motion";
import { ArrowLeft, KeyRound, ShieldCheck, Sparkles } from "lucide-react";

import { Layout } from "@/components/Layout";
import { NeonButton } from "@/components/NeonButton";
import { useVerifyUid } from "@/hooks/use-verify";
import { useToast } from "@/hooks/use-toast";
import { getCurrentUserId, getTelegramWebAppUser, setCurrentUserId, setLastUid } from "@/lib/admin";
import { useI18n } from "@/lib/i18n";

const appear = {
  hidden: { opacity: 0, y: 16 },
  show: { opacity: 1, y: 0 },
};

export default function Login() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const verifyMutation = useVerifyUid();
  const [uid, setUid] = useState("");
  const { t } = useI18n();

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const trimmedUid = uid.trim();
    if (!trimmedUid) return;

    if (!/^\d{8,9}$/.test(trimmedUid)) {
      toast({
        variant: "destructive",
        title: t("login.invalidUidTitle"),
        description: t("login.invalidUidDescription"),
        className: "bg-black border-destructive font-display",
      });
      return;
    }

    const tgUser = getTelegramWebAppUser();
    const knownTelegramId = tgUser?.id || getCurrentUserId() || undefined;

    verifyMutation.mutate(
      {
        uid: trimmedUid,
        telegramId: knownTelegramId,
        username: tgUser?.username,
        firstName: tgUser?.firstName,
      },
      {
        onSuccess: (data) => {
          if (data.success) {
            const resolvedTelegramId = data.telegramId || knownTelegramId;
            if (resolvedTelegramId) {
              setCurrentUserId(resolvedTelegramId);
            }
            setLastUid(data.uid || trimmedUid);
            toast({
              title: t("login.successTitle"),
              description: t("login.successDescription"),
              className: "bg-black border-primary text-primary font-display",
            });
            setLocation("/dashboard");
            return;
          }

          setLastUid(data.uid || trimmedUid);

          if (data.code === "low_balance") {
            setLocation("/low-balance");
            return;
          }

          if (data.code === "uid_already_registered") {
            setLocation("/uid-already-registered");
            return;
          }

          toast({
            variant: "destructive",
            title: t("login.accessError"),
            description: data.message,
            className: "bg-black border-destructive font-display",
          });
          setTimeout(() => setLocation("/country"), 1200);
        },
        onError: (error: Error) => {
          toast({
            variant: "destructive",
            title: t("login.serverError"),
            description: error.message,
            className: "bg-black border-destructive font-display",
          });
        },
      },
    );
  }

  return (
    <Layout>
      <div className="page-fade-in relative flex min-h-screen flex-col overflow-y-auto custom-scrollbar px-4 pb-10 pt-7 sm:px-6">
        <motion.button
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          onClick={() => setLocation("/")}
          className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-white/10 bg-card/70 text-primary transition-colors hover:border-primary/30"
        >
          <ArrowLeft className="h-4 w-4" />
        </motion.button>

        <motion.section
          variants={appear}
          initial="hidden"
          animate="show"
          transition={{ duration: 0.35 }}
          className="glass-panel relative mt-6 overflow-hidden rounded-[2rem] border border-primary/20 px-5 py-6 text-center"
        >
          <div className="pointer-events-none absolute left-1/2 top-0 h-32 w-32 -translate-x-1/2 rounded-full bg-primary/14 blur-3xl" />
          <div className="relative z-10">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-[1.4rem] border border-primary/30 bg-primary/10 text-primary">
              <ShieldCheck className="h-7 w-7" />
            </div>
            <p className="mt-4 text-[11px] font-bold uppercase tracking-[0.22em] text-primary">{t("login.partnerAccess")}</p>
            <h1 className="mt-3 font-display text-[2.3rem] font-black uppercase tracking-[0.08em] text-white">{t("login.title")}</h1>
            <p className="mx-auto mt-3 max-w-[27rem] text-sm leading-6 text-muted-foreground">
              {t("login.description")}
            </p>

            <div className="mt-5 grid grid-cols-2 gap-3 text-left">
              <InfoCard label={t("login.formatLabel")} value={t("login.formatValue")} />
              <InfoCard label={t("login.checkLabel")} value={t("login.checkValue")} />
            </div>
          </div>
        </motion.section>

        <motion.form
          variants={appear}
          initial="hidden"
          animate="show"
          transition={{ delay: 0.06, duration: 0.32 }}
          onSubmit={handleSubmit}
          className="glass-panel mt-4 rounded-[1.8rem] border border-white/10 p-4 text-left"
        >
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted-foreground">{t("login.pocketUid")}</p>
          <div className="mt-3 rounded-[1.6rem] border border-white/10 bg-card/70 px-4 py-4">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-primary/25 bg-primary/10 text-primary">
                <KeyRound className="h-4 w-4" />
              </div>
              <input
                type="text"
                inputMode="numeric"
                maxLength={9}
                value={uid}
                onChange={(event) => setUid(event.target.value.replace(/\D/g, "").slice(0, 9))}
                placeholder={t("login.placeholder")}
                className="w-full bg-transparent text-base font-semibold text-white outline-none placeholder:text-muted-foreground"
              />
            </div>
            <p className="mt-3 text-[11px] leading-5 text-muted-foreground">
              {t("login.verifyHint")}
            </p>
          </div>

          <div className="mt-4 space-y-3">
            <NeonButton isLoading={verifyMutation.isPending} type="submit" className="h-14 text-sm">
              {t("login.enterSystem")}
            </NeonButton>
            <NeonButton variant="outline" type="button" onClick={() => setLocation("/country")} className="h-14 text-sm">
              {t("login.noUid")}
            </NeonButton>
          </div>
        </motion.form>

        <motion.section
          variants={appear}
          initial="hidden"
          animate="show"
          transition={{ delay: 0.12, duration: 0.32 }}
          className="mt-4 flex items-center justify-between rounded-[1.6rem] border border-white/10 bg-card/45 px-4 py-3"
        >
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted-foreground">{t("login.hintTitle")}</p>
            <p className="mt-1 text-sm text-white">{t("login.hintText")}</p>
          </div>
          <div className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-primary">
            <Sparkles className="h-3.5 w-3.5" />
            {t("login.ready")}
          </div>
        </motion.section>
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
