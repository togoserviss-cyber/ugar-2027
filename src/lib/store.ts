import "server-only";
import { q } from "./db";
import { CELLS, type Room } from "./game";
import { loadLib } from "./library";

type G = { rooms: Map<string, Room>; subs: Map<string, Set<() => void>>; dirty: Map<string, NodeJS.Timeout>; streams: Set<() => void>; hooked?: boolean };
const g: G = ((globalThis as { __hit?: G }).__hit ??= { rooms: new Map(), subs: new Map(), dirty: new Map(), streams: new Set() });
/** Открытые экраны. При перезапуске сервера закрываем их сразу, чтобы они подключились к новому, а не смотрели на старый. */
export const streams = g.streams;
if (!g.hooked) { g.hooked = true; process.once("SIGTERM", () => { for (const r of g.rooms.values()) if (g.dirty.has(r.code)) write(r); for (const f of [...g.streams]) f(); setTimeout(() => process.exit(0), 1200); }); }
function write(r: Room) { return q("insert into rooms(code,data) values($1,$2) on conflict(code) do update set data=$2, updated=now()", [r.code, JSON.stringify({ ...r, undo: null })]); }

export async function getRoom(code: string): Promise<Room | null> {
  if (!/^\d{4}$/.test(code)) return null;
  const r = g.rooms.get(code);
  if (r) return r;
  const [row] = await q<{ data: Room }>("select data from rooms where code=$1", [code]);
  if (!row) return null;
  await loadLib(row.data.owner);
  const again = g.rooms.get(code); if (again) return again;
  // Сервер перезапускался: музыка уже молчит, а незаконченный перехват отдаём на решение ведущему.
  while (row.data.cells.length < CELLS) row.data.cells.push({ used: false, by: null, ok: null });
  row.data.play.status = "stopped"; row.data.restored = true;
  if (row.data.phase === "steal") { row.data.phase = "decide"; row.data.deadline = null; }
  g.rooms.set(code, row.data); return row.data;
}
export function live(code: string) { return g.rooms.get(code); }
export function rooms() { return g.rooms.values(); }
export async function freeCode() {
  for (;;) { const c = String(1000 + Math.floor(Math.random() * 9000)); if (!(await getRoom(c))) return c; }
}
export function put(r: Room) {
  const old = Date.now() - 24 * 3600e3;
  for (const x of g.rooms.values()) if (x.touched < old) g.rooms.delete(x.code);
  g.rooms.set(r.code, r); changed(r);
}
/** Комната изменилась: сразу рассылаем всем экранам и чуть позже сохраняем в базу. */
export function changed(r: Room) {
  r.seq++; r.touched = Date.now();
  g.subs.get(r.code)?.forEach((f) => f());
  if (!g.dirty.has(r.code)) g.dirty.set(r.code, setTimeout(() => {
    g.dirty.delete(r.code);
    void write(r);
  }, 700));
}
export function subscribe(code: string, f: () => void) {
  let s = g.subs.get(code); if (!s) g.subs.set(code, (s = new Set())); s.add(f);
  return () => { s.delete(f); };
}
export function watchers(code: string) { return g.subs.get(code)?.size ?? 0; }
