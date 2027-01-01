"use client";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useState } from "react";
import { mem, post, useLeft, useRoom, useVoice, useWakeLock } from "@/lib/client";
import { unlockSound } from "@/lib/sound";
import type { Phase } from "@/lib/types";
import { Face } from "./bits";
import Play from "./Play";

const NEXT: Record<Phase, string> = {
  lobby: "Начать игру", intro: "К первому вопросу", reading: "Включить таймер сейчас", question: "Закончить приём ответов", drum: "Показать ответ",
  reveal: "Дальше", leaderboard: "Начать следующий раунд", suspense: "Объявить победителя", final: "Игра окончена",
  rules: "К первой истории", fact: "Начать отсчёт сейчас", write: "Закончить приём вранья", hunt: "Закончить выбор", unmask: "Дальше", truth: "Дальше",
  spyrules: "Раздать карточки", deal: "Начать круг слов", word: "Показать слова", words: "Дальше, к фразам", phrase: "Показать фразы", talk: "Перейти к голосованию", accuse: "Закончить голосование", verdict: "Дальше", guess: "Не ждать шпиона", place: "Дальше",
  "t-roles": "Начать первую сделку", "t-deal": "К тайному заданию", "t-task": "К чёрному конверту", "t-env": "К большому голосованию", "t-talk": "Открыть голосование", "t-vote": "Подсчитать голоса", "t-mark": "К последнему ходу", "t-last": "Снять маски", "t-show": "Дальше",
};
const WHERE: Record<Phase, string> = {
  lobby: "Собираем гостей", intro: "Представление раунда", reading: "Ведущий читает вопрос", question: "Идёт приём ответов", drum: "Барабанная дробь",
  reveal: "Показываем ответ", leaderboard: "Таблица лидеров", suspense: "Интрига перед финалом", final: "Победитель объявлен",
  rules: "Ведущий объясняет правила", fact: "Ведущий читает историю", write: "Все придумывают враньё", hunt: "Все ищут правду", unmask: "Разоблачаем враньё", truth: "Показываем правду",
  spyrules: "Ведущий объясняет правила", deal: "Все смотрят карточки", word: "Все пишут слово", words: "Слова на экране", phrase: "Все пишут фразу", talk: "Обсуждение", accuse: "Голосуем, кто шпион", verdict: "Проверяем подозреваемого", guess: "Шпион угадывает место", place: "Раскрываем место",
  "t-roles": "Этап 1. Тайные роли", "t-deal": "Этап 2. Первая сделка", "t-task": "Этап 3. Тайное задание", "t-env": "Этап 4. Чёрный конверт", "t-talk": "Этап 5. Обсуждение", "t-vote": "Этап 5. Тайное голосование", "t-mark": "Этап 5. Корона и метка", "t-last": "Этап 6. Последний ход", "t-show": "Этап 6. Снимаем маски",
};

export default function HostPanel({ code }: { code: string }) {
  const [token, setToken] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    const h = decodeURIComponent(location.hash.slice(1));
    if (h) { mem.set(`host:${code}`, h); mem.set("lastHost", code); history.replaceState(null, "", location.pathname); }
    setToken(h || mem.get(`host:${code}`));
  }, [code]);
  if (token === undefined) return <main className="page" />;
  return <Panel code={code} token={token} />;
}

function Panel({ code, token }: { code: string; token: string | null }) {
  const { view: v, missing, live, offset } = useRoom(code, token, true);
  const left = useLeft(v, offset);
  const [tab, setTab] = useState<"desk" | "play">("desk"), [err, setErr] = useState(""), [name, setName] = useState(""), [ips, setIps] = useState<string[]>([]), [sure, setSure] = useState("");
  const [qr, setQr] = useState(false);
  useWakeLock();
  const cmd = async (type: string, extra: object = {}) => {
    setErr("");
    try { await post(`/api/rooms/${code}/host`, token, { type, ...extra }); return true; } catch (e) { setErr((e as Error).message); return false; }
  };
  const speakHere = !!v?.isHost && v.settings.voice && v.settings.from === "host";
  const { noVoice } = useVoice(v, speakHere, (id) => cmd("voiceDone", { id }));
  useEffect(() => { if (/^(localhost|127)/.test(location.hostname)) fetch("/api/info").then((r) => r.json()).then((d) => setIps(d.ips)).catch(() => {}); }, []);

  useEffect(() => { addEventListener("pointerdown", unlockSound); return () => removeEventListener("pointerdown", unlockSound); }, []);

  if (missing) return <main className="page"><div className="center"><h2>Комната {code} не найдена</h2><p>Сервер мог перезапуститься. Создайте новую комнату.</p><Link className="btn gold" href="/">На главную</Link></div></main>;
  if (!v) return <main className="page"><div className="center"><p>Подключаемся…</p></div></main>;
  if (!v.isHost) return <main className="page"><div className="center"><h2>Это пульт хозяина</h2><p>Откройте его на том телефоне, где создавали комнату.</p><Link className="btn gold" href={`/play/${code}`}>Войти как игрок</Link></div></main>;

  const b = v.bluff, sp = v.spy, tb = v.table, table = v.game === "table", spy = v.game === "spy", bluff = v.game === "bluff", timed = ["question", "write", "hunt", "word", "phrase", "talk", "accuse", "guess"].includes(v.phase) || (v.phase.startsWith("t-") && v.phase !== "t-show"), idle = v.phase === "lobby" || v.phase === "final";
  const s = v.settings, mid = (spy ? ["deal", "word", "words", "phrase", "talk", "accuse"] : bluff ? ["fact", "write", "hunt"] : ["reading", "question", "drum"]).includes(v.phase), join = `${s.base}/play/${code}`;
  const twice = (k: string, fn: () => void) => { if (sure === k) { setSure(""); fn(); } else { setSure(k); setTimeout(() => setSure((x) => (x === k ? "" : x)), 3500); } };
  const site = s.base.replace(/^https?:\/\//, "");

  return (
    <main className="page host">
      <nav className="tabs" aria-label="Раздел">
        <button aria-pressed={tab === "desk"} onClick={() => setTab("desk")}>Пульт</button>
        <button aria-pressed={tab === "play"} onClick={() => setTab("play")}>Играю сам</button>
      </nav>
      {tab === "play" ? <><Play code={code} embedded />{v.phase !== "final" && (v.phase === "leaderboard" || v.phase === "lobby" || !s.auto) && <button className="btn red" onClick={() => cmd("next")}>{v.phase === "leaderboard" ? "Продолжить игру" : NEXT[v.phase]}</button>}</> : (
        <>
          {idle && <section className="card"><h2>Во что играем</h2><div className="seg">
            <button aria-pressed={v.game === "quiz"} onClick={() => v.game !== "quiz" && cmd("game", { value: "quiz" })}>Викторина</button>
            <button aria-pressed={bluff} onClick={() => !bluff && cmd("game", { value: "bluff" })}>Блеф</button>
            <button aria-pressed={spy} onClick={() => !spy && cmd("game", { value: "spy" })}>Шпион</button>
          </div><div className="seg"><button aria-pressed={table} onClick={() => !table && cmd("game", { value: "table" })}>Последний за столом</button>
          </div><p className="hint">{table ? "Ровно шесть игроков, 35 минут. Тайные роли, сделки, предательства и голосование." : spy ? "Все знают место, кроме шпиона. Каждый пишет слово и фразу, потом спорите и голосуете. Нужно от трёх игроков с телефонами." : bluff ? "Пишете враньё, которому поверят, и ищете правду. Лучше от трёх игроков." : "Восемь раундов вопросов с вариантами ответов."}</p></section>}
          <section className="card now">
            <p>{tb ? `Этап ${tb.stage} из 6` : sp ? `Задание ${sp.n} из ${sp.total}` : b ? `История ${b.n} из ${b.total}` : v.round ? `Раунд ${v.round.n} из ${v.round.total}: ${v.round.title}` : `Комната ${code}`}{v.q ? ` · вопрос ${v.q.n} из ${v.q.total}` : ""}</p>
            <h2>{v.pausedAt ? "Пауза" : WHERE[v.phase]}{timed && !v.pausedAt ? ` · ${Math.ceil(left / 1000)} с` : ""}</h2>
            {sp && v.phase === "talk" && <p>Хотят голосовать: {sp.ready.length} из {sp.crew.length}</p>}{sp && ["word", "phrase", "accuse"].includes(v.phase) && <p>Готово: {sp.done.length} из {sp.crew.length}</p>}
            {tb && (v.phase === "t-vote" || v.phase === "t-roles") && <p>Готово: {tb.progress.length} из 6</p>}
            {timed && !spy && !table && <p>Готово: {b ? b.done.length : v.answered.length} из {v.players.filter((p) => p.claimed).length}</p>}
            {!live && <p className="note">Связь пропала, восстанавливаем…</p>}
            {v.pausedAt ? <button className="btn gold" onClick={() => cmd("resume")}>Продолжить</button>
              : v.phase !== "final" && <button className="btn red" disabled={v.phase === "lobby" && !v.players.length} onClick={() => cmd("next")}>{v.phase === "lobby" ? (table ? "Начать игру" : spy ? "Начать «Шпиона»" : bluff ? "Начать «Блеф»" : "Начать викторину") : v.phase === "leaderboard" && spy ? "Следующее задание" : v.phase === "leaderboard" && bluff ? "Следующая история" : NEXT[v.phase]}</button>}
            {v.phase === "t-env" && !v.pausedAt && <button className="btn ghost" onClick={() => cmd("event")}>Вскрыть ещё один конверт</button>}
            <div className="two">
              {!v.pausedAt && v.phase !== "lobby" && v.phase !== "final" && <button className="btn ghost" onClick={() => cmd("pause")}>Пауза</button>}
              {mid && !v.pausedAt && <button className="btn ghost" onClick={() => cmd("skip")}>{spy ? "Пропустить задание" : bluff ? "Пропустить историю" : "Пропустить вопрос"}</button>}
              {timed && !v.pausedAt && <button className="btn ghost" onClick={() => cmd("extend")}>{v.phase === "talk" || table ? "+30 секунд" : "+10 секунд"}</button>}
              <button className="btn ghost" onClick={() => cmd("repeat")}>Повторить реплику</button>
            </div>
            {err && <p className="err" role="alert">{err}</p>}
          </section>

          <section className="card">
            <h2>Телевизор и гости</h2>
            <p>На телевизоре откройте <b>{site}</b>, введите код <b className="code">{code}</b> и нажмите «Это телевизор».</p>
            <div className="two">
              <a className="btn ghost" href={`/tv/${code}`} target="_blank" rel="noreferrer">Открыть экран здесь</a>
              <button className="btn ghost" onClick={async () => {
                if (navigator.share) navigator.share({ title: "Новогодний угар", text: `Заходи в игру, код ${code}`, url: join }).catch(() => {});
                else { try { await navigator.clipboard.writeText(join); setErr("Ссылка скопирована"); } catch { setErr(join); } }
              }}>Отправить ссылку гостям</button>
              <button className="btn ghost" onClick={() => setQr(!qr)}>{qr ? "Скрыть QR-код" : "Показать QR-код"}</button>
            </div>
            {qr && <div className="qr"><QRCodeSVG value={join} size={220} marginSize={2} /></div>}
            {ips.length > 0 && <label>Адрес для гостей в домашней сети<select value={s.base} onChange={(e) => cmd("base", { value: e.target.value })}>{[...new Set([s.base, ...ips.map((ip) => `http://${ip}:${location.port}`)])].map((b) => <option key={b}>{b}</option>)}</select></label>}
          </section>

          <section className="card">
            <h2>{v.phase === "lobby" ? "Участники" : "Результаты"}</h2>
            {!v.players.length && <p>Пока никого. Добавьте имена заранее или дождитесь гостей.</p>}
            <ul className="plist">{v.players.map((p) => (
              <li key={p.id}>
                <Face name={p.name} hue={p.hue} />
                <span>{p.name}<small>{p.bot ? "бот" : !p.claimed ? "без телефона" : p.online ? "на связи" : "нет связи"}</small></span>
                <b>{p.score}</b>
                {p.claimed && !p.bot && <button className="tiny" onClick={() => twice("r" + p.id, () => cmd("release", { id: p.id }))}>{sure === "r" + p.id ? "Точно?" : "Другой телефон"}</button>}
                <button className="tiny" onClick={() => twice("k" + p.id, () => cmd("kick", { id: p.id }))}>{sure === "k" + p.id ? "Точно?" : "Удалить"}</button>
              </li>))}
            </ul>
            <form className="row" onSubmit={async (e) => { e.preventDefault(); if (await cmd("add", { name })) setName(""); }}>
              <input value={name} onChange={(e) => setName(e.target.value)} maxLength={16} placeholder="Имя участника" aria-label="Имя участника" autoComplete="off" />
              <button className="btn">Добавить</button>
            </form>
            {v.phase === "lobby" && !v.players.some((p) => p.bot) && <button className="btn ghost" onClick={() => cmd("bots")}>{table ? "Посадить ботов на свободные места" : "Добавить трёх ботов для проверки"}</button>}
          </section>

          <section className="card">
            <h2>Ведущий и темп</h2>
            <label className="sw"><input type="checkbox" checked={s.voice} onChange={(e) => cmd("voice", { value: e.target.checked })} />Голос ведущего</label>
            <fieldset><legend>Откуда звучит голос</legend><div className="seg">
              <button type="button" aria-pressed={s.from === "tv"} onClick={() => cmd("from", { value: "tv" })}>Телевизор</button>
              <button type="button" aria-pressed={s.from === "host"} onClick={() => cmd("from", { value: "host" })}>Этот телефон</button>
            </div></fieldset>
            {speakHere && noVoice && <p className="note">На этом устройстве не нашёлся русский голос. Установите его в настройках синтеза речи.</p>}
            <label>Громкость<input type="range" min={0} max={1} step={0.05} defaultValue={s.volume} onChange={(e) => cmd("volume", { value: e.target.value })} /></label>
            {bluff && idle && <fieldset><legend>Сколько историй</legend><div className="seg">{[[5, "5, быстро"], [8, "8"], [12, "12, долго"]].map(([n, t]) => <button type="button" key={n} aria-pressed={s.facts === n} onClick={() => cmd("facts", { value: n })}>{t}</button>)}</div></fieldset>}
            {bluff && <fieldset><legend>Время на враньё</legend><div className="seg">{[45, 60, 90].map((t) => <button type="button" key={t} aria-pressed={s.writeSec === t} onClick={() => cmd("write", { value: t })}>{t} с</button>)}</div></fieldset>}
            {table && idle && <label className="sw"><input type="checkbox" checked={s.fast} onChange={(e) => cmd("fast", { value: e.target.checked })} />Демо: вчетверо быстрее, около 9 минут</label>}
            {table && <label className="sw"><input type="checkbox" checked={s.music} onChange={(e) => cmd("music", { value: e.target.checked })} />Музыка</label>}
            {spy && idle && <fieldset><legend>Сколько заданий</legend><div className="seg">{[[3, "3, быстро"], [5, "5"], [7, "7, долго"]].map(([n, t]) => <button type="button" key={n} aria-pressed={s.spyRounds === n} onClick={() => cmd("spies", { value: n })}>{t}</button>)}</div></fieldset>}
            {spy && <fieldset><legend>Время на споры</legend><div className="seg">{[1, 2, 3].map((t) => <button type="button" key={t} aria-pressed={s.talkMin === t} onClick={() => cmd("talk", { value: t })}>{t} мин</button>)}</div></fieldset>}
            {v.game === "quiz" && idle && <fieldset><legend>Вопросов в раунде</legend><div className="seg">{[[3, "3, быстро"], [5, "5"], [7, "7, долго"]].map(([n, t]) => <button type="button" key={n} aria-pressed={s.perRound === n} onClick={() => cmd("size", { value: n })}>{t}</button>)}</div></fieldset>}
            {v.game === "quiz" && <fieldset><legend>Время на ответ</legend><div className="seg">{[15, 20, 25, 30].map((t) => <button type="button" key={t} aria-pressed={s.answerSec === t} onClick={() => cmd("time", { value: t })}>{t} с</button>)}</div></fieldset>}
            {!table && <label className="sw"><input type="checkbox" checked={s.auto} onChange={(e) => cmd("auto", { value: e.target.checked })} />Вопросы идут сами</label>}
            <p className="hint">{table ? "Этапы идут сами по таймеру. Можно поставить паузу или перейти дальше раньше." : <>{bluff || spy ? "На таблице лидеров" : "Между раундами"} игра всё равно ждёт вашей команды: можно успеть сказать тост.</>}</p>
          </section>

          <button className="btn ghost" onClick={() => twice("restart", () => cmd("restart"))}>{sure === "restart" ? "Точно? Баллы обнулятся" : "Перезапустить игру"}</button>
        </>
      )}
    </main>
  );
}
