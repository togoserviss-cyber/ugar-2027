"use client";
import { useEffect, useRef } from "react";
import { music, sfx } from "@/lib/sound";
import type { View } from "@/lib/types";
import { Face } from "./bits";

export const TABLE = ["t-roles", "t-deal", "t-task", "t-env", "t-talk", "t-vote", "t-mark", "t-last", "t-show"];
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
const HINT: Record<string, string> = { "t-roles": "Прочитайте роль и миссию на телефоне", "t-deal": "Предлагайте деньги, союзы и общие дела", "t-task": "У каждого своё поручение и словесная ловушка", "t-env": "Конверт может вскрыться в любую минуту", "t-talk": "Договоритесь, кому корона, а кому метка", "t-vote": "Голосуйте на телефонах", "t-last": "Последние сделки и один тайный ход" };

/** Музыка и звуки событий, только на телевизоре. */
export function TableSound({ v, on, speaking }: { v: View; on: boolean; speaking: boolean }) {
  const t = v.table, was = useRef(""), fed = useRef(0);
  const mood = !on || !v.settings.music || v.pausedAt || v.game !== "table" ? null : v.phase === "t-vote" || v.phase === "suspense" ? "vote" : v.phase === "t-env" || v.phase === "t-talk" || v.phase === "t-last" ? "tense" : v.phase === "t-show" || v.phase === "final" ? "end" : "calm";
  useEffect(() => { music(mood, v.settings.volume, speaking); }, [mood, v.settings.volume, speaking]);
  useEffect(() => () => music(null, 0, false), []);
  const ev = t?.event ? `${t.event.n}${t.event.result ? "r" : ""}` : "", top = t?.feed[0]?.id ?? 0;
  useEffect(() => { if (on && ev && ev !== was.current && !ev.endsWith("r")) sfx.knock(); was.current = ev; }, [ev, on]);
  useEffect(() => { if (on && fed.current && top > fed.current) sfx.coin(); fed.current = top; }, [top, on]);
  return null;
}

export default function TableScene({ v, sec }: { v: View; sec: number }) {
  const t = v.table;
  if (!t) return null;
  const who = (id: string) => v.players.find((p) => p.id === id), P = v.phase, hot = sec <= 30 && P !== "t-roles";
  if (t.unmask) {
    const u = t.unmask, p = who(u.id);
    return (
      <div className="tb-mask" key={u.id}>
        <p className="t-sub">Маска {u.n} из 6</p>
        <div className="tb-id">{p && <Face name={p.name} hue={p.hue} />}<h2>{p?.name}</h2></div>
        <div className="tb-card"><i>{u.role.emoji}</i><div><small>Тайная роль</small><h3>{u.role.name}</h3><p>{u.mission}</p></div><strong className={`stamp ${u.done ? "ok" : ""}`}>{u.done ? "Выполнено" : "Провал"}</strong></div>
      </div>
    );
  }
  if (P === "t-mark" && t.result) {
    const c = who(t.result.crown), m = who(t.result.mark);
    return (
      <div className="tb-votes">
        <div className="crown"><i>👑</i><small>Корона</small>{c && <Face name={c.name} hue={c.hue} />}<h2>{c?.name}</h2><p>Голосов: {t.result.crowns}. +400</p></div>
        <div className="mark"><i>⚫</i><small>Чёрная метка</small>{m && <Face name={m.name} hue={m.hue} />}<h2>{m?.name}</h2><p>{t.result.shielded ? `Голосов: ${t.result.marks}. Метка сгорела!` : `Голосов: ${t.result.marks}. −300`}</p></div>
      </div>
    );
  }
  return (
    <div className="tb-room">
      <div className="tb-top"><ol>{[1, 2, 3, 4, 5, 6].map((n) => <li key={n} className={n < t.stage ? "past" : n === t.stage ? "now" : ""}>{n}</li>)}</ol><h2>{t.title}</h2><span>Союзов за столом: <b>{t.unions}</b></span></div>
      <div className="tb-stage">
        <div className="tb-table" />
        {t.seats.map((s, i) => {
          const p = who(s.id);
          return p && <div key={s.id} className={`tb-seat s${i} ${s.lead ? "lead" : ""} ${t.event && !t.event.result && t.event.who.includes(s.id) ? "aim" : ""} ${t.progress.includes(s.id) ? "ok" : ""}`}><Face name={p.name} hue={p.hue} /><div><span>{p.name}</span><b>{s.money}</b></div>{t.progress.includes(s.id) && <em>✓</em>}</div>;
        })}
        <div className={`tb-mid ${t.event && P === "t-env" ? "ev" : ""}`}>
          {t.event ? <div className="tb-env" key={t.event.n + (t.event.result ? "r" : "")}><small>Чёрный конверт {t.event.n}</small><h3>{t.event.title}</h3><p>{t.event.result ?? t.event.text}</p></div>
            : <><div className={`tb-clock ${hot ? "hot" : ""}`}>{clock(sec)}</div><p>{HINT[P]}</p></>}
        </div>
      </div>
      <div className="tb-foot"><ul>{t.feed.slice(0, 3).map((f) => <li key={f.id}>{f.text}</li>)}</ul>{t.event ? <b className={hot ? "hot" : ""}>{clock(sec)}</b> : <span>Капитал на начало этапа</span>}</div>
    </div>
  );
}

export function TableFinal({ v }: { v: View }) {
  const f = v.table?.final;
  if (!f) return null;
  return (
    <div className="tb-final"><p className="t-sub">Последний за столом</p><h2 className="t-round">{f[0].name}</h2>
      <table><thead><tr><th /><th>Игрок</th><th>Роль</th><th>Капитал</th><th>Миссия</th><th>Союзы</th><th>Итого</th></tr></thead>
        <tbody>{f.map((p, i) => <tr key={p.id} className={i ? "" : "top"} style={{ animationDelay: `${1.2 + (f.length - i) * 0.35}s` }}><td>{i + 1}</td><td><Face name={p.name} hue={p.hue} />{p.name}</td><td>{p.role.emoji} {p.role.name}</td><td>{p.money}</td><td>{p.mission ? "+600" : "0"}</td><td>{p.unions ? `+${p.unions * 200}` : "0"}</td><td>{p.total}</td></tr>)}</tbody></table>
    </div>
  );
}
