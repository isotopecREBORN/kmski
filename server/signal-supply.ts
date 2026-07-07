import { firestore } from "./firebase";
import { log } from "./index";

export type SignalSupplyState = {
  enabled: boolean;
  updatedAt: string;
  updatedBy?: string;
};

const COLLECTION = "system_settings";
const DOC_ID = "signal_supply";
const CACHE_TTL_MS = 5000;

let cachedState: { value: SignalSupplyState; expiresAt: number } | null = null;

function nowIso(): string {
  return new Date().toISOString();
}

function normalizeState(data?: Record<string, unknown>): SignalSupplyState {
  const enabledRaw = data?.enabled;
  const enabled = typeof enabledRaw === "boolean" ? enabledRaw : true;
  const updatedAt = typeof data?.updatedAt === "string" ? data.updatedAt : nowIso();
  const updatedBy = typeof data?.updatedBy === "string" ? data.updatedBy : undefined;
  return { enabled, updatedAt, updatedBy };
}

export async function getSignalSupplyState(): Promise<SignalSupplyState> {
  const now = Date.now();
  if (cachedState && cachedState.expiresAt > now) {
    return cachedState.value;
  }

  try {
    const snap = await firestore.collection(COLLECTION).doc(DOC_ID).get();
    const state = snap.exists ? normalizeState(snap.data() as Record<string, unknown>) : normalizeState();
    cachedState = { value: state, expiresAt: now + CACHE_TTL_MS };
    return state;
  } catch (error) {
    log(`Signal supply state read failed: ${String(error)}`, "signals");
    const fallback = normalizeState();
    cachedState = { value: fallback, expiresAt: now + CACHE_TTL_MS };
    return fallback;
  }
}

export async function setSignalSupplyState(enabled: boolean, updatedBy?: string): Promise<SignalSupplyState> {
  const state: SignalSupplyState = {
    enabled: Boolean(enabled),
    updatedAt: nowIso(),
    updatedBy: updatedBy?.trim() || undefined,
  };
  await firestore.collection(COLLECTION).doc(DOC_ID).set(state, { merge: true });
  cachedState = { value: state, expiresAt: Date.now() + CACHE_TTL_MS };
  return state;
}

export async function isSignalSupplyEnabled(): Promise<boolean> {
  const state = await getSignalSupplyState();
  return state.enabled;
}
