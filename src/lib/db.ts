import "server-only";
import { Pool } from "pg";

// PostgreSQL хранит комнаты, библиотеку песен, загруженные файлы и озвученные ники.
// Без базы игра тоже работает, но забывает всё при перезапуске.
type G = { pool?: Pool | null; ready?: Promise<boolean> };
const g: G = ((globalThis as { __hitdb?: G }).__hitdb ??= {});

function init(): Promise<boolean> {
  return (g.ready ??= (async () => {
    const url = process.env.DATABASE_URL;
    if (!url) { g.pool = null; return false; }
    const pool = new Pool({ connectionString: url, max: 4, ssl: /render\.com/.test(url) ? { rejectUnauthorized: false } : undefined, connectionTimeoutMillis: 8000 });
    pool.on("error", (e) => console.error("База:", e.message));
    try {
      await pool.query(`
        create table if not exists rooms (code text primary key, data jsonb not null, updated timestamptz not null default now());
        create table if not exists libraries (owner text primary key, data jsonb not null, updated timestamptz not null default now());
        create table if not exists audio (id text primary key, owner text not null, title text not null, mime text not null, size int not null, bytes bytea not null, created timestamptz not null default now());
        create table if not exists names (id text primary key, bytes bytea not null, created timestamptz not null default now());
        delete from rooms where updated < now() - interval '3 days';`);
      g.pool = pool; return true;
    } catch (e) { console.error("База недоступна, работаю без неё:", (e as Error).message); g.pool = null; return false; }
  })());
}
export const hasDb = init;
export async function q<T = Record<string, unknown>>(sql: string, args: unknown[] = []): Promise<T[]> {
  if (!(await init()) || !g.pool) return [];
  try { return (await g.pool.query(sql, args)).rows as T[]; } catch (e) { console.error("База:", (e as Error).message); return []; }
}
