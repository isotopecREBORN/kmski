import { firestore } from "./firebase";

export type TournamentStatus = "active" | "upcoming" | "completed";

export type TournamentWinner = {
  place: number;
  name: string;
  userId: string;
  prize: string;
};

export type TournamentPayout = {
  payoutId: string;
  userId: string;
  amount: string;
  status: string;
};

export type TournamentRecord = {
  id: string;
  title: string;
  status: TournamentStatus;
  description: string;
  prizePool: string;
  periodLabel: string;
  sourceLink: string;
  startsAt: string;
  endsAt: string;
  entryRequirement: string;
  rules: string;
  summaryText: string;
  winners: TournamentWinner[];
  payouts: TournamentPayout[];
  createdAt: string;
  updatedAt: string;
};

const TOURNAMENTS_COLLECTION = "tournaments";
const defaultTournamentId = "completed-2026-03-04";

function nowIso(): string {
  return new Date().toISOString();
}

function normalizeTournament(
  id: string,
  data: Record<string, unknown>,
): TournamentRecord {
  return {
    id,
    title: String(data.title ?? "Турнир"),
    status:
      data.status === "active" || data.status === "upcoming" || data.status === "completed"
        ? data.status
        : "upcoming",
    description: String(data.description ?? ""),
    prizePool: String(data.prizePool ?? "$0"),
    periodLabel: String(data.periodLabel ?? ""),
    sourceLink: String(data.sourceLink ?? ""),
    startsAt: String(data.startsAt ?? ""),
    endsAt: String(data.endsAt ?? ""),
    entryRequirement: String(data.entryRequirement ?? "Верифицированный аккаунт и депозит от $10"),
    rules: String(data.rules ?? ""),
    summaryText: String(data.summaryText ?? ""),
    winners: Array.isArray(data.winners)
      ? data.winners.map((item) => {
          const row = item as Record<string, unknown>;
          return {
            place: Number(row.place ?? 0),
            name: String(row.name ?? ""),
            userId: String(row.userId ?? ""),
            prize: String(row.prize ?? ""),
          };
        })
      : [],
    payouts: Array.isArray(data.payouts)
      ? data.payouts.map((item) => {
          const row = item as Record<string, unknown>;
          return {
            payoutId: String(row.payoutId ?? ""),
            userId: String(row.userId ?? ""),
            amount: String(row.amount ?? ""),
            status: String(row.status ?? ""),
          };
        })
      : [],
    createdAt: String(data.createdAt ?? nowIso()),
    updatedAt: String(data.updatedAt ?? nowIso()),
  };
}

export async function ensureDefaultTournamentSeed(): Promise<void> {
  const ref = firestore.collection(TOURNAMENTS_COLLECTION).doc(defaultTournamentId);
  const doc = await ref.get();
  if (doc.exists) {
    return;
  }

  const payload: TournamentRecord = {
    id: defaultTournamentId,
    title: "Завершенный турнир 04.03.2026",
    status: "completed",
    description:
      "Турнир закрыт, выплаты отправлены на торговые кабинеты победителей. Полные результаты опубликованы в теме.",
    prizePool: "$1000",
    periodLabel: "04.03.2026",
    sourceLink: "https://t.me/c/3550532232/159930/159937",
    startsAt: "2026-03-01T00:00:00.000Z",
    endsAt: "2026-03-04T21:00:00.000Z",
    entryRequirement: "Верифицированный аккаунт и депозит от $10",
    rules: "Рейтинг формируется по итоговой прибыли и стабильности торговли. Итоги публикуются после закрытия турнира.",
    summaryText:
      "124641426 - 2684 балик, 297$ доход за день, 45% винрейт\n125051590 - 309 балик, 78$ доход за день, 59% винрейт\n122783436 - 320 балик, 62$ доход за день, 50% винрейт\n\n1 место: Alexey Z (ID 124641426) +600$\n2 место: Uladzislau K (ID 125051590) +300$\n3 место: Marina O (ID 122783436) +100$",
    winners: [
      { place: 1, name: "Alexey Z", userId: "124641426", prize: "$600" },
      { place: 2, name: "Uladzislau K", userId: "125051590", prize: "$300" },
      { place: 3, name: "Marina O", userId: "122783436", prize: "$100" },
    ],
    payouts: [
      { payoutId: "324214", userId: "124641426", amount: "$600.00", status: "Завершено" },
      { payoutId: "324215", userId: "125051590", amount: "$300.00", status: "Завершено" },
      { payoutId: "324216", userId: "122783436", amount: "$100.00", status: "Завершено" },
    ],
    createdAt: nowIso(),
    updatedAt: nowIso(),
  };

  await ref.set(payload, { merge: true });
}

export async function listTournaments(): Promise<TournamentRecord[]> {
  await ensureDefaultTournamentSeed();
  const snap = await firestore.collection(TOURNAMENTS_COLLECTION).get();
  return snap.docs
    .map((doc) => normalizeTournament(doc.id, doc.data() as Record<string, unknown>))
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
}

export async function createTournament(input: Partial<TournamentRecord>): Promise<TournamentRecord> {
  const id = String(input.id ?? `tournament-${Date.now()}`);
  const payload: TournamentRecord = {
    id,
    title: String(input.title ?? "Новый турнир"),
    status:
      input.status === "active" || input.status === "upcoming" || input.status === "completed"
        ? input.status
        : "upcoming",
    description: String(input.description ?? ""),
    prizePool: String(input.prizePool ?? "$0"),
    periodLabel: String(input.periodLabel ?? "Скоро"),
    sourceLink: String(input.sourceLink ?? ""),
    startsAt: String(input.startsAt ?? ""),
    endsAt: String(input.endsAt ?? ""),
    entryRequirement: String(input.entryRequirement ?? "Верифицированный аккаунт и депозит от $10"),
    rules: String(input.rules ?? ""),
    summaryText: String(input.summaryText ?? ""),
    winners: Array.isArray(input.winners) ? input.winners : [],
    payouts: Array.isArray(input.payouts) ? input.payouts : [],
    createdAt: nowIso(),
    updatedAt: nowIso(),
  };

  await firestore.collection(TOURNAMENTS_COLLECTION).doc(id).set(payload, { merge: true });
  return payload;
}

export async function updateTournament(
  id: string,
  patch: Partial<TournamentRecord>,
): Promise<TournamentRecord> {
  const ref = firestore.collection(TOURNAMENTS_COLLECTION).doc(id);
  const doc = await ref.get();
  const existing = doc.exists
    ? normalizeTournament(id, doc.data() as Record<string, unknown>)
    : await createTournament({ id });

  const next: TournamentRecord = {
    ...existing,
    ...patch,
    id,
    updatedAt: nowIso(),
  };

  await ref.set(next, { merge: true });
  return next;
}

export async function finalizeTournament(
  id: string,
  payload: {
    summaryText: string;
    winners: TournamentWinner[];
    payouts: TournamentPayout[];
    sourceLink?: string;
  },
): Promise<TournamentRecord> {
  return updateTournament(id, {
    status: "completed",
    summaryText: payload.summaryText,
    winners: payload.winners,
    payouts: payload.payouts,
    sourceLink: payload.sourceLink ?? "",
  });
}
