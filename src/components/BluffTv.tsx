"use client";
import type { View } from "@/lib/types";
import { Face } from "./bits";

const mult = (d: boolean) => (d ? "Баллы ×2" : "Правда 500 · обман 250");

/** Лента полиграфа внизу экрана: чем горячее момент, тем сильнее скачет. */
export function Polygraph({ v }: { v: View }) {
  const hot = v.phase === "unmask" ? "wild" : v.phase === "drum" || v.phase === "suspense" ? "hot" : v.phase === "truth" || v.phase === "final" ? "calm" : "";
  const one = Array.from({ length: 60 }, (_, i) => {
    const s = Math.sin(i * 12.9) * 43758.5, r = s - Math.floor(s);
    return `${i * 10},${(50 + (i % 5 === 0 ? (r - 0.5) * 92 : (r - 0.5) * 16)).toFixed(1)}`;
  });
  const pts = [...one, ...one.map((p) => { const [x, y] = p.split(","); return `${+x + 600},${y}`; }), `1200,${one[0].split(",")[1]}`].join(" ");
  return <div className={`poly ${hot}`} aria-hidden><svg viewBox="0 0 1200 100" preserveAspectRatio="none"><polyline points={pts} fill="none" vectorEffect="non-scaling-stroke" /></svg></div>;
}

const Row = ({ v, ids }: { v: View; ids: string[] }) => <span className="bl-faces">{v.players.filter((p) => ids.includes(p.id)).map((p, i) => <span key={p.id} style={{ animationDelay: `${0.5 + i * 0.18}s` }}><Face name={p.name} hue={p.hue} />{p.name}</span>)}</span>;
const nameOf = (v: View, ids: string[]) => v.players.filter((p) => ids.includes(p.id)).map((p) => p.name).join(" и ");

export default function BluffScene({ v, sec }: { v: View; sec: number }) {
  const b = v.bluff;
  if (!b) return null;
  const head = <header className="bl-head"><span>История {b.n} из {b.total}</span><b>{mult(b.double)}</b></header>;
  const strip = <ul className="strip">{v.players.filter((p) => p.claimed).map((p) => <li key={p.id} className={b.done.includes(p.id) ? "in" : ""}><Face name={p.name} hue={p.hue} /><span>{p.name}</span></li>)}</ul>;

  if (v.phase === "rules") return (
    <div className="bl-rules"><h2>Как врать правильно</h2>
      <ol><li><b>1</b><p>Ведущий рассказывает настоящую историю с пропуском</p></li><li><b>2</b><p>Вы на телефоне вписываете своё враньё</p></li><li><b>3</b><p>Все ищут правду среди вариантов</p></li></ol>
      <p className="bl-price"><span className="ok">Нашли правду +500</span><span className="no">Обманули соседа +250</span><span>Рассмешили +50</span></p>
    </div>
  );
  if (v.phase === "fact" || v.phase === "write") return (
    <div className="bl-fact">{head}
      <div className="bl-q"><h2 className={b.fact.length > 95 ? "long" : ""}>{b.fact} <i className="gap">{b.ask}</i></h2>{v.phase === "write" && <div className={`clock ${sec <= 10 ? "hot" : ""}`}>{sec}</div>}</div>
      <p className="t-sub">{v.phase === "write" ? "Впишите враньё на телефоне. Правдоподобное!" : "Слушайте и придумывайте…"}</p>
      {strip}
    </div>
  );
  if (v.phase === "hunt" || v.phase === "drum") return (
    <div className="bl-hunt">{head}
      <div className="bl-q small"><h2>{b.fact} <i className="gap">{b.ask}</i></h2><div className={`clock ${v.phase === "hunt" && sec <= 5 ? "hot" : ""}`}>{v.phase === "hunt" ? sec : "0"}</div></div>
      <ul className={`bl-cards ${b.options.length > 12 ? "xl" : b.options.length > 8 ? "lg" : b.options.length > 6 ? "md" : ""}`}>{b.options.map((o, i) => <li key={o.id} style={{ animationDelay: `${0.1 + i * 0.12}s` }}><span>{o.text}</span></li>)}</ul>
      {strip}
    </div>
  );
  if (v.phase === "unmask" && b.unmask) {
    const u = b.unmask;
    return (
      <div className="bl-one lie">
        <p className="t-sub">Поверили в это:</p><Row v={v} ids={u.by} />
        <div className="bl-card"><h2>{u.text}</h2><strong className="stamp">Враньё</strong></div>
        <p className="bl-who">{u.house ? "Придумал ведущий. Ему не стыдно" : <>Наврал: <b>{nameOf(v, u.authors)}</b><em>+{u.by.length * 250 * (b.double ? 2 : 1)}</em></>}</p>
      </div>
    );
  }
  if (v.phase === "truth" && b.truth) {
    const t = b.truth;
    return (
      <div className="bl-one real">
        <p className="bl-was">{b.fact}</p>
        <div className="bl-card"><h2>{t.text}</h2><strong className="stamp">Правда</strong></div>
        {t.by.length ? <Row v={v} ids={t.by} /> : <p className="t-sub">Правду не нашёл никто</p>}
        <ul className="strip">{v.players.filter((p) => b.awards[p.id]).sort((x, y) => b.awards[y.id] - b.awards[x.id]).map((p) => <li key={p.id} className="won"><Face name={p.name} hue={p.hue} /><span>{p.name}</span><b>+{b.awards[p.id]}</b></li>)}</ul>
      </div>
    );
  }
  return null;
}

export function Titles({ v }: { v: View }) {
  const t = v.bluff?.titles, a = v.spy?.titles;
  if (!t && !a) return null;
  const list = t ? ([["Главный врун", t.liar], ["Детектор лжи", t.sleuth], ["Самый смешной", t.funny]] as const) : ([["Лучший шпион", a!.spy], ["Лучший сыщик", a!.sleuth], ["Самый подозрительный", a!.blamed]] as const);
  return <ul className="bl-titles">{list.map(([k, x]) => x && <li key={k}><small>{k}</small><b>{x.names.slice(0, 3).join(", ")}</b></li>)}</ul>;
}
