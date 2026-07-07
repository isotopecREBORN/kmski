import { firestore } from "./firebase";
import fs from "node:fs";
import path from "node:path";
import {
  type User,
  type VerifiedUser,
  type NonVerifiedUser,
  type InsertUser,
  type InsertVerifiedUser,
  type InsertNonVerifiedUser,
} from "@shared/schema";

const usersCollection = firestore.collection("users");
const allUsersCollection = firestore.collection("all_users");
const verifiedUsersCollection = firestore.collection("verified_users");
const nonVerifiedUsersCollection = firestore.collection("non_verified_users");

const VERIFIED_CACHE_TTL_MS = Number(process.env.VERIFIED_CACHE_TTL_MS ?? 60_000);
const verifiedCacheFilePath = path.resolve(process.cwd(), ".local/verified-users-cache.json");
const verifiedByTelegramCache = new Map<string, { user: VerifiedUser; cachedAt: number }>();
const verifiedByUidCache = new Map<string, { user: VerifiedUser; cachedAt: number }>();
let verifiedCacheLoaded = false;

function toDate(value: unknown): Date | null {
  if (!value) return null;
  if (value instanceof Date) return value;

  if (typeof value === "object" && value !== null && "toDate" in value) {
    const maybeFn = (value as { toDate?: () => Date }).toDate;
    if (typeof maybeFn === "function") {
      return maybeFn.call(value);
    }
  }

  return null;
}

function nextNumericId(): number {
  return Date.now() + Math.floor(Math.random() * 1000);
}

function normalizeUid(uid: string): string {
  return String(uid).trim();
}

function isQuotaExceededError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return message.includes("RESOURCE_EXHAUSTED") || message.toLowerCase().includes("quota exceeded");
}

function toDateValue(value: unknown): Date | null {
  if (!value) return null;
  if (value instanceof Date) return value;
  const parsed = new Date(String(value));
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function cacheVerifiedUser(user: VerifiedUser): void {
  const cachedAt = Date.now();
  if (user.telegramId) {
    verifiedByTelegramCache.set(String(user.telegramId).trim(), { user, cachedAt });
  }
  if (user.uid) {
    verifiedByUidCache.set(String(user.uid).trim(), { user, cachedAt });
  }
  persistVerifiedCache();
}

function getCachedVerifiedByTelegram(telegramId: string, allowStale = false): VerifiedUser | undefined {
  const entry = verifiedByTelegramCache.get(telegramId);
  if (!entry) return undefined;
  if (allowStale || Date.now() - entry.cachedAt <= VERIFIED_CACHE_TTL_MS) {
    return entry.user;
  }
  return undefined;
}

function getCachedVerifiedByUid(uid: string, allowStale = false): VerifiedUser | undefined {
  const entry = verifiedByUidCache.get(uid);
  if (!entry) return undefined;
  if (allowStale || Date.now() - entry.cachedAt <= VERIFIED_CACHE_TTL_MS) {
    return entry.user;
  }
  return undefined;
}

function loadVerifiedCacheFile(): void {
  if (verifiedCacheLoaded) return;
  verifiedCacheLoaded = true;
  try {
    if (!fs.existsSync(verifiedCacheFilePath)) return;
    const raw = fs.readFileSync(verifiedCacheFilePath, "utf8").trim();
    if (!raw) return;
    const payload = JSON.parse(raw) as {
      byTelegramId?: Record<string, VerifiedUser>;
      byUid?: Record<string, VerifiedUser>;
    };
    const now = Date.now();
    if (payload.byTelegramId) {
      for (const [key, value] of Object.entries(payload.byTelegramId)) {
        if (!key || !value) continue;
        const hydrated: VerifiedUser = {
          ...value,
          verifiedAt: toDateValue((value as Record<string, unknown>).verifiedAt),
        };
        verifiedByTelegramCache.set(key, { user: hydrated, cachedAt: now });
      }
    }
    if (payload.byUid) {
      for (const [key, value] of Object.entries(payload.byUid)) {
        if (!key || !value) continue;
        const hydrated: VerifiedUser = {
          ...value,
          verifiedAt: toDateValue((value as Record<string, unknown>).verifiedAt),
        };
        verifiedByUidCache.set(key, { user: hydrated, cachedAt: now });
      }
    }
  } catch {
    // ignore cache parsing errors
  }
}

function persistVerifiedCache(): void {
  try {
    fs.mkdirSync(path.dirname(verifiedCacheFilePath), { recursive: true });
    const byTelegramId: Record<string, VerifiedUser> = {};
    const byUid: Record<string, VerifiedUser> = {};
    for (const [key, value] of verifiedByTelegramCache.entries()) {
      byTelegramId[key] = value.user;
    }
    for (const [key, value] of verifiedByUidCache.entries()) {
      byUid[key] = value.user;
    }
    fs.writeFileSync(
      verifiedCacheFilePath,
      JSON.stringify({ byTelegramId, byUid, savedAt: new Date().toISOString() }),
      "utf8",
    );
  } catch {
    // ignore cache write errors
  }
}

function readString(data: Record<string, unknown>, ...keys: string[]): string {
  for (const key of keys) {
    const value = data[key];
    if (typeof value === "string" && value.trim()) {
      return value.trim();
    }
    if (typeof value === "number" && Number.isFinite(value)) {
      return String(value);
    }
  }
  return "";
}

function mapVerifiedUser(docId: string, data: Record<string, unknown>): VerifiedUser {
  const verifiedAt = toDate(data.verifiedAt ?? data.verified_at);
  const uid = readString(data, "uid", "traderId", "trader_id") || docId;
  return {
    id: Number(data.id ?? nextNumericId()),
    uid,
    telegramId: readString(data, "telegramId", "telegram_id") || null,
    username: readString(data, "username") || null,
    balance: readString(data, "balance") || null,
    // Support both camelCase and snake_case from legacy documents.
    isVerified: Boolean(data.isVerified ?? data.is_verified ?? verifiedAt),
    verifiedAt,
  };
}

export interface IStorage {
  getUserByTelegramId(telegramId: string): Promise<User | undefined>;
  getVerifiedUserByTelegramId(telegramId: string): Promise<VerifiedUser | undefined>;
  ensureTelegramUserProfile(input: { telegramId: string; username?: string; firstName?: string }): Promise<void>;
  linkVerifiedUserToTelegram(
    uid: string,
    input: { telegramId: string; username?: string; firstName?: string },
  ): Promise<void>;
  createUser(user: InsertUser): Promise<User>;
  isTraderIdUsed(uid: string): Promise<boolean>;
  getVerifiedUserByUid(uid: string): Promise<VerifiedUser | undefined>;
  createVerifiedUser(user: InsertVerifiedUser): Promise<VerifiedUser>;
  saveNonVerifiedUser(user: InsertNonVerifiedUser): Promise<NonVerifiedUser>;
}

export class DatabaseStorage implements IStorage {
  async getUserByTelegramId(telegramId: string): Promise<User | undefined> {
    const [usersSnap, allUsersSnap] = await Promise.all([
      usersCollection.where("telegramId", "==", telegramId).limit(1).get(),
      allUsersCollection.where("telegram_id", "==", telegramId).limit(1).get(),
    ]);
    const doc = usersSnap.docs[0] ?? allUsersSnap.docs[0];
    if (!doc) return undefined;

    const data = doc.data() as Record<string, unknown>;
    return {
      id: Number(data.id ?? nextNumericId()),
      telegramId: readString(data, "telegramId", "telegram_id"),
      username: readString(data, "username") || null,
      firstName: readString(data, "firstName", "first_name") || null,
      createdAt: toDate(data.createdAt ?? data.created_at),
    };
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const id = nextNumericId();
    const payload = {
      id,
      telegramId: insertUser.telegramId ?? null,
      username: insertUser.username ?? null,
      firstName: insertUser.firstName ?? null,
      createdAt: new Date(),
    };

    const ref = await usersCollection.add(payload);
    const saved = await ref.get();
    const data = saved.data()!;

    return {
      id: Number(data.id),
      telegramId: data.telegramId ? String(data.telegramId) : null,
      username: data.username ? String(data.username) : null,
      firstName: data.firstName ? String(data.firstName) : null,
      createdAt: toDate(data.createdAt),
    };
  }

  async ensureTelegramUserProfile(input: {
    telegramId: string;
    username?: string;
    firstName?: string;
  }): Promise<void> {
    const telegramId = String(input.telegramId).trim();
    if (!telegramId) return;
    try {
      const existing = await usersCollection.where("telegramId", "==", telegramId).limit(1).get();
      const payload = {
        telegramId,
        telegram_id: telegramId,
        username: input.username ?? null,
        firstName: input.firstName ?? null,
        first_name: input.firstName ?? null,
        updatedAt: new Date(),
        createdAt: new Date(),
      };

      if (existing.empty) {
        await usersCollection.add(payload);
      } else {
        await existing.docs[0]!.ref.set(
          {
            telegramId,
            telegram_id: telegramId,
            username: input.username ?? existing.docs[0]!.data().username ?? null,
            firstName: input.firstName ?? existing.docs[0]!.data().firstName ?? null,
            first_name: input.firstName ?? existing.docs[0]!.data().first_name ?? null,
            updatedAt: new Date(),
          },
          { merge: true },
        );
      }

      await allUsersCollection.doc(telegramId).set(
        {
          telegram_id: telegramId,
          username: input.username ?? null,
          first_name: input.firstName ?? null,
          created_at: new Date(),
        },
        { merge: true },
      );
    } catch (error) {
      if (isQuotaExceededError(error)) {
        return;
      }
      throw error;
    }
  }

  async getVerifiedUserByTelegramId(telegramId: string): Promise<VerifiedUser | undefined> {
    const id = String(telegramId).trim();
    if (!id) return undefined;
    const cached = getCachedVerifiedByTelegram(id);
    if (cached) return cached;

    try {
      const [camelSnap, snakeSnap] = await Promise.all([
        verifiedUsersCollection.where("telegramId", "==", id).get(),
        verifiedUsersCollection.where("telegram_id", "==", id).get(),
      ]);
      const docs = [...camelSnap.docs, ...snakeSnap.docs];
      if (docs.length === 0) return undefined;
      const uniqueDocs = Array.from(new Map(docs.map((doc) => [doc.id, doc])).values());

      const ranked = uniqueDocs
        .map((doc) => {
          const data = doc.data() as Record<string, unknown>;
          const user = mapVerifiedUser(doc.id, data);
          const updatedAt = toDate(data.updatedAt)?.getTime() ?? 0;
          const verifiedAt = toDate(data.verifiedAt ?? data.verified_at)?.getTime() ?? 0;
          return {
            user,
            isVerified: Boolean(user.isVerified),
            recency: Math.max(updatedAt, verifiedAt),
          };
        })
        .sort((a, b) => {
          if (a.isVerified !== b.isVerified) {
            return Number(b.isVerified) - Number(a.isVerified);
          }
          return b.recency - a.recency;
        });

      const resolved = ranked[0]?.user;
      if (resolved) {
        cacheVerifiedUser(resolved);
      }
      return resolved;
    } catch (error) {
      if (isQuotaExceededError(error)) {
        const fallback = getCachedVerifiedByTelegram(id, true);
        if (fallback) return fallback;
        loadVerifiedCacheFile();
        return getCachedVerifiedByTelegram(id, true);
      }
      throw error;
    }
  }

  async linkVerifiedUserToTelegram(
    uid: string,
    input: { telegramId: string; username?: string; firstName?: string },
  ): Promise<void> {
    const normalizedUid = normalizeUid(uid);
    const telegramId = String(input.telegramId).trim();
    if (!normalizedUid || !telegramId) return;
    try {
      await verifiedUsersCollection.doc(normalizedUid).set(
        {
          uid: normalizedUid,
          traderId: normalizedUid,
          trader_id: normalizedUid,
          telegramId,
          telegram_id: telegramId,
          username: input.username ?? null,
          verifiedAt: new Date(),
          verified_at: new Date(),
          updatedAt: new Date(),
        },
        { merge: true },
      );

      await this.ensureTelegramUserProfile({
        telegramId,
        username: input.username,
        firstName: input.firstName,
      });

      await nonVerifiedUsersCollection.doc(telegramId).delete().catch(() => undefined);
    } catch (error) {
      if (isQuotaExceededError(error)) {
        cacheVerifiedUser({
          id: nextNumericId(),
          uid: normalizedUid,
          telegramId,
          username: input.username ?? null,
          balance: null,
          isVerified: true,
          verifiedAt: new Date(),
        });
        return;
      }
      throw error;
    }
  }

  async isTraderIdUsed(uid: string): Promise<boolean> {
    const normalizedUid = normalizeUid(uid);

    // Primary source of truth: trader UID as document id.
    const strictDoc = await verifiedUsersCollection.doc(normalizedUid).get();
    if (strictDoc.exists) {
      return true;
    }

    // Fallback for legacy records where UID could be stored as field.
    const [byStringUid, byTraderId, byTraderIdSnake] = await Promise.all([
      verifiedUsersCollection.where("uid", "==", normalizedUid).limit(1).get(),
      verifiedUsersCollection.where("traderId", "==", normalizedUid).limit(1).get(),
      verifiedUsersCollection.where("trader_id", "==", normalizedUid).limit(1).get(),
    ]);
    if (!byStringUid.empty || !byTraderId.empty || !byTraderIdSnake.empty) {
      return true;
    }

    const uidAsNumber = Number.parseInt(normalizedUid, 10);
    if (!Number.isNaN(uidAsNumber)) {
      const [byNumberUid, byTraderIdNumber, byTraderIdSnakeNumber] = await Promise.all([
        verifiedUsersCollection.where("uid", "==", uidAsNumber).limit(1).get(),
        verifiedUsersCollection.where("traderId", "==", uidAsNumber).limit(1).get(),
        verifiedUsersCollection.where("trader_id", "==", uidAsNumber).limit(1).get(),
      ]);
      if (!byNumberUid.empty || !byTraderIdNumber.empty || !byTraderIdSnakeNumber.empty) {
        return true;
      }
    }

    return false;
  }

  async getVerifiedUserByUid(uid: string): Promise<VerifiedUser | undefined> {
    const normalizedUid = normalizeUid(uid);
    if (!normalizedUid) return undefined;
    const cached = getCachedVerifiedByUid(normalizedUid);
    if (cached) return cached;

    try {
      // Primary lookup: strict UID as document id.
      const strictDoc = await verifiedUsersCollection.doc(normalizedUid).get();
      if (strictDoc.exists) {
        const mapped = mapVerifiedUser(strictDoc.id, strictDoc.data() as Record<string, unknown>);
        cacheVerifiedUser(mapped);
        return mapped;
      }

      // Fallback for legacy documents where UID was stored as field only.
      const [byStringUid, byTraderId, byTraderIdSnake] = await Promise.all([
        verifiedUsersCollection.where("uid", "==", normalizedUid).limit(1).get(),
        verifiedUsersCollection.where("traderId", "==", normalizedUid).limit(1).get(),
        verifiedUsersCollection.where("trader_id", "==", normalizedUid).limit(1).get(),
      ]);
      const doc = byStringUid.docs[0] ?? byTraderId.docs[0] ?? byTraderIdSnake.docs[0];
      if (doc) {
        const mapped = mapVerifiedUser(doc.id, doc.data() as Record<string, unknown>);
        cacheVerifiedUser(mapped);
        return mapped;
      }

      const uidAsNumber = Number.parseInt(normalizedUid, 10);
      if (!Number.isNaN(uidAsNumber)) {
        const [byNumberUid, byTraderIdNumber, byTraderIdSnakeNumber] = await Promise.all([
          verifiedUsersCollection.where("uid", "==", uidAsNumber).limit(1).get(),
          verifiedUsersCollection.where("traderId", "==", uidAsNumber).limit(1).get(),
          verifiedUsersCollection.where("trader_id", "==", uidAsNumber).limit(1).get(),
        ]);
        const numberDoc = byNumberUid.docs[0] ?? byTraderIdNumber.docs[0] ?? byTraderIdSnakeNumber.docs[0];
        if (numberDoc) {
          const mapped = mapVerifiedUser(numberDoc.id, numberDoc.data() as Record<string, unknown>);
          cacheVerifiedUser(mapped);
          return mapped;
        }
      }

      return undefined;
    } catch (error) {
      if (isQuotaExceededError(error)) {
        const fallback = getCachedVerifiedByUid(normalizedUid, true);
        if (fallback) return fallback;
        loadVerifiedCacheFile();
        return getCachedVerifiedByUid(normalizedUid, true);
      }
      throw error;
    }
  }

  async createVerifiedUser(insertUser: InsertVerifiedUser): Promise<VerifiedUser> {
    const normalizedUid = normalizeUid(insertUser.uid);
    const id = nextNumericId();
    const payload = {
      id,
      uid: normalizedUid,
      traderId: normalizedUid,
      trader_id: normalizedUid,
      telegramId: insertUser.telegramId ?? null,
      telegram_id: insertUser.telegramId ?? null,
      username: insertUser.username ?? null,
      balance: insertUser.balance ?? "0",
      isVerified: insertUser.isVerified ?? false,
      is_verified: insertUser.isVerified ?? false,
      verifiedAt: new Date(),
      verified_at: new Date(),
    };

    const ref = verifiedUsersCollection.doc(normalizedUid);
    try {
      await ref.set(payload, { merge: true });
      const saved = await ref.get();
      await (insertUser.telegramId
        ? nonVerifiedUsersCollection.doc(String(insertUser.telegramId).trim()).delete().catch(() => undefined)
        : Promise.resolve());
      const mapped = mapVerifiedUser(saved.id, saved.data() as Record<string, unknown>);
      cacheVerifiedUser(mapped);
      return mapped;
    } catch (error) {
      if (isQuotaExceededError(error)) {
        const fallback: VerifiedUser = {
          id,
          uid: normalizedUid,
          telegramId: insertUser.telegramId ?? null,
          username: insertUser.username ?? null,
          balance: insertUser.balance ?? "0",
          isVerified: insertUser.isVerified ?? false,
          verifiedAt: new Date(),
        };
        cacheVerifiedUser(fallback);
        return fallback;
      }
      throw error;
    }
  }

  async saveNonVerifiedUser(insertUser: InsertNonVerifiedUser): Promise<NonVerifiedUser> {
    const id = nextNumericId();
    const normalizedTelegramId = String(insertUser.telegramId).trim();
    const payload = {
      id,
      telegramId: normalizedTelegramId,
      telegram_id: normalizedTelegramId,
      firstName: insertUser.firstName ?? null,
      first_name: insertUser.firstName ?? null,
      traderId: insertUser.traderId,
      trader_id: insertUser.traderId,
      status: insertUser.status ?? "pending",
      createdAt: new Date(),
      created_at: new Date(),
    };

    const ref = nonVerifiedUsersCollection.doc(normalizedTelegramId);
    try {
      await ref.set(payload, { merge: true });
      const saved = await ref.get();
      const data = saved.data()!;

      return {
        id: Number(data.id),
        telegramId: readString(data as Record<string, unknown>, "telegramId", "telegram_id"),
        firstName: readString(data as Record<string, unknown>, "firstName", "first_name") || null,
        traderId: readString(data as Record<string, unknown>, "traderId", "trader_id"),
        status: data.status ? String(data.status) : null,
        createdAt: toDate(data.createdAt ?? data.created_at),
      };
    } catch (error) {
      if (isQuotaExceededError(error)) {
        return {
          id,
          telegramId: normalizedTelegramId,
          firstName: insertUser.firstName ?? null,
          traderId: insertUser.traderId,
          status: insertUser.status ?? "pending",
          createdAt: new Date(),
        };
      }
      throw error;
    }
  }
}

export const storage = new DatabaseStorage();
