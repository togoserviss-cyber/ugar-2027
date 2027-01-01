"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { mem, post, useLeft, useRoom, useWakeLock } from "@/lib/client";
import BluffPlay from "./BluffPlay";
import SpyPlay from "./SpyPlay";
import TablePlay from "./TablePlay";
import { TableLogo, SpyLogo, BluffLogo, Face, LETTERS, Logo, Sky } from "./bits";

export default function Play({ code, embedded = false }: { code: string; embedded?: boolean }) {
  const key = `player:${code}`;
  const [token, setToken] = useState<string | null>(null), [ready, setReady] = useState(false);
  useEffect(() => { setToken(mem.get(key)); setReady(true); }, [key]);
  return <div className={embedded ? "phone in" : "page phone"}>{ready && <Inner code={code} token={token} setToken={(t) => { if (t) mem.set(key, t); else mem.del(key); setToken(t); }} />}</div>;
}

function Inner({ code, token, setToken }: { code: string; token: string | null; setToken: (t: string | null) => void }) {
  const { view: v, missing, live, offset } = useRoom(code, token);
  const left = useLeft(v, offset);
  const [name, setName] = useState(""), [err, setErr] = useState(""), [sent, setSent] = useState<{ ph: number; c: string } | null>(null), [burst, setBurst] = useState(0);
  const buzzed = useRef(0);
  useWakeLock();
  const me = v?.me ? v.players.find((p) => p.id === v.me!.id) : undefined;
  const won = v?.reveal && me ? v.reveal.awards[me.id] : 0;

  useEffect(() => {
    if (!v || !me || buzzed.current === v.phaseId) return;
    buzzed.current = v.phaseId;
    if (["question", "t-deal", "t-task", "t-env", "t-vote", "t-last", "write", "hunt", "deal", "word", "phrase", "accuse"].includes(v.phase)) navigator.vibrate?.(60);
    if (won || (v.phase === "final" && me.rank === 1)) { navigator.vibrate?.([60, 50, 60, 50, 140]); setBurst((b) => b + 1); }
  }, [v, me, won]);
  useEffect(() => setErr(""), [v?.phaseId]);

  if (missing) return <div className="center"><h2>Комната {code} не найдена</h2><p>Проверьте код на экране телевизора.</p><Link className="btn gold" href="/">Ввести другой код</Link></div>;
  if (!v) return <div className="center"><p>Подключаемся…</p></div>;

  if (!me) {
    const free = v.players.filter((p) => !p.claimed);
    const enter = async (n: string) => {
      setErr("");
      try { const r = await post<{ token: string }>(`/api/rooms/${code}/join`, null, { name: n }); setToken(r.token); }
      catch (e) { setErr((e as Error).message); }
    };
    return (
      <div className="center">
        {v.game === "table" ? <TableLogo /> : v.game === "spy" ? <SpyLogo /> : v.game === "bluff" ? <BluffLogo /> : <Logo />}
        {token && <p className="note">Место за этим телефоном освободил хозяин. Можно войти снова.</p>}
        <form className="card" onSubmit={(e) => { e.preventDefault(); enter(name); }}>
          <h2>Как вас объявить?</h2>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={16} placeholder="Ваше имя" aria-label="Ваше имя" autoComplete="off" />
          <button className="btn gold">Войти в игру</button>
        </form>
        {free.length > 0 && <div className="card"><h2>Или найдите себя в списке</h2><div className="names">{free.map((p) => <button key={p.id} className="btn ghost" onClick={() => enter(p.name)}>{p.name}</button>)}</div></div>}
        {err && <p className="err" role="alert">{err}</p>}
      </div>
    );
  }

  const mine = v.me!.choice ?? (sent?.ph === v.phaseId ? sent.c : null);
  const send = async (c: string) => {
    if (mine) return;
    setSent({ ph: v.phaseId, c }); setErr(""); navigator.vibrate?.(25);
    try { await post(`/api/rooms/${code}/answer`, token, { choice: c }); }
    catch (e) { setSent(null); setErr((e as Error).message); }
  };
  const sec = Math.ceil(left / 1000), can = v.phase === "question" && !v.pausedAt && left > 0;

  return (
    <>
      <Sky burst={burst} rain={v.phase === "final" && me.rank === 1} />
      <header className="ph-top"><Face name={me.name} hue={me.hue} /><span>{me.name}</span><b>{v.table?.me && v.phase !== "final" ? v.table.me.money : me.score}</b></header>
      {!live && <p className="note">Связь пропала, восстанавливаем…</p>}
      {v.pausedAt && <p className="note">Пауза. Самое время доесть.</p>}
      <div className="ph-main" key={v.table && v.phase !== "final" ? "table" : v.spy && ["spyrules", "deal", "word", "words", "phrase", "talk", "accuse", "drum", "verdict", "guess", "place"].includes(v.phase) ? "s" + v.spy.n : v.bluff && ["fact", "write"].includes(v.phase) ? "w" + v.bluff.n : v.bluff && ["hunt", "drum"].includes(v.phase) ? "h" + v.bluff.n : v.phaseId}>
        {v.table && v.phase !== "final" && <TablePlay v={v} me={me} code={code} token={token} left={left} />}
        {v.spy && ["spyrules", "deal", "word", "words", "phrase", "talk", "accuse", "drum", "verdict", "guess", "place"].includes(v.phase) && <SpyPlay v={v} me={me} code={code} token={token} left={left} />}
        {v.bluff && ["rules", "fact", "write", "hunt", "drum", "unmask", "truth"].includes(v.phase) && <BluffPlay v={v} me={me} code={code} token={token} left={left} />}
        {v.phase === "lobby" && <div className="big"><h2>Вы в игре!</h2><p>Имя уже на телевизоре. Ждём остальных и команду хозяина.</p></div>}
        {v.phase === "intro" && v.round && <div className="big"><p>Раунд {v.round.n} из {v.round.total}</p><h2>{v.round.title}</h2><p>{v.round.sub}</p></div>}
        {v.q && v.phase !== "reveal" && (
          <>
            <p className="ph-meta"><span>{v.q.vote ? "Голосование" : `${v.q.points} баллов`}</span>{can && <b className={sec <= 5 ? "hot" : ""}>{sec}</b>}</p>
            {v.q.emoji && <p className="ph-emoji">{v.q.emoji}</p>}
            <h2 className="ph-q">{v.q.text}</h2>
            {v.phase === "reading" && <p className="wait">Слушаем ведущего. Кнопки включатся вместе с таймером.</p>}
            <div className={v.q.vote ? "votes" : "opts"}>
              {v.q.options.map((o, i) => (
                <button key={o.id} disabled={!can || !!mine} className={`opt ${v.q!.vote ? "" : "o" + i} ${mine === o.id ? "mine" : ""} ${mine && mine !== o.id ? "dim" : ""}`} onClick={() => send(o.id)}>
                  {!v.q!.vote && <i>{LETTERS[i]}</i>}<span>{o.text}</span>
                </button>
              ))}
            </div>
            {mine && <p className="wait">{v.phase === "drum" ? "Барабанная дробь…" : "Ответ принят. Делайте загадочное лицо."}</p>}
            {!mine && v.phase === "drum" && <p className="wait">Время вышло. Ответы закрыты.</p>}
          </>
        )}
        {v.phase === "reveal" && v.reveal && v.q && (
          <div className={`big ${won ? "good" : ""}`}>
            {v.q.vote ? <h2>{won ? `Народ выбрал вас! +${won}` : "Народ сказал своё слово"}</h2>
              : <h2>{won ? `Верно! +${won}` : mine ? "Мимо" : "Без ответа"}</h2>}
            {!v.q.vote && <p>Правильный ответ: <b>{v.q.options.find((o) => o.id === v.reveal!.correct[0])?.text}</b></p>}
            <p>{v.reveal.explain}</p>
          </div>
        )}
        {(v.phase === "leaderboard" || v.phase === "final") && (
          <div className="big">
            <h2>{v.phase === "final" ? (me.rank === 1 ? "Вы победили!" : `Вы на ${me.rank}-м месте`) : `Вы на ${me.rank}-м месте`}</h2>
            <ol className="mini">{v.players.map((p) => <li key={p.id} className={p.id === me.id ? "me" : ""}><span>{p.rank}</span><span>{p.name}</span><b>{p.score}</b></li>)}</ol>
            {v.phase === "leaderboard" && <p>Дальше запустит хозяин.</p>}
          </div>
        )}
        {v.phase === "suspense" && !v.table && <div className="big"><h2>Смотрите на экран!</h2><p>Сейчас объявят победителя.</p></div>}
      </div>
      {err && <p className="err" role="alert">{err}</p>}
    </>
  );
}
