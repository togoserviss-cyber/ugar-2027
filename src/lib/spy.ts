import "server-only";
import { GameError, enter, mix, online, pick, points, ranked, say, talk, type Room } from "./engine";
import { norm } from "./facts";
import { BOT_PHRASES, BOT_WORDS, PLACES, S, tellPlace, type Place } from "./places";
import type { SpyView } from "./types";

// ИГРА «ШПИОН». Кто шпион и какое место, сервер отдаёт только телефону самого игрока.

const FOUND = 300, ESCAPED = 500, GUESSED = 500, BOLD = 800, BOLD_MISS = 300, LIST = 16;
type Stat = { spy: number; found: number; blamed: number };
export type Spy = {
  n: number; total: number; list: number[]; used: number[]; played: number[]; // места на экране, бывшие в комнате, бывшие в этой игре
  place: number; spy: string; last: string; crew: string[]; roles: Record<string, string>;
  words: Record<string, string>; phrases: Record<string, string>;
  ready: string[]; votes: Record<string, string>; guess: number | null; early: boolean; caught: boolean;
  awards: Record<string, number>; stats: Record<string, Stat>; was: Record<string, number>;
};
export const newSpy = (used: number[] = []): Spy => ({ n: 0, total: 0, list: [], used, played: [], place: -1, spy: "", last: "", crew: [], roles: {}, words: {}, phrases: {}, ready: [], votes: {}, guess: null, early: false, caught: false, awards: {}, stats: {}, was: {} });

const able = (r: Room, now: number) => r.players.filter((p) => p.bot || (p.token && online(p, now)));
const here = (r: Room, id: string) => r.players.some((p) => p.id === id);
const crewNow = (r: Room) => r.spy!.crew.filter((id) => here(r, id));
const stat = (s: Spy, id: string) => (s.stats[id] ??= { spy: 0, found: 0, blamed: 0 });

function deal(r: Room, now: number) {
  const s = r.spy!, crew = able(r, now);
  if (crew.length < 3) return finish(r, now);
  // Шпионом чаще становится тот, кто им ещё не был, но предсказать нельзя.
  const bag = crew.flatMap((p) => Array(Math.max(1, 6 - 3 * (s.was[p.id] ?? 0) - (p.id === s.last ? 2 : 0))).fill(p.id) as string[]);
  const spy = pick(bag), free = s.list.filter((i) => !s.played.includes(i)), place = pick(free.length ? free : s.list);
  const roles = mix(PLACES[place].roles), agents = mix(crew.filter((p) => p.id !== spy));
  Object.assign(s, {
    spy, last: spy, place, crew: crew.map((p) => p.id), roles: Object.fromEntries(agents.map((p, i) => [p.id, roles[i % roles.length]])),
    words: {}, phrases: {}, ready: [], votes: {}, guess: null, early: false, caught: false, awards: {},
  });
  s.was[spy] = (s.was[spy] ?? 0) + 1; s.played.push(place); s.used.push(place);
  say(r, s.n === s.total - 1 && s.n ? S.last : pick(S.deal));
  enter(r, "deal", 10000, now);
}

function finish(r: Room, now: number) { say(r, S.suspense); enter(r, "suspense", talk(r, 6000), now); }

function tally(r: Room) {
  const s = r.spy!, c: Record<string, number> = {};
  for (const [id, to] of Object.entries(s.votes)) if (here(r, id) && here(r, to)) c[to] = (c[to] ?? 0) + 1;
  const max = Math.max(0, ...Object.values(c));
  return { max, top: max ? Object.keys(c).filter((id) => c[id] === max) : [] };
}

function verdict(r: Room, now: number) {
  const s = r.spy!, { top } = tally(r);
  s.caught = top.length === 1 && top[0] === s.spy;
  say(r, !top.length ? S.novote : top.length > 1 ? S.tie : pick(s.caught ? S.caught : S.wrong));
  enter(r, "verdict", Math.max(8000, r.settings.voice ? r.speech.ms + 3500 : 0), now);
}

function reveal(r: Room, now: number) {
  const s = r.spy!, ok = s.guess === s.place, live = crewNow(r);
  const add = (id: string, n: number) => { const p = r.players.find((x) => x.id === id); if (p) { p.score += n; s.awards[id] = (s.awards[id] ?? 0) + n; } };
  if (s.early) { if (ok) add(s.spy, BOLD); else for (const id of live) if (id !== s.spy) add(id, BOLD_MISS); }
  else {
    for (const [id, to] of Object.entries(s.votes)) {
      if (!here(r, id) || !here(r, to)) continue;
      if (to !== s.spy) stat(s, to).blamed++;
      else if (id !== s.spy) { add(id, FOUND); stat(s, id).found++; }
    }
    if (!s.caught) add(s.spy, ESCAPED); else if (ok) add(s.spy, GUESSED);
  }
  if (s.awards[s.spy]) stat(s, s.spy).spy++;
  const t = tellPlace(PLACES[s.place]), lead = s.early || s.caught ? pick(ok ? S.right : S.miss) : null;
  say(r, lead ? `${lead} ${t}` : t, lead ? [lead, t] : [t]);
  enter(r, "place", r.settings.auto ? talk(r, 8000) + 5000 : null, now);
}

function next(r: Room, now: number) {
  const s = r.spy!;
  if (s.n >= s.total - 1) return finish(r, now);
  const [w, second] = ranked(r), line = pick(S.board);
  say(r, (w?.score ? `Впереди ${w.name}, ${points(w.score)}. ${second?.score ? `Следом ${second.name}. ` : ""}` : "") + line, [line]);
  enter(r, "leaderboard", null, now);
}

export function advanceSpy(r: Room, now: number) {
  const s = r.spy!;
  switch (r.phase) {
    case "lobby": {
      if (able(r, now).length < 3) throw new GameError("Для «Шпиона» нужно хотя бы три игрока с телефонами");
      const all = PLACES.map((_, i) => i), used = s.used.length > PLACES.length - 8 ? [] : s.used;
      r.spy = { ...newSpy(used), total: r.settings.spyRounds, list: mix([...mix(all.filter((i) => !used.includes(i))), ...mix(used)].slice(0, LIST)), played: used.slice() };
      say(r, S.rules);
      return enter(r, "spyrules", talk(r, 12000), now);
    }
    case "spyrules": return deal(r, now);
    case "deal": say(r, pick(S.word)); return enter(r, "word", 50000, now);
    case "word": say(r, pick(S.words)); return enter(r, "words", 12000 + s.crew.length * 700, now);
    case "words": say(r, pick(S.phrase)); return enter(r, "phrase", 65000, now);
    case "phrase": say(r, pick(S.talk)); return enter(r, "talk", r.settings.talkMin * 60000, now);
    case "talk": say(r, pick(S.vote)); return enter(r, "accuse", 40000, now);
    case "accuse": say(r, pick(S.stop)); return enter(r, "drum", 3400, now);
    case "drum": return verdict(r, now);
    case "verdict":
      if (!s.caught) return reveal(r, now);
      say(r, S.chance); return enter(r, "guess", 35000, now);
    case "guess": return reveal(r, now);
    case "place": return next(r, now);
    case "leaderboard": s.n++; return deal(r, now);
    case "suspense": {
      const w = ranked(r)[0];
      say(r, w ? `Лучший агент: ${w.name}! ${points(w.score)}! ${S.final.replace("Вот он, лучший агент этой ночи! ", "")}` : S.final, [S.final]);
      return enter(r, "final", null, now);
    }
  }
}

export function skipSpy(r: Room, now: number) { if (["deal", "word", "words", "phrase", "talk", "accuse"].includes(r.phase)) next(r, now); }

export function tickSpy(r: Room, now: number) {
  const s = r.spy!, P = r.phase;
  if (["deal", "word", "words", "phrase", "talk", "accuse", "drum", "verdict", "guess"].includes(P) && !here(r, s.spy)) return next(r, now); // шпиона удалили из комнаты
  const live = r.players.filter((p) => s.crew.includes(p.id));
  if (P === "word" || P === "phrase") {
    const box = P === "word" ? s.words : s.phrases, bank = P === "word" ? BOT_WORDS : BOT_PHRASES;
    for (const [k, p] of live.entries()) if (p.bot && !box[p.id] && now - r.started > 3000 + ((k * 1733 + s.n * 977) % 7000)) { const free = bank.filter((x) => !Object.values(box).includes(x)); box[p.id] = pick(free.length ? free : bank); }
    const wait = live.filter((p) => p.bot || online(p, now));
    if (wait.length && wait.every((p) => box[p.id])) r.deadline = Math.min(r.deadline!, now + 900);
  }
  if (P === "talk") {
    const real = live.filter((p) => !p.bot && online(p, now));
    if (real.length && real.filter((p) => s.ready.includes(p.id)).length > real.length / 2) { say(r, pick(S.early)); enter(r, "accuse", 40000, now); }
  }
  if (P === "accuse") {
    for (const [k, p] of live.entries()) if (p.bot && !s.votes[p.id] && now - r.started > 2500 + ((k * 1733 + s.n * 977) % 6000)) s.votes[p.id] = pick(live.filter((x) => x.id !== p.id)).id;
    const wait = live.filter((p) => p.bot || online(p, now));
    if (wait.length && wait.every((p) => s.votes[p.id])) r.deadline = Math.min(r.deadline!, now + 900);
  }
  if (P === "guess" && s.guess === null && now - r.started > 7000 && live.find((p) => p.id === s.spy)?.bot) { s.guess = pick(s.list); r.deadline = Math.min(r.deadline!, now + 900); }
}

/** Выдаёт ли подсказка само место: сравниваем начала длинных слов. */
function names(place: Place, text: string) {
  const t = norm(text).trim().split(" ");
  return norm(place.name).trim().split(" ").filter((w) => w.length > 2 && w !== "дом").some((w) => { const stem = w.length < 6 ? w.slice(0, 3) : w.slice(0, 5); return t.some((x) => (w.length < 6 ? x.length <= w.length + 2 : true) && x.startsWith(stem)); });
}

export function playSpy(r: Room, id: string, a: Record<string, unknown>) {
  const s = r.spy!, now = Date.now(), to = String(a.id);
  if (r.pausedAt) throw new GameError("Игра на паузе");
  if (!s.crew.includes(id)) throw new GameError("Вы вступите в игру со следующего задания");
  switch (a.type) {
    case "clue": {
      if ((r.phase !== "word" && r.phase !== "phrase") || now > r.deadline! + 300) throw new GameError("Время вышло, подсказки закрыты");
      const one = r.phase === "word", box = one ? s.words : s.phrases;
      if (a.step !== r.phase) throw new GameError("Этот круг уже закончился");
      if (box[id]) throw new GameError("Подсказка уже принята");
      const text = String(a.text ?? "").replace(/[\p{C}<>]/gu, "").replace(/\s+/g, " ").trim().slice(0, one ? 20 : 60).trim();
      if (!norm(text).trim()) throw new GameError("Напишите хоть что-нибудь");
      if (one && text.includes(" ")) throw new GameError("В этом круге только одно слово");
      if (id !== s.spy && names(PLACES[s.place], text)) throw new GameError("Так вы назовёте место шпиону! Придумайте намёк");
      box[id] = text; return;
    }
    case "ready":
      if (r.phase !== "talk") throw new GameError("Сейчас не время голосовать");
      s.ready = s.ready.includes(id) ? s.ready.filter((x) => x !== id) : [...s.ready, id];
      return;
    case "bold":
      if (id !== s.spy) throw new GameError("Это может только шпион");
      if (r.phase !== "talk") throw new GameError("Назвать место можно только во время обсуждения");
      s.early = true; say(r, S.bold); return enter(r, "guess", 35000, now);
    case "vote":
      if (r.phase !== "accuse" || now > r.deadline! + 300) throw new GameError("Время вышло, голоса закрыты");
      if (s.votes[id]) throw new GameError("Голос уже принят");
      if (to === id || !crewNow(r).includes(to)) throw new GameError("Выберите другого игрока");
      s.votes[id] = to; return;
    case "guess": {
      const i = /^m\d{1,2}$/.test(to) ? +to.slice(1) : -1;
      if (id !== s.spy) throw new GameError("Это может только шпион");
      if (r.phase !== "guess" || now > r.deadline! + 300) throw new GameError("Время вышло");
      if (s.guess !== null) throw new GameError("Ответ уже принят");
      if (!s.list.includes(i)) throw new GameError("Такого места нет");
      s.guess = i; r.deadline = Math.min(r.deadline!, now + 1200); return;
    }
  }
  throw new GameError("Неизвестная команда");
}

export function viewSpy(r: Room, me: string | undefined): SpyView | null {
  const s = r.spy, P = r.phase;
  if (!s?.total || P === "lobby") return null;
  const play = ["deal", "word", "words", "phrase", "talk", "accuse", "drum", "verdict", "guess", "place"].includes(P), known = ["verdict", "guess", "place"].includes(P);
  const best = (k: keyof Stat) => {
    const m = Math.max(0, ...r.players.map((p) => s.stats[p.id]?.[k] ?? 0));
    return m ? { n: m, names: r.players.filter((p) => s.stats[p.id]?.[k] === m).map((p) => p.name) } : null;
  };
  const place = (i: number) => ({ id: "m" + i, text: PLACES[i].name, emoji: PLACES[i].emoji }), inn = !!me && s.crew.includes(me), isSpy = inn && me === s.spy;
  return {
    n: s.n + 1, total: s.total, places: s.list.map(place), crew: play ? crewNow(r) : [],
    clues: play ? Object.fromEntries(crewNow(r).map((id) => [id, { word: P === "deal" || P === "word" ? null : s.words[id] ?? "", phrase: ["deal", "word", "words", "phrase"].includes(P) ? null : s.phrases[id] ?? "" }])) : {},
    ready: P === "talk" ? s.ready.filter((id) => here(r, id)) : [], done: P === "word" || P === "phrase" || P === "accuse" || P === "drum" ? Object.keys(P === "word" ? s.words : P === "phrase" ? s.phrases : s.votes).filter((id) => here(r, id)) : [],
    verdict: known ? { top: s.early ? [] : tally(r).top, votes: s.early ? {} : s.votes, caught: s.caught, early: s.early, spy: s.spy } : null,
    place: P === "place" ? { ...place(s.place), joke: PLACES[s.place].joke } : null,
    guess: P === "place" && s.guess !== null ? { text: PLACES[s.guess].name, right: s.guess === s.place } : null,
    awards: P === "place" ? s.awards : {},
    titles: P === "final" ? { spy: best("spy"), sleuth: best("found"), blamed: best("blamed") } : null,
    me: me && play ? {
      in: inn, spy: isSpy, place: inn && !isSpy ? place(s.place) : null, role: inn && !isSpy ? s.roles[me] ?? null : null,
      vote: s.votes[me] ?? null, guess: isSpy && s.guess !== null ? "m" + s.guess : null, clue: (P === "word" ? s.words[me] : P === "phrase" ? s.phrases[me] : null) ?? null,
    } : null,
  };
}
