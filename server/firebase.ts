import "./env";
import { cert, getApps, initializeApp, type App } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import BetterSqlite3 from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";

const SERVICE_ACCOUNT_FILE =
  process.env.FIREBASE_SERVICE_ACCOUNT_FILE ??
  "pocketoption-eb49b-firebase-adminsdk-4u3gw-534ec867d0.json";

const USE_LOCAL_DB_VALUES = new Set(["1", "true", "yes", "on"]);
const USE_LOCAL_DB = USE_LOCAL_DB_VALUES.has(
  String(process.env.USE_LOCAL_DB ?? process.env.LOCAL_DB ?? "").trim().toLowerCase(),
);
const LOCAL_DB_FILE = process.env.LOCAL_DB_FILE ?? ".local/local-db.sqlite";

type DocData = Record<string, unknown>;
type WhereFilter = { field: string; op: "=="; value: unknown };

const DATE_TAG = "__localdb_type";
type SqliteConstructor = typeof BetterSqlite3;
type SqliteDatabase = InstanceType<SqliteConstructor>;
type SqliteStatement<T = Record<string, unknown>> = ReturnType<SqliteDatabase["prepare"]> & {
  get(...params: unknown[]): T | undefined;
  all(...params: unknown[]): T[];
};

function cloneValue<T>(value: T): T {
  const cloner = (globalThis as { structuredClone?: <U>(input: U) => U }).structuredClone;
  if (typeof cloner === "function") {
    return cloner(value);
  }
  if (value === undefined || value === null) {
    return value;
  }
  return JSON.parse(JSON.stringify(value)) as T;
}

function serializeDoc(value: unknown): string {
  return JSON.stringify(value, (_key, item) => {
    if (item instanceof Date) {
      return { [DATE_TAG]: "Date", value: item.toISOString() };
    }
    return item;
  });
}

function parseDoc(raw: string): DocData {
  return JSON.parse(raw, (_key, item) => {
    if (
      item &&
      typeof item === "object" &&
      item[DATE_TAG] === "Date" &&
      typeof item.value === "string"
    ) {
      return new Date(item.value);
    }
    return item;
  }) as DocData;
}

function generateId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(16).slice(2)}`;
}

type OrderByDirection = "asc" | "desc";

function compareFieldValues(left: unknown, right: unknown): number {
  if (left instanceof Date && right instanceof Date) {
    return left.getTime() - right.getTime();
  }
  if (typeof left === "number" && typeof right === "number" && Number.isFinite(left) && Number.isFinite(right)) {
    return left - right;
  }
  return String(left ?? "").localeCompare(String(right ?? ""));
}

function encodeIndexValue(value: unknown): string | null {
  if (typeof value === "string") return `s:${value}`;
  if (typeof value === "number" && Number.isFinite(value)) return `n:${value}`;
  if (typeof value === "boolean") return `b:${value ? 1 : 0}`;
  if (value instanceof Date) return `d:${value.toISOString()}`;
  return null;
}

function extractIndexableFields(data: DocData): Array<[string, string]> {
  const result: Array<[string, string]> = [];
  for (const [field, raw] of Object.entries(data)) {
    const encoded = encodeIndexValue(raw);
    if (encoded !== null) {
      result.push([field, encoded]);
    }
  }
  return result;
}

function loadSqliteCtor(): SqliteConstructor {
  const ctor = BetterSqlite3 as unknown as SqliteConstructor;
  if (!ctor) {
    throw new Error("better-sqlite3 module not available");
  }
  return ctor;
}

class LocalDocRef {
  constructor(private collection: LocalCollection, public id: string) {}

  async get(): Promise<LocalDocSnapshot> {
    const data = this.collection.getDoc(this.id);
    return new LocalDocSnapshot(this.id, data, this);
  }

  async set(data: DocData, options?: { merge?: boolean }): Promise<void> {
    this.collection.setDoc(this.id, data, options);
  }

  async delete(): Promise<void> {
    this.collection.deleteDoc(this.id);
  }

  get collectionId(): string {
    return this.collection.id;
  }
}

class LocalDocSnapshot {
  constructor(
    public id: string,
    private dataValue: DocData | undefined,
    public ref: LocalDocRef,
  ) {}

  get exists(): boolean {
    return typeof this.dataValue !== "undefined";
  }

  data(): DocData | undefined {
    return this.dataValue ? cloneValue(this.dataValue) : undefined;
  }
}

class LocalQuerySnapshot {
  constructor(public docs: LocalDocSnapshot[]) {}

  get empty(): boolean {
    return this.docs.length === 0;
  }

  get size(): number {
    return this.docs.length;
  }
}

class LocalQuery {
  constructor(
    private collection: LocalCollection,
    private filters: WhereFilter[],
    private limitCount: number | null,
    private orderByField: string | null = null,
    private orderByDirection: OrderByDirection = "asc",
  ) {}

  where(field: string, op: "==", value: unknown): LocalQuery {
    if (op !== "==") {
      throw new Error(`Local DB only supports == operator, got ${op}`);
    }
    return new LocalQuery(
      this.collection,
      [...this.filters, { field, op, value }],
      this.limitCount,
      this.orderByField,
      this.orderByDirection,
    );
  }

  orderBy(field: string, direction: OrderByDirection = "asc"): LocalQuery {
    return new LocalQuery(
      this.collection,
      this.filters,
      this.limitCount,
      field,
      direction === "desc" ? "desc" : "asc",
    );
  }

  limit(count: number): LocalQuery {
    return new LocalQuery(
      this.collection,
      this.filters,
      Math.max(0, Math.floor(count)),
      this.orderByField,
      this.orderByDirection,
    );
  }

  async get(): Promise<LocalQuerySnapshot> {
    return this.collection.queryDocs(
      this.filters,
      this.limitCount,
      this.orderByField,
      this.orderByDirection,
    );
  }
}

class LocalCollection {
  constructor(private firestore: LocalSqliteFirestore, public id: string) {}

  doc(id: string): LocalDocRef {
    return new LocalDocRef(this, String(id));
  }

  async add(data: DocData): Promise<LocalDocRef> {
    const id = generateId(this.id);
    const ref = this.doc(id);
    await ref.set(data);
    return ref;
  }

  where(field: string, op: "==", value: unknown): LocalQuery {
    return new LocalQuery(this, [{ field, op, value }], null);
  }

  orderBy(field: string, direction: OrderByDirection = "asc"): LocalQuery {
    return new LocalQuery(this, [], null, field, direction === "desc" ? "desc" : "asc");
  }

  limit(count: number): LocalQuery {
    return new LocalQuery(this, [], Math.max(0, Math.floor(count)));
  }

  async get(): Promise<LocalQuerySnapshot> {
    return new LocalQuery(this, [], null).get();
  }

  getDoc(id: string): DocData | undefined {
    return this.firestore.getDoc(this.id, id);
  }

  setDoc(id: string, data: DocData, options?: { merge?: boolean }): void {
    this.firestore.setDoc(this.id, id, data, options);
  }

  deleteDoc(id: string): void {
    this.firestore.deleteDoc(this.id, id);
  }

  queryDocs(
    filters: WhereFilter[],
    limitCount: number | null,
    orderByField: string | null = null,
    orderByDirection: OrderByDirection = "asc",
  ): LocalQuerySnapshot {
    return this.firestore.queryDocs(this.id, filters, limitCount, orderByField, orderByDirection);
  }
}

class LocalTransaction {
  constructor(private firestore: LocalSqliteFirestore) {}

  async get(ref: LocalDocRef): Promise<LocalDocSnapshot> {
    return ref.get();
  }

  set(ref: LocalDocRef, data: DocData, options?: { merge?: boolean }): void {
    this.firestore.setDoc(ref.collectionId, ref.id, data, options);
  }
}

class LocalSqliteFirestore {
  private db: SqliteDatabase;
  private collections = new Map<string, LocalCollection>();
  private stmtGetDoc: SqliteStatement<{ data: string }>;
  private stmtInsertDoc: SqliteStatement;
  private stmtDeleteDoc: SqliteStatement;
  private stmtDeleteIndexes: SqliteStatement;
  private stmtClearCollectionIndexes: SqliteStatement;
  private stmtClearCollectionDocs: SqliteStatement;
  private stmtInsertIndex: SqliteStatement;
  private stmtSelectIdsByIndex: SqliteStatement<{ id: string }>;
  private stmtSelectDocsByCollection: SqliteStatement<{ id: string; data: string }>;
  private stmtSelectDocsByCollectionLimit: SqliteStatement<{ id: string; data: string }>;

  constructor(filePath: string) {
    const ctor = loadSqliteCtor();
    const resolved = path.resolve(process.cwd(), filePath);
    fs.mkdirSync(path.dirname(resolved), { recursive: true });
    this.db = new ctor(resolved);
    this.db.pragma("journal_mode = WAL");
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS documents (
        collection TEXT NOT NULL,
        id TEXT NOT NULL,
        data TEXT NOT NULL,
        updated_at INTEGER NOT NULL,
        PRIMARY KEY (collection, id)
      );
      CREATE TABLE IF NOT EXISTS indexes (
        collection TEXT NOT NULL,
        field TEXT NOT NULL,
        value TEXT NOT NULL,
        id TEXT NOT NULL,
        PRIMARY KEY (collection, field, value, id)
      );
      CREATE INDEX IF NOT EXISTS idx_indexes_lookup ON indexes (collection, field, value);
      CREATE INDEX IF NOT EXISTS idx_documents_collection ON documents (collection);
    `);

    this.stmtGetDoc = this.db.prepare(
      "SELECT data FROM documents WHERE collection = ? AND id = ?",
    ) as SqliteStatement<{ data: string }>;
    this.stmtInsertDoc = this.db.prepare(
      "INSERT INTO documents (collection, id, data, updated_at) VALUES (?, ?, ?, ?) " +
        "ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at",
    );
    this.stmtDeleteDoc = this.db.prepare("DELETE FROM documents WHERE collection = ? AND id = ?");
    this.stmtDeleteIndexes = this.db.prepare("DELETE FROM indexes WHERE collection = ? AND id = ?");
    this.stmtClearCollectionIndexes = this.db.prepare("DELETE FROM indexes WHERE collection = ?");
    this.stmtClearCollectionDocs = this.db.prepare("DELETE FROM documents WHERE collection = ?");
    this.stmtInsertIndex = this.db.prepare(
      "INSERT INTO indexes (collection, field, value, id) VALUES (?, ?, ?, ?)",
    );
    this.stmtSelectIdsByIndex = this.db.prepare(
      "SELECT id FROM indexes WHERE collection = ? AND field = ? AND value = ?",
    ) as SqliteStatement<{ id: string }>;
    this.stmtSelectDocsByCollection = this.db.prepare(
      "SELECT id, data FROM documents WHERE collection = ?",
    ) as SqliteStatement<{ id: string; data: string }>;
    this.stmtSelectDocsByCollectionLimit = this.db.prepare(
      "SELECT id, data FROM documents WHERE collection = ? LIMIT ?",
    ) as SqliteStatement<{ id: string; data: string }>;
  }

  collection(name: string): LocalCollection {
    const key = String(name);
    let collection = this.collections.get(key);
    if (!collection) {
      collection = new LocalCollection(this, key);
      this.collections.set(key, collection);
    }
    return collection;
  }

  async runTransaction<T>(fn: (tx: LocalTransaction) => Promise<T>): Promise<T> {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const result = await fn(new LocalTransaction(this));
      this.db.exec("COMMIT");
      return result;
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }

  getDoc(collection: string, id: string): DocData | undefined {
    const row = this.stmtGetDoc.get(collection, id) as { data?: string } | undefined;
    if (!row?.data) return undefined;
    return parseDoc(row.data);
  }

  setDoc(collection: string, id: string, data: DocData, options?: { merge?: boolean }): void {
    const existing = options?.merge ? this.getDoc(collection, id) : undefined;
    const incoming = cloneValue(data) as DocData;
    const next = options?.merge && existing ? { ...cloneValue(existing), ...incoming } : incoming;
    const payload = serializeDoc(next);
    const now = Date.now();
    this.stmtInsertDoc.run(collection, id, payload, now);
    this.rebuildIndexes(collection, id, next);
  }

  deleteDoc(collection: string, id: string): void {
    this.stmtDeleteDoc.run(collection, id);
    this.stmtDeleteIndexes.run(collection, id);
  }

  clearCollection(collection: string): number {
    const row = this.db
      .prepare("SELECT COUNT(*) AS count FROM documents WHERE collection = ?")
      .get(collection) as { count?: number } | undefined;
    const count = Number(row?.count ?? 0);
    this.stmtClearCollectionIndexes.run(collection);
    this.stmtClearCollectionDocs.run(collection);
    return count;
  }

  queryDocs(
    collection: string,
    filters: WhereFilter[],
    limitCount: number | null,
    orderByField: string | null = null,
    orderByDirection: OrderByDirection = "asc",
  ): LocalQuerySnapshot {
    let docs: LocalDocSnapshot[] = [];

    if (filters.length === 0) {
      const rows = this.stmtSelectDocsByCollection.all(collection) as Array<{ id: string; data: string }>;
      docs = rows.map(
        (row) => new LocalDocSnapshot(row.id, parseDoc(row.data), new LocalDocRef(this.collection(collection), row.id)),
      );
    } else {
      let ids: Set<string> | null = null;
      for (const filter of filters) {
        const encoded = encodeIndexValue(filter.value);
        if (!encoded) {
          return new LocalQuerySnapshot([]);
        }
        const rows = this.stmtSelectIdsByIndex.all(collection, filter.field, encoded) as Array<{ id: string }>;
        const nextIds = new Set(rows.map((row) => row.id));
        if (!ids) {
          ids = nextIds;
        } else {
          ids = new Set([...ids].filter((id) => nextIds.has(id)));
        }
        if (ids.size === 0) {
          return new LocalQuerySnapshot([]);
        }
      }

      for (const id of Array.from(ids ?? [])) {
        const data = this.getDoc(collection, id);
        if (data) {
          docs.push(new LocalDocSnapshot(id, data, new LocalDocRef(this.collection(collection), id)));
        }
      }
    }

    if (orderByField) {
      docs.sort((left, right) => {
        const leftValue = left.data()?.[orderByField];
        const rightValue = right.data()?.[orderByField];
        return compareFieldValues(leftValue, rightValue);
      });
      if (orderByDirection === "desc") {
        docs.reverse();
      }
    }

    if (typeof limitCount === "number") {
      docs = docs.slice(0, Math.max(0, limitCount));
    }

    return new LocalQuerySnapshot(docs);
  }

  private rebuildIndexes(collection: string, id: string, data: DocData): void {
    this.stmtDeleteIndexes.run(collection, id);
    const entries = extractIndexableFields(data);
    for (const [field, value] of entries) {
      this.stmtInsertIndex.run(collection, field, value, id);
    }
  }
}

function initFirebaseApp(): App {
  if (getApps().length > 0) {
    return getApps()[0]!;
  }

  const keyPath = path.resolve(process.cwd(), SERVICE_ACCOUNT_FILE);
  if (!fs.existsSync(keyPath)) {
    throw new Error(`Firebase service account file not found: ${keyPath}`);
  }

  const raw = fs.readFileSync(keyPath, "utf8");
  const serviceAccount = JSON.parse(raw);

  return initializeApp({
    credential: cert(serviceAccount),
  });
}

export const firebaseApp = USE_LOCAL_DB ? null : initFirebaseApp();
export const firestore = USE_LOCAL_DB
  ? (new LocalSqliteFirestore(LOCAL_DB_FILE) as unknown as ReturnType<typeof getFirestore>)
  : getFirestore(firebaseApp!);

export async function deleteAllDocuments(collectionName: string): Promise<number> {
  if (USE_LOCAL_DB) {
    return (firestore as unknown as LocalSqliteFirestore).clearCollection(collectionName);
  }

  const collectionRef = firestore.collection(collectionName);
  let deleted = 0;

  while (true) {
    const snap = await collectionRef.limit(500).get();
    if (snap.empty) break;

    const batch = firestore.batch();
    for (const doc of snap.docs) {
      batch.delete(doc.ref);
    }
    await batch.commit();
    deleted += snap.size;
  }

  return deleted;
}
