"use client";
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useState } from "react";
import { COLORS, fmt, plural, useAwake, useLeft, useRoom } from "@/lib/client";
import { speak, unlock, useShow } from "@/lib/sound";
import type { View } from "@/lib/types";
import { Count, Logo, Ring, Volta, Wall } from "./bits";

export default function Tv({ code, welcome }: { code: string; welcome?: string }) {
  const { view: v, missing, live, offset } = useRoom(code, null, true), [on, setOn] = useState(false), [err, setErr] = useState("");
  useAwake(); useShow(v, on, setErr);
  useEffect(() => { if (err) { const t = setTimeout(() => setErr(""), 7000); return () => clearTimeout(t); } }, [err]);
  useEffect(() => { document.body.classList.add("is-tv"); return () => document.body.classList.remove("is-tv"); }, []);
  useEffect(() => { // пульт телевизора: «ОК» тоже включает звук
    if (on) return; const f = (e: KeyboardEvent) => { if (e.key === "Enter" || e.key === " ") start(); }; addEventListener("keydown", f); return () => removeEventListener("keydown", f);
  });
  const start = () => { unlock(); setOn(true); document.documentElement.requestFullscreen?.().catch(() => {}); if (v?.phase === "lobby" && welcome) setTimeout(() => void speak([welcome]), 400); };
  if (missing) return <main className="tv center"><Logo /><h1>Комнаты {code} нет</h1><p>Создайте новую игру на телефоне и откройте здесь её код.</p></main>;
  if (!v) return <main className="tv center"><Logo /><p>Подключаю сцену…</p></main>;
  return (
    <main className={`tv p-${v.phase}`}>
      <div className="beams" aria-hidden="true"><i /><i /><i /><i /></div><Wall />
      {v.phase === "lobby" ? <Lobby v={v} /> : v.phase === "final" ? <Final v={v} /> : <Show v={v} offset={offset} />}
      {!on && <button className="sound-gate" onClick={start} autoFocus><b>Включить звук</b><span>Нажмите «ОК» на пульте или щёлкните по экрану</span></button>}
      {!live && <p className="toast">Связь пропала, подключаюсь снова…</p>}{err && <p className="toast">{err}</p>}
    </main>
  );
}

function Lobby({ v }: { v: View }) {
  const [url, setUrl] = useState(""); useEffect(() => setUrl(`${location.origin}/play/${v.code}`), [v.code]);
  return (
    <div className="lobby">
      <div className="lobby-l"><Logo /><div className="join"><div className="qr">{url && <QRCodeSVG value={url} size={400} marginSize={2} />}</div><div><p>Наведите камеру телефона</p><p className="dim">или откройте {url.replace(/^https?:\/\//, "").replace(/\/play.*/, "")} и введите код</p><strong className="code">{v.code}</strong></div></div></div>
      <div className="lobby-r"><div className="volta-box"><Volta mood="happy" /></div>
        <h2>На сцене {v.players.length} из 8</h2>
        <ul className="seats">{Array.from({ length: 8 }, (_, i) => v.players[i]).map((p, i) => <li key={p?.id ?? i} className={p ? "on" : ""} style={p && { ["--c" as string]: COLORS[p.color] }}>{p ? p.name : "свободно"}</li>)}</ul></div>
    </div>
  );
}

function Show({ v, offset }: { v: View; offset: React.RefObject<number> }) {
  const mood = v.last && (v.phase === "reveal" || v.phase === "decide") ? (v.last.ok ? "happy" : "sad") : v.phase === "steal" ? "hot" : "calm";
  return (
    <div className="show">
      <header><Logo /><p>{v.phase === "board" ? <>{v.turns ? "Ходит" : "Ячейку выбирает"} <b>{v.players.find((p) => p.id === v.chooser)?.name}</b>{v.after && <span className="dim">, дальше {v.players.find((p) => p.id === v.after)?.name}</span>}</> : <>Осталось {v.left} {plural(v.left, "ячейка", "ячейки", "ячеек")}</>}</p></header>
      <section className="main">{v.cell === null ? <Board v={v} /> : <Stage key={v.cell} v={v} offset={offset} />}</section>
      <aside><div className="volta-box"><Volta mood={mood} /></div><Table v={v} /></aside>
    </div>
  );
}
function Board({ v }: { v: View }) {
  return <div className="board">{v.cats.map((c, k) => (
    <div className="col" key={c} data-k={k}><h3>{c}</h3>{v.values.map((n, j) => { const x = v.cells[k * 5 + j]; const by = v.players.find((p) => p.id === x.by);
      return <div key={n} className={"cell" + (x.used ? " used" : !x.ready ? " empty" : "")} style={{ ["--d" as string]: `${(k + j) * 45}ms` }}>{x.used ? by ? <span style={{ color: COLORS[by.color] }}>{by.name}</span> : <span>—</span> : x.ready ? n : <span>не готово</span>}</div>; })}</div>))}</div>;
}
function Stage({ v, offset }: { v: View; offset: React.RefObject<number> }) {
  const i = v.cell!, val = v.values[i % 5], who = (id: string | null) => v.players.find((p) => p.id === id), m = who(v.main), s = who(v.stealer), left = useLeft(v.deadline, offset), sec = Math.ceil(left / 1000);
  const steal = v.phase === "steal" || v.phase === "stealAnswer";
  const m0 = /^(.{3,}?) \((.+)\)$/.exec(v.song?.title ?? ""), film = m0 && /«/.test(m0[2]), title = film ? m0![1] : v.song?.title ?? "", note = film ? m0![2] : "";
  const size = Math.min(4.3, 32 / Math.max(...title.split(" ").map((w) => w.length), 1) / 0.78, title.length > 24 ? 3.4 : 9);
  if (v.phase === "reveal" && v.song) return (
    <div className="reveal"><div className="disc"><Ring hot /><div className="cover">{v.song.cover ? <img src={v.song.cover} alt="" /> : <b>♪</b>}</div></div>
      <div className="named"><p>{v.cats[Math.floor(i / 5)]} · {val}</p><h1 style={{ fontSize: `${size}em` }}>{title}</h1>{note && <p className="note-tv">{note}</p>}<h2>{v.song.artist}</h2>{v.last?.ok ? <p className="plus" style={{ color: COLORS[who(v.last.id)?.color ?? 0] }}>{who(v.last.id)?.name} +{v.last.delta}</p> : <p className="plus dim">Никто не угадал</p>}{v.song.link && <small>Фрагмент: Deezer</small>}</div></div>);
  return (
    <div className={"stage" + (steal ? " hot" : "")}>
      <h2 className="cat">{v.cats[Math.floor(i / 5)]}</h2>
      <div className="disc"><Ring hot={steal} /><div className="mid">{v.deadline && left > 0 ? <b className={sec <= 5 ? "low" : ""}>{sec}</b> : <b>{steal || (v.stealUsed && v.phase === "decide") ? val / 2 : val}</b>}<span>{v.deadline && left > 0 ? "секунд" : "баллов"}</span></div></div>
      <div className="who">
        {v.phase === "cell" && <h1 className="dim">Кто отвечает?</h1>}
        {v.phase === "ready" && m && <><p>У микрофона</p><h1 style={{ color: COLORS[m.color] }}>{m.name}</h1></>}
        {v.phase === "play" && m && <><p>{v.play.status === "playing" ? "Слушает" : v.play.status === "paused" ? "Пауза" : "Думает"}</p><h1 style={{ color: COLORS[m.color] }}>{m.name}</h1></>}
        {v.phase === "answer" && m && <><p>Отвечает вслух</p><h1 style={{ color: COLORS[m.color] }}>{m.name}</h1></>}
        {v.phase === "decide" && <><p>{v.last && !v.last.ok ? `${who(v.last.id)?.name}: ${fmt(v.last.delta)}` : "Ответа нет"}</p><h1 className="dim">{v.stealUsed ? "Что это было?" : "Перехват?"}</h1></>}
        {v.phase === "steal" && <><p>Жмите на телефонах</p><h1 className="gold">Перехват!</h1></>}
        {v.phase === "stealAnswer" && s && <><p>Перехватывает</p><h1 style={{ color: COLORS[s.color] }}>{s.name}</h1>{v.presses.length > 1 && <ul className="lag">{v.presses.slice(0, 4).map((x) => <li key={x.id}>{who(x.id)?.name} <b>{x.ms ? `+${(x.ms / 1000).toFixed(2)} с` : "первый"}</b></li>)}</ul>}</>}
      </div>
    </div>);
}
function Table({ v }: { v: View }) {
  const t = [...v.players].sort((a, b) => b.score - a.score || b.right - a.right);
  return <ol className="table" style={{ ["--n" as string]: t.length }}>{v.players.map((p) => { const i = t.indexOf(p), l = v.last?.id === p.id && (v.phase === "reveal" || v.phase === "decide") ? v.last : null;
    return <li key={p.id} style={{ ["--i" as string]: i, ["--c" as string]: COLORS[p.color] }} className={(p.id === v.main || p.id === v.stealer ? "lit " : "") + (p.online ? "" : "off")}><i>{i + 1}</i><b>{p.name}</b><span className="pts"><Count n={p.score} f={fmt} /></span><small><em className="ok">✓ {p.right}</em> <em className="no">✕ {p.wrong}</em></small>{l && <u key={l.n} className={l.ok ? "up" : "down"}>{l.delta > 0 ? "+" : ""}{fmt(l.delta)}</u>}</li>; })}</ol>;
}
function Final({ v }: { v: View }) {
  const t = [...v.players].sort((a, b) => b.score - a.score || b.right - a.right), same = t[1] && t[0].score === t[1].score && t[0].right === t[1].right;
  return (
    <div className="final"><div className="confetti" aria-hidden="true">{Array.from({ length: 36 }, (_, i) => <i key={i} style={{ left: `${(i * 37) % 100}%`, background: COLORS[i % 8], animationDelay: `${(i * 0.37) % 4}s`, animationDuration: `${4 + (i % 5)}s` }} />)}</div>
      <div className="final-l"><div className="volta-box"><Volta mood="happy" /></div><p>{same ? "Победа общая" : "Победитель шоу"}</p><h1 style={{ color: COLORS[t[0].color], fontSize: same ? "3.2em" : `${Math.min(6, 48 / Math.max(6, t[0].name.length * 0.92))}em` }}>{same ? t.filter((p) => p.score === t[0].score && p.right === t[0].right).map((p) => p.name).join(" и ") : t[0].name}</h1><strong><Count n={t[0].score} f={fmt} /> {plural(t[0].score, "балл", "балла", "баллов")}</strong></div>
      <ol>{t.map((p, i) => <li key={p.id} style={{ ["--c" as string]: COLORS[p.color], animationDelay: `${0.4 + (t.length - i) * 0.35}s` }}><i>{i + 1}</i><b>{p.name}</b><small>угадано {p.right}, ошибок {p.wrong}</small><span>{fmt(p.score)}</span></li>)}</ol></div>);
}
