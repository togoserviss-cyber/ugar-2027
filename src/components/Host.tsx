"use client";
import { useEffect, useState } from "react";
import { COLORS, call, fmt, mem, plural, useAwake, useLeft, useRoom } from "@/lib/client";
import { unlock, useShow } from "@/lib/sound";
import type { PlayerView } from "@/lib/types";
import { Dot, Logo } from "./bits";
export default function Host({ code }: { code: string }) {
  const [token, setToken] = useState<string | null>(null), [boot, setBoot] = useState(false), [err, setErr] = useState(""), [busy, setBusy] = useState(false), [peek, setPeek] = useState(false), [here, setHere] = useState(false), [pts, setPts] = useState<PlayerView | null>(null), [num, setNum] = useState("100"), [org, setOrg] = useState(""), [sure, setSure] = useState(false);
  useEffect(() => { setToken(mem.get("host:" + code)); setBoot(true); setOrg(location.host); }, [code]);
  const { view: v, missing, live, offset } = useRoom(code, token); useAwake(); useShow(v, here, setErr);
  const left = Math.ceil(useLeft(v?.deadline, offset) / 1000);
  useEffect(() => setPeek(false), [v?.cell]);
  const cmd = async (type: string, more: object = {}) => { setErr(""); setBusy(true); try { await call(`/api/rooms/${code}/host`, token, { type, ...more }); } catch (e) { setErr((e as Error).message); } setBusy(false); };
  if (missing) return <main className="phone mid-page"><Logo /><h1>Комнаты {code} больше нет</h1><a className="big pink" href="/">Создать новую</a></main>;
  if (!v || !boot) return <main className="phone mid-page"><Logo /><p>Открываю пульт…</p></main>;
  if (!v.host) return <main className="phone mid-page"><Logo /><h1>Это пульт ведущего</h1><p>Он открывается на телефоне, где создали игру. Чтобы играть, войдите как участник.</p><a className="big pink" href={"/play/" + code}>Войти как игрок</a><a className="big line" href={"/tv/" + code}>Открыть как телевизор</a></main>;
  const who = (id: string | null) => v.players.find((p) => p.id === id), ph = v.phase, i = v.cell, val = i !== null ? v.values[i % 5] : 0, h = v.host;
  const B = ({ t, c, children, ...m }: { t: string; c?: string; children: React.ReactNode } & Record<string, unknown>) => <button className={"big " + (c ?? "")} disabled={busy} onClick={() => cmd(t, m)}>{children}</button>;
  const player = i !== null && ph !== "cell" && ph !== "ready" && <div className="deck">{v.play.status === "playing" ? <button onClick={() => cmd("pause")}>Пауза</button> : v.play.status === "paused" ? <button onClick={() => cmd("resume")}>Продолжить</button> : <button disabled>Тишина</button>}<button onClick={() => cmd("repeat")}>Повторить</button><button disabled={v.play.status === "stopped"} onClick={() => cmd("stop")}>Стоп</button></div>;
  const secret = h.secret && ph !== "reveal" && <button className="secret" onClick={() => setPeek(!peek)}>{peek ? <><b>{h.secret.title}</b><span>{h.secret.artist}</span></> : <span>Подсмотреть ответ (только вам)</span>}</button>;
  const bot = h.botSays !== null && <p className="note">Бот ответил <b>{h.botSays ? "правильно" : "неправильно"}</b>. Нажмите соответствующую кнопку.</p>;
  return (
    <main className="phone host">
      <header className="ph"><b>Пульт {code}</b><span className={v.tv ? "ok" : "no"}>{v.tv ? "телевизор на связи" : "телевизора нет"}</span></header>
      {err && <p className="err" role="alert">{err}</p>}{!live && <p className="err">Связь пропала, подключаюсь…</p>}
      {ph === "lobby" && <>
        <section className="card"><h2>1. Телевизор</h2><p>Откройте в браузере телевизора и включите там звук:</p><p className="addr">{org}/tv/{code}</p></section>
        <section className="card"><h2>2. Игроки <small>{v.players.length} из 8</small></h2><p>Пусть наведут камеру на код с телевизора. Или отправьте ссылку:</p>
          <div className="row"><button onClick={() => { const url = `${location.origin}/play/${code}`; if (navigator.share) navigator.share({ url, title: "Угадай хит" }).catch(() => {}); else navigator.clipboard?.writeText(url).then(() => setErr("Ссылка скопирована")); }}>Отправить ссылку</button><a className="btn" href={"/play/" + code} target="_blank" rel="noreferrer">Играю сам</a></div>
          <ul className="plist">{v.players.map((p) => <li key={p.id}><Dot c={p.color} /><b>{p.name}</b><button className="link" onClick={() => cmd("kick", { player: p.id })}>убрать</button></li>)}</ul>
          <button className="link" onClick={() => cmd("bots")}>Добавить трёх ботов для пробы</button></section>
        <section className="card"><h2>3. Песни</h2><div className="seg"><button aria-pressed={v.set === "A"} onClick={() => cmd("set", { value: "A" })}>Набор 1</button><button aria-pressed={v.set === "B"} onClick={() => cmd("set", { value: "B" })}>Набор 2</button></div><p>Готово ячеек: {v.left} из {v.cells.length}. <a href="/library">Открыть библиотеку</a></p></section>
        <B t="start" c="pink">Начать шоу</B></>}
      {ph === "board" && <section className="card"><h2>Откройте ячейку</h2><p>Выбирает {who(v.chooser)?.name}. Осталось {v.left}.</p>
        <div className="mini">{v.cats.map((c, k) => <div key={c} className="mrow"><span>{c}</span>{v.values.map((n, j) => { const x = v.cells[k * 5 + j]; return <button key={n} disabled={busy || x.used || !x.ready} className={!x.ready ? "empty" : ""} aria-label={`${c}, ${n}${x.used ? ", сыграно" : !x.ready ? ", не готово" : ""}`} onClick={() => cmd("pick", { cell: k * 5 + j })}>{x.used ? "" : x.ready ? n : "нет"}</button>; })}</div>)}</div></section>}
      {i !== null && <p className="where">{v.cats[Math.floor(i / 5)]}, {val}{v.deadline && left > 0 ? ` · ${left} с` : ""}</p>}
      {(ph === "cell" || ph === "ready") && <section className="card"><h2>Кто отвечает?</h2><div className="pick">{v.players.map((p) => <button key={p.id} disabled={busy} aria-pressed={v.main === p.id} style={{ ["--c" as string]: COLORS[p.color] }} onClick={() => cmd("choose", { player: p.id })}>{p.name}{p.id === v.suggest && v.main !== p.id && <small>реже отвечал</small>}</button>)}</div>
        {ph === "ready" && <B t="play" c="pink">Запустить музыку</B>}<button className="link" onClick={() => cmd("cancel")}>Вернуться к полю</button></section>}
      {ph === "play" && <section className="card"><h2>Слушает {who(v.main)?.name}</h2>{player}{secret}<B t="know" c="green">Отвечает: принять голосом</B><div className="row"><B t="steal">Открыть перехват</B><B t="reveal" c="line">Показать ответ</B></div></section>}
      {(ph === "answer" || ph === "stealAnswer") && <section className="card"><h2>{ph === "answer" ? "Отвечает" : "Перехватывает"} {who(ph === "answer" ? v.main : v.stealer)?.name}</h2>{secret}{bot}<div className="row two"><B t="correct" c="green">Верно<small>+{ph === "answer" ? val : val / 2}</small></B><B t="wrong" c="red">Неверно<small>−{val / 2}</small></B></div>
        {ph === "stealAnswer" && v.presses.length > 1 && <div className="lagbox"><p>Кто когда нажал. Можно отдать ответ другому:</p>{v.presses.map((x) => <button key={x.id} aria-pressed={x.id === v.stealer} onClick={() => cmd("give", { player: x.id })}>{who(x.id)?.name}<span>{x.ms ? `+${(x.ms / 1000).toFixed(2)} с` : "первый"}</span></button>)}</div>}{player}</section>}
      {ph === "decide" && <section className="card"><h2>{v.last && !v.last.ok ? `${who(v.last.id)?.name}: ${fmt(v.last.delta)}` : "Ответа нет"}</h2>{secret}{!v.stealUsed && <B t="steal" c="gold">Открыть перехват</B>}<B t="reveal" c={v.stealUsed ? "pink" : "line"}>Показать правильный ответ</B>{player}{h.canUndo && <button className="link" onClick={() => cmd("undo")}>Отменить последнее решение</button>}</section>}
      {ph === "steal" && <section className="card"><h2>Перехват открыт</h2><p>Первый, кто нажмёт, получит право ответить. Если жмут вслух, выберите сами:</p><div className="pick">{v.players.filter((p) => p.id !== v.main).map((p) => <button key={p.id} style={{ ["--c" as string]: COLORS[p.color] }} onClick={() => cmd("give", { player: p.id })}>{p.name}</button>)}</div>{player}{secret}<B t="reveal" c="line">Никто не знает, показать ответ</B></section>}
      {ph === "reveal" && v.song && <section className="card"><h2>{v.song.title}</h2><p>{v.song.artist}</p>{player}<B t="next" c="pink">{v.left ? "Следующая ячейка" : "К итогам"}</B>{h.canUndo && <button className="link" onClick={() => cmd("undo")}>Отменить последнее решение</button>}</section>}
      {ph === "final" && <section className="card"><h2>Шоу окончено</h2><p>Новая игра возьмёт другой набор песен, игроки останутся.</p><B t="restart" c="pink">Сыграть ещё раз</B></section>}
      {ph !== "lobby" && <section className="card"><h2>Баллы</h2><ul className="plist">{[...v.players].sort((a, b) => b.score - a.score).map((p) => <li key={p.id}><Dot c={p.color} /><b>{p.name}</b><span>{fmt(p.score)}</span><small>✓{p.right} ✕{p.wrong}</small><button className="link" onClick={() => setPts(pts?.id === p.id ? null : p)}>изменить</button></li>)}</ul>
        {pts && <div className="edit"><p>Поправить баллы: {pts.name}</p><div className="row"><button onClick={() => cmd("score", { player: pts.id, delta: -Number(num) })}>− снять</button><input inputMode="numeric" aria-label="Сколько баллов" value={num} onChange={(e) => setNum(e.target.value.replace(/\D/g, "").slice(0, 4))} /><button onClick={() => cmd("score", { player: pts.id, delta: Number(num) })}>+ добавить</button></div></div>}</section>}
      <section className="card"><h2>Звук</h2><label className="vol">Громкость<input type="range" min="0" max="100" step="5" value={v.volume} onChange={(e) => cmd("volume", { value: Number(e.target.value) })} /></label>
        <label className="chk"><input type="checkbox" checked={v.voice} onChange={(e) => cmd("voice", { value: e.target.checked })} />Голос Вольты</label><label className="chk"><input type="checkbox" checked={v.music} onChange={(e) => cmd("music", { value: e.target.checked })} />Фоновый бит между песнями</label>
        <label className="chk"><input type="checkbox" checked={here} onChange={(e) => { if (e.target.checked) unlock(); setHere(e.target.checked); }} />Звук ещё и с этого телефона (для колонки)</label></section>
      {ph !== "lobby" && ph !== "final" && (sure ? <div className="row two"><B t="finish" c="red">Да, закончить</B><button className="big line" onClick={() => setSure(false)}>Играем дальше</button></div> : <button className="link" onClick={() => setSure(true)}>Закончить игру досрочно</button>)}
      <p className="dim tiny">{v.players.length} {plural(v.players.length, "участник", "участника", "участников")}, набор {v.set === "A" ? 1 : 2}</p>
    </main>);
}
