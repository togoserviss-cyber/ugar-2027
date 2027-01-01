import "server-only";
import { randomBytes, randomInt } from "node:crypto";
import { L, askQuiz, askVote, clipsFor, tell, type Joke } from "./lines";
import { advanceBluff, newBluff, playBluff, skipFact, tickBluff, viewBluff, type Bluff } from "./bluff";
import { B } from "./facts";
import { S } from "./places";
import { T } from "./tabletext";
import { advanceTable, extraEvent, playTable, shiftTable, tickTable, viewTable, type Table } from "./table";
import { advanceSpy, newSpy, playSpy, skipSpy, tickSpy, viewSpy, type Spy } from "./spy";
import { ROUNDS, orderOf } from "./questions";
import credits from "./credits.json";
import type { Game, Phase, Settings, View } from "./types";

// ИГРОВОЙ ДВИЖОК. Все правила, время и баллы считаются только здесь, на сервере.

type Player = {
  id: string; token: string | null; name: string; hue: number; score: number;
  time: number; // суммарное время верных ответов — решает ничью
  seen: number; bot: boolean;
};
type Answer = { c: string; ms: number };

export type Room = {
  code: string; hostToken: string; created: number; game?: Game; bluff?: Bluff; spy?: Spy; table?: Table;
  phase: Phase; phaseId: number; started: number; deadline: number | null; duration: number; pausedAt: number | null;
  qi: number; players: Player[]; settings: Settings;
  answers: Record<string, Answer>; // ответы на текущий вопрос
  deck: { ri: number; ii: number }[]; // вопросы этой игры
  used: string[]; // что уже спрашивали в этой комнате
  awards: Record<string, number>;
  ranksBefore: Record<string, number>;
  speech: { id: number; text: string; clips: string[]; ms: number };
};

const CREDITS = credits as Record<string, string>;

export class GameError extends Error {}

const token = () => randomBytes(18).toString("base64url");
export const pick = <T,>(a: T[]) => a[randomInt(a.length)];
const HUES = [0, 1, 2, 3, 4, 5, 6, 7];

export const points = (n: number) => {
  const d = n % 100, u = n % 10;
  return `${n} ${d > 10 && d < 15 ? "баллов" : u === 1 ? "балл" : u > 1 && u < 5 ? "балла" : "баллов"}`;
};

export const mix = <T,>(a: T[]) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = randomInt(i + 1); [b[i], b[j]] = [b[j], b[i]]; } return b; };

/** Набирает вопросы на игру: сначала те, которых в этой комнате ещё не было. */
function deal(r: Room) {
  r.deck = [];
  ROUNDS.forEach((round, ri) => {
    const fresh = (ii: number) => !r.used.includes(`${ri}.${ii}`);
    let all = mix(round.items.map((_, ii) => ii));
    if (all.filter(fresh).length < Math.min(r.settings.perRound, all.length)) r.used = r.used.filter((u) => !u.startsWith(`${ri}.`));
    all = [...all.filter(fresh), ...all.filter((x) => !fresh(x))].slice(0, r.settings.perRound);
    // от лёгких к дорогим, но голосование — как легло
    if (!("vote" in (round.items[0] ?? {}))) all.sort((a, b) => round.items[a].pts - round.items[b].pts);
    for (const ii of all) r.deck.push({ ri, ii });
  });
}
/** Текущий вопрос и его место в игре. */
function cur(r: Room, qi = r.qi) {
  const d = r.deck[qi], same = r.deck.filter((x) => x.ri === d.ri), rounds = [...new Set(r.deck.map((x) => x.ri))];
  return { item: ROUNDS[d.ri].items[d.ii], ri: d.ri, i: same.indexOf(d), n: same.length, rn: rounds.indexOf(d.ri) + 1, rt: rounds.length };
}
const orderNow = (r: Room) => { const { item } = cur(r); return "vote" in item ? [] : orderOf(item); };

export function createRoom(code: string, base: string): Room {
  const room: Room = {
    code, hostToken: token(), created: Date.now(),
    phase: "lobby", phaseId: 1, started: Date.now(), deadline: null, duration: 0, pausedAt: null,
    qi: 0, players: [], answers: {}, deck: [], used: [], awards: {}, ranksBefore: {},
    settings: { answerSec: 20, perRound: 5, facts: 8, writeSec: 60, huntSec: 25, spyRounds: 3, talkMin: 2, fast: false, music: true, voice: true, volume: 0.9, from: "tv", auto: true, base },
    speech: { id: 0, text: "", clips: [], ms: 0 },
  };
  say(room, L.welcome);
  return room;
}

/** text видно на экране, spoken звучит из записи. */
export function say(r: Room, text: string, spoken: string[] = [text]) {
  const c = clipsFor(spoken);
  r.speech = { id: r.speech.id + 1, text, clips: c.ids, ms: c.ms };
}

export const ranked = (r: Room) => [...r.players].sort((a, b) => b.score - a.score || a.time - b.time);
const ranks = (r: Room) => Object.fromEntries(ranked(r).map((p, i) => [p.id, i + 1]));
export const online = (p: Player, now: number) => p.bot || now - p.seen < 6000;

/** Время на реплику: с запасом. Когда экран договорил, он сообщает об этом и ждать не нужно. */
export const talk = (r: Room, quiet: number) => (!r.settings.voice ? quiet : r.speech.ms ? r.speech.ms + 2500 : 3000 + r.speech.text.length * 95);

export function enter(r: Room, phase: Phase, ms: number | null, now: number) {
  r.phase = phase; r.phaseId++; r.started = now;
  r.duration = ms ?? 0; r.deadline = ms === null ? null : now + ms;
}

function startIntro(r: Room, now: number) {
  r.ranksBefore = ranks(r);
  say(r, ROUNDS[cur(r).ri].say);
  enter(r, "intro", talk(r, 5000), now);
}

function startReading(r: Room, now: number) {
  const { item } = cur(r), d = r.deck[r.qi];
  r.answers = {}; r.awards = {};
  r.used.push(`${d.ri}.${d.ii}`);
  say(r, "vote" in item ? askVote(item) : askQuiz(item));
  enter(r, "reading", talk(r, 5000), now);
}

function score(r: Room) {
  const { item } = cur(r);
  const live = Object.entries(r.answers).filter(([id]) => r.players.some((p) => p.id === id));
  const name = (id: string) => r.players.find((p) => p.id === id)!.name;
  r.awards = {};
  if ("vote" in item) {
    const c = voteCounts(r);
    const max = Math.max(0, ...Object.values(c));
    const top = max ? Object.keys(c).filter((id) => c[id] === max) : [];
    for (const id of top) r.awards[id] = item.pts;
    if (!top.length) say(r, L.novote);
    else if (top.length === 1) say(r, `Народ решил: ${name(top[0])}! Плюс ${points(item.pts)}. ${item.joke}`, [L.voted, item.joke]);
    else say(r, `Ничья! ${top.map(name).join(", ")}. Каждому по ${points(item.pts)}. ${item.joke}`, [L.tie, item.joke]);
  } else {
    const ok = live.filter(([, a]) => a.c === "0");
    for (const [id] of ok) r.awards[id] = item.pts;
    let joke: Joke, who = "";
    if (!live.length) joke = pick(L.silent);
    else if (!ok.length) joke = pick(L.none);
    else if (ok.length === live.length && live.length > 1) joke = pick(L.all);
    else if (ok.length === 1 && live.length > 1) { joke = pick(L.one); who = name(ok[0][0]); }
    else {
      const bad = live.filter(([, a]) => a.c !== "0");
      if (bad.length && Math.random() < 0.65) { joke = pick(L.wrong); who = name(pick(bad)[0]); }
      else { joke = pick(L.fast); who = name(ok.reduce((a, b) => (a[1].ms < b[1].ms ? a : b))[0]); }
    }
    say(r, `${tell(item)} ${joke.t(who)}`, [item.quiet ? L.onscreen : tell(item), joke.s]);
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
  const t = ranked(r), f = cur(r);
  if (!t.length || !t[0].score) return say(r, L.board);
  const last = f.rn === f.rt - 1, tail = pick(L.boardTail);
  const text = `Впереди ${t[0].name}, ${points(t[0].score)}. ` + (t[1] ? `Следом ${t[1].name}, ${points(t[1].score)}. ` : "");
  if (last) return say(r, text + L.beforeFinal, [L.board, L.beforeFinal]);
  say(r, t.length > 2 ? text + tail.t(t[t.length - 1].name) : text, t.length > 2 ? [L.board, tail.s] : [L.board]);
}

function advance(r: Room, now: number) {
  if (r.game === "bluff") return advanceBluff(r, now);
  if (r.game === "spy") return advanceSpy(r, now);
  if (r.game === "table") return advanceTable(r, now);
  switch (r.phase) {
    case "lobby":
      if (!r.players.length) throw new GameError("Сначала подключите хотя бы одного игрока");
      r.qi = 0; deal(r); return startIntro(r, now);
    case "intro": return startReading(r, now);
    case "reading": return enter(r, "question", r.settings.answerSec * 1000, now);
    case "question": say(r, pick(L.stop)); return enter(r, "drum", 3400, now);
    case "drum": score(r); return enter(r, "reveal", r.settings.auto ? talk(r, 6000) + 4000 : null, now);
    case "reveal": return afterQuestion(r, now);
    case "leaderboard": r.qi++; return startIntro(r, now);
    case "suspense": {
      const [w, second] = ranked(r);
      const tie = second && second.score === w.score;
      say(r, `Победитель «Новогоднего угара»: ${w.name}! ${points(w.score)}! ${tie ? "Баллов поровну, но верные ответы были быстрее. " : ""}${L.final.replace("Вот он, наш победитель! ", "")}`, [L.final]);
      return enter(r, "final", null, now);
    }
    case "final": return;
  }
}

function afterQuestion(r: Room, now: number) {
  const f = cur(r);
  if (r.qi === r.deck.length - 1) {
    say(r, L.suspense);
    return enter(r, "suspense", talk(r, 6000), now);
  }
  if (f.i === f.n - 1) { boardSpeech(r); return enter(r, "leaderboard", null, now); }
  r.qi++; startReading(r, now);
}

/** Двигает игру по времени. Вызывается сервером несколько раз в секунду. */
export function tick(r: Room, now = Date.now()) {
  if (r.pausedAt) return;
  if (r.game === "bluff") tickBluff(r, now);
  if (r.game === "spy") tickSpy(r, now);
  if (r.game === "table") tickTable(r, now);
  if (r.phase === "question") {
    const vote = "vote" in cur(r).item;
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
  if (r.game === "table" && r.players.length >= 6) throw new GameError("За столом уже шестеро, мест больше нет");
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
  if (r.phase === "lobby") { const j = pick(L.join); say(r, j.t(p.name), [j.s]); }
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
  const c = String(choice), vote = "vote" in cur(r).item;
  if (vote ? !r.players.some((x) => x.id === c) : !["0", "1", "2", "3"].includes(slot(r, c))) throw new GameError("Такого варианта нет");
  r.answers[p.id] = { c: vote ? c : slot(r, c), ms: now - r.started };
}
export function bluff(r: Room, t: string | null, a: Record<string, unknown>) {
  const p = byToken(r, t);
  if (!p) throw new GameError("Вы не в игре. Войдите заново");
  if (r.game !== "bluff") throw new GameError("Сейчас идёт другая игра");
  return playBluff(r, p.id, a);
}
export function spy(r: Room, t: string | null, a: Record<string, unknown>) {
  const p = byToken(r, t);
  if (!p) throw new GameError("Вы не в игре. Войдите заново");
  if (r.game !== "spy") throw new GameError("Сейчас идёт другая игра");
  return playSpy(r, p.id, a);
}
export function table(r: Room, t: string | null, a: Record<string, unknown>) {
  const p = byToken(r, t);
  if (!p) throw new GameError("Вы не в игре. Войдите заново");
  if (r.game !== "table") throw new GameError("Сейчас идёт другая игра");
  return playTable(r, p.id, a);
}
/** Телефон присылает позицию кнопки (k0..k3), сервер переводит её в номер варианта. */
const slot = (r: Room, c: string) => /^k[0-3]$/.test(c) ? String(orderNow(r)[+c[1]]) : "";

// ───────── действия хозяина ─────────

function reset(r: Room) {
  for (const p of r.players) { p.score = 0; p.time = 0; }
  r.qi = 0; r.answers = {}; r.awards = {}; r.ranksBefore = {}; r.pausedAt = null; r.deck = [];
  if (r.bluff) r.bluff = newBluff(r.bluff.used);
  if (r.spy) r.spy = newSpy(r.spy.used);
  r.table = undefined;
}

export function host(r: Room, t: string | null, a: Record<string, unknown>) {
  // «Договорил» может прислать и экран без ключа хозяина: это лишь убирает лишнюю паузу.
  if (a.type === "voiceDone") {
    if (Number(a.id) !== r.speech.id || r.pausedAt || !r.deadline || Date.now() - r.started < (r.speech.ms ? r.speech.ms * 0.8 : r.speech.text.length * 35)) return;
    const rest = { intro: 700, reading: 300, reveal: 4000, suspense: 1800, rules: 700, fact: 300, unmask: 2600, truth: 5000, spyrules: 700, verdict: 3000, place: 6000 }[r.phase as string];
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
      if (r.pausedAt) { const d = now - r.pausedAt; r.started += d; if (r.deadline) r.deadline += d; shiftTable(r, d); r.pausedAt = null; }
      return;
    case "skip":
      if (r.pausedAt) throw new GameError("Сначала снимите паузу");
      if (r.game === "bluff") return skipFact(r, now);
      if (r.game === "spy") return skipSpy(r, now);
      if (r.game === "table") return;
      if (midQuestion) { r.answers = {}; r.awards = {}; afterQuestion(r, now); }
      return;
    case "extend":
      if (r.phase.startsWith("t-") && r.phase !== "t-show" && r.deadline) { r.deadline += 30000; r.duration += 30000; return; }
      if (["question", "write", "hunt", "word", "phrase", "talk", "accuse", "guess"].includes(r.phase) && r.deadline) { const x = r.phase === "talk" ? 30000 : 10000; r.deadline += x; r.duration += x; } return;
    case "time": { const s = Number(a.value); if ([15, 20, 25, 30].includes(s)) r.settings.answerSec = s; return; }
    case "voice": r.settings.voice = !!a.value; return;
    case "from": r.settings.from = a.value === "host" ? "host" : "tv"; return;
    case "volume": r.settings.volume = Math.min(1, Math.max(0, Number(a.value) || 0)); return;
    case "auto":
      r.settings.auto = !!a.value;
      if (r.phase === "reveal" || r.phase === "truth" || r.phase === "place") r.deadline = r.settings.auto ? now + 5000 : null;
      return;
    case "base": if (/^https?:\/\/[\w.:[\]-]+$/.test(String(a.value))) r.settings.base = String(a.value); return;
    case "repeat": r.speech = { ...r.speech, id: r.speech.id + 1 }; return;
    case "size": { const n = Number(a.value); if ([3, 5, 7].includes(n) && (r.phase === "lobby" || r.phase === "final")) r.settings.perRound = n; return; }
    case "game": {
      if (r.phase !== "lobby" && r.phase !== "final") throw new GameError("Сменить игру можно до начала или после финала");
      r.game = a.value === "bluff" || a.value === "spy" || a.value === "table" ? a.value : "quiz"; r.table = undefined; r.bluff ??= newBluff(); r.spy ??= newSpy();
      reset(r); say(r, r.game === "bluff" ? B.welcome : r.game === "spy" ? S.welcome : r.game === "table" ? T.welcome : L.welcome);
      return enter(r, "lobby", null, now);
    }
    case "facts": { const n = Number(a.value); if ([5, 8, 12].includes(n) && (r.phase === "lobby" || r.phase === "final")) r.settings.facts = n; return; }
    case "write": { const n = Number(a.value); if ([45, 60, 90].includes(n)) r.settings.writeSec = n; return; }
    case "fast": if (r.phase === "lobby" || r.phase === "final") r.settings.fast = !!a.value; return;
    case "music": r.settings.music = !!a.value; return;
    case "event": if (r.game !== "table") throw new GameError("Конверты есть только в «Последнем за столом»"); if (r.pausedAt) throw new GameError("Сначала снимите паузу"); return extraEvent(r, now);
    case "spies": { const n = Number(a.value); if ([3, 5, 7].includes(n) && (r.phase === "lobby" || r.phase === "final")) r.settings.spyRounds = n; return; }
    case "talk": { const n = Number(a.value); if ([1, 2, 3].includes(n)) r.settings.talkMin = n; return; }
    case "add": addPlayer(r, cleanName(a.name)); return;
    case "bots": for (const n of ["Бот Снежок", "Бот Мандарин", "Бот Хлопушка", ...(r.game === "table" ? ["Бот Гирлянда", "Бот Холодец", "Бот Пельмень"] : [])]) if (!(r.game === "table" && r.players.length >= 6) && !r.players.some((p) => p.name === n)) addPlayer(r, n, true); return;
    case "kick":
      if (r.game === "table" && r.phase !== "lobby" && r.phase !== "final") throw new GameError("Во время этой игры место за столом занято до конца. Можно отдать его кнопкой «Другой телефон»");
      r.players = r.players.filter((p) => p.id !== a.id); delete r.answers[String(a.id)]; return;
    case "release": { const p = find(); if (p) { p.token = null; p.seen = 0; } return; }
    case "restart":
      reset(r);
      say(r, r.game === "bluff" ? B.restart : r.game === "spy" ? S.restart : r.game === "table" ? T.restart : L.restart);
      return enter(r, "lobby", null, now);
    default: throw new GameError("Неизвестная команда");
  }
}

// ───────── что видит каждый экран ─────────

export function view(r: Room, t: string | null): Omit<View, "now"> {
  const now = Date.now(), f = r.deck.length ? cur(r) : null, me = byToken(r, t);
  const vote = !!f && "vote" in f.item, order = f && !vote ? orderNow(r) : [], quiz = f && !("vote" in f.item) ? f.item : null, shown = r.phase === "reveal";
  const showQ = ["reading", "question", "drum", "reveal"].includes(r.phase);
  const rk = ranks(r);
  const pos = (orig: string) => "k" + order.indexOf(+orig);
  const toPublic = (c: string) => (vote ? c : pos(c));
  const counts: Record<string, number> = {};
  if (shown) {
    if (vote) Object.assign(counts, voteCounts(r));
    else for (const a of Object.values(r.answers)) counts[pos(a.c)] = (counts[pos(a.c)] ?? 0) + 1;
  }
  return {
    game: r.game ?? "quiz", bluff: r.game === "bluff" ? viewBluff(r, me?.id) : null, spy: r.game === "spy" ? viewSpy(r, me?.id) : null, table: r.game === "table" ? viewTable(r, me?.id) : null,
    code: r.code, phase: r.phase, phaseId: r.phaseId, deadline: r.deadline, duration: r.duration, pausedAt: r.pausedAt,
    settings: r.settings,
    round: r.phase === "lobby" || !f ? null : { n: f.rn, total: f.rt, theme: f.ri, title: ROUNDS[f.ri].title, sub: ROUNDS[f.ri].sub },
    q: showQ && f ? {
      emoji: quiz?.emoji ?? null, pic: quiz?.pic ? { src: `/pics/${quiz.pic}.jpg`, by: CREDITS[quiz.pic] ?? "" } : null,
      n: f.i + 1, total: f.n, text: f.item.q, points: f.item.pts, vote,
      options: "vote" in f.item
        ? r.players.map((p) => ({ id: p.id, text: p.name }))
        : order.map((o, k) => ({ id: "k" + k, text: quiz!.a[o] })),
    } : null,
    answered: showQ ? Object.keys(r.answers) : [],
    reveal: shown && f ? {
      correct: vote ? Object.keys(r.awards) : [pos("0")],
      explain: "vote" in f.item ? f.item.joke : f.item.why,
      counts, awards: r.awards,
      choices: vote ? {} : Object.fromEntries(Object.entries(r.answers).map(([id, a]) => [id, pos(a.c)])),
    } : null,
    players: ranked(r).map((p) => ({
      id: p.id, name: p.name, hue: p.hue, score: p.score - (r.game === "bluff" && (r.phase === "drum" || r.phase === "unmask") ? r.bluff?.awards[p.id] ?? 0 : 0), rank: rk[p.id],
      moved: r.phase === "leaderboard" && !!f && f.rn > 1 && r.ranksBefore[p.id] ? r.ranksBefore[p.id] - rk[p.id] : 0,
      online: online(p, now), claimed: !!p.token || p.bot, bot: p.bot,
    })),
    speech: { id: r.speech.id, text: r.speech.text, clips: r.speech.clips },
    me: me ? { id: me.id, choice: r.answers[me.id] ? toPublic(r.answers[me.id].c) : null } : null,
    isHost: !!t && t === r.hostToken,
  };
}
