import "server-only";
import { q } from "./db";
import { PACKS } from "./songs";
import type { Song } from "./types";

export type SetId = "A" | "B";
/** Правки хозяина поверх готовых наборов: null = ячейка нарочно пустая. */
type Edits = Record<string, Song | null>;
type G = { libs: Map<string, Edits>; files: Map<string, { mime: string; bytes: Buffer }>; urls: Map<number, { url: string; until: number }> };
const g: G = ((globalThis as { __hitlib?: G }).__hitlib ??= { libs: new Map(), files: new Map(), urls: new Map() });
export class LibError extends Error {}

export function ownerOf(req: Request) {
  const o = req.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  if (!/^[a-f0-9]{32}$/.test(o)) throw new LibError("Откройте библиотеку с того телефона, где создаёте игру");
  return o;
}
export async function loadLib(owner: string): Promise<Edits> {
  const c = g.libs.get(owner); if (c) return c;
  const [row] = await q<{ data: Edits }>("select data from libraries where owner=$1", [owner]);
  const e = row?.data ?? {}; if (g.libs.size > 500) g.libs.clear(); g.libs.set(owner, e); return e;
}
export function songAt(owner: string, set: SetId, i: number): Song | null {
  const e = g.libs.get(owner)?.[set + i];
  return e === undefined ? PACKS[set][i] : e;
}
export async function saveSong(owner: string, set: SetId, i: number, song: Song | null | undefined) {
  const e = await loadLib(owner);
  if (song === undefined) delete e[set + i]; else e[set + i] = song;
  await q("insert into libraries(owner,data) values($1,$2) on conflict(owner) do update set data=$2, updated=now()", [owner, JSON.stringify(e)]);
}
export async function resetSet(owner: string, set: SetId) {
  const e = await loadLib(owner);
  for (const k of Object.keys(e)) if (k[0] === set) delete e[k];
  await q("insert into libraries(owner,data) values($1,$2) on conflict(owner) do update set data=$2, updated=now()", [owner, JSON.stringify(e)]);
}

const MAX = 9 * 1024 * 1024, PER_OWNER = 120 * 1024 * 1024, TOTAL = 700 * 1024 * 1024;
export async function saveFile(owner: string, title: string, bytes: Buffer): Promise<string> {
  if (bytes.length > MAX) throw new LibError("Файл больше 9 МБ. Обрежьте его или сохраните как MP3");
  const h = bytes.subarray(0, 12).toString("latin1");
  const mime = h.startsWith("ID3") || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0) ? "audio/mpeg" : h.startsWith("RIFF") ? "audio/wav" : h.startsWith("OggS") ? "audio/ogg" : h.slice(4, 8) === "ftyp" ? "audio/mp4" : null;
  if (!mime) throw new LibError("Это не похоже на музыку. Подойдут MP3, M4A, WAV или OGG");
  const [u] = await q<{ mine: string; total: string }>("select coalesce(sum(size) filter (where owner=$1),0) mine, coalesce(sum(size),0) total from audio", [owner]);
  if (u && +u.mine + bytes.length > PER_OWNER) throw new LibError("Место для ваших файлов закончилось (120 МБ)");
  if (u && +u.total + bytes.length > TOTAL) throw new LibError("На сервере закончилось место для файлов");
  const id = [...crypto.getRandomValues(new Uint8Array(16))].map((x) => x.toString(16).padStart(2, "0")).join("");
  if (g.files.size > 6) g.files.delete(g.files.keys().next().value!);
  g.files.set(id, { mime, bytes });
  await q("insert into audio(id,owner,title,mime,size,bytes) values($1,$2,$3,$4,$5,$6)", [id, owner, title.slice(0, 120), mime, bytes.length, bytes]);
  return id;
}
export async function readFile(id: string) {
  const c = g.files.get(id); if (c) return c;
  const [r] = await q<{ mime: string; bytes: Buffer }>("select mime, bytes from audio where id=$1", [id]);
  if (!r) return null;
  if (g.files.size > 6) g.files.delete(g.files.keys().next().value!);
  g.files.set(id, r); return r;
}

type Track = { id: number; title: string; preview: string; link: string; rank: number; artist: { name: string }; album: { cover_big?: string; cover_medium?: string }; error?: unknown };
async function deezer<T>(path: string): Promise<T> {
  for (let n = 0; ; n++) {
    try {
      const r = await fetch("https://api.deezer.com/" + path, { signal: AbortSignal.timeout(7000), cache: "no-store" });
      if (!r.ok) throw new Error(String(r.status));
      return (await r.json()) as T;
    } catch (e) { if (n >= 2) throw e; await new Promise((ok) => setTimeout(ok, 400)); }
  }
}
const expiry = (u: string) => { const m = /exp=(\d+)/.exec(u); return m ? +m[1] * 1000 - 60e3 : Date.now() + 10 * 60e3; };
/** Адрес отрывка живёт недолго, поэтому берём свежий перед каждым показом. */
export async function audioUrl(s: Song): Promise<string | null> {
  if (s.src.kind === "file") return (await readFile(s.src.id)) ? "/api/audio/" + s.src.id : null;
  const id = s.src.id, c = g.urls.get(id);
  if (c && c.until > Date.now() + 120e3) return c.url;
  const t = await deezer<Track>("track/" + id);
  if (t.error || !t.preview) return null;
  g.urls.set(id, { url: t.preview, until: expiry(t.preview) });
  return t.preview;
}
export async function searchSongs(text: string) {
  const d = await deezer<{ data?: Track[] }>("search?limit=12&q=" + encodeURIComponent(text.slice(0, 80)));
  return (d.data ?? []).filter((t) => t.preview).map((t) => ({ id: t.id, title: t.title, artist: t.artist.name, cover: t.album.cover_medium, link: t.link, url: t.preview }));
}
export async function trackInfo(id: number) {
  const t = await deezer<Track>("track/" + id);
  if (t.error || !t.preview) throw new LibError("У этой песни нет отрывка. Выберите другую");
  return t;
}
