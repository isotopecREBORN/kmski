import { useLocation } from "wouter";

import { useQuery } from "@tanstack/react-query";

import { motion } from "framer-motion";

import {

  ArrowLeft,

  BarChart3,

  ClipboardCheck,

  House,

  Newspaper,

  Pickaxe,

  RefreshCcw,

  Shield,

  Sparkles,

  UserRound,

} from "lucide-react";

import type { ComponentType } from "react";



import { Layout } from "@/components/Layout";

import { useAdminStatus } from "@/hooks/use-admin-status";

import { useI18n } from "@/lib/i18n";
import { api } from "@shared/routes";



type NewsItem = {

  id: string;

  title: string;

  body: string;

  publishedAt: string;

};



type NewsResponse = {

  items: NewsItem[];

};



const appear = {

  hidden: { opacity: 0, y: 16 },

  show: { opacity: 1, y: 0 },

};



async function fetchNews(): Promise<NewsResponse> {

  const res = await fetch(api.news.list.path);

  if (!res.ok) {

    throw new Error("Не удалось загрузить новости");

  }

  return res.json();

}



function formatDate(dateIso: string, locale: string): string {
  const date = new Date(dateIso);

  if (Number.isNaN(date.getTime())) {

    return locale === "ru-RU" ? "Сейчас" : "Now";
  }



  return new Intl.DateTimeFormat(locale, {
    day: "2-digit",

    month: "short",

    hour: "2-digit",

    minute: "2-digit",

  }).format(date);

}



export default function News() {

  const [, setLocation] = useLocation();

  const { isAdmin } = useAdminStatus();

  const { t, locale } = useI18n();
  const { data, isLoading, isError, refetch, isFetching } = useQuery({

    queryKey: [api.news.list.path],

    queryFn: fetchNews,

    staleTime: 60_000,

    refetchOnWindowFocus: false,

  });



  const items = data?.items ?? [];



  return (

    <Layout>

      <div className="page-fade-in relative flex min-h-screen flex-col overflow-y-auto custom-scrollbar px-4 pb-[calc(84px+env(safe-area-inset-bottom))] pt-7 sm:px-6">

        <motion.header

          initial={{ opacity: 0, y: -10 }}

          animate={{ opacity: 1, y: 0 }}

          className="flex flex-wrap items-start gap-3 text-left sm:flex-nowrap"
        >

          <button

            onClick={() => setLocation("/dashboard")}

            className="mt-1 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-white/10 bg-card/70 text-primary transition-colors hover:border-primary/30"

          >

            <ArrowLeft className="h-4 w-4" />

          </button>



          <div className="order-3 min-w-0 basis-full sm:order-none sm:basis-auto sm:flex-1">
            <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-primary">{t("news.kicker")}</p>
            <h1 className="mt-2 flex items-center gap-2 whitespace-nowrap font-display text-[1.8rem] font-black uppercase tracking-[0.08em] text-white min-[390px]:text-[2rem]">
              <Newspaper className="h-5 w-5 shrink-0 text-primary min-[390px]:h-6 min-[390px]:w-6" />
              {t("news.title")}
            </h1>

            <p className="mt-2 max-w-[26rem] text-sm leading-6 text-muted-foreground">

              {t("news.description")}
            </p>

          </div>



          <button

            onClick={() => refetch()}

            disabled={isFetching}

            className="inline-flex h-10 shrink-0 items-center gap-2 rounded-2xl border border-white/10 bg-card/70 px-3 text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground transition-colors hover:border-primary/30 hover:text-white disabled:opacity-60"

          >

            <RefreshCcw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />

            {t("news.refresh")}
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

              {t("news.liveFeed")}
            </div>

            <h2 className="mt-4 text-xl font-black text-white">{t("news.heroTitle")}</h2>
            <p className="mt-2 max-w-[28rem] text-sm leading-6 text-muted-foreground">

              {t("news.heroDescription")}
            </p>



            <div className="mt-5 grid grid-cols-2 gap-3">

              <MetaCard label={t("news.inFeed")} value={String(items.length)} />
              <MetaCard label={t("news.status")} value={isFetching ? t("news.syncing") : t("news.online")} />
            </div>

          </div>

        </motion.section>



        <section className="mt-6 space-y-3 text-left">

          {isLoading &&

            Array.from({ length: 3 }).map((_, index) => (

              <div key={index} className="glass-panel rounded-[1.6rem] border border-white/10 p-4">

                <div className="h-3 w-24 rounded-full bg-white/8" />

                <div className="mt-4 h-5 w-4/5 rounded-full bg-white/10" />

                <div className="mt-3 h-4 w-full rounded-full bg-white/6" />

                <div className="mt-2 h-4 w-3/4 rounded-full bg-white/6" />

              </div>

            ))}



          {isError && (

            <motion.div

              variants={appear}

              initial="hidden"

              animate="show"

              className="glass-panel rounded-[1.6rem] border border-rose-400/25 bg-rose-500/10 p-4"

            >

              <p className="text-sm font-semibold text-rose-100">{t("news.loadErrorTitle")}</p>
              <p className="mt-1 text-sm text-rose-200/80">{t("news.loadErrorDescription")}</p>
            </motion.div>

          )}



          {!isLoading && !isError && items.length === 0 && (

            <motion.div variants={appear} initial="hidden" animate="show" className="glass-panel rounded-[1.6rem] border border-white/10 p-5 text-center">

              <p className="text-base font-bold text-white">{t("news.emptyTitle")}</p>
              <p className="mt-2 text-sm text-muted-foreground">{t("news.emptyDescription")}</p>
            </motion.div>

          )}



          {items.map((item, index) => (

            <motion.article

              key={item.id}

              variants={appear}

              initial="hidden"

              animate="show"

              transition={{ delay: Math.min(index * 0.04, 0.18), duration: 0.28 }}

              className={`glass-panel rounded-[1.6rem] p-4 ${

                index === 0 ? "border border-primary/25" : "border border-white/10"

              }`}

            >

              <div className="flex items-start justify-between gap-3">

                <div className="min-w-0 flex-1">

                  <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-primary">{formatDate(item.publishedAt, locale)}</p>
                  <h2 className="mt-2 text-base font-black leading-6 text-white">{item.title}</h2>

                </div>

                <div className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">

                  #{index + 1}

                </div>

              </div>

              <p className="mt-3 whitespace-pre-line text-sm leading-6 text-muted-foreground">{item.body}</p>

            </motion.article>

          ))}

        </section>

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



function MetaCard({ label, value }: { label: string; value: string }) {

  return (

    <div className="rounded-2xl border border-white/10 bg-card/60 p-3">

      <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground">{label}</p>

      <p className="mt-2 text-lg font-black text-white">{value}</p>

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





