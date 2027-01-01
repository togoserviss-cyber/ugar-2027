import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "crypto";
import { revoice, type Room } from "./game";

type G = { rooms: Map<string, Room>; subs: Map<string, Set<() => void>>; streams: Set<() => void>; secret: string; hooked?: boolean };
const g: G = ((globalThis as { __pole?: G }).__pole ??= { rooms: new Map(), subs: new Map(), streams: new Set(), secret: process.env.SECRET || randomBytes(32).toString("hex") });
export const streams = g.streams;
// При перезапуске сервера сразу отпускаем экраны, чтобы они подключились к новому.
if (!g.hooked) { g.hooked = true; process.once("SIGTERM", () => { for (const f of [...g.streams]) f(); setTimeout(() => process.exit(0), 1000); }); }
export const live = (code: string) => g.rooms.get(code);
export const getRoom = async (code: string) => g.rooms.get(code) ?? null;
export function freeCode() { for (;;) { const c = String(1000 + Math.floor(Math.random() * 9000)); if (!g.rooms.has(c)) return c; } }
export function put(r: Room) {
  const old = Date.now() - 24 * 3600e3; for (const x of g.rooms.values()) if (x.touched < old) g.rooms.delete(x.code);
  if (g.rooms.size >= 300) { const o = [...g.rooms.values()].sort((a, b) => a.touched - b.touched)[0]; g.rooms.delete(o.code); }
  g.rooms.set(r.code, r); changed(r);
}
export function changed(r: Room) { r.seq++; r.touched = Date.now(); g.subs.get(r.code)?.forEach((f) => f()); }
export function subscribe(code: string, f: () => void) {
  let s = g.subs.get(code); if (!s) g.subs.set(code, (s = new Set())); s.add(f);
  return () => { s.delete(f); if (!s.size) g.subs.delete(code); };
}

// ——— Запасная копия партии ———
// Бесплатный сервер засыпает и всё забывает. Поэтому пульт хранит у себя зашифрованную копию партии:
// прочитать или подправить её в браузере нельзя, но сервер сможет поднять из неё игру.
const secret = () => createHash("sha256").update(g.secret).digest();
export function pack(r: Room) {
  const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", secret(), iv), d = Buffer.concat([c.update(JSON.stringify({ ...r, undo: [] }), "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), d]).toString("base64");
}
export function unpack(blob: string): Room | null {
  try {
    const b = Buffer.from(blob, "base64"), d = createDecipheriv("aes-256-gcm", secret(), b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28));
    const r = JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8")) as Room, was = g.rooms.get(r.code);
    if (was) return was.hostToken === r.hostToken ? was : null;
    if (Date.now() - r.touched > 7 * 24 * 3600e3) return null;
    // Что шло по таймеру, начинаем заново.
    if (r.phase === "spin") r.phase = "turn"; r.spin.ms = 0; r.deadline = null; r.seq += 100;
    if (r.phase === "think" || r.phase === "pick") { r.phase = "pick"; r.picks = []; r.letters = []; r.task!.open = [...r.task!.w].map((c) => !/[А-ЯЁ]/.test(c)); r.msg = "Выберите 4 буквы ещё раз"; }
    put(r); revoice(r); return r;
  } catch { return null; }
}
