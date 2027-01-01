"use client";
import { useEffect, useRef, useState } from "react";
import { post } from "@/lib/client";
import type { PublicPlayer, View } from "@/lib/types";
import { Face } from "./bits";

type Kind = "money" | "venture" | "union";
const NOTES = ["Голосуй за меня", "Не голосуй против меня", "Поделюсь секретом", "Потом верну больше"];
const EVENT: Record<string, { q: string; a: [string, string][] }> = {
  bank: { q: "Банк тайно предлагает вам 300. Но если возьмёте, все остальные потеряют по 60.", a: [["yes", "Взять 300"], ["no", "Отказаться"]] },
  revise: { q: "Отменить вашу последнюю денежную сделку?", a: [["yes", "Отменить сделку"], ["no", "Оставить как есть"]] },
  pot: { q: "Поделятся все: каждому 250. Один или два жадных: им по 400, остальным ничего. Трое и больше: все теряют по 100.", a: [["share", "Поделиться"], ["grab", "Забрать себе"]] },
};

/** Телефон игрока в «Последнем за столом». */
export default function TablePlay({ v, me, code, token, left }: { v: View; me: PublicPlayer; code: string; token: string | null; left: number }) {
  const t = v.table!, m = t.me;
  const [open, setOpen] = useState(false), [form, setForm] = useState(false), [kind, setKind] = useState<Kind>("money"), [to, setTo] = useState(""), [give, setGive] = useState(0), [want, setWant] = useState(0), [stake, setStake] = useState(100), [text, setText] = useState("");
  const [err, setErr] = useState(""), [busy, setBusy] = useState(false), [sure, setSure] = useState(""), [aim, setAim] = useState(""), [crown, setCrown] = useState(""), [mark, setMark] = useState("");
  const seen = useRef(0);
  useEffect(() => { setErr(""); setSure(""); setAim(""); setForm(false); }, [v.phase]);
  useEffect(() => { if (!open) return; const x = setTimeout(() => setOpen(false), 15000); return () => clearTimeout(x); }, [open]);
  const ping = (m?.inbox.length ?? 0) + (m?.ventures.filter((x) => !x.pick).length ?? 0) + (m?.asked ? 1 : 0) + (m?.decide && !m.decide.choice ? 1 : 0);
  useEffect(() => { if (ping > seen.current) navigator.vibrate?.([50, 40, 50]); seen.current = ping; }, [ping]);
  if (!m) return <div className="big"><h2>Игра идёт</h2><p>За столом уже шестеро. Смотрите на экран.</p></div>;

  const send = async (type: string, more: object = {}) => {
    setErr(""); setBusy(true); navigator.vibrate?.(25);
    try { await post(`/api/rooms/${code}/table`, token, { type, ...more }); return true; } catch (e) { setErr((e as Error).message); return false; } finally { setBusy(false); }
  };
  const twice = (k: string, fn: () => void) => { if (sure === k) { setSure(""); fn(); } else { setSure(k); setTimeout(() => setSure((x) => (x === k ? "" : x)), 4000); } };
  const others = v.players.filter((p) => t.seats.some((s) => s.id === p.id) && p.id !== me.id), name = (id: string) => v.players.find((p) => p.id === id)?.name ?? "";
  const sec = Math.ceil(left / 1000), can = !v.pausedAt && !busy, P = v.phase, trade = t.open && !m.frozen;
  const people = (value: string, set: (x: string) => void, skip = "") => <div className="tb-people">{others.map((p) => <button type="button" key={p.id} aria-pressed={value === p.id} disabled={p.id === skip} onClick={() => set(p.id)}><Face name={p.name} hue={p.hue} />{p.name}</button>)}</div>;
  const step = (label: string, n: number, set: (x: number) => void, max: number) => <div className="tb-step"><span>{label}</span><button type="button" aria-label={`${label}: меньше`} onClick={() => set(Math.max(0, n - 50))}>−</button><b>{n}</b><button type="button" aria-label={`${label}: больше`} onClick={() => set(Math.min(max, n + 50))}>+</button></div>;
  const terms = (o: { kind: string; give: number; want: number }, mine: boolean) => o.kind === "union" ? "Союз" : o.kind === "venture" ? `Общее дело, по ${o.give} с каждого` : [o.give ? `${mine ? "вы даёте" : "вам дают"} ${o.give}` : "", o.want ? `${mine ? "вы просите" : "у вас просят"} ${o.want}` : ""].filter(Boolean).join(", ");
  const oops = err && <p className="err" role="alert">{err}</p>;

  const card = (
    <button className={`sp-card tb-secret ${open ? "open" : ""}`} onClick={() => setOpen(!open)} aria-expanded={open}>
      {!open ? <><b>Тайная роль</b><small>Нажмите, чтобы посмотреть. Прикройте экран!</small></>
        : <><i>{m.role.emoji}</i><b>{m.role.name}</b><small>Миссия (+600): {m.role.mission}</small><small className="tb-prog">{m.goal.done ? "Сейчас выполнена" : m.goal.progress}</small><small>«{m.role.ability}»: {m.role.about}</small></>}
    </button>
  );
  const power = open && t.open && (
    <div className="card tb-power">
      {!m.used ? <><h2>{m.role.ability}</h2><p className="hint">Способность работает один раз за игру.</p>{m.role.target && people(aim, setAim)}<button className="btn gold" disabled={!can || (m.role.target && !aim)} onClick={() => send("ability", { to: aim }).then((ok) => ok && setAim(""))}>Применить</button></> : <p className="hint">Способность «{m.role.ability}» уже использована.</p>}
      {m.key === "detective" && !m.accused && <><h2>Обвинить</h2><p className="hint">Кто Карманник? Назвать можно только одного.</p>{people(aim, setAim)}<button className="btn red" disabled={!can || !aim} onClick={() => twice("acc", () => send("accuse", { to: aim }))}>{sure === "acc" ? `Точно? Это ${name(aim)}` : "Предъявить обвинение"}</button></>}
    </div>
  );
  const head = <p className="ph-meta"><span>Этап {t.stage}. {t.title}</span>{!v.pausedAt && P !== "suspense" && <b className={sec <= 30 ? "hot" : ""}>{Math.floor(sec / 60)}:{String(sec % 60).padStart(2, "0")}</b>}</p>;
  const log = m.log.length > 0 && <div className="tb-log"><h2>Ваши новости</h2><ul>{m.log.slice(0, 6).map((l) => <li key={l.n} className={l.tone}>{l.text}</li>)}</ul></div>;

  if (P === "t-show" || P === "suspense") return <div className="big">{t.unmask?.id === me.id ? <><h2>Ваша маска снята</h2><p>{t.unmask.done ? "Миссия выполнена: +600" : "Миссия провалена"}</p></> : <><h2>Смотрите на экран</h2><p>Маски снимают по одной.</p></>}{log}</div>;
  if (P === "t-mark" && t.result) return <><div className={`big ${t.result.crown === me.id ? "good" : ""}`}><h2>{t.result.crown === me.id ? "Корона ваша! +400" : t.result.mark === me.id ? (t.result.shielded ? "Метка сгорела!" : "Чёрная метка: −300") : "Голоса подсчитаны"}</h2><p>Корона: {name(t.result.crown)}. Метка: {name(t.result.mark)}.</p></div>{log}</>;
  if (P === "t-vote") return (
    <>{head}{m.ballot ? <div className="big"><h2>Голос принят</h2><p>Корона: {name(m.ballot.crown)}. Метка: {name(m.ballot.mark)}. Об этом знаете только вы.</p></div> : <>
      <div className="card"><h2>👑 Кому корону? Она даёт 400</h2>{people(crown, setCrown, mark)}</div>
      <div className="card"><h2>⚫ Кому чёрную метку? Она отнимает 300</h2>{people(mark, setMark, crown)}</div>
      <button className="btn red" disabled={!can || !crown || !mark} onClick={() => send("ballot", { crown, mark })}>Проголосовать тайно</button></>}{oops}</>
  );
  if (P === "t-roles") return <>{head}{card}<div className="card"><h2>Как победить</h2><p>В финале складываются: ваш капитал, 600 за миссию и по 200 за каждый союз, который дожил до конца.</p><p>Обещания никто не проверяет. Деньги проверяет банк.</p></div><button className={`btn ${m.ready ? "ghost" : "gold"}`} disabled={m.ready || !can} onClick={() => send("ready")}>{m.ready ? "Ждём остальных" : "Роль понятна"}</button>{oops}</>;

  const d = m.decide;
  return (
    <>
      {head}
      {m.frozen && <p className="note">Охота на лидера: ваши сделки заморожены до конца события.</p>}
      {m.asked && <div className="card tb-hot"><h2>Вы сказали слово «{m.asked}» на этом этапе?</h2><p className="hint">Это была ловушка соседа. Если да, он получит 150.</p><div className="two"><button className="btn gold" disabled={!can} onClick={() => send("trapAnswer", { value: true })}>Да, попался</button><button className="btn" disabled={!can} onClick={() => send("trapAnswer", { value: false })}>Нет, не было</button></div></div>}
      {d && <div className="card tb-hot"><h2>Чёрный конверт</h2>{d.choice ? <p>Решение принято. Делайте невозмутимое лицо.</p> : d.k === "swap" ? <><p>Вы беднее всех. С кем уравнять капитал? Заберёте до 400.</p>{people(aim, setAim)}<div className="two"><button className="btn gold" disabled={!can || !aim} onClick={() => send("choose", { value: aim })}>Уравнять</button><button className="btn" disabled={!can} onClick={() => send("choose", { value: "no" })}>Не трогать никого</button></div></>
        : <><p>{EVENT[d.k].q}</p>{d.deal && <p>Сделка: {name(d.deal.who)}, для вас {d.deal.net > 0 ? `+${d.deal.net}` : `−${-d.deal.net}`}.</p>}<div className="two">{EVENT[d.k].a.map(([k, x]) => <button key={k} className="btn gold" disabled={!can} onClick={() => send("choose", { value: k })}>{x}</button>)}</div></>}</div>}
      {m.ventures.map((x) => <div key={x.id} className="card tb-hot"><h2>Общее дело: {name(x.who)}, по {x.stake}</h2>{x.pick ? <p>Вы решили: {x.pick === "honest" ? "честно" : "предать"}. Ждём партнёра.</p> : <><p className="hint">Оба честны: по {x.stake * 1.5}. Предали вы одни: {x.stake * 2} вам, ему ничего. Предали оба: по {x.stake / 2}.</p><div className="two"><button className="btn gold" disabled={!can} onClick={() => send("venture", { id: x.id, value: "honest" })}>Честно</button><button className="btn red" disabled={!can} onClick={() => send("venture", { id: x.id, value: "betray" })}>Предать</button></div></>}</div>)}
      {m.inbox.map((o) => <div key={o.id} className="card tb-in"><small>{name(o.who)} предлагает</small><h2>{terms(o, false)}</h2>{o.note && <p>«{o.note}»</p>}<div className="two"><button className="btn gold" disabled={!can || !trade} onClick={() => send("accept", { id: o.id })}>Принять</button><button className="btn" disabled={!can} onClick={() => send("decline", { id: o.id })}>Отклонить</button></div></div>)}
      {P === "t-last" && <div className="card"><h2>Ваш тайный последний ход</h2>{m.move ? <p>{m.move.k === "safe" ? "Сейф: +100 в финале." : m.move.k === "risk" ? "Ва-банк: узнаете в финале." : `Удар: ${name(m.move.to!)}.`} Ход сделан.</p> : <><p className="hint">Сейф даёт 100 наверняка. Ва-банк: либо +400, либо −300. Удар отнимет у выбранного игрока 200.</p><div className="two"><button className="btn" disabled={!can} onClick={() => send("move", { value: "safe" })}>Сейф</button><button className="btn" disabled={!can} onClick={() => twice("risk", () => send("move", { value: "risk" }))}>{sure === "risk" ? "Точно?" : "Ва-банк"}</button></div>{people(aim, setAim)}<button className="btn red" disabled={!can || !aim} onClick={() => send("move", { value: "strike", to: aim })}>{aim ? `Удар: ${name(aim)}` : "Удар: выберите игрока"}</button></>}</div>}
      {m.task && <div className={`card ${m.task.done ? "tb-done" : ""}`}><small>Тайное задание, +300</small><h2>{m.task.done ? "Выполнено!" : m.task.text}</h2></div>}
      {m.trap && <div className={`card ${m.trap.state === "yes" ? "tb-done" : ""}`}><small>Словесная ловушка, +150</small><h2>{m.trap.state === "yes" ? "Попался!" : <>Пусть {name(m.trap.to)} скажет слово «{m.trap.word}»</>}</h2>{m.trap.state === "on" && <button className="btn ghost" disabled={!can} onClick={() => send("trap")}>Слово прозвучало!</button>}{m.trap.state === "asked" && <p className="hint">Ждём признания.</p>}</div>}

      {t.open && (form ? (
        <form className="card" onSubmit={async (e) => { e.preventDefault(); if (await send("offer", { kind, to, give: kind === "venture" ? stake : give, want, note: text })) { setForm(false); setGive(0); setWant(0); setText(""); } }}>
          <h2>Новое предложение</h2>
          <div className="seg">{([["money", "Деньги"], ["venture", "Общее дело"], ["union", "Союз"]] as [Kind, string][]).map(([k, x]) => <button type="button" key={k} aria-pressed={kind === k} onClick={() => setKind(k)}>{x}</button>)}</div>
          {people(to, setTo)}
          {kind === "money" && <>{step("Я даю", give, setGive, m.money)}{step("Я прошу", want, setWant, 1500)}</>}
          {kind === "venture" && <><div className="seg">{[100, 200, 300].map((n) => <button type="button" key={n} aria-pressed={stake === n} onClick={() => setStake(n)}>по {n}</button>)}</div><p className="hint">Вкладываете поровну, потом каждый тайно решает: честно или предать.</p></>}
          {kind === "union" && <p className="hint">Союз до финала принесёт по 200 каждому. Но любой может его предать и забрать у другого 250.</p>}
          <input value={text} onChange={(e) => setText(e.target.value)} maxLength={60} placeholder="Обещание или условие" aria-label="Обещание или условие" autoComplete="off" />
          <div className="tb-notes">{NOTES.map((n) => <button type="button" key={n} onClick={() => setText(n)}>{n}</button>)}</div>
          <button className="btn gold" disabled={!can || !to || (kind === "money" && !give && !want)}>{to ? `Отправить: ${name(to)}` : "Выберите игрока"}</button>
          <button type="button" className="btn ghost" onClick={() => setForm(false)}>Закрыть</button>
        </form>
      ) : <button className="btn red" disabled={!can || !trade || (m.marked && P === "t-last")} onClick={() => setForm(true)}>{m.marked && P === "t-last" ? "С чёрной меткой предлагать нельзя" : "Предложить сделку"}</button>)}
      {oops}
      {m.outbox.length > 0 && <ul className="tb-out">{m.outbox.map((o) => <li key={o.id}><span><b>{name(o.who)}</b>: {terms(o, true)}</span><button className="tiny" onClick={() => send("cancel", { id: o.id })}>Отозвать</button></li>)}</ul>}
      {m.allies.length > 0 && <ul className="tb-out">{m.allies.map((id) => <li key={id}><span>Союзник: <b>{name(id)}</b></span>{trade && <button className="tiny" onClick={() => twice("s" + id, () => send("stab", { to: id }))}>{sure === "s" + id ? "Точно предать?" : "Предать: забрать 250"}</button>}</li>)}</ul>}
      {card}{power}{log}
    </>
  );
}
