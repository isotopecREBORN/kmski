import { useLocation } from "wouter";
import { Layout } from "@/components/Layout";
import { NeonButton } from "@/components/NeonButton";
import { useI18n } from "@/lib/i18n";
import { Globe, ChevronLeft } from "lucide-react";

export default function CountrySelect() {
  const [, setLocation] = useLocation();
  const { t } = useI18n();

  return (
    <Layout>
      <div className="p-6 pt-12 flex flex-col flex-1 animate-in fade-in slide-in-from-right-8 duration-500">
        <button
          onClick={() => setLocation("/")}
          className="w-10 h-10 rounded-full bg-white/5 flex items-center justify-center text-white/70 hover:text-primary hover:bg-primary/10 transition-colors mb-8"
        >
          <ChevronLeft className="w-6 h-6" />
        </button>

        <div className="flex flex-col items-center text-center mt-8 mb-12">
          <Globe className="w-16 h-16 text-primary mb-6 opacity-80" />
          <h1 className="text-2xl font-display font-bold text-white mb-4 uppercase">
            {t("country.title")} <br />
            <span className="text-primary neon-text">{t("country.accent")}</span>
          </h1>
          <p className="text-muted-foreground">
            {t("country.subtitle")}
          </p>
        </div>

        <div className="space-y-4 mt-auto mb-12">
          <NeonButton onClick={() => setLocation("/register-ru")}>{t("country.russia")}</NeonButton>
          <NeonButton variant="outline" onClick={() => setLocation("/register-other")}>
            {t("country.otherCountry")}
          </NeonButton>
        </div>
      </div>
    </Layout>
  );
}
