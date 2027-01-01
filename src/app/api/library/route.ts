import { CATS, CELLS, VALUES, libChanged } from "@/lib/game";
import { body, run } from "@/lib/http";
import { LibError, audioUrl, loadLib, ownerOf, readFile, resetSet, saveSong, songAt, trackInfo, type SetId } from "@/lib/library";
import { hasDb } from "@/lib/db";
import type { Song } from "@/lib/types";
const num = (v: unknown, lo: number, hi: number, d: number) => { const n = Number(v); return Number.isFinite(n) ? Math.round(Math.max(lo, Math.min(hi, n)) * 10) / 10 : d; };
const list = (o: string) => { const s = (x: SetId) => Array.from({ length: CELLS }, (_, i) => songAt(o, x, i)); return { A: s("A"), B: s("B") }; };
export const GET = (req: Request) => run(async () => { const o = ownerOf(req); await loadLib(o); return { cats: CATS, values: VALUES, sets: list(o), saved: await hasDb() }; });
export const POST = (req: Request) => run(async () => {
  const o = ownerOf(req), b = await body(req); await loadLib(o);
  const set: SetId = b.set === "B" ? "B" : "A", i = Number(b.cell);
  if (b.type === "reset") { await resetSet(o, set); libChanged(o); return { sets: list(o) }; }
  if (!Number.isInteger(i) || i < 0 || i >= CELLS) throw new LibError("Нет такой ячейки");
  if (b.type === "url") { const s = songAt(o, set, i); const url = s && (await audioUrl(s)); if (!url) throw new LibError("Отрывок недоступен. Замените песню"); return { url }; }
  if (b.type === "clear") await saveSong(o, set, i, null);
  else if (b.type === "default") await saveSong(o, set, i, undefined);
  else if (b.type === "save") {
    const fast = Math.floor(i / 5) === 4, len = fast ? 3 : num(b.len, 5, 12, 10), start = num(b.start, 0, 900, 0), old = songAt(o, set, i);
    const title = String(b.title ?? "").trim().slice(0, 90), artist = String(b.artist ?? "").trim().slice(0, 90);
    if (!title || !artist) throw new LibError("Напишите название и исполнителя");
    let song: Song;
    if (typeof b.file === "string" && /^[a-f0-9]{32}$/.test(b.file)) {
      if (!(await readFile(b.file))) throw new LibError("Файл не найден, загрузите его ещё раз");
      song = { title, artist, src: { kind: "file", id: b.file }, start, len };
    } else if (b.deezer) { const t = await trackInfo(Number(b.deezer)); song = { title, artist, src: { kind: "deezer", id: t.id }, start: Math.min(start, 27), len, cover: t.album.cover_big, link: t.link }; }
    else if (old) song = { ...old, title, artist, start, len };
    else throw new LibError("Сначала выберите песню или файл");
    await saveSong(o, set, i, song);
  } else throw new LibError("Неизвестная команда");
  libChanged(o, i); return { sets: list(o) };
});
