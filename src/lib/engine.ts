import "server-only";
import { randomBytes, randomInt } from "node:crypto";
import { FLAT, ROUNDS } from "./questions";
import type { Phase, Settings, View } from "./types";

// ИГРОВОЙ ДВИЖОК. Все правила, время и баллы считаются только здесь, на сервере.

type Player = {
  id: string; token: string | null; name: string; hue: number; score: number;
  time: number; // суммарное время верных ответов — решает ничью
  seen: number; bot: boolean;
};
type Answer = { c: string; ms: number };

export type Room = {
  code: string; hostToken: string; created: number;
  phase: Phase; phaseId: number; started: number; deadline: number | null; duration: number; pausedAt: number | null;
  qi: number; players: Player[]; settings: Settings;
  answers: Record<string, Answer>; // ответы на текущий вопрос
  order: number[][];
  awards: Record<string, number>;
  ranksBefore: Record<string, number>;
  speech: { id: number; text: string };
};

export class GameError extends Error {}

const token = () => randomBytes(18).toString("base64url");
const pick = <T,>(a: T[]) => a[randomInt(a.length)];
const LETTERS = ["А", "Б", "В", "Г"];
const HUES = [0, 1, 2, 3, 4, 5, 6, 7];

const points = (n: number) => {
  const d = n % 100, u = n % 10;
  return `${n} ${d > 10 && d < 15 ? "баллов" : u === 1 ? "балл" : u > 1 && u < 5 ? "балла" : "баллов"}`;
};

const shuffled = () => {
  const a = [0, 1, 2, 3];
  for (let i = 3; i > 0; i--) { const j = randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};
const newOrder = () => FLAT.map(shuffled);

export function createRoom(code: string, base: string): Room {
  const room: Room = {
    code, hostToken: token(), created: Date.now(),
    phase: "lobby", phaseId: 1, started: Date.now(), deadline: null, duration: 0, pausedAt: null,
    qi: 0, players: [], answers: {}, order: newOrder(), awards: {}, ranksBefore: {},
    settings: { answerSec: 20, voice: true, volume: 0.9, from: "tv", auto: true, base },
    speech: { id: 1, text: "Добрый вечер! Я Гирляндий, ваш ведущий. В эфире «Новогодний угар», шоу две тысячи двадцать седьмого года! Наводите камеру телефона на код, вводите имя и занимайте места. Салат можно взять с собой." },
  };
  return room;
}

const say = (r: Room, text: string) => { r.speech = { id: r.speech.id + 1, text }; };

const ranked = (r: Room) => [...r.players].sort((a, b) => b.score - a.score || a.time - b.time);
const ranks = (r: Room) => Object.fromEntries(ranked(r).map((p, i) => [p.id, i + 1]));
const online = (p: Player, now: number) => p.bot || now - p.seen < 6000;

/** Время на реплику: с запасом. Когда экран договорил, он сообщает об этом и ждать не нужно. */
const talk = (r: Room, quiet: number) => (r.settings.voice ? 3000 + r.speech.text.length * 95 : quiet);

function enter(r: Room, phase: Phase, ms: number | null, now: number) {
  r.phase = phase; r.phaseId++; r.started = now;
  r.duration = ms ?? 0; r.deadline = ms === null ? null : now + ms;
}

function startIntro(r: Room, now: number) {
  r.ranksBefore = ranks(r);
  say(r, ROUNDS[FLAT[r.qi].ri].say);
  enter(r, "intro", talk(r, 5000), now);
}

function startReading(r: Room, now: number) {
  const { item, i } = FLAT[r.qi];
  r.answers = {}; r.awards = {};
  if ("vote" in item) say(r, `Голосование ${i + 1}. ${item.q} Имена уже на ваших телефонах.`);
  else {
    const opts = r.order[r.qi].map((o, k) => `${LETTERS[k]}: ${item.a[o]}.`).join(" ");
    say(r, `Вопрос ${i + 1}, на ${points(item.pts)}. ${item.q} ${opts}`);
  }
  enter(r, "reading", talk(r, 5000), now);
}

function score(r: Room) {
  const { item } = FLAT[r.qi];
  const live = Object.entries(r.answers).filter(([id]) => r.players.some((p) => p.id === id));
  const name = (id: string) => r.players.find((p) => p.id === id)!.name;
  r.awards = {};
  if ("vote" in item) {
    const c = voteCounts(r);
    const max = Math.max(0, ...Object.values(c));
    const top = max ? Object.keys(c).filter((id) => c[id] === max) : [];
    for (const id of top) r.awards[id] = item.pts;
    if (!top.length) say(r, "Никто не проголосовал. Какая дипломатия! Баллы остаются в студии.");
    else if (top.length === 1) say(r, `Народ решил: ${name(top[0])}! Плюс ${points(item.pts)}. ${item.joke}`);
    else say(r, `Ничья! ${top.map(name).join(", ")}. Каждому по ${points(item.pts)}. ${item.joke}`);
  } else {
    const ok = live.filter(([, a]) => a.c === "0");
    for (const [id] of ok) r.awards[id] = item.pts;
    let joke: string;
    if (!live.length) joke = "Ни одного ответа! Телефоны на месте? Игроки на месте?";
    else if (!ok.length) joke = pick([
      "Не угадал никто. Зато какое единство!",
      "Ноль верных ответов. Салат, это ты их отвлёк?",
      "Все мимо! Я бы дал утешительный приз, но съел его.",
      "Никто не попал. Давайте сделаем вид, что вопроса не было.",
    ]);
    else if (ok.length === live.length) joke = live.length === 1 ? "Стопроцентный результат!" : pick([
      "Верно ответили все! Подозрительно. Кто подсказывал?",
      "Все правы! Мне срочно нужны вопросы посложнее.",
      "Полный зал знатоков. Даже неловко шутить.",
    ]);
    else if (ok.length === 1) joke = pick([
      `Знает только ${name(ok[0][0])}! Остальные старались красиво.`,
      `${name(ok[0][0])} в гордом одиночестве забирает баллы.`,
    ]);
    else {
      const fast = ok.reduce((a, b) => (a[1].ms < b[1].ms ? a : b))[0];
      const bad = live.filter(([, a]) => a.c !== "0");
      const last = pick(bad)[0];
      joke = pick([
        `Быстрее всех ${name(fast)}. Палец явно тренированный.`,
        `${name(last)}, ответ смелый. Неверный, но смелый.`,
        `${name(last)}, интуиция сегодня взяла выходной. Бывает.`,
        `Кому-то баллы, кому-то опыт. ${name(last)}, опыт тоже ценится.`,
        `${name(fast)} отвечает молниеносно. Проверьте, нет ли там второго телефона.`,
      ]);
    }
    say(r, `Правильный ответ: ${item.a[0]}. ${item.why} ${joke}`);
  }
  for (const p of r.players) {
    const won = r.awards[p.id];
    if (won) { p.score += won; if (!("vote" in item)) p.time += r.answers[p.id].ms; }
  }
}

function voteCounts(r: Room) {
  const c: Record<string, number> = {};
  for (const [id, a] of Object.entries(r.answers))
    if (r.players.some((p) => p.id === id) && r.players.some((p) => p.id === a.c)) c[a.c] = (c[a.c] ?? 0) + 1;
  return c;
}

function boardSpeech(r: Room) {
  const t = ranked(r), ri = FLAT[r.qi].ri;
  if (!t.length) return "Таблица пуста. Где все?";
  const lead = t[0], gap = t[1] ? lead.score - t[1].score : 0, last = t[t.length - 1];
  let s = `Раунд ${ri + 1} окончен. Смотрим таблицу! `;
  if (!lead.score) return s + "Пока у всех по нулям. Зато честно.";
  s += `Впереди ${lead.name}, ${points(lead.score)}. `;
  if (t[1]) s += gap === 0 ? `Столько же у следующего: ${t[1].name}. Искрит! `
    : gap <= 300 ? `${t[1].name} дышит в затылок, отставание всего ${points(gap)}. ` : `Дальше ${t[1].name}, отставание ${points(gap)}. `;
  if (ri === ROUNDS.length - 2) return s + "А теперь держитесь крепче. Впереди суперфинал, и за него дают до 1900 баллов. Таблица может перевернуться целиком!";
  if (t.length > 2) s += pick([
    `${last.name}, замыкать таблицу тоже надо уметь. Ждём рывок!`,
    `${last.name}, все великие камбэки начинались именно оттуда.`,
    `${last.name}, это не последнее место, это место для разбега.`,
  ]);
  return s;
}

function advance(r: Room, now: number) {
  switch (r.phase) {
    case "lobby":
      if (!r.players.length) throw new GameError("Сначала подключите хотя бы одного игрока");
      r.qi = 0; return startIntro(r, now);
    case "intro": return startReading(r, now);
    case "reading": return enter(r, "question", r.settings.answerSec * 1000, now);
    case "question": say(r, pick(["Время вышло!", "Стоп! Руки от телефонов!", "Всё, ответы приняты!"])); return enter(r, "drum", 3400, now);
    case "drum": score(r); return enter(r, "reveal", r.settings.auto ? talk(r, 6000) + 4000 : null, now);
    case "reveal": return afterQuestion(r, now);
    case "leaderboard": r.qi++; return startIntro(r, now);
    case "suspense": {
      const [w, second] = ranked(r);
      const tie = second && second.score === w.score;
      say(r, `Победитель «Новогоднего угара» — ${w.name}! ${points(w.score)}! ${tie ? "Баллов поровну, но верные ответы были быстрее. " : ""}Аплодисменты, бенгальские огни и первый кусок торта! Всем остальным спасибо, вы были прекрасны, особенно когда ошибались. С Новым две тысячи двадцать седьмым годом!`);
      return enter(r, "final", null, now);
    }
    case "final": return;
  }
}

function afterQuestion(r: Room, now: number) {
  const f = FLAT[r.qi];
  if (r.qi === FLAT.length - 1) {
    say(r, "Суперфинал окончен. Баллы подсчитаны. Конверт у меня, то есть я и есть конверт. Кто-то сейчас станет легендой этой кухни. Барабаны! И победителем становится...");
    return enter(r, "suspense", talk(r, 6000), now);
  }
  if (f.i === f.n - 1) { say(r, boardSpeech(r)); return enter(r, "leaderboard", null, now); }
  r.qi++; startReading(r, now);
}

/** Двигает игру по времени. Вызывается сервером несколько раз в секунду. */
export function tick(r: Room, now = Date.now()) {
  if (r.pausedAt) return;
  if (r.phase === "question") {
    const vote = "vote" in FLAT[r.qi].item;
    for (const [k, p] of r.players.entries()) {
      if (!p.bot || r.answers[p.id]) continue;
      if (now - r.started > 1500 + ((k * 1733 + r.qi * 977) % 6000))
        r.answers[p.id] = { c: vote ? pick(r.players).id : Math.random() < 0.55 ? "0" : String(1 + randomInt(3)), ms: now - r.started };
    }
    const wait = r.players.filter((p) => p.token && online(p, now) || p.bot);
    if (wait.length && wait.every((p) => r.answers[p.id])) r.deadline = Math.min(r.deadline!, now + 900);
  }
  if (r.deadline && now >= r.deadline) advance(r, now);
}

// ───────── действия игроков ─────────

const cleanName = (v: unknown) => {
  const n = String(v ?? "").replace(/[\p{C}<>]/gu, "").replace(/\s+/g, " ").trim().slice(0, 16);
  if (!n) throw new GameError("Введите имя");
  return n;
};
const same = (a: string, b: string) => a.toLocaleLowerCase("ru") === b.toLocaleLowerCase("ru");

function addPlayer(r: Room, name: string, bot = false): Player {
  if (r.players.length >= 16) throw new GameError("В комнате уже 16 игроков, это максимум");
  if (r.players.some((p) => same(p.name, name))) throw new GameError("Такое имя уже есть. Добавьте букву или прозвище");
  const used = r.players.map((p) => p.hue);
  const free = HUES.filter((h) => !used.includes(h));
  const p: Player = { id: "p" + randomBytes(5).toString("hex"), token: null, name, hue: free[0] ?? r.players.length % 8, score: 0, time: 0, seen: 0, bot };
  r.players.push(p);
  return p;
}

export function join(r: Room, rawName: unknown) {
  const name = cleanName(rawName);
  let p = r.players.find((x) => same(x.name, name));
  if (p?.bot || p?.token) throw new GameError("Это имя уже занято. Если это вы, попросите хозяина нажать «Другой телефон»");
  p ??= addPlayer(r, name);
  p.token = token(); p.seen = Date.now();
  if (r.phase === "lobby") say(r, pick([
    `${p.name} в студии! Аплодисменты!`, `${p.name} с нами! Место у салата занято.`,
    `Встречайте: ${p.name}! Выглядит уверенно. Посмотрим.`, `${p.name} в игре! Конкуренты заёрзали.`,
  ]));
  return { playerId: p.id, token: p.token };
}

const byToken = (r: Room, t: string | null) => (t ? r.players.find((p) => p.token === t) : undefined);

export function touch(r: Room, t: string | null) {
  const p = byToken(r, t); if (p) p.seen = Date.now();
}

export function answer(r: Room, t: string | null, choice: unknown) {
  const now = Date.now(), p = byToken(r, t);
  if (!p) throw new GameError("Вы не в игре. Войдите заново");
  if (r.pausedAt) throw new GameError("Игра на паузе");
  if (r.phase !== "question" || now > r.deadline!) throw new GameError("Время вышло, ответы закрыты");
  if (r.answers[p.id]) throw new GameError("Ответ уже принят");
  const c = String(choice), vote = "vote" in FLAT[r.qi].item;
  if (vote ? !r.players.some((x) => x.id === c) : !["0", "1", "2", "3"].includes(slot(r, c))) throw new GameError("Такого варианта нет");
  r.answers[p.id] = { c: vote ? c : slot(r, c), ms: now - r.started };
}
/** Телефон присылает позицию кнопки (k0..k3), сервер переводит её в номер варианта. */
const slot = (r: Room, c: string) => /^k[0-3]$/.test(c) ? String(r.order[r.qi][+c[1]]) : "";

// ───────── действия хозяина ─────────

export function host(r: Room, t: string | null, a: Record<string, unknown>) {
  // «Договорил» может прислать и экран без ключа хозяина: это лишь убирает лишнюю паузу.
  if (a.type === "voiceDone") {
    if (Number(a.id) !== r.speech.id || r.pausedAt || !r.deadline || Date.now() - r.started < r.speech.text.length * 35) return;
    const rest = { intro: 700, reading: 300, reveal: 4000, suspense: 1800 }[r.phase as string];
    if (rest !== undefined) r.deadline = Math.min(r.deadline, Date.now() + rest);
    return;
  }
  if (!t || t !== r.hostToken) throw new GameError("Управлять может только хозяин комнаты");
  const now = Date.now(), find = () => r.players.find((p) => p.id === a.id);
  const midQuestion = r.phase === "reading" || r.phase === "question" || r.phase === "drum";
  switch (a.type) {
    case "next": if (r.pausedAt) throw new GameError("Сначала снимите паузу"); return advance(r, now);
    case "pause": if (!r.pausedAt && r.phase !== "lobby" && r.phase !== "final") r.pausedAt = now; return;
    case "resume":
      if (r.pausedAt) { const d = now - r.pausedAt; r.started += d; if (r.deadline) r.deadline += d; r.pausedAt = null; }
      return;
    case "skip":
      if (r.pausedAt) throw new GameError("Сначала снимите паузу");
      if (midQuestion) { r.answers = {}; r.awards = {}; afterQuestion(r, now); }
      return;
    case "extend": if (r.phase === "question" && r.deadline) { r.deadline += 10000; r.duration += 10000; } return;
    case "time": { const s = Number(a.value); if ([15, 20, 25, 30].includes(s)) r.settings.answerSec = s; return; }
    case "voice": r.settings.voice = !!a.value; return;
    case "from": r.settings.from = a.value === "host" ? "host" : "tv"; return;
    case "volume": r.settings.volume = Math.min(1, Math.max(0, Number(a.value) || 0)); return;
    case "auto":
      r.settings.auto = !!a.value;
      if (r.phase === "reveal") r.deadline = r.settings.auto ? now + 5000 : null;
      return;
    case "base": if (/^https?:\/\/[\w.:[\]-]+$/.test(String(a.value))) r.settings.base = String(a.value); return;
    case "repeat": say(r, r.speech.text); return;
    case "add": addPlayer(r, cleanName(a.name)); return;
    case "bots": for (const n of ["Бот Снежок", "Бот Мандарин", "Бот Хлопушка"]) if (!r.players.some((p) => p.name === n)) addPlayer(r, n, true); return;
    case "kick": r.players = r.players.filter((p) => p.id !== a.id); delete r.answers[String(a.id)]; return;
    case "release": { const p = find(); if (p) { p.token = null; p.seen = 0; } return; }
    case "restart":
      for (const p of r.players) { p.score = 0; p.time = 0; }
      r.qi = 0; r.answers = {}; r.awards = {}; r.ranksBefore = {}; r.order = newOrder(); r.pausedAt = null;
      say(r, "Начинаем заново! Все прошлые ошибки официально забыты. Мной. Семья помнит.");
      return enter(r, "lobby", null, now);
    default: throw new GameError("Неизвестная команда");
  }
}

// ───────── что видит каждый экран ─────────

export function view(r: Room, t: string | null): Omit<View, "now"> {
  const now = Date.now(), f = FLAT[r.qi], me = byToken(r, t);
  const vote = "vote" in f.item, shown = r.phase === "reveal";
  const showQ = ["reading", "question", "drum", "reveal"].includes(r.phase);
  const rk = ranks(r);
  const pos = (orig: string) => "k" + r.order[r.qi].indexOf(+orig);
  const toPublic = (c: string) => (vote ? c : pos(c));
  const counts: Record<string, number> = {};
  if (shown) {
    if (vote) Object.assign(counts, voteCounts(r));
    else for (const a of Object.values(r.answers)) counts[pos(a.c)] = (counts[pos(a.c)] ?? 0) + 1;
  }
  return {
    code: r.code, phase: r.phase, phaseId: r.phaseId, deadline: r.deadline, duration: r.duration, pausedAt: r.pausedAt,
    settings: r.settings,
    round: r.phase === "lobby" ? null : { n: f.ri + 1, total: ROUNDS.length, title: ROUNDS[f.ri].title, sub: ROUNDS[f.ri].sub },
    q: showQ ? {
      n: f.i + 1, total: f.n, text: f.item.q, points: f.item.pts, vote,
      options: "vote" in f.item
        ? r.players.map((p) => ({ id: p.id, text: p.name }))
        : r.order[r.qi].map((o, k) => ({ id: "k" + k, text: (f.item as { a: string[] }).a[o] })),
    } : null,
    answered: showQ ? Object.keys(r.answers) : [],
    reveal: shown ? {
      correct: vote ? Object.keys(r.awards) : [pos("0")],
      explain: "vote" in f.item ? f.item.joke : f.item.why,
      counts, awards: r.awards,
      choices: vote ? {} : Object.fromEntries(Object.entries(r.answers).map(([id, a]) => [id, pos(a.c)])),
    } : null,
    players: ranked(r).map((p) => ({
      id: p.id, name: p.name, hue: p.hue, score: p.score, rank: rk[p.id],
      moved: r.phase === "leaderboard" && FLAT[r.qi].ri > 0 && r.ranksBefore[p.id] ? r.ranksBefore[p.id] - rk[p.id] : 0,
      online: online(p, now), claimed: !!p.token || p.bot, bot: p.bot,
    })),
    speech: r.speech,
    me: me ? { id: me.id, choice: r.answers[me.id] ? toPublic(r.answers[me.id].c) : null } : null,
    isHost: !!t && t === r.hostToken,
  };
}
