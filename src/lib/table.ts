import "server-only";
import { GameError, enter, mix, online, pick, points, ranked, say, talk, type Room } from "./engine";
import { EVENTS, ROLES, T, TASKS, WORDS, type EventKey, type RoleKey, type TaskKey } from "./tabletext";
import type { Phase, TableView } from "./types";

// ИГРА «ПОСЛЕДНИЙ ЗА СТОЛОМ». Роли, деньги, сделки и голоса живут только здесь. Экран получает лишь то, что ему положено.

const SEATS = 6, START = 1000, MISSION = 600, UNION = 200, STAB = 250, TASK = 300, TRAP = 150, TRUST = 50;
/** Этапы в секундах. В сумме ровно 35 минут вместе с церемонией. */
const SEC: Partial<Record<Phase, number>> = { "t-roles": 240, "t-deal": 360, "t-task": 360, "t-env": 420, "t-talk": 150, "t-vote": 75, "t-mark": 75, "t-last": 240, "t-show": 120 };
const OPEN: Phase[] = ["t-deal", "t-task", "t-env", "t-talk", "t-last"]; // когда можно торговаться
const NEVENTS = 4;

type Offer = { id: number; from: string; to: string; kind: "money" | "venture" | "union"; give: number; want: number; note: string; at: number };
type Venture = { id: number; a: string; b: string; stake: number; pick: Record<string, "honest" | "betray"> };
type Deal = { from: string; to: string; net: number; undone: boolean };
type Move = { k: "safe" | "risk" | "strike"; to?: string };
type Ev = { k: EventKey; from: number; who: string[]; choice: Record<string, string>; result: string | null };
type Log = { n: number; text: string; tone: "good" | "bad" | "info" };
export type Table = {
  seats: string[]; role: Record<string, RoleKey>; money: Record<string, number>; shown: Record<string, number>;
  used: string[]; shield: string[]; double: string[]; accuse: Record<string, string>; ready: string[];
  offers: Offer[]; ventures: Venture[]; unions: [string, string][]; deals: Deal[]; partners: Record<string, string[]>; pairs: string[]; ventured: string[];
  tasks: Record<string, { k: TaskKey; done: boolean; n: string[] }>; traps: Record<string, { to: string; word: string; state: "on" | "asked" | "yes" | "no" }>;
  queue: EventKey[]; ev: Ev | null; evs: number;
  crown: Record<string, string>; mark: Record<string, string>; result: { crown: string; mark: string; crowns: number; marks: number; shielded: boolean } | null;
  moves: Record<string, Move>; order: string[]; step: number; final: Record<string, { money: number; mission: boolean; unions: number; total: number }>;
  log: Record<string, Log[]>; feed: { id: number; text: string }[]; seq: number; warned: string; said: number; bot: Record<string, number>;
};
export const newTable = (): Table => ({ seats: [], role: {}, money: {}, shown: {}, used: [], shield: [], double: [], accuse: {}, ready: [], offers: [], ventures: [], unions: [], deals: [], partners: {}, pairs: [], ventured: [], tasks: {}, traps: {}, queue: [], ev: null, evs: 0, crown: {}, mark: {}, result: null, moves: {}, order: [], step: 0, final: {}, log: {}, feed: [], seq: 0, warned: "", said: 0, bot: {} });

const speed = (r: Room) => (r.settings.fast ? 0.25 : 1);
const ms = (r: Room, p: Phase) => SEC[p]! * 1000 * speed(r);
const nameOf = (r: Room, id: string) => r.players.find((p) => p.id === id)?.name ?? "игрок";
const pair = (a: string, b: string) => [a, b].sort().join("+");
const richest = (t: Table, m = t.money) => t.seats.reduce((a, b) => (m[b] > m[a] ? b : a));
const poorest = (t: Table) => t.seats.reduce((a, b) => (t.money[b] < t.money[a] ? b : a));
const allies = (t: Table, id: string) => t.unions.filter((u) => u.includes(id)).map((u) => (u[0] === id ? u[1] : u[0]));
const frozen = (t: Table, id: string) => t.ev?.k === "leader" && !t.ev.result && t.ev.who.includes(id);

function note(t: Table, id: string, text: string, tone: Log["tone"] = "info") { (t.log[id] ??= []).unshift({ n: ++t.seq, text, tone }); t.log[id].length = Math.min(t.log[id].length, 12); }
function feed(t: Table, text: string) { t.feed.unshift({ id: ++t.seq, text }); t.feed.length = Math.min(t.feed.length, 4); }
/** Забирает сколько есть, но не больше n: в минус не уходит никто. */
function take(t: Table, id: string, n: number) { const x = Math.min(t.money[id], n); t.money[id] -= x; return x; }
const give = (t: Table, id: string, n: number) => { t.money[id] += n; };
/** Короткая реплика между делом: не перебивает важное. */
function murmur(r: Room, lines: string[], now: number) { const t = r.table!; if (now - t.said < 14000 * speed(r) + 6000) return; t.said = now; say(r, pick(lines)); }
function speak(r: Room, text: string, now: number, parts = [text]) { r.table!.said = now; say(r, text, parts); }

// ───────── ход игры ─────────

function stage(r: Room, p: Phase, line: string, now: number) {
  const t = r.table!;
  settleVentures(r, now); t.offers = [];
  if (p !== "t-vote" && p !== "t-mark") t.shown = { ...t.money };
  t.ventured = []; t.warned = "";
  speak(r, line, now); enter(r, p, ms(r, p), now);
}

function begin(r: Room, now: number) {
  if (r.players.length !== SEATS) throw new GameError(`За столом должно быть ровно шесть игроков, сейчас ${r.players.length}`);
  const empty = r.players.filter((p) => !p.bot && !p.token);
  if (empty.length) throw new GameError(`Ещё не вошли с телефона: ${empty.map((p) => p.name).join(", ")}`);
  const t = (r.table = newTable()), roles = mix(Object.keys(ROLES) as RoleKey[]);
  t.seats = r.players.map((p) => p.id);
  t.seats.forEach((id, i) => { t.role[id] = roles[i]; t.money[id] = START; t.partners[id] = []; t.log[id] = []; });
  t.shown = { ...t.money };
  t.queue = mix(["pot", ...mix(["bonus", "swap", "leader", "bank", "revise"] as EventKey[]).slice(0, NEVENTS - 1)] as EventKey[]);
  stage(r, "t-roles", T.roles, now);
}

function dealTasks(t: Table) {
  // «Предай» и «сыграй честно» есть в каждой игре, остальное по случаю.
  const ks = mix(["honest", "traitor", ...mix(["earn", "gift", "ally", "refuse", "rich", "two"] as TaskKey[]).slice(0, 4)] as TaskKey[]), words = mix(WORDS), ring = mix(t.seats);
  const free = (id: string, k: TaskKey) => !(k === "rich" && id === richest(t)) && !(k === "ally" && allies(t, id).length >= 2);
  ks.forEach((k, i) => { if (!free(t.seats[i], k)) { const j = ks.findIndex((x, y) => free(t.seats[i], x) && free(t.seats[y], k)); if (j >= 0) [ks[i], ks[j]] = [ks[j], ks[i]]; else ks[i] = "two"; } });
  t.seats.forEach((id, i) => { t.tasks[id] = { k: ks[i], done: false, n: [] }; });
  ring.forEach((id, i) => { t.traps[id] = { to: ring[(i + 1) % ring.length], word: words[i], state: "on" }; });
}

export function advanceTable(r: Room, now: number) {
  const t = r.table!;
  switch (r.phase) {
    case "lobby": return begin(r, now);
    case "t-roles": return stage(r, "t-deal", T.deal, now);
    case "t-deal": stage(r, "t-task", T.task, now); return dealTasks(t);
    case "t-task": return stage(r, "t-env", T.env, now);
    case "t-env": if (t.ev && !t.ev.result) closeEvent(r, now); t.ev = null; return stage(r, "t-talk", T.talk, now);
    case "t-talk": return stage(r, "t-vote", T.vote, now);
    case "t-vote": return countVotes(r, now);
    case "t-mark": return stage(r, "t-last", T.last, now);
    case "t-last": return finish(r, now);
    case "t-show":
      if (t.step < SEATS - 1) { t.step++; return unmask(r, now); }
      speak(r, T.suspense, now); return enter(r, "suspense", Math.max(9000, talk(r, 9000)), now);
    case "suspense": {
      for (const p of r.players) if (t.final[p.id]) p.score = t.final[p.id].total;
      const w = ranked(r)[0];
      speak(r, `Последний за столом: ${w.name}! ${points(w.score)}! ${T.final.replace("Вот он, последний за столом! ", "")}`, now, [T.final]);
      return enter(r, "final", null, now);
    }
  }
}

function countVotes(r: Room, now: number) {
  const t = r.table!, count = (v: Record<string, string>) => { const c: Record<string, number> = {}; for (const [id, to] of Object.entries(v)) c[to] = (c[to] ?? 0) + (t.double.includes(id) ? 2 : 1); return c; };
  const cr = count(t.crown), mk = count(t.mark), top = (c: Record<string, number>, better: (a: string, b: string) => boolean) => t.seats.reduce((a, b) => ((c[b] ?? 0) > (c[a] ?? 0) || ((c[b] ?? 0) === (c[a] ?? 0) && better(b, a)) ? b : a));
  // При равенстве корону получает тот, кто беднее, а метку тот, кто богаче.
  const crown = top(cr, (a, b) => t.money[a] < t.money[b]), mark = top(mk, (a, b) => t.money[a] > t.money[b]), shielded = t.shield.includes(mark);
  t.result = { crown, mark, crowns: cr[crown] ?? 0, marks: mk[mark] ?? 0, shielded };
  give(t, crown, 400); note(t, crown, "Корона ваша: +400", "good");
  if (shielded) note(t, mark, "Чёрная метка сгорела: вас защитила неприкосновенность", "good");
  else note(t, mark, `Чёрная метка: −${take(t, mark, 300)}. В финале вы не можете предлагать сделки, только принимать`, "bad");
  feed(t, "Голосование окончено");
  speak(r, shielded ? `${T.mark} ${T.shield}` : T.mark, now, shielded ? [T.mark, T.shield] : [T.mark]);
  t.shown = { ...t.money }; enter(r, "t-mark", ms(r, "t-mark"), now);
}

function finish(r: Room, now: number) {
  const t = r.table!;
  settleVentures(r, now); t.offers = [];
  for (const id of t.seats) {
    const m = t.moves[id];
    if (m?.k === "safe") { give(t, id, 100); note(t, id, "Сейф: +100", "good"); }
    if (m?.k === "risk") { if (Math.random() < 0.5) { give(t, id, 400); note(t, id, "Ва-банк удался: +400", "good"); } else note(t, id, `Ва-банк провалился: −${take(t, id, 300)}`, "bad"); }
  }
  for (const id of t.seats) { const m = t.moves[id]; if (m?.k !== "strike") continue; if (t.shield.includes(m.to!)) note(t, id, `${nameOf(r, m.to!)} под защитой, удар не прошёл`, "bad"); else { note(t, m.to!, `По вам нанесли удар: −${take(t, m.to!, 200)}`, "bad"); note(t, id, `Удар по игроку ${nameOf(r, m.to!)} прошёл`, "good"); } }
  for (const id of t.seats) { const mission = goal(r, id).done, unions = allies(t, id).length; t.final[id] = { money: t.money[id], mission, unions, total: t.money[id] + (mission ? MISSION : 0) + unions * UNION }; }
  t.shown = { ...t.money }; t.order = mix(t.seats); t.step = 0;
  const first = pick(t.final[t.order[0]].mission ? T.done : T.fail);
  speak(r, `${T.show} ${first}`, now, [T.show, first]); enter(r, "t-show", Math.max(ms(r, "t-show") / SEATS, talk(r, 9000)), now);
  t.warned = "show";
}
function unmask(r: Room, now: number) {
  const t = r.table!;
  speak(r, pick(t.final[t.order[t.step]].mission ? T.done : T.fail), now);
  enter(r, "t-show", ms(r, "t-show") / SEATS, now);
}

/** Личная миссия: выполнена ли и что осталось. */
function goal(r: Room, id: string): { done: boolean; progress: string } {
  const t = r.table!, k = t.role[id];
  switch (k) {
    case "diplomat": { const n = allies(t, id).length; return { done: n >= 2, progress: `Союзов: ${n} из 2` }; }
    case "banker": { const best = Math.max(...t.seats.map((x) => t.money[x])); return { done: t.money[id] === best, progress: "Станет известно в финале" }; }
    case "detective": return { done: !!t.accuse[id] && t.role[t.accuse[id]] === "thief", progress: t.accuse[id] ? `Вы обвинили игрока ${nameOf(r, t.accuse[id])}` : "Обвинение ещё не предъявлено" };
    case "thief": return { done: t.used.includes(id) && !!t.result && t.result.mark !== id, progress: `${t.used.includes(id) ? "Кража совершена" : "Кражи ещё не было"}${t.result ? (t.result.mark === id ? ", но метка ваша" : ", метки избежали") : ""}` };
    case "lawyer": { const n = t.partners[id].length; return { done: n >= 4, progress: `Партнёров: ${n} из 4` }; }
    case "cardinal": return { done: !!t.result && t.mark[id] === t.result.mark, progress: t.result ? (t.mark[id] === t.result.mark ? "Метка ушла туда, куда вы хотели" : "Метка ушла не туда") : "Решится на голосовании" };
  }
}

// ───────── сделки ─────────

function done(r: Room, id: string, k: TaskKey) {
  const t = r.table!, x = t.tasks[id];
  if (r.phase !== "t-task" || !x || x.done || x.k !== k) return;
  x.done = true; give(t, id, TASK); note(t, id, `Тайное задание выполнено: +${TASK}`, "good"); feed(t, "Кто-то выполнил тайное задание");
}
function partner(r: Room, a: string, b: string) {
  const t = r.table!;
  for (const [x, y] of [[a, b], [b, a]]) {
    if (!t.partners[x].includes(y)) t.partners[x].push(y);
    if (y === richest(t, t.shown)) done(r, x, "rich");
    const q = t.tasks[x]; if (r.phase === "t-task" && q && !q.n.includes(y)) { q.n.push(y); if (q.n.length >= 2) done(r, x, "two"); }
  }
}
function trust(t: Table, a: string, b: string) {
  if (t.pairs.includes(pair(a, b))) return;
  t.pairs.push(pair(a, b));
  for (const x of [a, b]) { give(t, x, TRUST); note(t, x, `Первое соглашение между вами: банк дарит +${TRUST}`, "good"); }
}

function accept(r: Room, o: Offer) {
  const t = r.table!, { from, to } = o, A = nameOf(r, from), B = nameOf(r, to);
  if (frozen(t, from) || frozen(t, to)) throw new GameError("Сделки лидера сейчас заморожены");
  if (o.kind === "union") {
    if (allies(t, to).length >= 2) throw new GameError("У вас уже два союза, больше нельзя");
    if (allies(t, from).length >= 2) throw new GameError(`${A} уже в двух союзах`);
    if (allies(t, to).includes(from)) throw new GameError("Вы уже союзники");
    t.unions.push([from, to]); note(t, from, `${B} теперь ваш союзник`, "good"); note(t, to, `${A} теперь ваш союзник`, "good"); feed(t, "За столом заключён новый союз");
    trust(t, from, to); done(r, from, "ally"); done(r, to, "ally"); return;
  }
  if (t.money[from] < o.give) throw new GameError(`У игрока ${A} уже нет таких денег`);
  if (t.money[to] < o.want) throw new GameError("У вас не хватает денег");
  if (o.kind === "venture") {
    if (t.ventured.includes(pair(from, to))) throw new GameError("Вы уже вели общее дело на этом этапе");
    t.ventured.push(pair(from, to));
    take(t, from, o.give); take(t, to, o.give);
    t.ventures.push({ id: ++t.seq, a: from, b: to, stake: o.give, pick: {} });
    note(t, from, `${B} соглашается на общее дело. Решайте: честно или предать`); note(t, to, `Общее дело с игроком ${A} началось. Решайте: честно или предать`);
    feed(t, "Двое начали общее дело"); trust(t, from, to); partner(r, from, to); return;
  }
  take(t, from, o.give); take(t, to, o.want); give(t, to, o.give); give(t, from, o.want);
  t.deals.push({ from, to, net: o.give - o.want, undone: false });
  note(t, from, `${B} принимает сделку: ${sum(o.want - o.give)}`, "good"); note(t, to, `Сделка с игроком ${A}: ${sum(o.give - o.want)}`, "good");
  feed(t, "Заключена денежная сделка"); trust(t, from, to); partner(r, from, to);
  if (o.want - o.give >= 100) done(r, from, "earn"); if (o.give - o.want >= 100) done(r, to, "earn");
  if (o.want === 0 && o.give >= 100) done(r, from, "gift"); if (o.give === 0 && o.want >= 100) done(r, to, "gift");
}
const sum = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "без доплаты");

function settle(r: Room, v: Venture, now: number) {
  const t = r.table!, a = v.pick[v.a] ?? "honest", b = v.pick[v.b] ?? "honest", s = v.stake;
  t.ventures = t.ventures.filter((x) => x !== v);
  const pay = (id: string, other: string, me: string, his: string) => {
    const got = me === "honest" && his === "honest" ? s * 1.5 : me === "betray" && his === "honest" ? s * 2 : me === "betray" ? s * 0.5 : 0;
    give(t, id, got);
    const n = nameOf(r, other), d = sum(got - s);
    note(t, id, me === "honest" ? (his === "honest" ? `Общее дело с игроком ${n}: оба честны, ${d}` : `${n} предаёт вас! ${d}`) : his === "honest" ? `Вы предали игрока ${n}: ${d}` : `Вы и ${n} предали друг друга: ${d}`, got > s ? "good" : "bad");
  };
  pay(v.a, v.b, a, b); pay(v.b, v.a, b, a);
  if (a === "honest" && b === "honest") { done(r, v.a, "honest"); done(r, v.b, "honest"); feed(t, "Общее дело принесло прибыль обоим"); }
  else { if (a !== b) done(r, a === "betray" ? v.a : v.b, "traitor"); feed(t, "В общем деле случилось предательство"); murmur(r, T.betray, now); }
}
function settleVentures(r: Room, now: number) { for (const v of [...r.table!.ventures]) settle(r, v, now); }

// ───────── чёрный конверт ─────────

const evLen = (r: Room) => (SEC["t-env"]! * 1000 * speed(r)) / NEVENTS;
function openEvent(r: Room, k: EventKey, now: number) {
  const t = r.table!, lead = richest(t), poor = poorest(t);
  const who = k === "bonus" ? [pick(t.seats.filter((x) => x !== lead))] : k === "swap" ? [poor] : k === "leader" ? [lead] : k === "bank" ? mix(t.seats).slice(0, 2) : k === "revise" ? t.seats.filter((id) => lastDeal(t, id)) : [...t.seats];
  t.ev = { k, from: now, who, choice: {}, result: null }; t.evs++;
  if (k === "bonus") { give(t, who[0], 300); note(t, who[0], "Тайный благодетель прислал вам +300. Не улыбайтесь!", "good"); }
  if (k === "leader") { const x = take(t, lead, 150); note(t, lead, `Охота на лидера: −${x}, ваши сделки заморожены`, "bad"); for (const id of t.seats) if (id !== lead) { give(t, id, Math.round(x / 5)); note(t, id, `Лидер заплатил вам +${Math.round(x / 5)}`, "good"); } }
  feed(t, `Чёрный конверт: ${EVENTS[k].title}`); speak(r, T[k], now);
}
const lastDeal = (t: Table, id: string) => [...t.deals].reverse().find((d) => (d.from === id || d.to === id) && !d.undone && d.net !== 0);

function closeEvent(r: Room, now: number) {
  const t = r.table!, e = t.ev!, c = e.choice;
  let line = "";
  if (e.k === "swap") {
    const p = e.who[0], to = c[p], x = to && to !== "no" ? Math.min(400, Math.floor((t.money[to] - t.money[p]) / 20) * 10) : 0;
    if (x > 0) { take(t, to, x); give(t, p, x); note(t, p, `Передел с игроком ${nameOf(r, to)}: +${x}`, "good"); note(t, to, `Передел! ${nameOf(r, p)} забирает у вас ${x}`, "bad"); }
    e.result = x > 0 ? `${nameOf(r, p)} забирает ${x} у игрока ${nameOf(r, to)}` : `${nameOf(r, p)} никого не трогает`; line = x > 0 ? T.swapYes : T.swapNo;
  } else if (e.k === "bank") {
    const yes = e.who.filter((id) => c[id] === "yes");
    for (const id of yes) { give(t, id, 300); note(t, id, "Вы взяли деньги банка: +300", "good"); for (const x of t.seats) if (x !== id) note(t, x, `Кто-то взял деньги банка: −${take(t, x, 60)}`, "bad"); }
    e.result = yes.length ? `Деньги взяли: ${yes.length}. Остальные заплатили` : "Оба отказались"; line = yes.length ? T.bankYes : T.bankNo;
  } else if (e.k === "revise") {
    let n = 0;
    for (const id of e.who.filter((x) => c[x] === "yes")) {
      const d = lastDeal(t, id); if (!d) continue;
      const [src, dst] = d.net > 0 ? [d.to, d.from] : [d.from, d.to], x = take(t, src, Math.abs(d.net));
      d.undone = true; n++; give(t, dst, x); note(t, src, `Сделка отменена, вы вернули ${x}`, "bad"); note(t, dst, `Сделка отменена, вам вернули ${x}`, "good");
    }
    e.result = n ? `Отменено сделок: ${n}` : "Все сделки остались в силе"; line = T.reviseEnd;
  } else if (e.k === "pot") {
    const g = t.seats.filter((id) => c[id] === "grab");
    for (const id of t.seats) {
      if (!g.length) { give(t, id, 250); note(t, id, "Поделились все: +250", "good"); }
      else if (g.length > 2) note(t, id, `Слишком много жадных: −${take(t, id, 100)}`, "bad");
      else if (g.includes(id)) { give(t, id, 400); note(t, id, "Вы забрали из котла +400", "good"); } else note(t, id, "Котёл забрали жадные. Вам ничего", "bad");
    }
    e.result = !g.length ? "Поделились все: каждому по 250" : g.length > 2 ? `Жадных: ${g.length}. Все потеряли по 100` : `Жадных: ${g.length}. Они забрали по 400`; line = !g.length ? T.potAll : g.length > 2 ? T.potMany : T.potFew;
  } else e.result = e.k === "bonus" ? "Имя счастливчика останется тайной" : "Сделки лидера снова открыты";
  if (e.k !== "bonus") feed(t, e.result);
  if (line) speak(r, line, now);
}

/** Организатор может вскрыть лишний конверт сам. */
export function extraEvent(r: Room, now: number) {
  const t = r.table!;
  if (r.phase !== "t-env") throw new GameError("Конверты открывают только на четвёртом этапе");
  if (t.ev && !t.ev.result) throw new GameError("Сначала закончится текущее событие");
  openEvent(r, pick((Object.keys(EVENTS) as EventKey[]).filter((k) => k !== t.ev?.k)), now);
}

// ───────── время и боты ─────────

export function shiftTable(r: Room, d: number) { const t = r.table; if (!t) return; for (const o of t.offers) o.at += d; if (t.ev) t.ev.from += d; for (const k in t.bot) t.bot[k] += d; t.said += d; }

export function tickTable(r: Room, now: number) {
  const t = r.table;
  if (!t?.seats.length || !r.phase.startsWith("t-")) return;
  const left = (r.deadline ?? now) - now, sc = speed(r);
  t.offers = t.offers.filter((o) => { const old = now - o.at > 100000 * Math.max(sc, 0.5); if (old) note(t, o.from, `${nameOf(r, o.to)}: предложение осталось без ответа`); return !old; });
  if (r.phase === "t-roles") {
    const wait = r.players.filter((p) => p.bot || online(p, now));
    if (now - r.started > Math.max(20000, r.speech.ms * 0.9) && wait.some((p) => !p.bot) && wait.every((p) => p.bot || t.ready.includes(p.id))) r.deadline = Math.min(r.deadline!, now + 1500);
  }
  if (OPEN.includes(r.phase) && sc === 1) {
    if (left < 60000 && left > 50000 && t.warned === "") { t.warned = "m"; murmur(r, T.minute, now); }
    if (left < 11000 && left > 8000 && t.warned !== "ten") { t.warned = "ten"; speak(r, T.ten, now); }
  }
  if (r.phase === "t-env") {
    const L = evLen(r), intro = Math.min(16000, L * 0.2);
    if (t.ev && !t.ev.result) {
      const need = t.ev.k === "bonus" || t.ev.k === "leader" ? [] : t.ev.who, el = now - t.ev.from;
      if (el > L * 0.68 || (need.length && el > 12000 * Math.max(sc, 0.6) && need.every((id) => t.ev!.choice[id])) || (t.ev.k === "revise" && !need.length && el > 12000)) closeEvent(r, now);
    } else if (t.queue.length && now - r.started > intro + (NEVENTS - t.queue.length) * ((L * NEVENTS - intro) / NEVENTS)) openEvent(r, t.queue.shift()!, now);
  }
  if (r.phase === "t-vote") { const wait = r.players.filter((p) => p.bot || online(p, now)); if (now - r.started > 8000 && wait.length && wait.every((p) => t.crown[p.id] && t.mark[p.id])) r.deadline = Math.min(r.deadline!, now + 1200); }
  for (const p of r.players) if (p.bot && t.seats.includes(p.id) && now > (t.bot[p.id] ?? 0)) {
    const first = t.bot[p.id] === undefined;
    t.bot[p.id] = now + (5000 + Math.random() * 9000) * Math.max(sc, 0.4);
    if (!first) try { botMove(r, p.id, now); } catch (e) { if (!(e instanceof GameError)) throw e; }
  }
}

function botMove(r: Room, id: string, now: number) {
  const t = r.table!, act = (a: Record<string, unknown>) => playTable(r, id, a), others = t.seats.filter((x) => x !== id), R = Math.random;
  for (const v of t.ventures) if ((v.a === id || v.b === id) && !v.pick[id]) return act({ type: "venture", id: v.id, value: R() < 0.32 ? "betray" : "honest" });
  const hunt = Object.entries(t.traps).find(([, x]) => x.to === id && x.state === "asked");
  if (hunt) return act({ type: "trapAnswer", value: R() < 0.7 });
  if (t.ev && !t.ev.result && t.ev.who.includes(id) && !t.ev.choice[id] && !["bonus", "leader"].includes(t.ev.k)) return act({ type: "choose", value: t.ev.k === "swap" ? richest(t) : t.ev.k === "pot" ? (R() < 0.3 ? "grab" : "share") : R() < 0.5 ? "yes" : "no" });
  if (r.phase === "t-vote") { const m = mix(others); return act({ type: "ballot", crown: allies(t, id)[0] ?? m[0], mark: m.find((x) => x !== (allies(t, id)[0] ?? m[0])) }); }
  if (!OPEN.includes(r.phase)) return;
  const inc = t.offers.find((o) => o.to === id && now - o.at > 2500);
  if (inc) { const ok = inc.kind === "union" ? allies(t, id).length < 2 && R() < 0.8 : inc.kind === "venture" ? t.money[id] >= inc.give && R() < 0.75 : t.money[id] >= inc.want && (inc.want <= inc.give || (inc.want - inc.give <= 150 && R() < 0.4)); return act({ type: ok ? "accept" : "decline", id: inc.id }); }
  if (r.phase === "t-last" && !t.moves[id] && R() < 0.5) return act({ type: "move", value: pick(["safe", "risk", "strike"]), to: pick(others) });
  if (!t.used.includes(id) && R() < 0.12) return act({ type: "ability", to: pick(others) });
  if (t.role[id] === "detective" && !t.accuse[id] && r.phase === "t-last") return act({ type: "accuse", to: pick(others) });
  if (R() < 0.45 && !t.offers.some((o) => o.from === id)) {
    const to = pick(others), k = pick(["money", "venture", "venture", "union"] as const);
    if (k === "union") act({ type: "offer", kind: "union", to }); else if (k === "venture") act({ type: "offer", kind: "venture", to, give: pick([100, 200]) });
    else { const g = pick([0, 50, 100]); act({ type: "offer", kind: "money", to, give: g, want: g ? pick([0, 50]) : pick([50, 100]), note: pick(["Голосуй не против меня", "Дружба дороже", "Потом сочтёмся", ""]) }); }
  }
}

// ───────── действия игроков ─────────

export function playTable(r: Room, id: string, a: Record<string, unknown>) {
  const t = r.table!, now = Date.now(), P = r.phase;
  if (!t?.seats.includes(id) || !P.startsWith("t-")) throw new GameError("Сейчас этого сделать нельзя");
  if (r.pausedAt) throw new GameError("Игра на паузе");
  const open = () => { if (!OPEN.includes(P)) throw new GameError("Сейчас сделки закрыты"); if (frozen(t, id)) throw new GameError("Ваши сделки заморожены до конца события"); };
  const other = (v: unknown) => { const x = String(v); if (x === id || !t.seats.includes(x)) throw new GameError("Выберите другого игрока"); return x; };
  const cash = (v: unknown) => { const n = Number(v ?? 0); if (!Number.isInteger(n) || n < 0 || n > 5000 || n % 50) throw new GameError("Сумма должна делиться на 50"); return n; };
  switch (a.type) {
    case "ready": if (P === "t-roles" && !t.ready.includes(id)) t.ready.push(id); return;
    case "offer": {
      open();
      const to = other(a.to), kind = a.kind === "union" ? "union" : a.kind === "venture" ? "venture" : "money";
      if (P === "t-last" && t.result?.mark === id && !t.result.shielded) throw new GameError("С чёрной меткой нельзя предлагать сделки. Но принимать можно");
      if (t.offers.filter((o) => o.from === id).length >= 3) throw new GameError("У вас уже три предложения без ответа");
      if (t.offers.some((o) => o.from === id && o.to === to && o.kind === kind)) throw new GameError("Такое предложение этому игроку уже отправлено");
      let g = 0, w = 0;
      if (kind === "union") { if (allies(t, id).includes(to)) throw new GameError("Вы уже союзники"); if (allies(t, id).length >= 2) throw new GameError("У вас уже два союза, больше нельзя"); }
      else {
        g = cash(a.give); w = kind === "venture" ? g : cash(a.want);
        if (kind === "venture" && ![100, 200, 300].includes(g)) throw new GameError("Вклад в общее дело: 100, 200 или 300");
        if (kind === "venture" && t.ventured.includes(pair(id, to))) throw new GameError("С этим игроком вы уже вели общее дело на этом этапе");
        if (!g && !w) throw new GameError("Укажите сумму");
        if (g > t.money[id]) throw new GameError("У вас нет таких денег");
      }
      const text = String(a.note ?? "").replace(/[\p{C}<>]/gu, "").replace(/\s+/g, " ").trim().slice(0, 60);
      t.offers.push({ id: ++t.seq, from: id, to, kind, give: g, want: w, note: text, at: now }); return;
    }
    case "accept": case "decline": case "cancel": {
      const o = t.offers.find((x) => x.id === Number(a.id) && (a.type === "cancel" ? x.from : x.to) === id);
      if (!o) throw new GameError("Этого предложения уже нет");
      if (a.type === "accept") { open(); accept(r, o); }
      t.offers = t.offers.filter((x) => x !== o);
      if (a.type === "decline") { note(t, o.from, `${nameOf(r, id)} отклоняет предложение`, "bad"); feed(t, "Кто-то получил отказ"); const q = t.tasks[id]; if (P === "t-task" && q?.k === "refuse") { q.n.push(String(o.id)); if (q.n.length >= 2) done(r, id, "refuse"); } }
      return;
    }
    case "venture": {
      const v = t.ventures.find((x) => x.id === Number(a.id) && (x.a === id || x.b === id));
      if (!v) throw new GameError("Это дело уже закончено");
      if (v.pick[id]) throw new GameError("Вы уже решили");
      v.pick[id] = a.value === "betray" ? "betray" : "honest";
      if (v.pick[v.a] && v.pick[v.b]) settle(r, v, now); return;
    }
    case "stab": {
      open(); const to = other(a.to);
      if (!allies(t, id).includes(to)) throw new GameError("Это не ваш союзник");
      t.unions = t.unions.filter((u) => !(u.includes(id) && u.includes(to)));
      const x = take(t, to, STAB); give(t, id, x); note(t, id, `Вы предали союзника: +${x}`, "good"); note(t, to, `${nameOf(r, id)} разрывает союз и забирает у вас ${x}`, "bad");
      feed(t, "Один из союзов разорван"); murmur(r, T.broken, now); return;
    }
    case "ability": {
      if (!OPEN.includes(P)) throw new GameError("Способность доступна со второго этапа");
      if (t.used.includes(id)) throw new GameError("Способность уже использована");
      const k = t.role[id], to = ROLES[k].target ? other(a.to) : "";
      if (k === "cardinal" && t.result) throw new GameError("Голосование уже прошло");
      t.used.push(id);
      if (k === "diplomat") { give(t, id, 150); give(t, to, 150); note(t, id, "Дар послов: +150", "good"); note(t, to, `${nameOf(r, id)} делает вам подарок: +150`, "good"); }
      if (k === "banker") { const x = Math.min(250, Math.round((t.money[id] * 0.15) / 10) * 10); give(t, id, x); note(t, id, `Проценты: +${x}`, "good"); }
      if (k === "detective") note(t, id, `Досье. ${nameOf(r, to)}: ${ROLES[t.role[to]].name}. ${ROLES[t.role[to]].mission}`);
      if (k === "thief") { if (t.shield.includes(to)) note(t, id, `${nameOf(r, to)} под защитой, кража сорвалась`, "bad"); else { const x = take(t, to, 200); give(t, id, x); note(t, id, `Кража у игрока ${nameOf(r, to)}: +${x}`, "good"); note(t, to, `У вас украли ${x}! Кто, неизвестно`, "bad"); feed(t, "У кого-то пропали деньги"); murmur(r, T.stolen, now); } }
      if (k === "lawyer") { t.shield.push(id); note(t, id, "Неприкосновенность включена до конца игры", "good"); }
      if (k === "cardinal") { t.double.push(id); note(t, id, "Ваш голос будет считаться за два", "good"); }
      return;
    }
    case "accuse": if (t.role[id] !== "detective") throw new GameError("Обвинять может только Детектив"); if (!OPEN.includes(P)) throw new GameError("Сейчас нельзя"); if (t.accuse[id]) throw new GameError("Обвинение уже предъявлено"); t.accuse[id] = other(a.to); note(t, id, `Вы обвинили игрока ${nameOf(r, t.accuse[id])}. Ответ узнаете в финале`); return;
    case "trap": { const x = t.traps[id]; if (P !== "t-task" || x?.state !== "on") throw new GameError("Ловушка сейчас не работает"); x.state = "asked"; return; }
    case "trapAnswer": {
      const e = Object.entries(t.traps).find(([, x]) => x.to === id && x.state === "asked"); if (!e) throw new GameError("Вопроса уже нет");
      e[1].state = a.value === true ? "yes" : "no";
      if (a.value === true) { give(t, e[0], TRAP); note(t, e[0], `${nameOf(r, id)} признаёт: слово прозвучало. +${TRAP}`, "good"); feed(t, "Кто-то попался в словесную ловушку"); } else { e[1].state = "on"; note(t, e[0], `${nameOf(r, id)} говорит, что этого не было. Попробуйте ещё`, "bad"); }
      return;
    }
    case "choose": {
      const e = t.ev; if (P !== "t-env" || !e || e.result || !e.who.includes(id)) throw new GameError("Решать уже нечего");
      if (e.choice[id]) throw new GameError("Вы уже решили");
      const v = String(a.value), ok = e.k === "swap" ? v === "no" || (v !== id && t.seats.includes(v)) : e.k === "pot" ? ["share", "grab"].includes(v) : ["bank", "revise"].includes(e.k) && ["yes", "no"].includes(v);
      if (!ok) throw new GameError("Такого варианта нет");
      e.choice[id] = v; return;
    }
    case "ballot": {
      if (P !== "t-vote") throw new GameError("Голосование закрыто"); if (t.crown[id]) throw new GameError("Голос уже принят");
      const c = other(a.crown), m = other(a.mark); if (c === m) throw new GameError("Корона и метка должны достаться разным игрокам");
      t.crown[id] = c; t.mark[id] = m; return;
    }
    case "move": {
      if (P !== "t-last") throw new GameError("Последний ход сейчас закрыт"); if (t.moves[id]) throw new GameError("Ход уже сделан");
      const k = a.value === "strike" ? "strike" : a.value === "risk" ? "risk" : a.value === "safe" ? "safe" : null; if (!k) throw new GameError("Такого хода нет");
      t.moves[id] = k === "strike" ? { k, to: other(a.to) } : { k }; return;
    }
  }
  throw new GameError("Неизвестная команда");
}

// ───────── кто что видит ─────────

const STAGE: Partial<Record<Phase, [number, string]>> = { "t-roles": [1, "Тайные роли"], "t-deal": [2, "Первая сделка"], "t-task": [3, "Тайное задание"], "t-env": [4, "Чёрный конверт"], "t-talk": [5, "Большое голосование"], "t-vote": [5, "Большое голосование"], "t-mark": [5, "Большое голосование"], "t-last": [6, "Последний ход"], "t-show": [6, "Маски сняты"], suspense: [6, "Финал"], final: [6, "Финал"] };

export function viewTable(r: Room, me: string | undefined): TableView | null {
  const t = r.table, P = r.phase;
  if (!t?.seats.length || P === "lobby") return null;
  const mine = me && t.seats.includes(me) ? me : null, e = t.ev, show = P === "t-show", fin = P === "final", role = (id: string) => ({ name: ROLES[t.role[id]].name, emoji: ROLES[t.role[id]].emoji });
  const progress = P === "t-vote" ? Object.keys(t.crown) : P === "t-roles" ? t.ready : [];
  return {
    stage: STAGE[P]?.[0] ?? 1, title: STAGE[P]?.[1] ?? "", open: OPEN.includes(P),
    seats: t.seats.map((id) => ({ id, money: t.shown[id], lead: t.shown[id] === Math.max(...Object.values(t.shown)) && new Set(Object.values(t.shown)).size > 1 })),
    feed: t.feed, unions: t.unions.length, progress,
    event: e && P === "t-env" ? { n: t.evs, title: EVENTS[e.k].title, text: EVENTS[e.k].text, result: e.result, who: ["swap", "leader"].includes(e.k) ? e.who : [] } : null,
    result: t.result && P === "t-mark" ? t.result : null,
    unmask: show && t.step >= 0 ? (() => { const id = t.order[t.step], f = t.final[id]; return { id, n: t.step + 1, role: role(id), mission: ROLES[t.role[id]].mission, done: f.mission }; })() : null,
    final: fin ? ranked(r).map((p) => ({ id: p.id, name: p.name, hue: p.hue, role: role(p.id), ...t.final[p.id] })) : null,
    me: mine ? {
      money: t.money[mine], role: ROLES[t.role[mine]], key: t.role[mine], used: t.used.includes(mine), goal: { progress: goal(r, mine).progress, done: goal(r, mine).done && (show || fin || !["detective", "banker"].includes(t.role[mine])) }, accused: t.accuse[mine] ?? null, ready: t.ready.includes(mine),
      frozen: frozen(t, mine), marked: t.result?.mark === mine && !t.result.shielded, allies: allies(t, mine),
      inbox: t.offers.filter((o) => o.to === mine).map(({ id, from, kind, give: g, want, note: n }) => ({ id, who: from, kind, give: g, want, note: n })),
      outbox: t.offers.filter((o) => o.from === mine).map(({ id, to, kind, give: g, want, note: n }) => ({ id, who: to, kind, give: g, want, note: n })),
      ventures: t.ventures.filter((v) => v.a === mine || v.b === mine).map((v) => ({ id: v.id, who: v.a === mine ? v.b : v.a, stake: v.stake, pick: v.pick[mine] ?? null })),
      task: P === "t-task" && t.tasks[mine] ? { text: TASKS[t.tasks[mine].k], done: t.tasks[mine].done } : null,
      trap: P === "t-task" && t.traps[mine] ? t.traps[mine] : null,
      asked: P === "t-task" ? Object.values(t.traps).find((x) => x.to === mine && x.state === "asked")?.word ?? null : null,
      decide: P === "t-env" && e && !e.result && e.who.includes(mine) && !["bonus", "leader"].includes(e.k) ? { k: e.k, choice: e.choice[mine] ?? null, deal: e.k === "revise" ? (() => { const d = lastDeal(t, mine)!; const x = d.from === mine ? -d.net : d.net; return { who: d.from === mine ? d.to : d.from, net: x }; })() : null } : null,
      ballot: t.crown[mine] ? { crown: t.crown[mine], mark: t.mark[mine] } : null, move: t.moves[mine] ?? null, log: t.log[mine] ?? [],
    } : null,
  };
}
