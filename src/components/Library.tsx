"use client";
import { useEffect, useRef, useState } from "react";
import { call, mem, owner } from "@/lib/client";
import { hook, load, playMusic, stopMusic, unlock } from "@/lib/sound";
import type { Song } from "@/lib/types";
import { Logo } from "./bits";
type Sets = Record<"A" | "B", (Song | null)[]>;
type Found = { id: number; title: string; artist: string; cover?: string; url: string };
type Draft = { title: string; artist: string; start: number; len: number; deezer?: number; file?: string; url?: string; dur: number };
export default function Library() {
  const [d, setD] = useState<{ cats: string[]; values: number[]; sets: Sets; saved: boolean } | null>(null), [set, setSet] = useState<"A" | "B">("A"), [open, setOpen] = useState<number | null>(null), [draft, setDraft] = useState<Draft | null>(null);
  const [q, setQ] = useState(""), [found, setFound] = useState<Found[]>([]), [err, setErr] = useState(""), [busy, setBusy] = useState(""), [mine, setMine] = useState(false), [room, setRoom] = useState<string | null>(null), file = useRef<HTMLInputElement>(null);
  useEffect(() => { setRoom(mem.get("lastRoom")); call<NonNullable<typeof d>>("/api/library", owner()).then(setD).catch((e) => setErr(e.message)); return () => stopMusic(); }, []);
  const go = async (what: string, f: () => Promise<void>) => { setErr(""); setBusy(what); try { await f(); } catch (e) { setErr((e as Error).message); } setBusy(""); };
  const post = async (b: object) => { const r = await call<{ sets: Sets }>("/api/library", owner(), { set, ...b }); setD((x) => x && { ...x, sets: r.sets }); };
  const fast = open !== null && Math.floor(open / 5) === 4;
  const edit = (i: number) => { stopMusic(); if (open === i) { setOpen(null); return; } const s = d!.sets[set][i]; setOpen(i); setFound([]); setQ(""); setErr(""); setDraft(s ? { title: s.title, artist: s.artist, start: s.start, len: s.len, dur: s.src.kind === "deezer" ? 30 : 0 } : null); };
  const listen = () => go("play", async () => { unlock(); let url = draft!.url; if (!url) { url = (await call<{ url: string }>("/api/library", owner(), { type: "url", set, cell: open! })).url; } const b = await load(url); setDraft((x) => x && { ...x, url, dur: b.duration }); await playMusic(url, draft!.start, fast ? 3 : draft!.len); });
  const take = (f: Found) => go("take", async () => { unlock(); const b = await load(f.url), len = fast ? 3 : 10, start = hook(b, len); setDraft({ title: f.title, artist: f.artist, deezer: f.id, url: f.url, start, len, dur: b.duration }); setFound([]); await playMusic(f.url, start, len); });
  const upload = (f: File) => go("up", async () => {
    unlock(); const name = f.name.replace(/\.[^.]+$/, ""), [a, t] = name.split(/\s+[-–—]\s+/);
    const r = await fetch("/api/library/upload", { method: "POST", headers: { Authorization: `Bearer ${owner()}`, "X-Rights": mine ? "yes" : "no", "X-Title": encodeURIComponent(name.slice(0, 100)), "Content-Type": "application/octet-stream" }, body: f }).catch(() => { throw new Error("Файл не отправился. Проверьте интернет"); });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error ?? "Файл не загрузился");
    const url = "/api/audio/" + j.id, b = await load(url).catch(() => { throw new Error("Телефон не смог прочитать этот файл. Попробуйте MP3"); }), len = fast ? 3 : 10;
    setDraft({ title: t ?? name, artist: t ? a : "", file: j.id, url, start: hook(b, len), len, dur: b.duration });
  });
  const save = () => go("save", async () => { stopMusic(); await post({ type: "save", cell: open, ...draft }); setOpen(null); });
  if (!d) return <main className="phone mid-page"><Logo /><p>{err || "Открываю библиотеку…"}</p></main>;
  return (
    <main className="phone lib"><header className="lib-h"><Logo /><a className="btn" href={room ? "/host/" + room : "/"}>{room ? "В пульт " + room : "На главную"}</a></header>
      <h1>Библиотека песен</h1><p>Здесь видны все ответы, не показывайте игрокам. Нажмите на песню, чтобы послушать, сдвинуть фрагмент или заменить.</p>{!d.saved && <p className="note">База данных не подключена: правки пропадут при перезапуске сайта.</p>}
      <div className="seg"><button aria-pressed={set === "A"} onClick={() => { setSet("A"); setOpen(null); }}>Набор 1</button><button aria-pressed={set === "B"} onClick={() => { setSet("B"); setOpen(null); }}>Набор 2</button></div>
      {d.cats.map((c, k) => <section key={c} className="card"><h2>{c}</h2>{d.values.map((n, j) => { const i = k * 5 + j, s = d.sets[set][i]; return (
        <div key={n}><button className={"song" + (s ? "" : " empty")} aria-expanded={open === i} onClick={() => edit(i)}><b>{n}</b><span>{s ? <>{s.title}<small>{s.artist}</small></> : <>Не подготовлена<small>добавьте песню</small></>}</span></button>
          {open === i && <div className="editor">
            {draft && <><label>Название<input value={draft.title} maxLength={90} onChange={(e) => setDraft({ ...draft, title: e.target.value })} /></label><label>Исполнитель<input value={draft.artist} maxLength={90} onChange={(e) => setDraft({ ...draft, artist: e.target.value })} /></label>
              <label>Фрагмент начинается с {draft.start.toFixed(1)} с<input type="range" min="0" max={Math.max(0, (draft.dur || 30) - (fast ? 3 : draft.len))} step="0.5" value={draft.start} onChange={(e) => setDraft({ ...draft, start: Number(e.target.value) })} /></label>
              {fast ? <p className="dim">В этой категории звучит ровно 3 секунды.</p> : <label>Длина {draft.len} с<input type="range" min="5" max="12" step="1" value={draft.len} onChange={(e) => setDraft({ ...draft, len: Number(e.target.value) })} /></label>}
              <div className="row"><button onClick={listen} disabled={!!busy}>{busy === "play" ? "Загружаю…" : "Послушать"}</button><button onClick={stopMusic}>Стоп</button><button className="pinkb" onClick={save} disabled={!!busy}>{busy === "save" ? "Сохраняю…" : "Сохранить"}</button></div></>}
            <form onSubmit={(e) => { e.preventDefault(); go("find", async () => { const r = await call<{ songs: Found[] }>("/api/library/search?q=" + encodeURIComponent(q), owner()); setFound(r.songs); if (!r.songs.length) setErr("Ничего не нашлось. Попробуйте короче"); }); }}><label htmlFor="q">Найти другую песню в каталоге</label><div className="row"><input id="q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Исполнитель или название" /><button disabled={!!busy}>{busy === "find" ? "Ищу…" : "Найти"}</button></div></form>
            {found.map((f) => <button key={f.id} className="found" onClick={() => take(f)} disabled={!!busy}>{f.cover && <img src={f.cover} alt="" />}<span>{f.title}<small>{f.artist}</small></span></button>)}
            <div className="up"><label className="chk"><input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} />У меня есть право использовать свой файл</label><input ref={file} type="file" accept="audio/*,.mp3,.m4a,.wav,.ogg" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) upload(f); }} /><button disabled={!mine || !!busy} onClick={() => file.current?.click()}>{busy === "up" ? "Загружаю файл…" : "Загрузить свой файл"}</button></div>
            <div className="row"><button className="link" onClick={() => go("def", async () => { await post({ type: "default", cell: i }); setOpen(null); })}>Вернуть исходную</button>{s && <button className="link" onClick={() => go("clr", async () => { await post({ type: "clear", cell: i }); setOpen(null); })}>Оставить пустой</button>}</div>
            {err && <p className="err" role="alert">{err}</p>}</div>}</div>); })}</section>)}
      {err && open === null && <p className="err" role="alert">{err}</p>}
    </main>);
}
