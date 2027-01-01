"use client";
import { useEffect, useState } from "react";
import { COLORS, call, fmt, mem, plural, useAwake, useLeft, useRoom } from "@/lib/client";
import { Board, Logo, Wheel } from "./bits";
import { Controls } from "./Controls";
export default function Play({ code }: { code: string }) {
  const [token, setToken] = useState<string | null>(null), [boot, setBoot] = useState(false), [name, setName] = useState(""), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  useEffect(() => { setToken(mem.get("player:" + code)); setName(mem.get("name") ?? ""); setBoot(true); }, [code]);
  const { view: v, missing, live, offset } = useRoom(code, token); useAwake(); const left = Math.ceil(useLeft(v?.deadline, offset) / 1000);
  const mine = !!v?.me && v.turn === v.me.id; useEffect(() => { if (mine) { setErr(""); navigator.vibrate?.([120, 60, 120]); } }, [mine]);
  const send = async (type: string, more: object = {}) => { setErr(""); setBusy(true); try { await call(`/api/rooms/${code}/act`, token, { type, ...more }); navigator.vibrate?.(30); } catch (e) { setErr((e as Error).message); } setBusy(false); };
  if (!v) return <main className="phone mid"><Logo />{missing ? <><h1>Комнаты {code} нет</h1><p>Проверьте код на телевизоре.</p><a className="big line" href="/">На главную</a></> : <p>Подключаюсь…</p>}</main>;
  if (!boot) return null;
  if (!v.me) return <main className="phone mid"><Logo />{v.phase === "final" ? <><h1>Игра закончилась</h1><p>Войти можно будет в следующую.</p></> : <form className="enter" onSubmit={async (e) => { e.preventDefault(); setBusy(true); setErr(""); try { const r = await call<{ token: string }>(`/api/rooms/${code}/join`, null, { name }); mem.set("player:" + code, r.token); mem.set("name", name); setToken(r.token); } catch (x) { setErr((x as Error).message); } setBusy(false); }}>
    <label htmlFor="n">Как вас представить?</label><input id="n" maxLength={16} value={name} onChange={(e) => setName(e.target.value)} placeholder="Имя или ник" autoComplete="off" /><p className="dim">Ведущий объявит вас вслух</p><button className="big gold" disabled={busy || !name.trim()}>Занять место у барабана</button></form>}{err && <p className="err" role="alert">{err}</p>}</main>;
  const me = v.players.find((p) => p.id === v.me!.id)!, who = (id: string | null) => v.players.find((p) => p.id === id)?.name, inLine = v.line.includes(me.id), ph = v.phase, place = [...v.players].sort((a, b) => b.total - a.total).findIndex((p) => p.id === me.id) + 1, next = inLine && v.turn && v.line[(v.line.indexOf(v.turn) + 1) % v.line.length] === me.id;
  return <main className={"phone" + (mine ? " mine" : "")} style={{ ["--c" as string]: COLORS[me.color] }}>
    <header className="ph"><b>{me.name}</b><span>{inLine && !["lobby", "round", "final", "intro"].includes(ph) ? fmt(me.round) : fmt(me.total)}</span></header>
    <section className="act">
      {ph === "lobby" && <><h1>Вы у барабана!</h1><p>Ждём остальных: сейчас {v.players.length} {plural(v.players.length, "игрок", "игрока", "игроков")}. Начнёт ведущий.</p></>}
      {ph === "intro" && <><p>{v.stage?.title}</p><h1>{inLine ? "Вы играете!" : "Вы в зале"}</h1><p>{inLine ? `Категория: ${v.task?.cat}. Ваш ход ${v.line.indexOf(me.id) + 1}-й.` : "Болейте за своих, ваш раунд впереди."}</p></>}
      {mine && <><h1 className="your">{ph === "think" ? `Осталось ${left} с` : "Ваш ход!"}</h1><p className="hint-p">{v.task?.hint}</p>{ph === "spin" && <div className="w-phone"><Wheel spin={v.spin} /></div>}<Controls v={v} send={send} busy={busy} /></>}
      {!mine && v.turn && <><p>{v.msg || "Игра идёт"}</p><h1>Ходит {who(v.turn)}</h1><div className="mini-b"><Board v={v} w={21} h={7} top={3} /></div><p className="hint-p">{v.task?.hint}</p>{next && <p className="gold-t">Следующий ход ваш</p>}{!inLine && <p className="dim">В этом раунде вы зритель. Не подсказывайте!</p>}</>}
      {ph === "round" && v.result && <><p>{v.stage?.title}</p><h1>{v.result.winner === me.id ? "Вы победили!" : v.result.winner ? `Победа: ${who(v.result.winner)}` : "Раунд окончен"}</h1><div className="mini-b"><Board v={v} w={21} h={7} top={3} /></div>{inLine && <p>За раунд: +{fmt(v.result.rows.find((x) => x.id === me.id)?.d ?? 0)}</p>}</>}
      {ph === "final" && <><p>Ваше место</p><strong className="sec">{place}</strong><h1>{place === 1 ? "Победа!" : "Спасибо за игру!"}</h1>{me.gifts.length > 0 && <p>Ваши призы: {me.gifts.join(", ")}</p>}</>}
    </section>
    {err && <p className="err" role="alert">{err}</p>}{missing ? <p className="err">Сервер перезапустился. Ведущему нужно открыть пульт, и игра вернётся.</p> : !live && <p className="err">Связь пропала, подключаюсь…</p>}
    <footer className="pf"><span>Место {place} из {v.players.length}</span><span>Всего {fmt(me.total)}</span></footer>
  </main>;
}
