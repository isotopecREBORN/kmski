import { useState } from "react";

import { useQuery, useQueryClient } from "@tanstack/react-query";

import { useLocation } from "wouter";

import {

  ArrowLeft,

  BarChart3,

  ClipboardCheck,

  Gauge,

  House,

  Megaphone,

  Pickaxe,

  Shield,

  ShieldCheck,

  Signal,

  Sparkles,

  Trash2,

  Trophy,

  UserRound,

  Users,

  Wallet,

  X,

} from "lucide-react";

import type { ComponentType, FormEvent, ReactNode } from "react";



import { Layout } from "@/components/Layout";

import { useAdminStatus } from "@/hooks/use-admin-status";

import { useSignalsFeed } from "@/hooks/use-signals-feed";

import { getAdminHeaders } from "@/lib/admin";

import NotFound from "@/pages/not-found";

import { api } from "@shared/routes";



type AdminStats = {

  totalUsers: number;

  verifiedUsers: number;

  nonVerifiedUsers: number;

  tradersWithStats: number;

  totalTrades: number;

  totalNetProfitUsd: number;

  signalsCount: number;

  activeTournaments: number;

  upcomingTournaments: number;

  completedTournaments: number;

  broadcastsCount: number;

  topUsers: Array<{
    uid: string;
    username: string;
    balance: number;
  }>;

};



type Tournament = {

  id: string;

  title: string;

  status: "active" | "upcoming" | "completed";

  description: string;

  prizePool: string;

  periodLabel: string;

  sourceLink: string;

  startsAt: string;

  endsAt: string;

  entryRequirement: string;

  rules: string;

  summaryText: string;

  winners: Array<{ place: number; name: string; userId: string; prize: string }>;

  payouts: Array<{ payoutId: string; userId: string; amount: string; status: string }>;

  liveParticipantsCount?: number;

};



type BroadcastLog = {

  id: string;

  segment: "all" | "verified" | "non_verified";

  text: string;

  mediaType: "text" | "photo" | "video" | "document";

  mediaUrl: string;

  sentCount: number;

  failedCount: number;

  createdAt: string;

};



type WinnerRow = { place: string; name: string; userId: string; prize: string };

type PayoutRow = { payoutId: string; userId: string; amount: string; status: string };

type AdminTab = "overview" | "broadcasts" | "signals" | "tournaments" | "withdrawals";



type WithdrawalRequest = {

  id: string;

  telegramId: string;

  uid: string;

  amountUsd: number;

  status: "pending" | "processed";

  createdAt: string;

  processedAt?: string;

  processedBy?: string;

};



async function fetchAdminStats(): Promise<AdminStats> {

  const res = await fetch("/api/admin/stats", { headers: getAdminHeaders() });

  if (!res.ok) throw new Error("Не удалось загрузить статистику");

  return res.json();

}



async function fetchAdminTournaments(): Promise<{ items: Tournament[] }> {

  const res = await fetch("/api/admin/tournaments", { headers: getAdminHeaders() });

  if (!res.ok) throw new Error("Не удалось загрузить турниры");

  return res.json();

}



async function fetchBroadcasts(): Promise<{ items: BroadcastLog[] }> {

  const res = await fetch("/api/admin/broadcasts", { headers: getAdminHeaders() });

  if (!res.ok) throw new Error("Не удалось загрузить историю рассылок");

  return res.json();

}



async function fetchWithdrawals(): Promise<{ items: WithdrawalRequest[] }> {

  const res = await fetch("/api/admin/withdrawals", { headers: getAdminHeaders() });

  if (!res.ok) throw new Error("Не удалось загрузить заявки на вывод");

  return res.json();

}



async function fetchSignalSupply(): Promise<{ enabled: boolean; updatedAt: string; updatedBy?: string }> {

  const res = await fetch("/api/admin/signals/state", { headers: getAdminHeaders() });

  if (!res.ok) throw new Error("Не удалось загрузить статус сигналов");

  return res.json();

}



function createEmptyWinner(place = ""): WinnerRow {

  return { place, name: "", userId: "", prize: "" };

}



function createEmptyPayout(): PayoutRow {

  return { payoutId: "", userId: "", amount: "", status: "Запланировано" };

}



function toDisplayDate(value: string): string {

  if (!value) return "";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return value;

  const pad = (n: number) => String(n).padStart(2, "0");

  return `${date.getFullYear()}.${pad(date.getMonth() + 1)}.${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;

}



function normalizeDateInput(value: string): string {

  const raw = value.trim();

  if (!raw) return "";

  const normalized = raw.replace(/\//g, ".").replace("T", " ");

  const match = normalized.match(/^(\d{4})[.\-](\d{2})[.\-](\d{2})\s+(\d{2}):(\d{2})$/);

  if (match) {

    const [, year, month, day, hours, minutes] = match;

    return new Date(`${year}-${month}-${day}T${hours}:${minutes}:00`).toISOString();

  }

  const parsed = new Date(raw);

  return Number.isNaN(parsed.getTime()) ? raw : parsed.toISOString();

}



function createDefaultTournamentForm() {

  return {

    id: "",

    title: "",

    status: "upcoming" as Tournament["status"],

    prizePool: "$5000",

    periodLabel: "Еженедельно",

    description: "",

    sourceLink: "",

    startsAt: "",

    endsAt: "",

    entryRequirement: "Верифицированный аккаунт и депозит от $10",

    rules: "",

    summaryText: "",

    winners: [createEmptyWinner("1"), createEmptyWinner("2"), createEmptyWinner("3")],

    payouts: [createEmptyPayout()],

  };

}



function mapTournamentToForm(tournament: Tournament) {

  return {

    id: tournament.id,

    title: tournament.title,

    status: tournament.status,

    prizePool: tournament.prizePool,

    periodLabel: tournament.periodLabel,

    description: tournament.description,

    sourceLink: tournament.sourceLink,

    startsAt: toDisplayDate(tournament.startsAt),

    endsAt: toDisplayDate(tournament.endsAt),

    entryRequirement: tournament.entryRequirement,

    rules: tournament.rules,

    summaryText: tournament.summaryText,

    winners: tournament.winners.length > 0 ? tournament.winners.map((item) => ({ place: String(item.place), name: item.name, userId: item.userId, prize: item.prize })) : [createEmptyWinner("1"), createEmptyWinner("2"), createEmptyWinner("3")],

    payouts: tournament.payouts.length > 0 ? tournament.payouts.map((item) => ({ payoutId: item.payoutId, userId: item.userId, amount: item.amount, status: item.status })) : [createEmptyPayout()],

  };

}



function buildWinners(rows: WinnerRow[]) {

  return rows.filter((row) => row.name.trim() || row.userId.trim() || row.prize.trim()).map((row, index) => ({

    place: Number(row.place || index + 1),

    name: row.name.trim(),

    userId: row.userId.trim(),

    prize: row.prize.trim(),

  }));

}



function buildPayouts(rows: PayoutRow[]) {

  return rows.filter((row) => row.payoutId.trim() || row.userId.trim() || row.amount.trim()).map((row) => ({

    payoutId: row.payoutId.trim(),

    userId: row.userId.trim(),

    amount: row.amount.trim(),

    status: row.status.trim() || "Запланировано",

  }));

}



function formatDate(value: string): string {

  if (!value) return "Сейчас";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

}



function getStatusLabel(status: Tournament["status"]): string {

  return status === "active" ? "Активный" : status === "upcoming" ? "Скоро" : "Завершенный";

}



function getSegmentLabel(segment: BroadcastLog["segment"]): string {

  return segment === "all" ? "Все пользователи" : segment === "verified" ? "Верифицированные" : "Неверифицированные";

}



function getMediaTypeLabel(type: BroadcastLog["mediaType"]): string {

  if (type === "photo") return "Фото";

  if (type === "video") return "Видео";

  if (type === "document") return "Документ";

  return "Текст";

}



function getMarketLabel(market: string): string {

  if (market === "Forex") return "Форекс";

  if (market === "Crypto") return "Крипто";

  if (market === "Manual") return "Ручной";

  if (market === "OTC") return "Внебиржевой";

  return market;

}

function getDefaultBulkSignalDate(): string {

  const now = new Date();

  const year = now.getFullYear();

  const month = String(now.getMonth() + 1).padStart(2, "0");

  const day = String(now.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;

}

function normalizeBulkSignalAsset(value: string): string {

  const normalized = value.trim().toUpperCase();

  if (/^[A-Z]{6}$/.test(normalized)) {

    return `${normalized.slice(0, 3)}/${normalized.slice(3)}`;

  }

  return normalized;

}

function normalizeBulkSignalDirection(value: string): "CALL" | "PUT" | null {

  const normalized = value.trim().toUpperCase();

  if (["CALL", "UP", "BUY", "LONG", "ВВЕРХ"].includes(normalized)) return "CALL";

  if (["PUT", "DOWN", "SELL", "SHORT", "ВНИЗ"].includes(normalized)) return "PUT";

  return null;

}

function normalizeBulkSignalTimeframe(value: string): string {

  const normalized = value.trim().toUpperCase();

  if (!normalized) return "M1";

  if (/^\d+$/.test(normalized)) return `M${normalized}`;

  if (/^M\d+$/.test(normalized)) return normalized;

  return normalized;

}

function combineBulkSignalDateTime(dateValue: string, timeValue: string): string | null {

  const dateMatch = dateValue.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);

  const timeMatch = timeValue.trim().match(/^(\d{1,2}):(\d{2})$/);

  if (!dateMatch || !timeMatch) return null;

  const [, year, month, day] = dateMatch;

  const [, hours, minutes] = timeMatch;

  const date = new Date(

    Number(year),

    Number(month) - 1,

    Number(day),

    Number(hours),

    Number(minutes),

    0,

    0,

  );

  return Number.isNaN(date.getTime()) ? null : date.toISOString();

}

function buildBulkSignalsPayload(input: {

  date: string;

  market: string;

  confidence: string;

  rows: string;

}) {

  const confidence = Number(input.confidence || "72");

  const parsedRows = input.rows

    .split(/\r?\n/)

    .map((line) => line.trim())

    .filter(Boolean)

    .map((line, index) => {

      const parts = line.split(";").map((part) => part.trim());

      if (parts.length < 4) {

        throw new Error(`Строка ${index + 1}: нужен формат время;пара;направление;таймфрейм`);

      }

      const direction = normalizeBulkSignalDirection(parts[2]);

      if (!direction) {

        throw new Error(`Строка ${index + 1}: направление должно быть CALL или PUT`);

      }

      const publishedAt = combineBulkSignalDateTime(input.date, parts[0]);

      if (!publishedAt) {

        throw new Error(`Строка ${index + 1}: неверное время ${parts[0]}`);

      }

      const asset = normalizeBulkSignalAsset(parts[1]);

      if (!asset) {

        throw new Error(`Строка ${index + 1}: не указана пара`);

      }

      return {

        asset,

        direction,

        market: input.market === "OTC" || input.market === "Crypto" ? input.market : "Forex",

        timeframe: normalizeBulkSignalTimeframe(parts[3]),

        confidence: Number.isFinite(confidence) ? confidence : 72,

        note: "",

        rawText: line,

        publishedAt,

      };

    });

  if (parsedRows.length === 0) {

    throw new Error("Добавьте хотя бы одну строку сигналов");

  }

  return parsedRows;

}

function renderAdminMessage(value: string): string {
  return value;
}



export default function AdminPanel() {

  const [, setLocation] = useLocation();

  const { isAdmin, requesterId, isLoading: isAdminLoading } = useAdminStatus();

  const queryClient = useQueryClient();

  const userId = requesterId;

  const [tab, setTab] = useState<AdminTab>("overview");

  const [message, setMessage] = useState("");

  const [broadcastText, setBroadcastText] = useState("");

  const [broadcastSegment, setBroadcastSegment] = useState<BroadcastLog["segment"]>("all");

  const [broadcastMediaType, setBroadcastMediaType] = useState<BroadcastLog["mediaType"]>("text");

  const [broadcastMediaUrl, setBroadcastMediaUrl] = useState("");

  const [signalForm, setSignalForm] = useState({ asset: "EUR/USD", direction: "CALL", market: "Forex", timeframe: "M5", confidence: "74", note: "" });

  const [signalTarget, setSignalTarget] = useState<"feed" | "mine">("feed");

  const [bulkSignalDate, setBulkSignalDate] = useState(getDefaultBulkSignalDate());

  const [bulkSignalRows, setBulkSignalRows] = useState("");

  const [form, setForm] = useState(createDefaultTournamentForm());

  const [processingWithdrawalId, setProcessingWithdrawalId] = useState<string | null>(null);



  const stats = useQuery({ queryKey: ["/api/admin/stats", userId], queryFn: fetchAdminStats, enabled: isAdmin, staleTime: 60_000, refetchOnWindowFocus: false });

  const tournamentsQuery = useQuery({ queryKey: ["/api/admin/tournaments", userId], queryFn: fetchAdminTournaments, enabled: isAdmin, staleTime: 30_000, refetchOnWindowFocus: false });

  const broadcastsQuery = useQuery({ queryKey: ["/api/admin/broadcasts", userId], queryFn: fetchBroadcasts, enabled: isAdmin, staleTime: 30_000, refetchOnWindowFocus: false });

  const withdrawalsQuery = useQuery({ queryKey: ["/api/admin/withdrawals", userId], queryFn: fetchWithdrawals, enabled: isAdmin, staleTime: 30_000, refetchOnWindowFocus: false });

  const signalSupply = useQuery({ queryKey: ["/api/admin/signals/state", userId], queryFn: fetchSignalSupply, enabled: isAdmin, staleTime: 10_000, refetchOnWindowFocus: false });



  const signals = useSignalsFeed();

  const tournaments = tournamentsQuery.data?.items ?? [];

  const broadcasts = broadcastsQuery.data?.items ?? [];

  const withdrawals = withdrawalsQuery.data?.items ?? [];

  const supplyEnabled = signalSupply.data?.enabled ?? true;



  const syncFromTournament = (id: string) => {

    const tournament = tournaments.find((item) => item.id === id);

    if (!tournament) return;

    setForm(mapTournamentToForm(tournament));

    setTab("tournaments");

    setMessage(`Выбран турнир ${tournament.title}`);

  };



  const resetTournamentForm = () => {

    setForm(createDefaultTournamentForm());

    setMessage("Форма турнира очищена");

  };



  const saveTournament = async (mode: "create" | "update") => {

    setMessage("");

    const payload = {

      id: form.id || undefined,

      title: form.title.trim(),

      status: form.status,

      prizePool: form.prizePool.trim(),

      periodLabel: form.periodLabel.trim(),

      description: form.description.trim(),

      sourceLink: form.sourceLink.trim(),

      startsAt: normalizeDateInput(form.startsAt),

      endsAt: normalizeDateInput(form.endsAt),

      entryRequirement: form.entryRequirement.trim(),

      rules: form.rules.trim(),

    };



    const url = mode === "create" ? "/api/admin/tournaments" : `/api/admin/tournaments/${form.id}`;

    const method = mode === "create" ? "POST" : "PUT";

    const res = await fetch(url, { method, headers: { "Content-Type": "application/json", ...getAdminHeaders() }, body: JSON.stringify(payload) });

    if (!res.ok) throw new Error(mode === "create" ? "Ошибка создания турнира" : "Ошибка обновления турнира");

    await tournamentsQuery.refetch();

    await stats.refetch();

    setMessage(mode === "create" ? "Турнир создан" : "Турнир обновлён");

  };



  const finalizeTournament = async (id = form.id) => {

    setMessage("");

    if (!id) {

      setMessage("Сначала выберите турнир");

      return;

    }

    const res = await fetch(`/api/admin/tournaments/${id}/finalize`, {

      method: "POST",

      headers: { "Content-Type": "application/json", ...getAdminHeaders() },

      body: JSON.stringify({ summaryText: form.summaryText, sourceLink: form.sourceLink, winners: buildWinners(form.winners), payouts: buildPayouts(form.payouts) }),

    });

    if (!res.ok) throw new Error("Ошибка подведения итогов");

    await tournamentsQuery.refetch();

    await stats.refetch();

    setMessage("Итоги турнира сохранены");

  };



  const changeTournamentStatus = async (tournament: Tournament, status: Tournament["status"]) => {

    const res = await fetch(`/api/admin/tournaments/${tournament.id}`, {

      method: "PUT",

      headers: { "Content-Type": "application/json", ...getAdminHeaders() },

      body: JSON.stringify({ status }),

    });

    if (!res.ok) throw new Error("Ошибка смены статуса турнира");

    await tournamentsQuery.refetch();

    await stats.refetch();

    setMessage(`Статус турнира "${tournament.title}" изменён`);

  };



  const sendBroadcast = async (e: FormEvent) => {

    e.preventDefault();

    setMessage("");

    const res = await fetch("/api/admin/broadcasts", {

      method: "POST",

      headers: { "Content-Type": "application/json", ...getAdminHeaders() },

      body: JSON.stringify({ segment: broadcastSegment, text: broadcastText, mediaType: broadcastMediaType, mediaUrl: broadcastMediaUrl }),

    });

    if (!res.ok) throw new Error("Ошибка рассылки");

    setBroadcastText("");

    setBroadcastMediaType("text");

    setBroadcastMediaUrl("");

    await broadcastsQuery.refetch();

    await stats.refetch();

    setMessage("Рассылка выполнена");

  };



  const buildSignalText = () => {

    const confidence = Number(signalForm.confidence || "72");

    const marketPrefix =

      signalForm.market === "OTC" ? "OTC " : signalForm.market === "Crypto" ? "CRYPTO " : "";

    return [

      `${marketPrefix}${signalForm.asset} ${signalForm.direction}`,

      `${signalForm.timeframe} · уверенность ${confidence}%`,

      signalForm.note.trim(),

    ]

      .filter(Boolean)

      .join("\n");

  };



  const publishSignal = async (e: FormEvent) => {

    e.preventDefault();

    setMessage("");

    if (signalTarget === "mine") {

      const res = await fetch("/api/admin/mine-signals", {

        method: "POST",

        headers: { "Content-Type": "application/json", ...getAdminHeaders() },

        body: JSON.stringify({ text: buildSignalText() }),

      });

      if (!res.ok) throw new Error("Ошибка публикации сигнала в шахту");

      setSignalForm((current) => ({ ...current, note: "" }));

      setMessage("Сигнал опубликован в шахту");

      return;

    }



    const res = await fetch("/api/admin/signals", {

      method: "POST",

      headers: { "Content-Type": "application/json", ...getAdminHeaders() },

      body: JSON.stringify({

        asset: signalForm.asset,

        direction: signalForm.direction,

        market: signalForm.market,

        timeframe: signalForm.timeframe,

        confidence: Number(signalForm.confidence || "72"),

        note: signalForm.note,

        rawText: buildSignalText(),

      }),

    });

    if (!res.ok) throw new Error("Ошибка публикации сигнала");

    setSignalForm((current) => ({ ...current, note: "" }));

    await signals.refetch();

    await stats.refetch();

    setMessage("Сигнал опубликован");

  };



  const publishSignalBatch = async (e: FormEvent) => {

    e.preventDefault();

    setMessage("");

    const payload = buildBulkSignalsPayload({

      date: bulkSignalDate,

      market: signalForm.market,

      confidence: signalForm.confidence,

      rows: bulkSignalRows,

    });

    const res = await fetch("/api/admin/signals/batch", {

      method: "POST",

      headers: { "Content-Type": "application/json", ...getAdminHeaders() },

      body: JSON.stringify({ signals: payload }),

    });

    if (!res.ok) throw new Error("Ошибка публикации списка сигналов");

    setBulkSignalRows("");

    await signals.refetch();

    await stats.refetch();

    setMessage(`Опубликовано сигналов: ${payload.length}`);

  };



  const toggleSignalSupply = async () => {

    setMessage("");

    try {

      const current = signalSupply.data?.enabled ?? true;

      const res = await fetch("/api/admin/signals/state", {

        method: "POST",

        headers: { "Content-Type": "application/json", ...getAdminHeaders() },

        body: JSON.stringify({ enabled: !current }),

      });

      if (!res.ok) throw new Error("Ошибка изменения статуса сигналов");

      await signalSupply.refetch();

      setMessage(!current ? "Поставка сигналов включена" : "Поставка сигналов остановлена");

    } catch (err) {

      const msg = err instanceof Error ? err.message : "Ошибка изменения статуса сигналов";

      setMessage(msg);

    }

  };



  const clearFeedSignals = async () => {

    if (

      !window.confirm(

        "Удалить все сигналы из основной ленты? Сигналы в Гермесе не затрагиваются. Закрепления пользователей тоже будут сброшены.",

      )

    ) {

      return;

    }

    setMessage("");

    try {

      const res = await fetch(api.admin.signals.clear.path, {

        method: "POST",

        headers: { "Content-Type": "application/json", ...getAdminHeaders() },

        body: "{}",

      });

      const contentType = res.headers.get("content-type") ?? "";

      if (!contentType.includes("application/json")) {

        throw new Error("Сервер не обработал запрос. Перезапустите backend (npm run dev).");

      }

      const data = (await res.json()) as {
        message?: string;
        deletedSignals?: number;
        deletedFixes?: number;
        remaining?: number;
      };

      if (!res.ok) throw new Error(data.message || "Ошибка очистки сигналов");

      if (typeof data.deletedSignals !== "number") {

        throw new Error("Некорректный ответ сервера");

      }

      if ((data.remaining ?? 0) > 0) {

        throw new Error(`Осталось сигналов в базе: ${data.remaining}`);

      }

      queryClient.setQueryData([api.signals.list.path], { items: [] });

      await stats.refetch();

      const storage =
        typeof (data as { storage?: string }).storage === "string"
          ? (data as { storage: string }).storage
          : "";

      setMessage(
        data.deletedSignals > 0
          ? `Лента очищена. Удалено сигналов: ${data.deletedSignals}${storage ? ` (${storage})` : ""}`
          : `Лента уже была пуста на этом сервере${storage ? ` (${storage})` : ""}. Экран обновлён — если сигналы остались, откройте приложение с того же URL, где их создавали.`,
      );

    } catch (err) {

      const msg = err instanceof Error ? err.message : "Ошибка очистки сигналов";

      setMessage(msg);

    }

  };



  const processWithdrawal = async (requestId: string) => {

    setMessage("");

    setProcessingWithdrawalId(requestId);

    try {

      const res = await fetch(`/api/admin/withdrawals/${requestId}/process`, {

        method: "POST",

        headers: { "Content-Type": "application/json", ...getAdminHeaders() },

      });

      const payload = await res.json().catch(() => ({}));

      if (!res.ok) {

        throw new Error(payload.message || "Ошибка обработки заявки");

      }

      await withdrawalsQuery.refetch();

      setMessage("Заявка обработана");

    } catch (err) {

      const message = err instanceof Error ? err.message : "Ошибка обработки заявки";

      setMessage(message);

    } finally {

      setProcessingWithdrawalId(null);

    }

  };



  if (isAdminLoading) {

    return <Layout wide><div className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">Проверка доступа...</div></Layout>;

  }



  if (!isAdmin) {

    return <NotFound />;

  }



  return (

    <Layout wide>

      <div className="page-fade-in min-h-screen overflow-y-auto custom-scrollbar px-4 pb-[calc(84px+env(safe-area-inset-bottom))] pt-6 md:px-6">

        <header className="mb-4 flex items-center gap-3">

          <button onClick={() => setLocation("/dashboard")} className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-card/70 text-primary">

            <ArrowLeft className="h-4 w-4" />

          </button>

          <div>

            <h1 className="inline-flex items-center gap-2 font-display text-[1.8rem] font-black uppercase tracking-[0.08em] text-white"><ShieldCheck className="h-5 w-5 text-primary" />Админ панель</h1>

            <p className="mt-1 text-xs uppercase tracking-[0.16em] text-primary">Управление продуктом и аудиториями</p>

          </div>

          <button onClick={() => setLocation("/admin/analytics")} className="ml-auto inline-flex items-center gap-2 rounded-xl border border-primary/35 bg-primary/10 px-3 py-2 text-xs font-bold uppercase tracking-[0.08em] text-primary">

            <Gauge className="h-4 w-4" />Аналитика

          </button>

        </header>



        <section className="glass-panel rounded-[1.8rem] border border-primary/20 p-4 text-left">

          <div className="flex flex-wrap items-center justify-between gap-3">

            <div>

              <p className="text-xs uppercase tracking-[0.12em] text-primary">ID администратора</p>

              <p className="mt-1 text-sm text-white">{userId}</p>

            </div>

            <div className="grid grid-cols-2 gap-2 md:grid-cols-5">

              <TabBtn icon={Sparkles} label="Обзор" active={tab === "overview"} onClick={() => setTab("overview")} />

              <TabBtn icon={Megaphone} label="Рассылки" active={tab === "broadcasts"} onClick={() => setTab("broadcasts")} />

              <TabBtn icon={Signal} label="Сигналы" active={tab === "signals"} onClick={() => setTab("signals")} />

              <TabBtn icon={Trophy} label="Турниры" active={tab === "tournaments"} onClick={() => setTab("tournaments")} />

              <TabBtn icon={Wallet} label="Выводы" active={tab === "withdrawals"} onClick={() => setTab("withdrawals")} />

            </div>

          </div>

        </section>



        <section className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6">

          <StatCard label="Пользователей" value={stats.isLoading ? "..." : String(stats.data?.totalUsers ?? 0)} />

          <StatCard label="Верифицировано" value={stats.isLoading ? "..." : String(stats.data?.verifiedUsers ?? 0)} />

          <StatCard label="Невериф" value={stats.isLoading ? "..." : String(stats.data?.nonVerifiedUsers ?? 0)} />

          <StatCard label="Сделок" value={stats.isLoading ? "..." : String(stats.data?.totalTrades ?? 0)} />

          <StatCard label="Сигналов" value={stats.isLoading ? "..." : String(stats.data?.signalsCount ?? 0)} />

          <StatCard label="Рассылок" value={stats.isLoading ? "..." : String(stats.data?.broadcastsCount ?? 0)} />

        </section>

        {tab === "overview" && (

          <div className="mt-4 grid gap-4 xl:grid-cols-[1.1fr_0.9fr]">

            <section className="glass-panel rounded-[1.6rem] border border-white/10 p-4 text-left">

              <div className="flex items-center justify-between">

                <h2 className="text-base font-bold text-white">Рынок и аудитория</h2>

                <button onClick={() => stats.refetch()} className="text-xs font-bold text-primary underline">Обновить</button>

              </div>

              <div className="mt-3 grid grid-cols-2 gap-3">

                <MiniMetric label="Чистая прибыль" value={`$${stats.data?.totalNetProfitUsd ?? 0}`} />

                <MiniMetric label="Трейдеров со статой" value={String(stats.data?.tradersWithStats ?? 0)} />

                <MiniMetric label="Активных турниров" value={String(stats.data?.activeTournaments ?? 0)} />

                <MiniMetric label="Скоро стартуют" value={String(stats.data?.upcomingTournaments ?? 0)} />

              </div>

            </section>



            <section className="glass-panel rounded-[1.6rem] border border-white/10 p-4 text-left">

              <div className="inline-flex items-center gap-2"><Users className="h-4 w-4 text-primary" /><h2 className="text-base font-bold text-white">Топ трейдеров</h2></div>

              <div className="mt-4 space-y-2">

                {(stats.data?.topUsers ?? []).slice(0, 6).map((user) => (

                  <div key={user.uid} className="rounded-2xl border border-white/10 bg-card/60 p-3">

                    <p className="text-sm font-semibold text-white">{user.username}</p>

                    <p className="mt-1 text-[11px] text-muted-foreground">UID {user.uid} | Balance $${user.balance.toFixed(2)}</p>

                  </div>

                ))}

              </div>

            </section>

          </div>

        )}



        {tab === "broadcasts" && (

          <div className="mt-4 grid gap-4 xl:grid-cols-[0.95fr_1.05fr]">

            <section className="glass-panel rounded-[1.6rem] border border-primary/20 p-4 text-left">

              <div className="inline-flex items-center gap-2"><Megaphone className="h-4 w-4 text-primary" /><h2 className="text-base font-bold text-white">Новая рассылка</h2></div>

              <form onSubmit={(e) => void sendBroadcast(e)} className="mt-4 space-y-3">

                <Field label="Сегмент">

                  <select value={broadcastSegment} onChange={(e) => setBroadcastSegment(e.target.value as BroadcastLog["segment"])} className={inputCls}>

                    <option value="all">Все пользователи</option>

                    <option value="verified">Только верифицированные</option>

                    <option value="non_verified">Только неверифицированные</option>

                  </select>

                </Field>

                <Field label="Текст">

                  <textarea value={broadcastText} onChange={(e) => setBroadcastText(e.target.value)} rows={4} className={inputCls} placeholder="Текст рассылки" />

                </Field>

                <div className="grid gap-3 md:grid-cols-2">

                  <Field label="Тип контента">

                    <select value={broadcastMediaType} onChange={(e) => setBroadcastMediaType(e.target.value as BroadcastLog["mediaType"])} className={inputCls}>

                      <option value="text">Только текст</option>

                      <option value="photo">Фото</option>

                      <option value="video">Видео</option>

                      <option value="document">Документ</option>

                    </select>

                  </Field>

                  <Field label="Ссылка / file_id">

                    <input value={broadcastMediaUrl} onChange={(e) => setBroadcastMediaUrl(e.target.value)} className={inputCls} placeholder="Нужно только для медиа" />

                  </Field>

                </div>

                <button type="submit" className={btnPrimary}>Отправить</button>

              </form>

            </section>



            <section className="glass-panel rounded-[1.6rem] border border-white/10 p-4 text-left">

              <div className="flex items-center justify-between">

                <h2 className="text-base font-bold text-white">История рассылок</h2>

                <button onClick={() => broadcastsQuery.refetch()} className="text-xs font-bold text-primary underline">Обновить</button>

              </div>

              <div className="mt-4 space-y-2">

                {broadcasts.map((item) => (

                  <div key={item.id} className="rounded-2xl border border-white/10 bg-card/60 p-3">

                    <p className="text-sm font-semibold text-white">{getSegmentLabel(item.segment)} · {formatDate(item.createdAt)}</p>

                    <p className="mt-1 text-sm text-muted-foreground">{item.text || "Без текста"}</p>

                    {item.mediaType !== "text" && <p className="mt-1 text-[11px] text-muted-foreground">{getMediaTypeLabel(item.mediaType)} · {item.mediaUrl}</p>}

                    <p className="mt-2 text-[11px] text-primary">Отправлено {item.sentCount} · Ошибок {item.failedCount}</p>

                  </div>

                ))}

              </div>

            </section>

          </div>

        )}



        {tab === "signals" && (

          <div className="mt-4 grid gap-4 xl:grid-cols-[0.95fr_1.05fr]">

            <section className="glass-panel rounded-[1.6rem] border border-primary/20 p-4 text-left">

              <div className="inline-flex items-center gap-2"><Signal className="h-4 w-4 text-primary" /><h2 className="text-base font-bold text-white">Публикация сигнала</h2></div>

              <div className="mt-4 rounded-2xl border border-white/10 bg-card/60 p-3">

                <div className="flex items-center justify-between gap-3">

                  <div>

                    <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground">Поставка сигналов</p>

                    <p className={`mt-1 text-sm font-semibold ${supplyEnabled ? "text-emerald-200" : "text-rose-200"}`}>

                      {signalSupply.isLoading ? "Загрузка..." : supplyEnabled ? "Включена" : "Остановлена"}

                    </p>

                    <p className="mt-1 text-[11px] text-muted-foreground">Остановка незаметна для пользователей.</p>

                  </div>

                  <button

                    type="button"

                    onClick={() => void toggleSignalSupply()}

                    disabled={signalSupply.isLoading}

                    className={`inline-flex h-9 items-center rounded-xl border px-3 text-[11px] font-bold uppercase tracking-[0.1em] ${

                      supplyEnabled

                        ? "border-rose-400/40 bg-rose-500/10 text-rose-200"

                        : "border-emerald-400/40 bg-emerald-500/10 text-emerald-200"

                    }`}

                  >

                    {supplyEnabled ? "Остановить" : "Возобновить"}

                  </button>

                </div>

              </div>



              <form onSubmit={(e) => void publishSignal(e)} className="mt-4 grid grid-cols-1 gap-3">

                <Field label="Тема публикации">

                  <select value={signalTarget} onChange={(e) => setSignalTarget(e.target.value as "feed" | "mine")} className={inputCls}>

                    <option value="feed">Сигналы (основной поток)</option>

                    <option value="mine">Гермеса</option>

                  </select>

                </Field>

                <div className="grid gap-3 md:grid-cols-2">

                  <Field label="Актив"><input value={signalForm.asset} onChange={(e) => setSignalForm((current) => ({ ...current, asset: e.target.value }))} className={inputCls} /></Field>

                  <Field label="Направление">

                    <select value={signalForm.direction} onChange={(e) => setSignalForm((current) => ({ ...current, direction: e.target.value }))} className={inputCls}>

                      <option value="CALL">Вверх</option><option value="PUT">Вниз</option>

                    </select>

                  </Field>

                </div>

                <div className="grid gap-3 md:grid-cols-3">

                  <Field label="Рынок">

                    <select value={signalForm.market} onChange={(e) => setSignalForm((current) => ({ ...current, market: e.target.value }))} className={inputCls}>

                      <option value="Forex">Форекс</option><option value="OTC">Внебиржевой</option><option value="Crypto">Крипто</option>

                    </select>

                  </Field>

                  <Field label="Таймфрейм"><input value={signalForm.timeframe} onChange={(e) => setSignalForm((current) => ({ ...current, timeframe: e.target.value }))} className={inputCls} /></Field>

                  <Field label="Уверенность"><input value={signalForm.confidence} onChange={(e) => setSignalForm((current) => ({ ...current, confidence: e.target.value.replace(/\D/g, "") }))} className={inputCls} /></Field>

                </div>

                <Field label="Комментарий"><textarea value={signalForm.note} onChange={(e) => setSignalForm((current) => ({ ...current, note: e.target.value }))} rows={3} className={inputCls} /></Field>

                <button type="submit" className={btnPrimary}>Опубликовать сигнал</button>

              </form>

              <div className="mt-6 rounded-[1.4rem] border border-primary/20 bg-primary/5 p-4">

                <div>

                  <p className="text-sm font-bold text-white">Пакетная загрузка сигналов</p>

                  <p className="mt-1 text-[11px] leading-5 text-muted-foreground">
                    Вставьте список строк и выберите дату, чтобы сигналы появились у пользователей
                    в нужный день и с указанным временем.
                  </p>

                </div>

                <form onSubmit={(e) => void publishSignalBatch(e)} className="mt-4 grid grid-cols-1 gap-3">

                  <div className="grid gap-3 md:grid-cols-3">

                    <Field label="Дата публикации">
                      <input type="date" value={bulkSignalDate} onChange={(e) => setBulkSignalDate(e.target.value)} className={inputCls} />
                    </Field>

                    <Field label="Рынок">

                      <select value={signalForm.market} onChange={(e) => setSignalForm((current) => ({ ...current, market: e.target.value }))} className={inputCls}>

                        <option value="Forex">Форекс</option><option value="OTC">Внебиржевой</option><option value="Crypto">Крипто</option>

                      </select>

                    </Field>

                    <Field label="Уверенность">
                      <input value={signalForm.confidence} onChange={(e) => setSignalForm((current) => ({ ...current, confidence: e.target.value.replace(/\D/g, "") }))} className={inputCls} />
                    </Field>

                  </div>

                  <Field label="Список сигналов">
                    <textarea
                      value={bulkSignalRows}
                      onChange={(e) => setBulkSignalRows(e.target.value)}
                      rows={10}
                      className={inputCls}
                      placeholder={"0:00;EURCAD;CALL;1\n0:01;AUDJPY;CALL;1\n0:14;GBPCAD;CALL;1"}
                    />
                  </Field>

                  <p className="text-[11px] leading-5 text-muted-foreground">
                    Формат строки: время;пара;направление;таймфрейм. Например:
                    `0:16;EURCAD;CALL;1`
                  </p>

                  <button type="submit" className={btnPrimary}>Опубликовать список сигналов</button>

                </form>

              </div>

            </section>



            <section className="glass-panel rounded-[1.6rem] border border-white/10 p-4 text-left">

              <div className="flex flex-wrap items-center justify-between gap-2">

                <h2 className="text-base font-bold text-white">Последние сигналы</h2>

                <div className="flex flex-wrap items-center gap-2">

                  <button

                    type="button"

                    onClick={() => void clearFeedSignals()}

                    className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-rose-400/40 bg-rose-500/10 px-3 text-[11px] font-bold uppercase tracking-[0.08em] text-rose-200 transition-colors hover:border-rose-400/60 hover:bg-rose-500/15"

                  >

                    <Trash2 className="h-3.5 w-3.5" />

                    Очистить ленту

                  </button>

                  <button type="button" onClick={() => void signals.refetch()} className="text-xs font-bold text-primary underline">

                    Обновить

                  </button>

                </div>

              </div>

              <p className="mt-2 text-[11px] leading-5 text-muted-foreground">

                Очищается только основной поток «Сигналы». Гермеса не затрагивается.

              </p>

              <div className="mt-4 space-y-2">

                {(signals.data?.items ?? []).slice(0, 10).map((item) => (

                  <div key={item.id} className="rounded-2xl border border-white/10 bg-card/60 p-3">

                    <p className="text-sm font-semibold text-white">{item.asset} · {item.direction === "CALL" ? "Вверх" : "Вниз"} · {item.timeframe}</p>

                    <p className="mt-1 text-[11px] text-muted-foreground">{getMarketLabel(item.market)} · {item.confidence}% · {formatDate(item.publishedAt)}</p>

                  </div>

                ))}

              </div>

            </section>

          </div>

        )}

        {tab === "tournaments" && (

          <div className="mt-4 grid gap-4 xl:grid-cols-[0.95fr_1.05fr]">

            <section className="glass-panel rounded-[1.6rem] border border-primary/20 p-4 text-left">

              <div className="flex items-center justify-between"><div className="inline-flex items-center gap-2"><Trophy className="h-4 w-4 text-primary" /><h2 className="text-base font-bold text-white">Форма турнира</h2></div><button onClick={resetTournamentForm} className={btnSecondary}>Новый</button></div>

              <div className="mt-4 grid gap-3 md:grid-cols-2">

                <Field label="ID турнира"><input value={form.id} onChange={(e) => setForm((current) => ({ ...current, id: e.target.value }))} className={inputCls} placeholder="весенний-турнир-2026" /></Field>

                <Field label="Название"><input value={form.title} onChange={(e) => setForm((current) => ({ ...current, title: e.target.value }))} className={inputCls} placeholder="Весенний турнир" /></Field>

                <Field label="Статус"><select value={form.status} onChange={(e) => setForm((current) => ({ ...current, status: e.target.value as Tournament["status"] }))} className={inputCls}><option value="active">Активный</option><option value="upcoming">Скоро</option><option value="completed">Завершенный</option></select></Field>

                <Field label="Призовой фонд"><input value={form.prizePool} onChange={(e) => setForm((current) => ({ ...current, prizePool: e.target.value }))} className={inputCls} /></Field>

                <Field label="Период"><input value={form.periodLabel} onChange={(e) => setForm((current) => ({ ...current, periodLabel: e.target.value }))} className={inputCls} /></Field>

                <Field label="Ссылка на пост"><input value={form.sourceLink} onChange={(e) => setForm((current) => ({ ...current, sourceLink: e.target.value }))} className={inputCls} /></Field>

                <Field label="Начало"><input value={form.startsAt} onChange={(e) => setForm((current) => ({ ...current, startsAt: e.target.value }))} className={inputCls} placeholder="2026.09.03 19:03" /></Field>

                <Field label="Окончание"><input value={form.endsAt} onChange={(e) => setForm((current) => ({ ...current, endsAt: e.target.value }))} className={inputCls} placeholder="2026.09.10 19:03" /></Field>

              </div>

              <div className="mt-3 grid gap-3">

                <Field label="Условия входа"><input value={form.entryRequirement} onChange={(e) => setForm((current) => ({ ...current, entryRequirement: e.target.value }))} className={inputCls} /></Field>

                <Field label="Описание"><textarea value={form.description} onChange={(e) => setForm((current) => ({ ...current, description: e.target.value }))} rows={3} className={inputCls} /></Field>

                <Field label="Правила"><textarea value={form.rules} onChange={(e) => setForm((current) => ({ ...current, rules: e.target.value }))} rows={3} className={inputCls} /></Field>

              </div>



              <div className="mt-4 space-y-3">

                <div className="flex items-center justify-between"><p className="text-sm font-bold text-white">Победители</p><button type="button" onClick={() => setForm((current) => ({ ...current, winners: [...current.winners, createEmptyWinner(String(current.winners.length + 1))] }))} className={btnSecondary}>Добавить место</button></div>

                {form.winners.map((winner, index) => (

                  <div key={`winner-${index}`} className="grid gap-2 rounded-2xl border border-white/10 bg-card/60 p-3 md:grid-cols-[70px_1fr_1fr_120px_44px]">

                    <input value={winner.place} onChange={(e) => setForm((current) => ({ ...current, winners: current.winners.map((item, rowIndex) => rowIndex === index ? { ...item, place: e.target.value } : item) }))} className={inputCls} placeholder="1" />

                    <input value={winner.name} onChange={(e) => setForm((current) => ({ ...current, winners: current.winners.map((item, rowIndex) => rowIndex === index ? { ...item, name: e.target.value } : item) }))} className={inputCls} placeholder="Имя" />

                    <input value={winner.userId} onChange={(e) => setForm((current) => ({ ...current, winners: current.winners.map((item, rowIndex) => rowIndex === index ? { ...item, userId: e.target.value } : item) }))} className={inputCls} placeholder="UID" />

                    <input value={winner.prize} onChange={(e) => setForm((current) => ({ ...current, winners: current.winners.map((item, rowIndex) => rowIndex === index ? { ...item, prize: e.target.value } : item) }))} className={inputCls} placeholder="$600" />

                    <button type="button" onClick={() => setForm((current) => ({ ...current, winners: current.winners.filter((_, rowIndex) => rowIndex !== index) }))} className={btnIcon}><X className="h-4 w-4" /></button>

                  </div>

                ))}

              </div>



              <div className="mt-4 space-y-3">

                <div className="flex items-center justify-between"><p className="text-sm font-bold text-white">Выплаты</p><button type="button" onClick={() => setForm((current) => ({ ...current, payouts: [...current.payouts, createEmptyPayout()] }))} className={btnSecondary}>Добавить выплату</button></div>

                {form.payouts.map((payout, index) => (

                  <div key={`payout-${index}`} className="grid gap-2 rounded-2xl border border-white/10 bg-card/60 p-3 md:grid-cols-[120px_1fr_120px_1fr_44px]">

                    <input value={payout.payoutId} onChange={(e) => setForm((current) => ({ ...current, payouts: current.payouts.map((item, rowIndex) => rowIndex === index ? { ...item, payoutId: e.target.value } : item) }))} className={inputCls} placeholder="324214" />

                    <input value={payout.userId} onChange={(e) => setForm((current) => ({ ...current, payouts: current.payouts.map((item, rowIndex) => rowIndex === index ? { ...item, userId: e.target.value } : item) }))} className={inputCls} placeholder="UID" />

                    <input value={payout.amount} onChange={(e) => setForm((current) => ({ ...current, payouts: current.payouts.map((item, rowIndex) => rowIndex === index ? { ...item, amount: e.target.value } : item) }))} className={inputCls} placeholder="$600" />

                    <input value={payout.status} onChange={(e) => setForm((current) => ({ ...current, payouts: current.payouts.map((item, rowIndex) => rowIndex === index ? { ...item, status: e.target.value } : item) }))} className={inputCls} placeholder="Завершено" />

                    <button type="button" onClick={() => setForm((current) => ({ ...current, payouts: current.payouts.filter((_, rowIndex) => rowIndex !== index) }))} className={btnIcon}><X className="h-4 w-4" /></button>

                  </div>

                ))}

              </div>



              <Field label="Итоговый текст"><textarea value={form.summaryText} onChange={(e) => setForm((current) => ({ ...current, summaryText: e.target.value }))} rows={5} className={`${inputCls} mt-4`} /></Field>

              <div className="mt-4 flex flex-wrap gap-2"><button type="button" onClick={() => void saveTournament("create")} className={btnPrimary}>Создать</button><button type="button" onClick={() => void saveTournament("update")} className={btnSecondary}>Сохранить</button><button type="button" onClick={() => void finalizeTournament()} className={btnPrimary}>Подвести итоги</button></div>

            </section>



            <section className="glass-panel rounded-[1.6rem] border border-white/10 p-4 text-left">

              <div className="flex items-center justify-between"><h2 className="text-base font-bold text-white">Список турниров</h2><button onClick={() => tournamentsQuery.refetch()} className="text-xs font-bold text-primary underline">Обновить</button></div>

              <div className="mt-4 space-y-3">

                {tournaments.map((item) => (

                  <div key={item.id} className="rounded-[1.4rem] border border-white/10 bg-card/60 p-4">

                    <div className="flex items-start justify-between gap-3">

                      <div>

                        <p className="text-sm font-semibold text-white">{item.title}</p>

                        <p className="mt-1 text-[11px] text-muted-foreground">{getStatusLabel(item.status)} · {item.prizePool} · {item.periodLabel}</p>

                        <p className="mt-1 text-[11px] text-muted-foreground">{toDisplayDate(item.startsAt)}{" > "}{toDisplayDate(item.endsAt)}</p>

                        {item.status !== "completed" && <p className="mt-1 text-[11px] text-primary">Участников сейчас: {item.liveParticipantsCount ?? 0}</p>}

                      </div>

                      <span className="rounded-full border border-primary/30 bg-primary/10 px-2 py-1 text-[10px] font-bold text-primary">{getStatusLabel(item.status)}</span>

                    </div>

                    <div className="mt-3 flex flex-wrap gap-2">

                      <button onClick={() => syncFromTournament(item.id)} className={btnSecondary}>Редактировать</button>

                      {item.status === "upcoming" && <button onClick={() => void changeTournamentStatus(item, "active")} className={btnPrimary}>Сделать активным</button>}

                      {item.status === "active" && <button onClick={() => { syncFromTournament(item.id); setMessage(`Загружен активный турнир ${item.title} для подведения итогов`); }} className={btnPrimary}>Подвести итоги</button>}

                      {item.status === "active" && item.summaryText && item.winners.length > 0 && <button onClick={() => void finalizeTournament(item.id)} className={btnSecondary}>Завершить</button>}

                    </div>

                  </div>

                ))}

              </div>

            </section>

          </div>

        )}

        {tab === "withdrawals" && (

          <div className="mt-4 grid gap-4 xl:grid-cols-[1.1fr_0.9fr]">

            <section className="glass-panel rounded-[1.6rem] border border-white/10 p-4 text-left">

              <div className="flex items-center justify-between">

                <div className="inline-flex items-center gap-2"><Wallet className="h-4 w-4 text-primary" /><h2 className="text-base font-bold text-white">Заявки на вывод</h2></div>

                <button onClick={() => withdrawalsQuery.refetch()} className="text-xs font-bold text-primary underline">Обновить</button>

              </div>

              {withdrawalsQuery.isLoading ? (

                <p className="mt-4 text-sm text-muted-foreground">Загрузка заявок...</p>

              ) : withdrawals.length === 0 ? (

                <p className="mt-4 text-sm text-muted-foreground">Пока нет заявок на вывод.</p>

              ) : (

                <div className="mt-4 space-y-3">

                  {withdrawals.map((item) => {

                    const amount = Number(item.amountUsd ?? 0);

                    const isProcessed = item.status === "processed";

                    return (

                      <div key={item.id} className="rounded-[1.4rem] border border-white/10 bg-card/60 p-4">

                        <div className="flex items-start justify-between gap-3">

                          <div>

                            <p className="text-sm font-semibold text-white">UID {item.uid || "-"}</p>

                            <p className="mt-1 text-[11px] text-muted-foreground">Телеграм {item.telegramId || "-"} · {formatDate(item.createdAt)}</p>

                            <p className="mt-2 text-sm font-semibold text-primary">Сумма ${amount.toFixed(2)}</p>

                          </div>

                          <span className={`rounded-full border px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] ${isProcessed ? "border-emerald-400/40 bg-emerald-400/10 text-emerald-200" : "border-primary/35 bg-primary/12 text-primary"}`}>

                            {isProcessed ? "Обработана" : "Ожидает"}

                          </span>

                        </div>

                        <div className="mt-3 flex flex-wrap items-center gap-2">

                          {!isProcessed ? (

                            <button onClick={() => void processWithdrawal(item.id)} disabled={processingWithdrawalId === item.id} className={btnPrimary}>

                              {processingWithdrawalId === item.id ? "Обработка..." : "Заявка обработана"}

                            </button>

                          ) : (

                            <span className="text-[11px] text-muted-foreground">Обработано {item.processedAt ? formatDate(item.processedAt) : "-"}</span>

                          )}

                          {item.processedBy && <span className="text-[11px] text-muted-foreground">Админ {item.processedBy}</span>}

                        </div>

                      </div>

                    );

                  })}

                </div>

              )}

            </section>



            <section className="glass-panel rounded-[1.6rem] border border-primary/20 p-4 text-left">

              <div className="inline-flex items-center gap-2"><ClipboardCheck className="h-4 w-4 text-primary" /><h2 className="text-base font-bold text-white">Регламент вывода</h2></div>

              <div className="mt-3 space-y-2 text-sm text-muted-foreground">

                <p>Вывод доступен по средам с 17:00 до 19:00 МСК.</p>

                <p>Один пользователь может иметь одну активную заявку.</p>

                <p>После обработки заявка помечается как завершенная и пользователю отправляется уведомление.</p>

              </div>

            </section>

          </div>

        )}



        {message && <p className="mt-4 text-sm font-semibold text-primary">{message}</p>}

      </div>



      <nav className="app-nav">

        <NavItem icon={House} label="Главная" onClick={() => setLocation("/dashboard")} />

        <NavItem icon={BarChart3} label="Сигналы" onClick={() => setLocation("/signals")} />

        <NavItem icon={Pickaxe} label="Гермеса" onClick={() => setLocation("/mine")} />

        <NavItem icon={ClipboardCheck} label="Копитрейд" onClick={() => setLocation("/copytrading")} />

        <NavItem icon={Shield} label="Админ" active onClick={() => setLocation("/admin")} />

        <NavItem icon={UserRound} label="Профиль" onClick={() => setLocation("/profile")} />

      </nav>

    </Layout>

  );

}



const inputCls = "w-full rounded-xl border border-white/10 bg-card/80 px-3 py-2 text-sm text-white focus:border-primary/40 focus:outline-none";

const btnPrimary = "rounded-xl border border-primary/35 bg-primary/12 px-4 py-2 text-xs font-bold uppercase tracking-[0.08em] text-primary";

const btnSecondary = "rounded-xl border border-white/15 bg-card/70 px-4 py-2 text-xs font-bold uppercase tracking-[0.08em] text-white";

const btnIcon = "inline-flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 bg-card/80 text-muted-foreground transition-colors hover:text-rose-300";



function Field({ label, children }: { label: string; children: ReactNode }) {

  return <label className="block"><p className="mb-1 text-[11px] uppercase tracking-[0.1em] text-muted-foreground">{label}</p>{children}</label>;

}



function StatCard({ label, value }: { label: string; value: string }) {

  return <div className="glass-panel rounded-xl border border-white/10 p-3 text-left"><p className="text-[11px] uppercase tracking-[0.1em] text-muted-foreground">{label}</p><p className="mt-1 text-lg font-black text-white">{value}</p></div>;

}



function MiniMetric({ label, value }: { label: string; value: string }) {

  return <div className="rounded-2xl border border-white/10 bg-card/60 p-3"><p className="text-[10px] uppercase tracking-[0.14em] text-muted-foreground">{label}</p><p className="mt-2 text-sm font-bold text-white">{value}</p></div>;

}



function TabBtn({ icon: Icon, label, active, onClick }: { icon: ComponentType<{ className?: string }>; label: string; active?: boolean; onClick?: () => void; }) {

  return (

    <button onClick={onClick} className={`inline-flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold uppercase tracking-[0.08em] transition-all ${active ? "border-primary/35 bg-primary/12 text-primary" : "border-white/10 bg-card/70 text-muted-foreground"}`}>

      <Icon className="h-4 w-4" />

      {label}

    </button>

  );

}



function NavItem({ icon: Icon, label, active, onClick }: { icon: ComponentType<{ className?: string }>; label: string; active?: boolean; onClick?: () => void; }) {

  return (

    <button onClick={onClick} className="app-nav-item">

      <div className={`app-nav-icon ${active ? "app-nav-icon-active" : ""}`}>

        <Icon className="h-4 w-4" />

      </div>

      <span className={`app-nav-label ${active ? "app-nav-label-active" : ""}`}>{label}</span>

    </button>

  );

}





