declare module "better-sqlite3" {
  class Statement<T = Record<string, unknown>> {
    run(...params: unknown[]): unknown;
    get(...params: unknown[]): T | undefined;
    all(...params: unknown[]): T[];
  }

  class Database {
    constructor(path: string);
    pragma(command: string): unknown;
    exec(sql: string): unknown;
    prepare<T = Record<string, unknown>>(sql: string): Statement<T>;
    close(): void;
  }

  export { Database, Statement };
  export default Database;
}
