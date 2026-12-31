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
};
const WHERE: Record<Phase, string> = {
  lobby: "Собираем гостей", intro: "Представление раунда", reading: "Ведущий читает вопрос", question: "Идёт приём ответов", drum: "Барабанная дробь",
  reveal: "Показываем ответ", leaderboard: "Таблица лидеров", suspense: "Интрига перед финалом", final: "Победитель объявлен",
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

  const s = v.settings, mid = ["reading", "question", "drum"].includes(v.phase), join = `${s.base}/play/${code}`;
  const twice = (k: string, fn: () => void) => { if (sure === k) { setSure(""); fn(); } else { setSure(k); setTimeout(() => setSure((x) => (x === k ? "" : x)), 3500); } };
  const site = s.base.replace(/^https?:\/\//, "");

  return (
    <main className="page host">
      <nav className="tabs" aria-label="Раздел">
        <button aria-pressed={tab === "desk"} onClick={() => setTab("desk")}>Пульт</button>
        <button aria-pressed={tab === "play"} onClick={() => setTab("play")}>Играю сам</button>
      </nav>
      {tab === "play" ? <><Play code={code} embedded />{v.phase !== "final" && (v.phase === "leaderboard" || v.phase === "lobby" || !s.auto) && <button className="btn red" onClick={() => cmd("next")}>{NEXT[v.phase]}</button>}</> : (
        <>
          <section className="card now">
            <p>{v.round ? `Раунд ${v.round.n} из ${v.round.total}: ${v.round.title}` : `Комната ${code}`}{v.q ? ` · вопрос ${v.q.n} из ${v.q.total}` : ""}</p>
            <h2>{v.pausedAt ? "Пауза" : WHERE[v.phase]}{v.phase === "question" && !v.pausedAt ? ` · ${Math.ceil(left / 1000)} с` : ""}</h2>
            {v.phase === "question" && <p>Ответили: {v.answered.length} из {v.players.filter((p) => p.claimed).length}</p>}
            {!live && <p className="note">Связь пропала, восстанавливаем…</p>}
            {v.pausedAt ? <button className="btn gold" onClick={() => cmd("resume")}>Продолжить</button>
              : v.phase !== "final" && <button className="btn red" disabled={v.phase === "lobby" && !v.players.length} onClick={() => cmd("next")}>{NEXT[v.phase]}</button>}
            <div className="two">
              {!v.pausedAt && v.phase !== "lobby" && v.phase !== "final" && <button className="btn ghost" onClick={() => cmd("pause")}>Пауза</button>}
              {mid && !v.pausedAt && <button className="btn ghost" onClick={() => cmd("skip")}>Пропустить вопрос</button>}
              {v.phase === "question" && !v.pausedAt && <button className="btn ghost" onClick={() => cmd("extend")}>+10 секунд</button>}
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
            {v.phase === "lobby" && !v.players.some((p) => p.bot) && <button className="btn ghost" onClick={() => cmd("bots")}>Добавить трёх ботов для проверки</button>}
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
            {(v.phase === "lobby" || v.phase === "final") && <fieldset><legend>Вопросов в раунде</legend><div className="seg">{[[3, "3, быстро"], [5, "5"], [7, "7, долго"]].map(([n, t]) => <button type="button" key={n} aria-pressed={s.perRound === n} onClick={() => cmd("size", { value: n })}>{t}</button>)}</div></fieldset>}
            <fieldset><legend>Время на ответ</legend><div className="seg">{[15, 20, 25, 30].map((t) => <button type="button" key={t} aria-pressed={s.answerSec === t} onClick={() => cmd("time", { value: t })}>{t} с</button>)}</div></fieldset>
            <label className="sw"><input type="checkbox" checked={s.auto} onChange={(e) => cmd("auto", { value: e.target.checked })} />Вопросы идут сами</label>
            <p className="hint">Между раундами игра всё равно ждёт вашей команды: можно успеть сказать тост.</p>
          </section>

          <button className="btn ghost" onClick={() => twice("restart", () => cmd("restart"))}>{sure === "restart" ? "Точно? Баллы обнулятся" : "Перезапустить игру"}</button>
        </>
      )}
    </main>
  );
}
