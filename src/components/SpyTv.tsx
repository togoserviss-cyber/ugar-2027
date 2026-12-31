"use client";
import type { View } from "@/lib/types";
import { Face } from "./bits";

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
const names = (v: View, ids: string[]) => v.players.filter((p) => ids.includes(p.id)).map((p) => p.name).join(", ");

/** Экран телевизора в «Шпионе». Секретов здесь нет: их знают только телефоны. */
export default function SpyScene({ v, sec }: { v: View; sec: number }) {
  const s = v.spy;
  if (!s) return null;
  const crew = v.players.filter((p) => s.crew.includes(p.id)), who = (id: string | null) => v.players.find((p) => p.id === id);
  const strip = (on: string[]) => <ul className="strip">{crew.map((p) => <li key={p.id} className={on.includes(p.id) ? "in" : ""}><Face name={p.name} hue={p.hue} /><span>{p.name}</span></li>)}</ul>;
  const places = (hit?: string) => <ul className="sp-places">{s.places.map((p) => <li key={p.id} className={hit ? (p.id === hit ? "hit" : "dim") : ""}><i>{p.emoji}</i><span>{p.text}</span></li>)}</ul>;

  if (v.phase === "spyrules") return (
    <div className="bl-rules"><h2>Среди вас чужой</h2>
      <ol><li><b>1</b><p>Все видят на телефоне одно место. Шпион видит только «Вы шпион»</p></li><li><b>2</b><p>Пишете про это место одно слово, потом фразу. Шпион пишет наугад</p></li><li><b>3</b><p>Голосуете, кто шпион. Он может спастись, если назовёт место</p></li></ol>
      <p className="bl-price"><span className="ok">Нашли шпиона +300</span><span className="no">Шпион ушёл +500</span><span>Шпион назвал место +500</span></p>
    </div>
  );
  if (v.phase === "deal") return (
    <div className="mid"><p className="t-num">Задание <b>{s.n}</b> из {s.total}</p>
      <div className="sp-file"><h2>Откройте секретную карточку</h2><p>Она у вас на телефоне. Никому не показывайте!</p><strong className="stamp">Секретно</strong></div>
    </div>
  );
  if (v.phase === "word" || v.phase === "phrase") return (
    <div className="sp-talk">
      <div className="sp-now"><div className="sp-ask"><div><small>Задание {s.n} из {s.total} · круг {v.phase === "word" ? 1 : 2}</small><h2>{v.phase === "word" ? "Одно слово про место" : "Короткая фраза про место"}</h2></div></div><div className={`sp-clock ${sec <= 10 ? "hot" : ""}`}>{sec}</div></div>
      {v.phase === "word" ? <><p className="t-sub">Одно из этих мест настоящее. Шпион не знает, какое.</p>{places()}</> : <Clues v={v} />}
      {strip(s.done)}
    </div>
  );
  if (v.phase === "words" || v.phase === "talk") return (
    <div className="sp-talk">
      <div className="sp-now"><div className="sp-ask"><div><small>{v.phase === "words" ? "Круг 1. Слова" : "Обсуждайте вслух"}</small><h2>{v.phase === "words" ? "Кто писал наугад?" : "Кто из вас шпион?"}</h2></div></div>{v.phase === "talk" && <div className={`sp-clock ${sec <= 20 ? "hot" : ""}`}>{clock(sec)}</div>}</div>
      <Clues v={v} />
      {v.phase === "talk" && <div className="sp-foot"><span>Хотят голосовать: {s.ready.length}</span>{strip(s.ready)}</div>}
    </div>
  );
  if (v.phase === "accuse" || v.phase === "drum") return (
    <div className="mid"><p className="t-sub">Голосуйте на телефонах</p><h2 className="t-round">Кто шпион?</h2>
      <div className={`sp-clock ${v.phase === "accuse" && sec <= 5 ? "hot" : ""}`}>{v.phase === "accuse" ? sec : "Стоп!"}</div>{strip(s.done)}
    </div>
  );
  if (v.phase === "verdict" && s.verdict) {
    const d = s.verdict, one = d.top.length === 1 ? who(d.top[0]) : null;
    return (
      <div className="bl-one lie">
        <p className="t-sub">{one ? "Больше всего голосов" : "Голоса разделились"}</p>
        <div className="sp-suspect"><h2>{one ? <><Face name={one.name} hue={one.hue} />{one.name}</> : d.top.length ? names(v, d.top) : "Никто не голосовал"}</h2>{one && <strong className={`stamp ${d.caught ? "" : "ok"}`}>{d.caught ? "Шпион" : "Не шпион"}</strong>}</div>
        {!d.caught && <p className="bl-who late-spy">Настоящий шпион: <b>{names(v, [d.spy])}</b></p>}
      </div>
    );
  }
  if (v.phase === "guess") return (
    <div className="sp-talk">
      <div className="sp-now"><div className="sp-ask">{who(s.verdict!.spy) && <Face name={who(s.verdict!.spy)!.name} hue={who(s.verdict!.spy)!.hue} />}<div><small>{s.verdict!.early ? "Шпион раскрыл себя" : "Последний шанс шпиона"}</small><h2>{names(v, [s.verdict!.spy])}, где вы все?</h2></div></div><div className={`sp-clock ${sec <= 8 ? "hot" : ""}`}>{sec}</div></div>
      {places()}
    </div>
  );
  if (v.phase === "place" && s.place) return (
    <div className="bl-one real">
      {s.guess ? <p className="t-sub">Шпион ответил: <b className={s.guess.right ? "sp-yes" : "sp-no"}>{s.guess.text}</b></p> : <p className="t-sub">Шпионом был игрок <b>{names(v, [s.verdict!.spy])}</b></p>}
      <div className="sp-found"><i>{s.place.emoji}</i><h2>{s.place.text}</h2></div>
      <ul className="strip">{v.players.filter((p) => s.awards[p.id]).sort((x, y) => s.awards[y.id] - s.awards[x.id]).map((p) => <li key={p.id} className="won"><Face name={p.name} hue={p.hue} /><span>{p.name}</span><b>+{s.awards[p.id]}</b></li>)}</ul>
    </div>
  );
  return null;
}

/** Улики: слово и фраза каждого игрока. */
function Clues({ v }: { v: View }) {
  const s = v.spy!, crew = v.players.filter((p) => s.crew.includes(p.id)).sort((a, b) => (a.id < b.id ? -1 : 1));
  return <ul className={`sp-clues ${crew.length > 9 ? "xl" : crew.length > 6 ? "lg" : ""}`}>{crew.map((p, i) => {
    const c = s.clues[p.id];
    return <li key={p.id} style={{ animationDelay: `${0.15 + i * 0.25}s` }}><small><Face name={p.name} hue={p.hue} />{p.name}</small><b>{c?.word || "промолчал"}</b>{c?.phrase !== null && <p>{c?.phrase || "без фразы"}</p>}</li>;
  })}</ul>;
}
