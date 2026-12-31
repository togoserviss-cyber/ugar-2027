"use client";
import { useEffect, useRef, useState } from "react";
import { post } from "@/lib/client";
import type { PublicPlayer, View } from "@/lib/types";

/** Телефон игрока в «Блефе». */
export default function BluffPlay({ v, me, code, token, left }: { v: View; me: PublicPlayer; code: string; token: string | null; left: number }) {
  const b = v.bluff!, mine = b.me;
  const [text, setText] = useState(""), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  const auto = useRef(0), sec = Math.ceil(left / 1000), writing = v.phase === "fact" || v.phase === "write";
  useEffect(() => { setText(""); setErr(""); }, [b.n]);
  useEffect(() => { if (v.phase === "hunt" || v.phase === "truth") setErr(""); }, [v.phase]);

  const send = async (body: object) => {
    setErr(""); setBusy(true); navigator.vibrate?.(25);
    try { return await post<{ text?: string }>(`/api/rooms/${code}/bluff`, token, body); }
    catch (e) { setErr((e as Error).message); }
    finally { setBusy(false); }
  };
  // Не успели нажать кнопку — отправим то, что уже написано.
  useEffect(() => {
    if (v.phase === "write" && !v.pausedAt && left > 0 && left < 1300 && text.trim() && !mine?.lie && auto.current !== b.n) { auto.current = b.n; send({ type: "lie", text }); }
  });
  const story = <h2 className="ph-q">{b.fact} <i className="gap">{b.ask}</i></h2>;
  const meta = <p className="ph-meta"><span>История {b.n} из {b.total}{b.double ? " · баллы ×2" : ""}</span>{(v.phase === "write" || v.phase === "hunt") && !v.pausedAt && <b className={sec <= 5 ? "hot" : ""}>{sec}</b>}</p>;
  const oops = err && <p className="err" role="alert">{err}</p>;

  if (v.phase === "rules") return <div className="big"><h2>Врите красиво</h2><p>Впишите в пропуск враньё, которому поверят. Потом найдите правду среди вариантов.</p><p>Правда: 500. Каждый, кто поверил вам: 250. Рассмешили: 50.</p></div>;
  if (writing) return (
    <>
      {meta}{story}
      {mine?.lie ? <div className="bl-sent"><small>Ваше враньё</small><b>{mine.lie}</b><p className="wait">Принято. Теперь лицо попроще, вас могут раскусить.</p></div> : (
        <form className="card" onSubmit={(e) => { e.preventDefault(); send({ type: "lie", text }); }}>
          <input value={text} onChange={(e) => setText(e.target.value)} maxLength={40} placeholder="Ваше враньё" aria-label="Ваше враньё" autoComplete="off" enterKeyHint="send" />
          <button className="btn gold" disabled={busy || !text.trim()}>Соврать</button>
          <button type="button" className="btn ghost" disabled={busy} onClick={async () => { const r = await send({ type: "hint" }); if (r?.text) setText(r.text); }}>Ничего не придумал, подскажи</button>
        </form>
      )}
      {oops}
    </>
  );
  if (v.phase === "hunt" || v.phase === "drum") {
    const pick = mine?.pick, can = v.phase === "hunt" && !v.pausedAt && left > 0 && !busy;
    return (
      <>
        {meta}{story}
        <p className="wait">{v.phase === "drum" ? "Детектор лжи включён…" : !pick ? "Где правда?" : mine?.laugh ? "Готово. Следите за чужими лицами." : "Принято! А что было самым смешным?"}</p>
        <div className="opts">{b.options.map((o) => {
          const own = mine?.own.includes(o.id), off = !can || own || (!!pick && !!mine?.laugh);
          return <button key={o.id} disabled={off} className={`opt bl-opt ${pick === o.id ? "mine" : ""} ${own ? "own" : ""}`} onClick={() => send({ type: pick ? "laugh" : "pick", id: o.id })}><span>{o.text}</span>{own ? <small>это вы наврали</small> : mine?.laugh === o.id ? <small>смешно</small> : pick === o.id ? <small>ваш выбор</small> : null}</button>;
        })}</div>
        {oops}
      </>
    );
  }
  if (v.phase === "unmask" && b.unmask) {
    const u = b.unmask, fell = u.by.includes(me.id), author = u.authors.includes(me.id);
    return <div className={`big late ${author ? "good" : ""}`}><h2>{author ? `Вам поверили! +${u.by.length * 250 * (b.double ? 2 : 1)}` : fell ? "Вас провели" : "Смотрите на экран"}</h2><p>{author ? "Сделайте вид, что вам стыдно." : fell ? `«${u.text}» оказалось враньём.` : "Разоблачаем враньё по одному."}</p></div>;
  }
  if (v.phase === "truth" && b.truth) {
    const t = b.truth, ok = t.by.includes(me.id), won = b.awards[me.id];
    return (
      <div className={`big ${won ? "good" : ""}`}>
        <h2>{won ? `+${won}` : "В этот раз без баллов"}</h2>
        <p>{ok ? "Вы нашли правду: " : "Правда: "}<b>{t.text}</b></p><p>{t.why}</p>
        {t.lies.length > 0 && <ul className="bl-lies">{t.lies.map((l) => <li key={l.text}><b>{l.text}</b><small>{v.players.filter((p) => l.authors.includes(p.id)).map((p) => p.name).join(" и ")}{l.fooled ? ` · поверили: ${l.fooled}` : ""}{l.laughs ? ` · смешно: ${l.laughs}` : ""}</small></li>)}</ul>}
      </div>
    );
  }
  return null;
}
