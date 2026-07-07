import { useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { Layout } from "@/components/Layout";
import { ArrowLeft } from "lucide-react";
import { useI18n } from "@/lib/i18n";

type TraderDetailsData = {
  uid: string;
  username: string;
  balance: number;
  verificationStatus: "verified" | "unverified";
};

async function fetchTrader(uid: string): Promise<TraderDetailsData> {
  const res = await fetch(`/api/leaderboard/${uid}`);
  if (!res.ok) throw new Error("Failed to load trader card");
  return res.json();
}

export default function TraderDetails({ params }: { params: { uid: string } }) {
  const [, setLocation] = useLocation();
  const { t } = useI18n();
  const uid = params?.uid ?? "";
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["/api/leaderboard", uid],
    queryFn: () => fetchTrader(uid),
    enabled: Boolean(uid),
    refetchOnWindowFocus: false,
    staleTime: 60_000,
  });

  return (
    <Layout>
      <div className="relative min-h-screen overflow-y-auto custom-scrollbar px-4 pb-6 pt-6">
        <header className="mb-4 flex items-center gap-3">
          <button
            onClick={() => setLocation("/leaderboard")}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-card/70 text-primary"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <h1 className="font-display text-[1.7rem] font-black uppercase tracking-[0.08em] text-white">
            {t("leaderboard.traderCard")}
          </h1>
        </header>

        {isLoading && <p className="text-sm text-muted-foreground">{t("common.loading")}</p>}
        {isError && (
          <div>
            <p className="text-sm text-rose-300">{t("leaderboard.failedCard")}</p>
            <button onClick={() => refetch()} className="mt-2 rounded-xl border border-primary/30 px-3 py-2 text-xs font-bold text-primary">
              {t("common.retry")}
            </button>
          </div>
        )}

        {data && (
          <section className="glass-panel rounded-2xl border border-white/10 p-4 text-left">
            <p className="text-lg font-bold text-white">{data.username}</p>
            <p className="text-xs text-muted-foreground">UID: {data.uid}</p>

            <div className="mt-4 space-y-2">
              <StatRow label={t("leaderboard.balance")} value={`$${data.balance.toFixed(2)}`} positive={data.balance > 0} />
              <StatRow
                label={t("leaderboard.verification")}
                value={data.verificationStatus === "verified" ? t("leaderboard.verified") : t("leaderboard.unverified")}
                positive={data.verificationStatus === "verified"}
                negative={data.verificationStatus !== "verified"}
              />
            </div>
          </section>
        )}
      </div>
    </Layout>
  );
}

function StatRow({
  label,
  value,
  positive,
  negative,
}: {
  label: string;
  value: string;
  positive?: boolean;
  negative?: boolean;
}) {
  return (
    <div className="flex items-center justify-between border-b border-white/5 pb-2 last:border-0 last:pb-0">
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className={`text-sm font-semibold ${positive ? "text-emerald-400" : negative ? "text-rose-400" : "text-white"}`}>
        {value}
      </span>
    </div>
  );
}
