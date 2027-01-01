"use client";
import { useEffect, useState } from "react";
import { COLORS, call, fmt, mem, plural, useAwake, useLeft, useRoom } from "@/lib/client";
import { Logo } from "./bits";
export default function Play({ code }: { code: string }) {
  const [token, setToken] = useState<string | null>(null), [booted, setBooted] = useState(false), [name, setName] = useState(""), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  useEffect(() => { setToken(mem.get("player:" + code)); setName(mem.get("name") ?? ""); setBooted(true); }, [code]);
  const { view: v, missing, live, offset } = useRoom(code, token); useAwake();
  const left = Math.ceil(useLeft(v?.deadline, offset) / 1000);
  const mine = !!v && !!v.me, ph = v?.phase, hot = mine && ph === "steal" && v.main !== v.me!.id, turn = mine && ph === "play" && v.main === v.me!.id;
  useEffect(() => { if (hot || turn) { setErr(""); navigator.vibrate?.(hot ? [90, 50, 90] : 160); } }, [hot, turn]);
  const send = async (type: string) => { setErr(""); setBusy(true); try { await call(`/api/rooms/${code}/act`, token, { type }); navigator.vibrate?.(40); } catch (e) { setErr((e as Error).message); } setBusy(false); };
  if (missing) return <main className="phone mid-page"><Logo /><h1>Комнаты {code} нет</h1><p>Проверьте код на телевизоре.</p><a className="big line" href="/">На главную</a></main>;
  if (!v || !booted) return <main className="phone mid-page"><Logo /><p>Подключаюсь…</p></main>;
  if (!v.me) return (
    <main className="phone mid-page"><Logo />{v.phase !== "lobby" ? <><h1>Игра уже идёт</h1><p>Список участников закрыт. Войти можно будет в следующую игру.</p></> :
      <form className="enter" onSubmit={async (e) => { e.preventDefault(); setBusy(true); setErr(""); try { const r = await call<{ token: string }>(`/api/rooms/${code}/join`, null, { name }); mem.set("player:" + code, r.token); mem.set("name", name); setToken(r.token); } catch (x) { setErr((x as Error).message); } setBusy(false); }}>
        <label htmlFor="n">Как вас объявить?</label><input id="n" maxLength={16} value={name} onChange={(e) => setName(e.target.value)} placeholder="Имя или ник" autoComplete="off" /><p className="dim">Вольта произнесёт это вслух</p><button className="big pink" disabled={busy || !name.trim()}>Выйти на сцену</button></form>}
      {err && <p className="err" role="alert">{err}</p>}</main>);
  const me = v.players.find((p) => p.id === v.me!.id)!, who = (id: string | null) => v.players.find((p) => p.id === id)?.name, place = [...v.players].sort((a, b) => b.score - a.score || b.right - a.right).indexOf(me) + 1;
  const val = v.cell !== null ? v.values[v.cell % 5] : 0, main = v.main === me.id;
  return (
    <main className={"phone" + (hot ? " hot" : "")} style={{ ["--c" as string]: COLORS[me.color] }}>
      <header className="ph"><b>{me.name}</b><span>{fmt(me.score)}</span></header>
      <section className="act">
        {ph === "lobby" && <><h1>Вы на сцене!</h1><p>Ждём остальных: сейчас {v.players.length} {plural(v.players.length, "игрок", "игрока", "игроков")}. Начнёт ведущий.</p></>}
        {ph === "board" && <><h1>{v.chooser === me.id ? (v.turns ? "Ваша очередь!" : "Выбирайте ячейку!") : v.turns ? `Ходит ${who(v.chooser)}` : `Выбирает ${who(v.chooser)}`}</h1><p>{v.chooser === me.id ? (v.turns ? "Скажите ведущему категорию и стоимость. Отвечать будете вы." : "Скажите ведущему категорию и стоимость.") : v.after === me.id ? "Следующий ход ваш, готовьтесь." : "Смотрите на телевизор."}</p></>}
        {ph === "cell" && <><p>{v.cats[Math.floor(v.cell! / 5)]}</p><h1>{val} баллов</h1><p>Ведущий выбирает, кто отвечает.</p></>}
        {ph === "ready" && (main ? <><h1>Отвечаете вы!</h1><p>Приготовьтесь слушать. {v.cats[Math.floor(v.cell! / 5)]}, {val}.</p></> : <><h1>Отвечает {who(v.main)}</h1><p>Слушайте внимательно: может быть перехват.</p></>)}
        {ph === "play" && (main ? <div className="three"><button className="big green" disabled={busy} onClick={() => send("know")}>Знаю ответ</button><button className="big" disabled={busy} onClick={() => send("dunno")}>Не знаю<small>сразу откроется перехват</small></button><button className="big line" disabled={busy} onClick={() => send("pass")}>Пропустить<small>дальше решит ведущий</small></button><p className="dim">Ошибка стоит {val / 2}</p></div> : <><h1>Слушает {who(v.main)}</h1><p>Узнали песню? Держите палец наготове.</p></>)}
        {ph === "answer" && (main ? <><h1>Говорите вслух!</h1><p>Название и исполнитель. Ведущий засчитает ответ.</p><strong className="sec">{left}</strong></> : <><h1>Отвечает {who(v.main)}</h1><p>Не подсказывайте!</p></>)}
        {ph === "decide" && <><h1>{v.last && !v.last.ok ? `${who(v.last.id)}: ${fmt(v.last.delta)}` : "Ответа нет"}</h1><p>{v.stealUsed ? "Сейчас узнаем, что это было." : main ? "Решает ведущий." : "Будет перехват? Приготовьтесь!"}</p></>}
        {ph === "steal" && (main ? <><h1>Перехват</h1><p>Сейчас отвечают остальные.</p></> : <button className="steal" disabled={v.pressed} onPointerDown={() => send("press")}>Перехватить<small>+{val / 2} или −{val / 2}</small></button>)}
        {ph === "stealAnswer" && (v.stealer === me.id ? <><h1>Вы первый!</h1><p>Говорите ответ вслух.</p><strong className="sec">{left}</strong></> : <><h1>Отвечает {who(v.stealer)}</h1><p>{v.pressed ? "Вы нажали чуть позже." : "Ждём ответ."}</p></>)}
        {ph === "reveal" && v.song && <>{v.song.cover && <img className="art" src={v.song.cover} alt="" />}<h1>{v.song.title}</h1><p>{v.song.artist}</p>{v.last?.id === me.id && <strong className={v.last.ok ? "plus up" : "plus down"}>{v.last.delta > 0 ? "+" : ""}{fmt(v.last.delta)}</strong>}{v.song.link && <a className="link" href={v.song.link} target="_blank" rel="noreferrer">Послушать целиком в Deezer</a>}</>}
        {ph === "final" && <><p>Ваше место</p><strong className="sec">{place}</strong><h1>{place === 1 ? "Победа!" : "Спасибо за игру!"}</h1></>}
      </section>
      {err && <p className="err" role="alert">{err}</p>}{!live && <p className="err">Связь пропала, подключаюсь…</p>}
      <footer className="pf"><span>Место {place} из {v.players.length}</span><span className="ok">✓ {me.right}</span><span className="no">✕ {me.wrong}</span></footer>
    </main>);
}
