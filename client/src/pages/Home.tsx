import { useLocation } from "wouter";
import { Layout } from "@/components/Layout";
import { NeonButton } from "@/components/NeonButton";
import { getAdminHeaders, getCurrentUserId, getTelegramWebAppUser, setLastUid } from "@/lib/admin";
import { useI18n } from "@/lib/i18n";
import { ShieldCheck, ArrowRight } from "lucide-react";
import { useEffect, useState } from "react";

export default function Home() {
  const [, setLocation] = useLocation();
  const [checkingSession, setCheckingSession] = useState(true);
  const { t } = useI18n();

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      const userId = getCurrentUserId();
      const tg = getTelegramWebAppUser();
      if (!userId) {
        if (!cancelled) setCheckingSession(false);
        return;
      }

      try {
        const query = new URLSearchParams();
        query.set("userId", userId);
        if (tg?.username) query.set("username", tg.username);
        if (tg?.firstName) query.set("firstName", tg.firstName);
        const suffix = query.toString() ? `?${query.toString()}` : "";
        const res = await fetch(`/api/session/current${suffix}`, {
          headers: getAdminHeaders(),
        });
        if (!res.ok) {
          if (!cancelled) setCheckingSession(false);
          return;
        }
        const data = (await res.json()) as { authenticated?: boolean; uid?: string; code?: string };
        if (data.authenticated) {
          if (data.uid) {
            setLastUid(data.uid);
          }
          if (!cancelled) {
            setLocation("/dashboard");
          }
          return;
        }

        if (data.uid) {
          setLastUid(data.uid);
        }
        if (data.code === "low_balance") {
          if (!cancelled) {
            setLocation("/low-balance");
          }
          return;
        }
      } catch {
        // no-op
      }

      if (!cancelled) setCheckingSession(false);
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [setLocation]);

  if (checkingSession) {
    return (
      <Layout>
        <div className="flex min-h-screen items-center justify-center px-6 text-center">
          <p className="text-sm font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            {t("home.checkingSession")}
          </p>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="flex-1 flex flex-col items-center justify-center p-6 text-center animate-in fade-in slide-in-from-bottom-8 duration-700">
        <div className="w-24 h-24 rounded-full border-2 border-primary/30 flex items-center justify-center mb-8 relative neon-border">
          <div className="absolute inset-0 bg-primary/20 rounded-full animate-pulse" />
          <ShieldCheck className="w-12 h-12 text-primary relative z-10" />
        </div>

        <h1 className="text-3xl font-display font-bold text-white mb-2 leading-tight">
          {t("home.title")} <span className="text-primary neon-text">{t("home.accent")}</span>
        </h1>

        <p className="text-muted-foreground mt-4 mb-12 max-w-xs">
          {t("home.subtitle")}
        </p>

        <div className="w-full space-y-4">
          <NeonButton onClick={() => setLocation("/login")}>
            {t("home.yesPartner")} <ArrowRight className="w-5 h-5" />
          </NeonButton>

          <NeonButton variant="outline" onClick={() => setLocation("/country")}>
            {t("home.noBecomePartner")}
          </NeonButton>
        </div>
      </div>
    </Layout>
  );
}
