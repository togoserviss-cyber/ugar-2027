"use client";
import { useEffect, useState } from "react";
import { ABC, type View } from "@/lib/types";
import { Board } from "./bits";
export type Send = (type: string, more?: object) => unknown;
export const Keys = ({ v, send, type = "letter", busy }: { v: View; send: Send; type?: string; busy?: boolean }) => <div className="keys">{ABC.map((l) => { const u = v.used.find((x) => x.l === l); return <button key={l} className={u ? (u.hit ? "hit" : "miss") : ""} disabled={busy || !!u || v.picks.includes(l)} onClick={() => send(type, { l })}>{l}</button>; })}</div>;
/** Кнопки того, кто ходит. Одни и те же у игрока на телефоне и у ведущего на пульте. */
export function Controls({ v, send, busy, host }: { v: View; send: Send; busy: boolean; host?: boolean }) {
  const [text, setText] = useState(""), ph = v.phase; useEffect(() => setText(""), [ph, v.turn]);
  const say = (ph === "turn" || ph === "letter") && <button className="big line" disabled={busy} onClick={() => send("say")}>Назвать слово целиком</button>;
  return <div className="ctl">
    {ph !== "plus" && v.task && <div className="mini-b"><Board v={v} w={host ? 18.5 : 21} h={6} top={3} /></div>}
    {ph === "turn" && <><button className="big gold huge" disabled={busy} onClick={() => send("spin")}>Вращать барабан</button>{say}</>}
    {ph === "spin" && <p className="wait">Барабан вращается…</p>}
    {ph === "letter" && <><p className="wait">{v.msg}</p><Keys v={v} send={send} busy={busy} />{say}</>}
    {ph === "plus" && <><p className="wait">Нажмите на любую закрытую клетку</p><div className="mini-b"><Board v={v} w={host ? 18 : 20} h={9} top={3.4} pick={(i) => send("cell", { i })} /></div></>}
    {ph === "prize" && (host && v.host ? <><p className="wait">Вручите приз: сюрприз наугад или на выбор</p><button className="big gold" disabled={busy} onClick={() => send("gift")}>Приз-сюрприз</button><div className="gifts">{v.host.gifts.map((g, n) => <button key={g} disabled={busy} onClick={() => send("gift", { n })}>{g}</button>)}</div><button className="big line" disabled={busy} onClick={() => send("nogift")}>Играем дальше</button></>
      : <><button className="big gold huge" disabled={busy} onClick={() => send("gift")}>Беру приз!</button><button className="big line" disabled={busy} onClick={() => send("nogift")}>Играем дальше</button></>)}
    {ph === "pick" && <><p className="wait">Четыре буквы: {v.picks.length ? v.picks.join(", ") : "выбирайте"}</p>{v.picks.length < 4 && <Keys v={v} send={send} busy={busy} />}</>}
    {(ph === "word" || ph === "think") && <form className="word" onSubmit={(e) => { e.preventDefault(); if (text.trim()) { void send("word", { text }); setText(""); } }}><label htmlFor="w">{ph === "think" ? "Какое это слово? Пробовать можно сколько угодно" : "Напишите слово целиком"}</label><input id="w" value={text} onChange={(e) => setText(e.target.value)} autoComplete="off" autoCorrect="off" spellCheck={false} maxLength={40} autoFocus /><button className="big gold" disabled={busy || !text.trim()}>Ответить</button>{ph === "word" && <button type="button" className="link" disabled={busy} onClick={() => send("back")}>Передумать и вернуться к ходу</button>}</form>}
  </div>;
}
