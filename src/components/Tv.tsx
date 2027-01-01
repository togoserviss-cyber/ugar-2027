"use client";
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useState } from "react";
import { COLORS, fmt, plural, useAwake, useLeft, useRoom } from "@/lib/client";
import { speak, unlock, useShow } from "@/lib/sound";
import type { PlayerView, View } from "@/lib/types";
import { Board, Confetti, Count, Logo, Wheel } from "./bits";

export default function Tv({ code, welcome, solo }: { code: string; welcome?: string; solo?: boolean }) {
  const { view: v, missing, live, offset } = useRoom(code, null, true), [on, setOn] = useState(false);
  useAwake(); useShow(v, on);
  useEffect(() => { document.body.classList.add("is-tv"); return () => document.body.classList.remove("is-tv"); }, []);
  const start = () => { unlock(); setOn(true); if (!solo) document.documentElement.requestFullscreen?.().catch(() => {}); if (v?.phase === "lobby" && welcome) setTimeout(() => void speak([welcome]), 300); };
  useEffect(() => { if (on || solo) return; const f = (e: KeyboardEvent) => { if (e.key === "Enter" || e.key === " ") start(); }; addEventListener("keydown", f); return () => removeEventListener("keydown", f); });
  const frame = (x: React.ReactNode, c = "") => <main className={"tv " + c}><div className="curtain l" /><div className="curtain r" /><div className="scene">{x}</div></main>;
  if (!v) return frame(<div className="center"><Logo />{missing ? <><h1>Комнаты {code} нет</h1><p>Если сайт засыпал, откройте пульт: он вернёт игру. Или создайте новую.</p></> : <p>Включаю студию…</p>}</div>);
  return frame(<>
    {v.phase === "lobby" ? <Lobby v={v} /> : v.phase === "final" ? <Final v={v} /> : <Studio v={v} offset={offset} on={on} />}
    {!on && <button className="gate" onClick={start} autoFocus><b>Включить звук</b><span>{solo ? "Щёлкните здесь" : "Нажмите «ОК» на пульте или щёлкните по экрану"}</span></button>}
    {(!live || missing) && <p className="toast">{missing ? "Сервер перезапустился. Откройте пульт ведущего, и игра вернётся" : "Связь пропала, подключаюсь снова…"}</p>}
  </>, "p-" + v.phase);
}
function Lobby({ v }: { v: View }) {
  const [url, setUrl] = useState(""); useEffect(() => setUrl(`${location.origin}/play/${v.code}`), [v.code]);
  return <div className="lobby"><div className="lobby-l"><Logo /><div className="join"><div className="qr">{url && <QRCodeSVG value={url} size={400} marginSize={2} />}</div><div><p>Наведите камеру телефона</p><p className="dim">или откройте {url.replace(/^https?:\/\//, "").replace(/\/play.*/, "")} и введите код</p><strong className="code">{v.code}</strong></div></div>
    <ul className="seats">{Array.from({ length: 8 }, (_, i) => v.players[i]).map((p, i) => <li key={p?.id ?? i} className={p ? "on" : ""} style={p && { ["--c" as string]: COLORS[p.color] }}>{p ? p.name : "свободно"}</li>)}</ul></div><div className="lobby-w"><Wheel spin={v.spin} /></div></div>;
}
function Studio({ v, offset, on }: { v: View; offset: React.RefObject<number>; on: boolean }) {
  const left = Math.ceil(useLeft(v.deadline, offset) / 1000), who = (id: string | null) => v.players.find((p) => p.id === id), me = who(v.turn), line = v.line.map(who).filter((p): p is PlayerView => !!p), bench = v.players.filter((p) => !v.line.includes(p.id));
  const sup = v.stage?.kind === "super", n = v.task?.letters ?? 0;
  return <>
    <header className="top"><Logo /><h2>{v.stage?.title}</h2><p>{v.task?.cat}</p></header>
    <section className="table-b">{v.phase === "intro" ? <div className="big-title"><h1>{v.stage?.title}</h1><p>Категория: {v.task?.cat}</p></div> : <><Board v={v} /><p className="hint">{v.task?.hint} <small>{n} {plural(n, "буква", "буквы", "букв")}</small></p></>}</section>
    <div className={"wheel-box" + (sup ? " off" : "")}><Wheel spin={v.spin} ticking={on} /></div>
    <section className="side">
      {v.phase === "round" && v.result ? <>
        <div className="call"><p>{v.stage?.title}: {v.result.winner ? "победа" : "итог"}</p><h1 style={{ color: COLORS[who(v.result.winner)?.color ?? 2] }}>{who(v.result.winner)?.name ?? (v.result.solo ? "Почти!" : "Без победителя")}</h1></div>
        <ul className="pods">{v.result.rows.map((x) => { const p = who(x.id); return p && <li key={x.id} style={{ ["--c" as string]: COLORS[p.color] }} className={x.id === v.result!.winner ? "turn" : ""}><b>{p.name}</b><span>+{fmt(x.d)}</span><small>всего {fmt(p.total)}</small></li>; })}</ul>
      </> : <>
        <div className="call">{v.phase === "intro" ? <><p>{sup ? "Играет" : "У барабана"}</p><h1>{line.length === 1 ? line[0].name : `${line.length} ${plural(line.length, "игрок", "игрока", "игроков")}`}</h1></>
          : <><p>{v.phase === "word" ? "Называет слово" : v.phase === "letter" ? "Назовите букву" : sup ? "Суперигра" : "Ходит"}</p><h1 key={v.turn} style={{ color: COLORS[me?.color ?? 2] }}>{me?.name}</h1><p className="msg" key={v.msg}>{v.msg}</p>{v.phase === "think" && <strong className={"clock" + (left <= 10 ? " low" : "")}>{left}</strong>}</>}</div>
        {!sup && <ul className={"pods n" + Math.min(8, line.length)}>{line.map((p) => <li key={p.id} style={{ ["--c" as string]: COLORS[p.color] }} className={p.id === v.turn ? "turn" : ""}><b>{p.name}</b><span><Count n={p.round} /></span><small>всего {fmt(p.total)}</small>{v.flash?.id === p.id && <u key={v.flash.n} className={v.flash.d > 0 ? "up" : "down"}>{v.flash.d > 0 ? "+" : ""}{fmt(v.flash.d)}</u>}</li>)}</ul>}
      </>}
      {bench.length > 0 && <p className="bench">{v.stage?.kind === "q" ? "В зале" : "Зрители"}: {bench.map((p) => `${p.name} ${fmt(p.total)}`).join(" · ")}</p>}
      {v.used.length > 0 && v.phase !== "round" && <p className="used">{v.used.map((u) => <i key={u.l} className={u.hit ? "hit" : ""}>{u.l}</i>)}</p>}
    </section>
    {v.phase === "round" && v.result?.winner && <Confetti />}
  </>;
}
function Final({ v }: { v: View }) {
  const t = [...v.players].sort((a, b) => b.total - a.total), same = t[1] && t[0].total === t[1].total;
  return <div className="final"><Confetti /><div className="final-l"><Logo /><p>{same ? "Победа общая" : "Победитель вечера"}</p><h1 style={{ fontSize: `${same ? 3.6 : Math.min(8, 60 / Math.max(6, t[0]?.name.length ?? 6))}em`, color: COLORS[t[0]?.color ?? 2] }}>{same ? t.filter((p) => p.total === t[0].total).map((p) => p.name).join(" и ") : t[0]?.name}</h1><strong><Count n={t[0]?.total ?? 0} /> {plural(t[0]?.total ?? 0, "очко", "очка", "очков")}</strong></div>
    <ol>{t.map((p, i) => <li key={p.id} style={{ ["--c" as string]: COLORS[p.color], animationDelay: `${0.3 + (t.length - i) * 0.3}s` }}><i>{i + 1}</i><div><b>{p.name}</b><small>{p.wins ? `побед: ${p.wins}` : "в другой раз повезёт"}{p.gifts.length ? ` · ${p.gifts.slice(0, 2).join(", ")}${p.gifts.length > 2 ? ` и ещё ${p.gifts.length - 2}` : ""}` : ""}</small></div><span>{fmt(p.total)}</span></li>)}</ol></div>;
}
