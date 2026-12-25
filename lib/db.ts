import { SCHEMA } from "./schema";
import { seedDemo, seedReal } from "./seed";

export type Row = Record<string, any>;
export interface Db {
  query<T = Row>(text: string, params?: unknown[]): Promise<T[]>;
}
interface Root extends Db {
  tx<T>(fn: (db: Db) => Promise<T>): Promise<T>;
  script(sql: string): Promise<unknown>;
}

export const isDemo = () =>
  process.env.DEMO_MODE ? process.env.DEMO_MODE === "1" : !process.env.DATABASE_URL;

async function postgres(url: string): Promise<Root> {
  const { Pool } = await import("pg");
  const pool = new Pool({ connectionString: url, max: 5, idleTimeoutMillis: 10_000 });
  pool.on("error", (e) => console.error("Conexión con la base de datos perdida:", e.message));
  return {
    query: async (t, p) => (await pool.query(t, p as any[])).rows as any,
    script: (s) => pool.query(s),
    async tx(fn) {
      const c = await pool.connect();
      try {
        await c.query("begin");
        const r = await fn({ query: async (t, p) => (await c.query(t, p as any[])).rows as any });
        await c.query("commit");
        return r;
      } catch (e) {
        await c.query("rollback").catch(() => {});
        throw e;
      } finally {
        c.release();
      }
    },
  };
}

async function local(): Promise<Root> {
  if (process.env.VERCEL)
    throw new Error("Falta DATABASE_URL: conecta una base de datos PostgreSQL al proyecto.");
  const { PGlite } = await import("@electric-sql/pglite");
  const { btree_gist } = await import("@electric-sql/pglite/contrib/btree_gist");
  const dir = process.env.PGLITE_DIR ?? ".data/pglite";
  if (!dir.startsWith("memory://")) (await import("node:fs")).mkdirSync(dir, { recursive: true });
  const pg = await PGlite.create(dir, { extensions: { btree_gist } });
  return {
    query: async (t, p) => (await pg.query(t, p as any[])).rows as any,
    script: (s) => pg.exec(s),
    tx: (fn) =>
      pg.transaction((c) => fn({ query: async (t, p) => (await c.query(t, p as any[])).rows as any })),
  };
}

async function init(): Promise<Root> {
  const url = process.env.DATABASE_URL;
  const root = url ? await postgres(url) : await local();
  // Crea las tablas solo la primera vez; el bloqueo evita que dos arranques choquen.
  const [{ ready }] = await root.query<{ ready: boolean }>(
    "select to_regclass('public.emails') is not null as ready",
  );
  if (!ready) {
    await root.script(`begin; select pg_advisory_xact_lock(50515); ${SCHEMA} commit;`);
  }
  await root.tx(async (c) => {
    await c.query("select pg_advisory_xact_lock(50515)");
    if ((await c.query("select 1 from settings")).length) return;
    await (isDemo() ? seedDemo(c) : seedReal(c));
  });
  return root;
}

const g = globalThis as unknown as { __db?: Promise<Root> };
export function getDb(): Promise<Root> {
  g.__db ??= init().catch((e) => {
    g.__db = undefined;
    throw e;
  });
  return g.__db;
}
export const query = async <T = Row>(text: string, params?: unknown[]) =>
  (await getDb()).query<T>(text, params);
export const tx = async <T>(fn: (db: Db) => Promise<T>) => (await getDb()).tx(fn);
