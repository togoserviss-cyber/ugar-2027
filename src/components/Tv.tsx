"use client";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useRef, useState } from "react";
import { mem, post, useLeft, useRoom, useVoice, useWakeLock } from "@/lib/client";
import { setSoundVolume, sfx, unlockSound } from "@/lib/sound";
import type { View } from "@/lib/types";
import BluffScene, { Polygraph, Titles } from "./BluffTv";
import SpyScene from "./SpyTv";
import TableScene, { TABLE, TableFinal, TableSound } from "./TableTv";
import { TableLogo, SpyLogo, Bulbs, Face, BluffLogo, Host, LETTERS, Logo, Sky } from "./bits";

export default function Tv({ code }: { code: string }) {
  const [token, setToken] = useState<string | null | undefined>(undefined);
  useEffect(() => setToken(mem.get(`host:${code}`)), [code]);
  return token === undefined ? <main className="tv" /> : <Stage code={code} token={token} />;
}

function Stage({ code, token }: { code: string; token: string | null }) {
  const { view: v, missing, live, offset } = useRoom(code, token, true);
  const left = useLeft(v, offset);
  const [on, setOn] = useState(false), [burst, setBurst] = useState(0);
  const prev = useRef({ phase: 0, players: 0, answered: 0, sec: 0 });
  useWakeLock();
  const { noVoice, speaking } = useVoice(v, on && !!v?.settings.voice && v.settings.from === "tv", (id) => { post(`/api/rooms/${code}/host`, token, { type: "voiceDone", id }).catch(() => {}); });
  // Если говорит телефон хозяина, рот у ведущего всё равно должен двигаться.
  const [mime, setMime] = useState(false);
  const sid = v?.speech.id, slen = v?.speech.text.length ?? 0;
  useEffect(() => { setMime(true); const t = setTimeout(() => setMime(false), slen * 70); return () => clearTimeout(t); }, [sid, slen]);

  const sec = Math.ceil(left / 1000);
  useEffect(() => {
    if (!v) return;
    const p = prev.current;
    setSoundVolume(v.settings.volume);
    if (p.phase !== v.phaseId) {
      const first = !p.phase; p.phase = v.phaseId; p.answered = 0;
      if (!first) switch (v.phase) {
        case "intro": sfx.fanfare(); break;
        case "reading": sfx.ask(); break;
        case "question": sfx.go(); break;
        case "drum": sfx.lock(); sfx.drum(3.2); break;
        case "reveal": if (Object.keys(v.reveal!.awards).length) { sfx.right(); setBurst((b) => b + 1); } else sfx.nobody(); break;
        case "leaderboard": sfx.board(); break;
        case "suspense": sfx.drum(6); break;
        case "t-roles": case "t-env": sfx.knock(); break;
        case "t-deal": case "t-task": case "t-talk": case "t-vote": case "t-last": sfx.go(); break;
        case "t-mark": sfx.drum(3); break;
        case "t-show": setTimeout(sfx.stamp, 2300); break;
        case "rules": case "spyrules": sfx.fanfare(); break;
        case "deal": sfx.ask(); break;
        case "word": case "words": case "phrase": case "talk": case "accuse": case "guess": sfx.go(); break;
        case "verdict": setTimeout(sfx.stamp, 2300); break;
        case "place": sfx.right(); setBurst((b) => b + 1); break;
        case "fact": sfx.ask(); break;
        case "write": case "hunt": sfx.go(); break;
        case "unmask": setTimeout(sfx.stamp, 2300); break;
        case "truth": sfx.right(); if (v.bluff?.truth?.by.length) setBurst((b) => b + 1); break;
        case "final": sfx.win(); setBurst((b) => b + 1); break;
      }
    }
    if (v.players.length > p.players && v.phase === "lobby" && p.players >= 0) sfx.join();
    p.players = v.players.length;
    const done = v.bluff ? v.bluff.done.length : v.spy ? v.spy.done.length + v.spy.ready.length : v.answered.length;
    if (["question", "write", "hunt", "word", "phrase", "talk", "accuse"].includes(v.phase) && done > p.answered) sfx.tap();
    p.answered = done;
  }, [v]);
  useEffect(() => { if (v && ["question", "write", "hunt", "word", "phrase", "talk", "accuse", "guess", "t-deal", "t-task", "t-talk", "t-vote", "t-last"].includes(v.phase) && !v.pausedAt && sec > 0 && sec <= 10 && prev.current.sec !== sec) sfx.tick(sec <= 5); prev.current.sec = sec; }, [sec, v]);

  if (missing) return <main className="tv"><div className="tv-in mid"><h2 className="t-big">Комната {code} не найдена</h2><Link className="btn gold" href="/">Ввести другой код</Link></div></main>;
  if (!v) return <main className="tv"><div className="tv-in mid"><p className="t-sub">Выходим в эфир…</p></div></main>;
  const bl = v.game === "bluff";
  const sp = v.game === "spy", tb = v.game === "table";
  const frac = ["question", "write", "hunt", "word", "phrase", "talk", "accuse", "guess", "t-deal", "t-task", "t-env", "t-talk", "t-vote", "t-last"].includes(v.phase) ? (v.duration ? left / v.duration : 0) : v.phase === "drum" ? 0 : null;

  return (
    <main className={`tv ph-${v.phase} th${v.round?.theme ?? 0} ${bl ? "bl" : sp ? "bl sp" : tb ? "bl tb" : ""}`}>
      <div className="curtain l" /><div className="curtain r" /><div className="beam b1" /><div className="beam b2" /><div className="beam b3" /><div className="ball" aria-hidden><i /></div>
      <Sky burst={burst} rain={v.phase === "final"} />
      <Bulbs frac={frac} />
      {bl && <Polygraph v={v} />}
      {tb && <><div className="tb-lamp" aria-hidden /><TableSound v={v} on={on} speaking={speaking} /></>}
      {sp && <div className="blinds" aria-hidden />}
      <div className="tv-in">
        <div className="scene" key={tb && TABLE.includes(v.phase) && v.phase !== "t-show" && v.phase !== "t-mark" ? "table" : v.phase === "fact" || v.phase === "write" ? "f" + v.bluff!.n : v.phase === "hunt" || v.phase === "drum" && bl ? "h" + v.bluff!.n : v.q ? "q" + v.round!.n + "-" + v.q.n : v.phaseId}><Scene v={v} sec={sec} /></div>
        <aside className="host-box">
          <Host talking={!v.pausedAt && v.settings.voice && (speaking || (v.settings.from === "host" && mime))} mood={["reveal", "final", "truth", "unmask", "verdict", "place"].includes(v.phase) ? "wow" : "ok"} />
          <p className="bubble" key={v.speech.id}>{v.phase === "reading" || v.phase === "question" ? (v.q!.vote ? "Голосуйте на телефонах. Анонимно. Почти." : v.phase === "reading" ? "Внимание на экран!" : "Отвечайте на телефонах!") : v.phase === "fact" ? "Слушайте внимательно…" : v.phase === "write" ? "Врите на телефонах! Чем правдоподобнее, тем дороже." : v.phase === "unmask" ? "Детектор лжи работает. Кто это написал?" : v.phase === "talk" ? "Спорьте вслух! Кто писал наугад?" : v.phase === "accuse" ? "Голосуйте на телефонах. Себя выбрать нельзя, хитрецы." : v.phase === "verdict" ? "Проверяем документы…" : v.speech.text}</p>
        </aside>
      </div>
      {v.pausedAt && <div className="veil"><h2 className="t-big">Пауза</h2><p className="t-sub">Не переключайтесь. Да и пульт у хозяина.</p></div>}
      {!live && <p className="tv-note">Связь пропала, восстанавливаем…</p>}
      {on && noVoice && v.settings.voice && v.settings.from === "tv" && <p className="tv-note">У этого телевизора нет русского голоса. На пульте хозяина выберите: голос звучит с «Этот телефон».</p>}
      {!on && <button autoFocus className="veil start" onClick={() => { unlockSound(); setSoundVolume(v.settings.volume); setOn(true); sfx.fanfare(); document.documentElement.requestFullscreen?.().catch(() => {}); }}><Logo /><span className="btn gold">Включить звук и выйти в эфир</span></button>}
    </main>
  );
}

/** Точка, с которой начинается отъезд камеры. */
const FOCUS: Record<string, string> = { pitaya: "28% 58%", quokka: "36% 42%", shoebill: "72% 30%", tarsier: "42% 40%", axolotl: "60% 48%", pangolin: "45% 50%" };

function Scene({ v, sec }: { v: View; sec: number }) {
  const { q, round, reveal, players } = v;
  if (v.phase === "lobby") return (
    <div className="lobby">
      <div>{v.game === "table" ? <TableLogo /> : v.game === "spy" ? <SpyLogo /> : v.game === "bluff" ? <BluffLogo /> : <Logo />}
        <p className="t-sub">{players.length ? `В студии: ${players.length}` : "Студия ждёт гостей"}</p>
        <ul className="crowd">{players.map((p) => <li key={p.id} className={p.claimed ? "" : "ghosty"}><Face name={p.name} hue={p.hue} />{p.name}</li>)}</ul>
      </div>
      <div className="ticket">
        <QRCodeSVG value={`${v.settings.base}/play/${v.code}`} size={512} marginSize={1} />
        <p>Наведите камеру или откройте<br /><b>{v.settings.base.replace(/^https?:\/\//, "")}</b></p>
        <strong>{v.code}</strong>
      </div>
    </div>
  );
  if (v.bluff && ["rules", "fact", "write", "hunt", "drum", "unmask", "truth"].includes(v.phase)) return <BluffScene v={v} sec={sec} />;
  if (v.spy && ["spyrules", "deal", "word", "words", "phrase", "talk", "accuse", "drum", "verdict", "guess", "place"].includes(v.phase)) return <SpyScene v={v} sec={sec} />;
  if (v.table && TABLE.includes(v.phase)) return <TableScene v={v} sec={sec} />;
  if (v.table?.final) return <TableFinal v={v} />;
  if (v.phase === "intro") return <div className="mid"><p className="t-num">Раунд <b>{round!.n}</b> из {round!.total}</p><h2 className="t-round">{round!.title}</h2><p className="t-sub">{round!.sub}</p></div>;
  if (q?.pic) return (
    <div className="photo">
      <figure><img src={q.pic.src} alt="" className={v.phase === "question" ? "open" : v.phase === "reading" ? "near" : "full"} style={{ transformOrigin: FOCUS[q.pic.src.slice(6, -4)] ?? "50% 50%", animationDuration: `${v.duration}ms`, animationPlayState: v.pausedAt ? "paused" : "running" }} /><figcaption>{q.pic.by}</figcaption></figure>
      <div className="quiz">
        <header><span>{round!.title}</span><span>{q.n} из {q.total}</span><b>{q.points} баллов</b></header>
        <div className="q-row"><h2>{q.text}</h2><Clock v={v} sec={sec} /></div>
        <Answers v={v} />
      </div>
      <Strip v={v} />
    </div>
  );
  if (q) {
    const max = Math.max(1, ...Object.values(reveal?.counts ?? {}));
    return (
      <div className="quiz">
        <header><span>{round!.title}</span><span>{q.n} из {q.total}</span><b>{q.vote ? `${q.points} баллов победителю` : `${q.points} баллов`}</b></header>
        <div className={`q-row ${q.emoji ? "emo" : ""}`}>{q.emoji && <p className="emoji">{(q.emoji.match(/[^\uFE0F]\uFE0F?/gu) ?? []).map((g, i) => <span key={i} style={{ animationDelay: `${0.2 + i * 0.35}s` }}>{g}</span>)}</p>}<h2 className={q.vote ? "vote" : q.text.length > 105 ? "long" : ""}>{q.text}</h2>
          <Clock v={v} sec={sec} />
        </div>
        {q.vote ? (
          <ul className={`tally n${players.length > 6 ? "many" : ""}`}>
            {[...q.options].sort((a, b) => (reveal ? (reveal.counts[b.id] ?? 0) - (reveal.counts[a.id] ?? 0) : 0)).map((o) => {
              const n = reveal?.counts[o.id] ?? 0;
              return <li key={o.id} className={reveal?.correct.includes(o.id) ? "win" : ""}><i style={{ transform: `scaleX(${reveal ? n / max : 0})` }} /><span>{o.text}</span>{reveal && <b>{n}</b>}</li>;
            })}
          </ul>
        ) : (
          <Answers v={v} />
        )}
        <Strip v={v} />
      </div>
    );
  }
  if (v.phase === "leaderboard") return (
    <div className="board"><h2 className="t-big">Таблица лидеров</h2><p className="t-sub">{v.spy ? `После задания ${v.spy.n} из ${v.spy.total}` : v.bluff ? `После истории ${v.bluff.n} из ${v.bluff.total}` : `После раунда ${round!.n} из ${round!.total}`}</p>
      <ol className={players.length > 8 ? "cols" : ""}>{players.map((p, i) => (
        <li key={p.id} style={{ animationDelay: `${(players.length - i) * 0.12}s` }} className={i === 0 && p.score ? "top" : ""}>
          <span>{p.rank}</span><Face name={p.name} hue={p.hue} /><span>{p.name}</span>
          <small>{p.moved > 0 ? `▲ ${p.moved}` : p.moved < 0 ? `▼ ${-p.moved}` : ""}</small><b>{p.score}</b>
        </li>))}
      </ol>
    </div>
  );
  if (v.phase === "suspense") return <div className="mid"><p className="t-sub">{v.game === "table" ? "Последний за столом" : v.game === "spy" ? "Лучший агент" : v.game === "bluff" ? "Король блефа" : "Победитель «Новогоднего угара»"}</p><h2 className="t-round pulse">Барабаны…</h2></div>;
  const [a, b, c] = players;
  return (
    <div className="final"><p className="t-sub">{v.game === "table" ? "Последний за столом" : v.game === "spy" ? "Лучший агент" : v.game === "bluff" ? "Король блефа" : "Победитель «Новогоднего угара»"}</p><h2 className="t-round">{a?.name}</h2>
      <div className="podium">{[b, a, c].map((p, i) => p ? <div key={p.id} className={`p${i}`}><Face name={p.name} hue={p.hue} /><span>{p.name}</span><div><strong>{p.rank}</strong><b>{p.score}</b></div></div> : <div key={i} />)}</div>
      <Titles v={v} />
      {players.length > 3 && <p className="rest">{players.slice(3).map((p) => `${p.rank}. ${p.name} — ${p.score}`).join("   ·   ")}</p>}
    </div>
  );
}

const Clock = ({ v, sec }: { v: View; sec: number }) => (
  <div className={`clock ${v.phase === "question" && sec <= 5 ? "hot" : ""}`}>{v.phase === "question" ? sec : v.phase === "drum" ? "0" : v.phase === "reading" ? v.settings.answerSec : "✓"}</div>
);
function Answers({ v }: { v: View }) {
  const q = v.q!, { reveal, players } = v;
  return (
    <ol className="answers">{q.options.map((o, i) => (
            <li key={o.id} className={`o${i} ${reveal ? (reveal.correct.includes(o.id) ? "win" : "lose") : ""}`} style={{ animationDelay: `${0.15 + i * 0.12}s` }}>
              <i>{LETTERS[i]}</i><span>{o.text}</span>
              {reveal && <em>{players.filter((p) => reveal.choices[p.id] === o.id).map((p) => <Face key={p.id} name={p.name} hue={p.hue} />)}</em>}
            </li>))}
          </ol>
  );
}
function Strip({ v }: { v: View }) {
  const { reveal, players } = v;
  return (
    <ul className="strip">{players.filter((p) => p.claimed).map((p) => {
          const w = reveal?.awards[p.id];
          return <li key={p.id} className={reveal ? (w ? "won" : "") : v.answered.includes(p.id) ? "in" : ""}><Face name={p.name} hue={p.hue} /><span>{p.name}</span>{w ? <b>+{w}</b> : null}</li>;
        })}</ul>
  );
}
