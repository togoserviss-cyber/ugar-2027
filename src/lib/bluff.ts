import "server-only";
import { GameError, enter, mix, online, pick, points, ranked, say, talk, type Room } from "./engine";
import { B, FACTS, askFact, isTruth, norm, tellFact } from "./facts";
import type { BluffView } from "./types";

// ИГРА «БЛЕФ». Кто что написал и где правда, знает только сервер, экраны узнают об этом при разоблачении.

const TRUTH = 500, FOOL = 250, LAUGH = 50;
type Option = { text: string; authors: string[]; truth: boolean };
type Stat = { fooled: number; found: number; laughs: number };
export type Bluff = {
  deck: number[]; used: number[]; n: number;
  lies: Record<string, string>; hints: Record<string, string>;
  options: Option[]; picks: Record<string, number>; laughs: Record<string, number>; pickedAt: number;
  queue: number[]; step: number; // враньё, на которое купились, раскрываем по одному
  awards: Record<string, number>; stats: Record<string, Stat>;
};
export const newBluff = (used: number[] = []): Bluff => ({ deck: [], used, n: 0, lies: {}, hints: {}, options: [], picks: {}, laughs: {}, pickedAt: 0, queue: [], step: 0, awards: {}, stats: {} });

const fact = (b: Bluff) => FACTS[b.deck[b.n]];
const isLast = (b: Bluff) => b.n === b.deck.length - 1;
const stat = (b: Bluff, id: string) => (b.stats[id] ??= { fooled: 0, found: 0, laughs: 0 });

function startFact(r: Room, now: number) {
  const b = r.bluff!;
  Object.assign(b, { lies: {}, hints: {}, options: [], picks: {}, laughs: {}, pickedAt: 0, queue: [], step: 0, awards: {} });
  b.used.push(b.deck[b.n]);
  const q = askFact(fact(b));
  if (isLast(b) && b.n) say(r, `${B.last} ${q}`, [B.last, q]); else say(r, q);
  enter(r, "fact", talk(r, 6000), now);
}

function startHunt(r: Room, now: number) {
  const b = r.bluff!, f = fact(b), opts: Option[] = [{ text: f.a, authors: [], truth: true }];
  for (const [id, text] of Object.entries(b.lies)) {
    if (!r.players.some((p) => p.id === id)) continue;
    const twin = opts.find((o) => norm(o.text) === norm(text)); // одинаковое враньё — один вариант на двоих
    if (twin) twin.authors.push(id); else opts.push({ text, authors: [id], truth: false });
  }
  for (const text of mix(f.d)) {
    if (opts.length >= 5) break;
    if (!opts.some((o) => norm(o.text) === norm(text))) opts.push({ text, authors: [], truth: false });
  }
  b.options = mix(opts);
  say(r, pick(B.hunt));
  enter(r, "hunt", r.settings.huntSec * 1000 + (r.settings.voice ? 4000 : 0), now);
}

function score(r: Room) {
  const b = r.bluff!, k = isLast(b) ? 2 : 1;
  const add = (id: string, n: number) => { const p = r.players.find((x) => x.id === id); if (p) { p.score += n; b.awards[id] = (b.awards[id] ?? 0) + n; } };
  for (const [id, i] of Object.entries(b.picks)) {
    if (!r.players.some((p) => p.id === id)) continue;
    const o = b.options[i];
    if (o.truth) { add(id, TRUTH * k); stat(b, id).found++; }
    else for (const a of o.authors) { add(a, FOOL * k); stat(b, a).fooled++; }
  }
  for (const i of Object.values(b.laughs)) for (const a of b.options[i].authors) { add(a, LAUGH * k); stat(b, a).laughs++; }
  const n = (i: number) => Object.values(b.picks).filter((x) => x === i).length;
  b.queue = b.options.map((_, i) => i).filter((i) => !b.options[i].truth && n(i)).sort((x, y) => n(x) - n(y));
}

function unmask(r: Room, now: number) {
  const b = r.bluff!, o = b.options[b.queue[b.step]];
  say(r, o.authors.length ? pick(B.lie) : pick(B.mine));
  enter(r, "unmask", Math.max(6500, r.settings.voice ? r.speech.ms + 3000 : 0), now);
}

function truth(r: Room, now: number) {
  const b = r.bluff!, ids = Object.keys(b.picks), ok = ids.filter((id) => b.options[b.picks[id]].truth).length;
  const tail = !ids.length ? B.silent : !ok ? pick(B.none) : ok === ids.length && ok > 1 ? pick(B.all) : pick(B.some), t = tellFact(fact(b));
  say(r, `${t} ${tail}`, [t, tail]);
  enter(r, "truth", r.settings.auto ? talk(r, 8000) + 4000 : null, now);
}

function next(r: Room, now: number) {
  const b = r.bluff!;
  if (isLast(b)) { say(r, B.suspense); return enter(r, "suspense", talk(r, 6000), now); }
  const done = b.n + 1, left = b.deck.length - done;
  if (left === 1 || (done === Math.floor(b.deck.length / 2) && left > 2)) {
    const [w, second] = ranked(r), line = pick(B.board);
    const who = w?.score ? `Впереди ${w.name}, ${points(w.score)}. ${second?.score ? `Следом ${second.name}. ` : ""}` : "";
    if (left === 1) say(r, who + B.beforeLast, [line, B.beforeLast]); else say(r, who + line, [line]);
    return enter(r, "leaderboard", null, now);
  }
  b.n++; startFact(r, now);
}

export function advanceBluff(r: Room, now: number) {
  const b = r.bluff!;
  switch (r.phase) {
    case "lobby": {
      if (!r.players.length) throw new GameError("Сначала подключите хотя бы одного игрока");
      const need = r.settings.facts, all = FACTS.map((_, i) => i);
      let fresh = all.filter((i) => !b.used.includes(i));
      if (fresh.length < need) fresh = all;
      r.bluff = { ...newBluff(fresh === all ? [] : b.used), deck: mix(fresh).slice(0, need) };
      say(r, B.rules);
      return enter(r, "rules", talk(r, 9000), now);
    }
    case "rules": return startFact(r, now);
    case "fact": return enter(r, "write", r.settings.writeSec * 1000, now);
    case "write": return startHunt(r, now);
    case "hunt": say(r, pick(B.stop)); score(r); return enter(r, "drum", 3400, now);
    case "drum": return b.queue.length ? unmask(r, now) : truth(r, now);
    case "unmask": b.step++; return b.step < b.queue.length ? unmask(r, now) : truth(r, now);
    case "truth": return next(r, now);
    case "leaderboard": b.n++; return startFact(r, now);
    case "suspense": {
      const w = ranked(r)[0];
      say(r, w ? `Король блефа: ${w.name}! ${points(w.score)}! ${B.final.replace("Вот он, король блефа! ", "")}` : B.final, [B.final]);
      return enter(r, "final", null, now);
    }
  }
}

export function skipFact(r: Room, now: number) {
  if (["fact", "write", "hunt"].includes(r.phase)) next(r, now);
}

export function tickBluff(r: Room, now: number) {
  const b = r.bluff!;
  if (r.phase !== "write" && r.phase !== "hunt") return;
  const box: Record<string, unknown> = r.phase === "write" ? b.lies : b.picks;
  for (const [k, p] of r.players.entries()) {
    if (!p.bot || box[p.id] !== undefined || now - r.started < 3500 + ((k * 1733 + b.n * 977) % 7000)) continue;
    if (r.phase === "write") b.lies[p.id] = freeLie(b);
    else { b.picks[p.id] = pick(b.options.map((_, i) => i).filter((i) => !b.options[i].authors.includes(p.id))); b.laughs[p.id] = pick(b.options.map((_, i) => i).filter((i) => !b.options[i].authors.includes(p.id))); b.pickedAt = now; }
  }
  const wait = r.players.filter((p) => p.bot || (p.token && online(p, now)));
  if (!wait.length || !wait.every((p) => box[p.id] !== undefined)) return;
  if (r.phase === "write") r.deadline = Math.min(r.deadline!, now + 900);
  else r.deadline = Math.min(r.deadline!, wait.every((p) => b.laughs[p.id] !== undefined) ? now + 900 : b.pickedAt + 7000);
}

/** Готовое враньё, которое ещё никто не взял. */
function freeLie(b: Bluff) {
  const d = fact(b).d, taken = [...Object.values(b.lies), ...Object.values(b.hints)].map(norm);
  const free = d.filter((x) => !taken.includes(norm(x)));
  return pick(free.length ? free : d);
}

export function playBluff(r: Room, id: string, a: Record<string, unknown>) {
  const b = r.bluff!, now = Date.now();
  if (r.pausedAt) throw new GameError("Игра на паузе");
  if (a.type === "lie" || a.type === "hint") {
    if (r.phase !== "fact" && (r.phase !== "write" || now > r.deadline! + 300)) throw new GameError("Время вышло, враньё больше не принимаем");
    if (b.lies[id]) throw new GameError("Ваше враньё уже принято");
    if (a.type === "hint") return { text: (b.hints[id] ??= freeLie(b)) };
    const text = String(a.text ?? "").replace(/[\p{C}<>_]/gu, "").replace(/\s+/g, " ").trim().replace(/[.!,;:]+$/, "").slice(0, 40).trim();
    if (norm(text).trim().length < 1) throw new GameError("Напишите хоть что-нибудь");
    if (isTruth(fact(b), text)) throw new GameError("Ого, это почти правда! Придумайте враньё");
    b.lies[id] = text;
    return;
  }
  const i = /^k\d{1,2}$/.test(String(a.id)) ? +String(a.id).slice(1) : -1;
  if (r.phase !== "hunt" || now > r.deadline! + 300) throw new GameError("Время вышло, ответы закрыты");
  if (!b.options[i]) throw new GameError("Такого варианта нет");
  if (b.options[i].authors.includes(id)) throw new GameError("Это ваше собственное враньё");
  if (a.type === "pick") {
    if (b.picks[id] !== undefined) throw new GameError("Ответ уже принят");
    b.picks[id] = i; b.pickedAt = now; return;
  }
  if (a.type === "laugh") {
    if (b.picks[id] === undefined) throw new GameError("Сначала найдите правду");
    if (b.laughs[id] !== undefined) throw new GameError("Смешинка уже отправлена");
    b.laughs[id] = i; return;
  }
  throw new GameError("Неизвестная команда");
}

export function viewBluff(r: Room, me: string | undefined): BluffView | null {
  const b = r.bluff;
  if (!b?.deck.length || r.phase === "lobby") return null;
  const f = fact(b), P = r.phase, live = (ids: string[]) => ids.filter((id) => r.players.some((p) => p.id === id));
  const by = (i: number) => live(Object.keys(b.picks).filter((id) => b.picks[id] === i));
  const list = ["hunt", "drum", "unmask", "truth"].includes(P), play = list || P === "fact" || P === "write";
  const cur = P === "unmask" ? b.queue[b.step] : -1, tr = P === "truth" ? b.options.findIndex((o) => o.truth) : -1;
  const best = (k: keyof Stat) => {
    const m = Math.max(0, ...r.players.map((p) => b.stats[p.id]?.[k] ?? 0));
    return m ? { n: m, names: r.players.filter((p) => b.stats[p.id]?.[k] === m).map((p) => p.name) } : null;
  };
  return {
    n: b.n + 1, total: b.deck.length, double: isLast(b),
    fact: play ? f.p : "", ask: play ? f.ask : "",
    options: list ? b.options.map((o, i) => ({ id: "k" + i, text: o.text })) : [],
    done: live(Object.keys(P === "fact" || P === "write" ? b.lies : list ? b.picks : {})),
    unmask: cur >= 0 ? { id: "k" + cur, text: b.options[cur].text, authors: live(b.options[cur].authors), house: !b.options[cur].authors.length, by: by(cur), step: b.step + 1, steps: b.queue.length } : null,
    truth: tr >= 0 ? { text: b.options[tr].text, why: f.why, by: by(tr), lies: b.options.filter((o) => !o.truth && o.authors.length).map((o) => ({ text: o.text, authors: live(o.authors), fooled: by(b.options.indexOf(o)).length, laughs: Object.values(b.laughs).filter((x) => x === b.options.indexOf(o)).length })) } : null,
    awards: P === "truth" ? b.awards : {},
    titles: P === "final" ? { liar: best("fooled"), sleuth: best("found"), funny: best("laughs") } : null,
    me: me && play ? {
      lie: b.lies[me] ?? null, own: list ? b.options.flatMap((o, i) => (o.authors.includes(me) ? ["k" + i] : [])) : [],
      pick: b.picks[me] === undefined ? null : "k" + b.picks[me], laugh: b.laughs[me] === undefined ? null : "k" + b.laughs[me],
    } : null,
  };
}
