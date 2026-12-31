"use client";
import { useEffect, useRef, useState } from "react";
import { post } from "@/lib/client";
import type { PublicPlayer, View } from "@/lib/types";
import { Face } from "./bits";

/** Телефон игрока в «Шпионе». Карточка закрывается сама, чтобы сосед не подсмотрел. */
export default function SpyPlay({ v, me, code, token, left }: { v: View; me: PublicPlayer; code: string; token: string | null; left: number }) {
  const s = v.spy!, m = s.me;
  const [open, setOpen] = useState(false), [list, setList] = useState(false), [off, setOff] = useState<string[]>([]), [err, setErr] = useState(""), [busy, setBusy] = useState(false), [sure, setSure] = useState(false), [text, setText] = useState("");
  const auto = useRef(0);
  useEffect(() => { setOff([]); setOpen(false); setList(false); }, [s.n]);
  useEffect(() => { setErr(""); setSure(false); setText(""); }, [v.phase]);
  useEffect(() => { if (!open) { setSure(false); return; } const t = setTimeout(() => setOpen(false), 9000); return () => clearTimeout(t); }, [open, sure]);
  const send = async (type: string, id?: string, more: object = {}) => {
    setErr(""); setBusy(true); navigator.vibrate?.(25);
    try { await post(`/api/rooms/${code}/spy`, token, { type, id, ...more }); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  const sec = Math.ceil(left / 1000), can = !v.pausedAt && left > 0 && !busy, name = (id: string | null) => v.players.find((p) => p.id === id)?.name;
  // Не успели нажать кнопку — отправим то, что уже написано.
  useEffect(() => {
    if ((v.phase === "word" || v.phase === "phrase") && !v.pausedAt && left > 0 && left < 1300 && text.trim() && !m?.clue && auto.current !== v.phaseId) { auto.current = v.phaseId; send("clue", undefined, { text, step: v.phase }); }
  });
  const oops = err && <p className="err" role="alert">{err}</p>;
  const others = v.players.filter((p) => s.crew.includes(p.id) && p.id !== me.id);
  const people = (type: string, mine?: string | null) => <div className="opts">{others.map((p) => <button key={p.id} disabled={!can || !!mine} className={`opt ${mine === p.id ? "mine" : ""} ${mine && mine !== p.id ? "dim" : ""}`} onClick={() => send(type, p.id)}><Face name={p.name} hue={p.hue} /><span>{p.name}<small className="sp-said">{s.clues[p.id]?.word || "промолчал"}{s.clues[p.id]?.phrase ? `. ${s.clues[p.id].phrase}` : ""}</small></span></button>)}</div>;

  if (v.phase === "spyrules") return <div className="big"><h2>Среди вас чужой</h2><p>Все увидят одно и то же место, а шпион увидит только «Вы шпион».</p><p>Пишите про место слово, потом фразу. Так, чтобы свои поняли, а шпион нет. Потом голосуйте.</p></div>;
  if (!m?.in) return <div className="big"><h2>Идёт задание</h2><p>Вы вступите в игру со следующего. Пока следите за лицами.</p></div>;

  const card = (
    <button className={`sp-card ${open ? "open" : ""}`} onClick={() => setOpen(!open)} aria-expanded={open}>
      {!open ? <><b>Секретная карточка</b><small>Нажмите, чтобы посмотреть. Прикройте экран!</small></>
        : m.spy ? <><i>🕵️</i><b>Вы шпион</b><small>Вы не знаете, где все находятся. Пишите что-нибудь подходящее и угадывайте место.</small></>
          : <><i>{m.place!.emoji}</i><b>{m.place!.text}</b><small>Ваша роль: {m.role}</small></>}
    </button>
  );
  if (v.phase === "deal") return <><p className="ph-meta"><span>Задание {s.n} из {s.total}</span></p><h2 className="ph-q">Запомните и никому не показывайте</h2>{card}{oops}</>;
  const spots = <><button className="btn ghost" onClick={() => setList(!list)}>{list ? "Скрыть список мест" : "Список мест"}</button>
    {list && <div className="sp-list">{s.places.map((p) => <button key={p.id} className={off.includes(p.id) ? "off" : ""} aria-pressed={off.includes(p.id)} onClick={() => setOff(off.includes(p.id) ? off.filter((x) => x !== p.id) : [...off, p.id])}>{p.emoji} {p.text}</button>)}<small>Нажмите, чтобы вычеркнуть. Это видите только вы.</small></div>}</>;
  if (v.phase === "word" || v.phase === "phrase") {
    const one = v.phase === "word";
    return (
      <>
        <p className="ph-meta"><span>Круг {one ? 1 : 2} из 2</span>{!v.pausedAt && <b className={sec <= 10 ? "hot" : ""}>{sec}</b>}</p>
        {card}
        {m.clue ? <div className="bl-sent"><small>{one ? "Ваше слово" : "Ваша фраза"}</small><b>{m.clue}</b><p className="wait">Принято. Ждём остальных.</p></div> : (
          <form className="card" onSubmit={(e) => { e.preventDefault(); send("clue", undefined, { text, step: v.phase }); }}>
            <h2>{one ? "Одно слово про это место" : "Короткая фраза про это место"}</h2>
            <input value={text} onChange={(e) => setText(one ? e.target.value.trimStart() : e.target.value)} maxLength={one ? 20 : 60} placeholder={one ? "Одно слово" : "Фраза"} aria-label={one ? "Одно слово" : "Фраза"} autoComplete="off" enterKeyHint="send" />
            <button className="btn gold" disabled={busy || !text.trim()}>Отправить</button>
            <p className="hint">Само место не называйте: шпион всё прочитает.</p>
          </form>
        )}
        {spots}{oops}
      </>
    );
  }
  if (v.phase === "words") return <><p className="ph-meta"><span>Слова на экране</span></p><h2 className="ph-q">Кто писал наугад?</h2>{card}<p className="wait">Сейчас будет круг с фразами.</p>{spots}</>;
  if (v.phase === "talk") {
    const rdy = s.ready.includes(me.id);
    return (
      <>
        <p className="ph-meta"><span>Обсуждайте вслух</span><b className={sec <= 20 ? "hot" : ""}>{Math.floor(sec / 60)}:{String(sec % 60).padStart(2, "0")}</b></p>
        {card}
        {open && m.spy && <button className="btn red" disabled={!can} onClick={() => (sure ? send("bold") : setSure(true))}>{sure ? "Точно? Все узнают, что вы шпион" : "Я понял, где мы!"}</button>}
        <button className={`btn ${rdy ? "gold" : "ghost"}`} disabled={!can} onClick={() => send("ready")}>{rdy ? "Вы за голосование. Передумать?" : "Пора голосовать"}</button>
        {spots}{oops}
      </>
    );
  }
  if (v.phase === "accuse" || v.phase === "drum") return (
    <>
      <p className="ph-meta"><span>Голосование</span>{v.phase === "accuse" && !v.pausedAt && <b className={sec <= 5 ? "hot" : ""}>{sec}</b>}</p>
      <h2 className="ph-q">Кто шпион?</h2>{people("vote", m.vote ?? (v.phase === "drum" ? "-" : null))}
      {m.vote ? <p className="wait">Голос принят. Смотрите ему прямо в глаза.</p> : v.phase === "drum" && <p className="wait">Время вышло.</p>}{oops}
    </>
  );
  if (v.phase === "verdict" && s.verdict) {
    const d = s.verdict;
    return <div className={`big late ${m.spy ? (d.caught ? "" : "good") : m.vote === d.spy ? "good" : ""}`}><h2>{m.spy ? (d.caught ? "Вас раскрыли!" : "Вы ушли!") : m.vote === d.spy ? "Вы нашли шпиона!" : "Вы ошиблись"}</h2><p>{m.spy ? (d.caught ? "Но есть последний шанс. Готовьтесь назвать место." : "Никто не догадался. Улыбайтесь.") : `Шпион: ${name(d.spy)}`}</p></div>;
  }
  if (v.phase === "guess") return m.spy ? (
    <><p className="ph-meta"><span>Назовите место</span>{!v.pausedAt && <b className={sec <= 8 ? "hot" : ""}>{sec}</b>}</p><h2 className="ph-q">Где все находились?</h2>
      <div className="sp-list pick">{s.places.map((p) => <button key={p.id} disabled={!can || !!m.guess} className={`${m.guess === p.id ? "mine" : ""} ${off.includes(p.id) ? "off" : ""}`} onClick={() => send("guess", p.id)}>{p.emoji} {p.text}</button>)}</div>{oops}</>
  ) : <div className="big"><h2>Шпион думает…</h2><p>Не подсказывайте! Лицом тоже.</p></div>;
  if (v.phase === "place" && s.place) return <div className={`big ${s.awards[me.id] ? "good" : ""}`}><h2>{s.awards[me.id] ? `+${s.awards[me.id]}` : "В этот раз без баллов"}</h2><p>Место: <b>{s.place.emoji} {s.place.text}</b></p>{s.guess && <p>Шпион ответил: <b>{s.guess.text}</b></p>}<p>Шпионом был игрок <b>{name(s.verdict!.spy)}</b>.</p><p>{s.place.joke}</p></div>;
  return null;
}
