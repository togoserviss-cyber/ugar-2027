import "server-only";
import { randomBytes } from "crypto";
import { voiceFor } from "./names";
import { changed, live } from "./store";
import { ABC, CATS, SECTORS, type Edits, type Kind, type Phase, type View, type Word } from "./types";
import { line } from "./voice";
import { WORDS } from "./words";

export class GameError extends Error {}
const no = (m: string): never => { throw new GameError(m); };
const MAX = 8, MIN = 3, SPIN = 5600, THINK = 60e3, PICKS = 4, BONUS = 500, EACH = 100, SUPER = 2000;
const GIFTS: { t: string; d: number | "x2" }[] = [
  { t: "Банка солёных огурцов", d: 300 }, { t: "Последний мандарин", d: 500 }, { t: "Право не мыть посуду", d: 700 },
  { t: "Пульт от телевизора на весь вечер", d: 1000 }, { t: "Удвоение очков раунда", d: "x2" }, { t: "Тапочки с характером", d: 400 },
];
type Player = { id: string; token: string | null; name: string; color: number; round: number; total: number; wins: number; played: boolean; seen: number; voice: string[]; gifts: string[] };
type Task = Word & { open: boolean[] };
export type Room = {
  code: string; hostToken: string; seq: number; touched: number; phase: Phase; deadline: number | null; players: Player[];
  stage: { kind: Kind; title: string } | null; line: string[]; turn: string | null; task: Task | null; letters: string[]; picks: string[];
  spin: { id: number; rot: number; ms: number; at: number; sector: number | null }; worth: number; before: Phase;
  msg: string; flash: View["flash"]; attempt: View["attempt"]; result: View["result"]; history: (NonNullable<View["history"]>[number] & { kind: Kind })[];
  cue: { id: number; k: string }; say: { id: number; clips: string[] }; music: boolean; voice: boolean; volume: number; tvSeen: number;
  cat: number; edits: Edits; done: string[]; step: number; undo: string[];
};
type Cmd = Record<string, unknown>;
const key = () => randomBytes(16).toString("hex");
export const norm = (s: string) => s.toUpperCase().replace(/Ё/g, "Е");
const only = (s: string) => norm(s).replace(/[^А-Я]/g, "");
const isL = (c: string) => /[А-ЯЁ]/.test(c);

export function newRoom(code: string, edits: unknown): Room {
  return { code, hostToken: key(), seq: 0, touched: Date.now(), phase: "lobby", deadline: null, players: [], stage: null, line: [], turn: null, task: null, letters: [], picks: [],
    spin: { id: 0, rot: 0, ms: 0, at: 0, sector: null }, worth: 0, before: "turn", msg: "", flash: null, attempt: null, result: null, history: [],
    cue: { id: 0, k: "" }, say: { id: 0, clips: [] }, music: true, voice: true, volume: 80, tvSeen: 0, cat: -1, edits: cleanEdits(edits), done: [], step: 0, undo: [] };
}
const P = (r: Room, id: unknown) => r.players.find((p) => p.id === id) ?? no("Такого игрока нет");
const say = (r: Room, ...c: (string | string[])[]) => { r.say = { id: r.say.id + 1, clips: c.flat() }; };
const cue = (r: Room, k: string) => { r.cue = { id: r.cue.id + 1, k }; };
function go(r: Room, phase: Phase, ms: number | null = null) { r.phase = phase; r.step++; r.deadline = ms ? Date.now() + ms : null; }
function later(r: Room, ms: number, f: () => void) {
  const s = r.step;
  setTimeout(() => { if (live(r.code) !== r || r.step !== s) return; try { f(); changed(r); } catch (e) { console.error(e); } }, ms);
}
function add(r: Room, p: Player, d: number, total = false) { if (total) p.total += d; else p.round += d; if (d) r.flash = { n: (r.flash?.n ?? 0) + 1, id: p.id, d }; }

// ——— Слова ———
function word(x: Cmd): { w: string; h: string; c: number } {
  const w = String(x.w ?? "").toUpperCase().replace(/[–—]/g, "-").replace(/\s+/g, " ").trim(), h = String(x.h ?? "").replace(/[\p{C}<>]/gu, "").trim().slice(0, 160), c = Number(x.c);
  if (!/^[А-ЯЁ]+(?:[ -][А-ЯЁ]+)*$/.test(w)) no("Слово пишите русскими буквами, без цифр и знаков");
  if (w.length > 30 || w.split(" ").some((z) => z.length > 16)) no("Слишком длинно: до 16 букв в слове и до 30 всего");
  if (only(w).length < 3) no("Нужно хотя бы три буквы");
  if (!h) no("Добавьте подсказку");
  return { w, h, c: Number.isInteger(c) && c >= 0 && c < CATS.length ? c : CATS.length - 1 };
}
export function cleanEdits(x: unknown): Edits {
  const e = (x && typeof x === "object" ? x : {}) as Partial<Edits>, o: Edits = { add: [], edit: {}, off: [] }, known = new Set(WORDS.map((w) => w.id));
  const t = (f: () => void) => { try { f(); } catch { /* испорченную запись пропускаем */ } };
  if (Array.isArray(e.add)) for (const a of e.add.slice(0, 500)) t(() => { if (/^own-[a-z0-9]{4,16}$/.test(String(a.id))) o.add.push({ id: a.id, ...word(a as unknown as Cmd), own: true }); });
  if (e.edit && typeof e.edit === "object") for (const [id, a] of Object.entries(e.edit)) if (known.has(id)) t(() => { o.edit[id] = word(a as unknown as Cmd); });
  if (Array.isArray(e.off)) o.off = e.off.filter((i) => known.has(i));
  return o;
}
export function allWords(r: Room): Word[] { return [...r.edits.add, ...WORDS.filter((w) => !r.edits.off.includes(w.id)).map((w) => ({ ...w, ...r.edits.edit[w.id] }))]; }
const fresh = (r: Room) => allWords(r).filter((w) => (r.cat < 0 || w.c === r.cat) && !r.done.includes(w.id));
function setTask(r: Room, w?: Word) {
  if (!w) {
    let a = fresh(r);
    if (!a.length) { const ids = new Set(allWords(r).filter((x) => r.cat < 0 || x.c === r.cat).map((x) => x.id)); r.done = r.done.filter((i) => !ids.has(i) || i === r.task?.id); a = fresh(r); }
    if (!a.length) a = allWords(r).filter((x) => r.cat < 0 || x.c === r.cat);
    if (!a.length) no("В этой категории нет слов. Добавьте своё или выберите другую");
    w = a[Math.floor(Math.random() * a.length)];
  }
  if (!r.done.includes(w.id)) r.done.push(w.id);
  r.task = { ...w, open: [...w.w].map((c) => !isL(c)) }; r.letters = []; r.picks = []; r.attempt = null; r.worth = 0;
}
const closed = (t: Task) => t.open.filter((o) => !o).length;
/** Открывает букву везде, где она есть. Возвращает, сколько клеток открылось. */
function reveal(r: Room, l: string) {
  const t = r.task!; let n = 0;
  [...t.w].forEach((c, i) => { if (norm(c) === l && !t.open[i]) { t.open[i] = true; n++; } });
  if (!r.letters.includes(l)) r.letters.push(l);
  return n;
}

// ——— Игроки ———
function addPlayer(r: Room, raw: unknown, local: boolean) {
  const name = String(raw ?? "").replace(/[\p{C}<>]/gu, "").replace(/\s+/g, " ").trim().slice(0, 16);
  if (!name) no("Напишите имя");
  if (r.phase === "final") no("Игра закончилась. Войти можно в следующую");
  if (r.players.length >= MAX) no("Все восемь мест заняты");
  if (r.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) no("Такое имя уже есть. Добавьте букву или цифру");
  const color = Array.from({ length: MAX }, (_, i) => i).find((i) => !r.players.some((p) => p.color === i)) ?? 0;
  const p: Player = { id: randomBytes(4).toString("hex"), token: local ? null : key(), name, color, round: 0, total: 0, wins: 0, played: false, seen: Date.now(), voice: [], gifts: [] };
  r.players.push(p);
  voiceFor(name).then((v) => { p.voice = v; if (r.phase === "lobby" && r.players.includes(p)) { say(r, v.length ? v : line("guest"), line("joined")); changed(r); } }).catch((e) => console.error("Имя:", e));
  return p;
}
export function join(r: Room, raw: unknown) { const p = addPlayer(r, raw, false); changed(r); return { token: p.token, id: p.id }; }
/** После восстановления партии голоса ников надо сделать заново. */
export function revoice(r: Room) { for (const p of r.players) if (p.voice.some((v) => v.startsWith("/api/"))) { p.voice = []; void voiceFor(p.name).then((v) => { p.voice = v; }); } }

// ——— Раунды ———
const best = (a: Player[]) => [...a].sort((x, y) => y.total - x.total);
function plan(r: Room): { kind: Kind; title: string; line: string[] } | null {
  const q = r.history.filter((h) => h.kind === "q"), wins = [...new Set(q.map((h) => h.winner).filter((w): w is string => !!w && r.players.some((p) => p.id === w)))];
  if (r.history.some((h) => h.kind === "final")) return null;
  const rest = r.players.filter((p) => !p.played);
  if (q.length < 2 || rest.length) {
    const l = rest.slice(0, 3), pool = best(r.players.filter((p) => !l.includes(p)));
    for (const p of [...pool.filter((x) => !wins.includes(x.id)), ...pool.filter((x) => wins.includes(x.id))]) if (l.length < 3) l.push(p);
    return { kind: "q", title: `Раунд ${q.length + 1}`, line: l.map((p) => p.id) };
  }
  const l = [...wins]; for (const p of best(r.players)) if (l.length < 2 && !l.includes(p.id)) l.push(p.id);
  return { kind: "final", title: "Финал", line: l };
}
const superFor = (r: Room) => { const f = [...r.history].reverse().find((h) => h.kind === "final" && h.winner && r.players.some((p) => p.id === h.winner)); return f?.winner ?? best(r.players)[0]?.id ?? null; };
function intro(r: Room, kind: Kind, title: string, l: string[]) {
  for (const p of r.players) p.round = 0;
  r.stage = { kind, title }; r.line = l; r.turn = null; r.result = null; r.msg = ""; r.flash = null; setTask(r);
  go(r, "intro"); cue(r, "intro"); say(r, line(kind));
}
function begin(r: Room) {
  if (!r.line.length) no("Отметьте хотя бы одного участника");
  for (const id of r.line) P(r, id).played = true;
  r.turn = r.line[0];
  if (r.stage!.kind === "super") { go(r, "pick"); r.msg = `Выберите ${PICKS} буквы`; say(r, line("task")); return; }
  turn(r, r.line[0], "", line("task"));
}
const nm = (r: Room, id: string | null) => r.players.find((p) => p.id === id)?.voice ?? [];
function turn(r: Room, id: string, msg: string, ...pre: (string | string[])[]) {
  r.turn = id; r.worth = 0; go(r, "turn"); r.msg = msg;
  const v = nm(r, id); say(r, ...pre, ...(v.length ? [line("turn"), v] : []));
}
function pass(r: Room, msg: string, ...pre: string[]) {
  const i = r.line.indexOf(r.turn!); turn(r, r.line[(i + 1) % r.line.length], msg, ...pre);
}
function finishRound(r: Room, winner: string | null, ...pre: (string | string[])[]) {
  r.task!.open = r.task!.open.map(() => true);
  const rows = r.line.map((id) => { const p = P(r, id); p.total += p.round; return { id, d: p.round }; }).sort((a, b) => b.d - a.d);
  if (winner) P(r, winner).wins++;
  for (const p of r.players) p.round = 0;
  r.result = { winner, rows }; r.history.push({ title: r.stage!.title, kind: r.stage!.kind, winner }); r.turn = null; r.worth = 0;
  go(r, "round"); cue(r, winner ? "win" : "open"); say(r, ...pre, ...(winner && nm(r, winner).length ? [line("winner"), nm(r, winner)] : []));
}
function finishSuper(r: Room, ok: boolean) {
  const p = P(r, r.turn); r.task!.open = r.task!.open.map(() => true);
  if (ok) { add(r, p, SUPER, true); p.wins++; }
  r.result = { winner: ok ? p.id : null, rows: [{ id: p.id, d: ok ? SUPER : 0 }], solo: true }; r.history.push({ title: r.stage!.title, kind: "super", winner: ok ? p.id : null }); r.turn = null;
  go(r, "round"); cue(r, ok ? "win" : "lose"); say(r, line(ok ? "superok" : "superno"));
}
function end(r: Room) {
  for (const p of r.players) { p.total += r.phase === "round" ? 0 : p.round; p.round = 0; }
  r.turn = null; r.task = null; r.stage = null; go(r, "final"); cue(r, "final"); const t = best(r.players);
  say(r, line("end"), t[1] && t[0].total === t[1].total ? [line("tie")] : nm(r, t[0]?.id).length ? [line("champ"), ...nm(r, t[0].id)] : [], line("bye"));
}

// ——— Барабан и буквы ———
function roll(r: Room, sector: number, ms: number) {
  const step = 360 / SECTORS.length, jitter = (Math.random() - 0.5) * step * 0.7, goal = (((-sector * step + jitter) % 360) + 360) % 360, full = ms > 3000 ? 5 + Math.floor(Math.random() * 2) : 1;
  const base = Math.ceil(r.spin.rot / 360) * 360;
  r.spin = { id: r.spin.id + 1, rot: base + full * 360 + goal, ms, at: Date.now(), sector }; r.worth = 0;
  go(r, "spin"); r.msg = "Барабан вращается"; cue(r, "spin"); if (ms > 3000) say(r, line("spin")); else say(r);
  later(r, ms + 250, () => land(r, sector));
}
function land(r: Room, i: number) {
  const s = SECTORS[i], p = P(r, r.turn);
  if (s.k === "b") { const had = p.round; add(r, p, -had); cue(r, "bankrupt"); return pass(r, had ? `Банкрот! ${p.name} теряет ${had}` : `Банкрот! Но у ${p.name} и терять нечего`, line("bankrupt")); }
  if (s.k === "s") { cue(r, "bad"); return pass(r, `${p.name} пропускает ход`, line("skip")); }
  if (s.k === "prize") { go(r, "prize"); cue(r, "prize"); r.msg = "Приз или играем?"; return say(r, line("prize")); }
  r.worth = s.n;
  if (s.k === "plus") { go(r, "plus"); cue(r, "prize"); r.msg = "Откройте любую клетку"; return say(r, line("plus")); }
  if (s.k === "k1") { add(r, p, 1000); cue(r, "prize"); } else cue(r, "land");
  go(r, "letter"); r.msg = s.k === "k1" ? "+1000! И ещё 100 за букву" : `${s.n} очков за букву`; say(r, line(s.k === "k1" ? "p1000" : "p" + s.n));
}
function scored(r: Room, l: string, n: number) {
  const p = P(r, r.turn), d = r.worth * n; add(r, p, d); cue(r, "yes");
  const call = line("L" + l);
  if (!closed(r.task!)) { r.msg = `${p.name} открывает последнюю букву`; return finishRound(r, p.id, call, line("yes")); }
  r.worth = 0; go(r, "turn"); r.msg = `«${l}»: ${n > 1 ? `${n} раза, ` : ""}+${d}. ${p.name} ходит ещё раз`; if (n > 4) r.msg = r.msg.replace("раза", "раз"); say(r, call, line("yes"));
}
function letter(r: Room, raw: unknown) {
  const l = norm(String(raw ?? "")); if (!ABC.includes(l)) no("Нужна одна русская буква");
  if (r.letters.includes(l) || r.picks.includes(l)) no(`Букву «${l}» уже называли`);
  if (r.phase === "pick") {
    r.picks.push(l); cue(r, "land"); r.msg = `Буквы: ${r.picks.join(", ")}`; say(r, line("L" + l)); if (r.picks.length < PICKS) return;
    go(r, "pick"); later(r, 1500, () => { for (const x of r.picks) reveal(r, x); cue(r, "yes"); if (!closed(r.task!)) return finishSuper(r, true); go(r, "think", THINK); r.msg = "Минута на размышление"; say(r, line("think")); think(r); });
    return;
  }
  if (r.phase !== "letter") no("Сначала вращайте барабан");
  const n = reveal(r, l);
  if (n) return scored(r, l, n);
  cue(r, "no"); pass(r, `Буквы «${l}» нет`, line("L" + l), line("no"));
}
const think = (r: Room) => later(r, Math.max(0, r.deadline! - Date.now()), () => finishSuper(r, false));
function answer(r: Room, ok: boolean, text: string) {
  r.attempt = text ? { text: text.toUpperCase().slice(0, 32), ok } : null;
  if (r.phase === "think") { if (ok) finishSuper(r, true); else { cue(r, "no"); r.msg = "Нет, не то. Время ещё идёт!"; } return; }
  const p = P(r, r.turn);
  if (ok) { const d = BONUS + EACH * closed(r.task!); add(r, p, d); r.msg = `${p.name} угадывает слово! +${d}`; return finishRound(r, p.id, line("right")); }
  cue(r, "no"); pass(r, text ? `«${r.attempt!.text}» — неверно` : `${p.name} не угадывает слово`, line("wrong"));
}
/** Ход игрока. Его может сделать сам игрок с телефона или ведущий за него. */
function play(r: Room, b: Cmd): boolean {
  switch (b.type) {
    case "spin": if (r.phase !== "turn") no("Сейчас вращать нельзя"); r.attempt = null; roll(r, Math.floor(Math.random() * SECTORS.length), SPIN); return true;
    case "letter": if (r.phase === "pick" && r.picks.length >= PICKS) no("Буквы уже выбраны"); letter(r, b.l); return true;
    case "cell": {
      const i = Number(b.i), t = r.task; if (r.phase !== "plus") no("Сейчас клетку открыть нельзя"); if (!t || !Number.isInteger(i) || i < 0 || i >= t.open.length || t.open[i]) no("Выберите закрытую клетку");
      const l = norm([...t!.w][i]); scored(r, l, reveal(r, l)); return true;
    }
    case "gift": case "nogift": {
      if (r.phase !== "prize") no("Сейчас приза нет"); const p = P(r, r.turn);
      if (b.type === "nogift") { go(r, "turn"); r.msg = `${p.name} играет дальше`; say(r, line("noprize")); return true; }
      const k = b.n === undefined ? Math.floor(Math.random() * GIFTS.length) : Number(b.n), g = GIFTS[k] ?? no("Нет такого приза"), d = g.d === "x2" ? Math.max(300, p.round) : g.d;
      p.gifts.push(g.t); add(r, p, d); go(r, "turn"); cue(r, "gift"); r.msg = `${g.t}: +${d}. Ещё один ход`; say(r, line("gift")); return true;
    }
    case "say": if (r.phase !== "turn" && r.phase !== "letter") no("Сейчас слово назвать нельзя"); r.before = r.phase; r.attempt = null; go(r, "word"); r.msg = "Называет слово целиком"; say(r, line("say")); return true;
    case "back": if (r.phase !== "word") no("Отменять нечего"); go(r, r.before); r.msg = r.before === "letter" ? `${r.worth} очков за букву` : ""; say(r); return true;
    case "word": {
      if (r.phase !== "word" && r.phase !== "think") no("Сейчас слово назвать нельзя");
      const t = String(b.text ?? "").trim(); if (!only(t)) no("Напишите слово русскими буквами"); answer(r, only(t) === only(r.task!.w), t); return true;
    }
  }
  return false;
}
const GAME = new Set(["spin", "letter", "cell", "gift", "nogift", "say", "word", "right", "wrong", "turn", "sector", "open", "score", "reveal", "task", "restart", "skip", "start", "next", "begin", "end", "remove", "minute"]);
/** Снимок партии перед каждым действием, чтобы ведущий мог вернуть всё назад. */
function snap(r: Room) {
  const { undo, hostToken, seq, touched, say: s, cue: c, music, voice, volume, tvSeen, cat, edits, step, spin, code, ...keep } = r; void [undo, hostToken, seq, touched, s, c, music, voice, volume, tvSeen, cat, edits, step, code];
  return JSON.stringify({ ...keep, spin: { sector: spin.sector } });
}
function guarded(r: Room, b: Cmd, f: () => void) {
  if (!GAME.has(String(b.type))) return f();
  const s = snap(r); f(); r.undo.push(s); if (r.undo.length > 15) r.undo.shift();
}
function back(r: Room) {
  const s = r.undo.pop(); if (!s) return no("Отменять нечего");
  const o = JSON.parse(s) as Room, had = new Map(o.players.map((p) => [p.id, p])), now = r.players;
  // Кто вошёл после снимка, остаётся; кого убрали, возвращается.
  const players = [...o.players.map((p) => ({ ...p, seen: now.find((x) => x.id === p.id)?.seen ?? 0, voice: now.find((x) => x.id === p.id)?.voice ?? p.voice })), ...now.filter((p) => !had.has(p.id))];
  const spin = r.spin; Object.assign(r, o, { players, spin: { ...spin, ms: 0 } });
  r.step++; r.deadline = null; if (r.phase === "spin") r.phase = "turn"; if (r.phase === "think") { r.deadline = Date.now() + THINK; think(r); }
  if (r.phase === "pick" && r.picks.length >= PICKS) r.picks.pop();
  if (r.phase === "turn" && !r.msg) r.msg = "Ведущий вернул ход"; say(r); cue(r, "");
}

// ——— Телефон игрока ———
export function act(r: Room, token: string | null, b: Cmd) {
  const p = r.players.find((x) => x.token && x.token === token) ?? no("Вас нет в этой игре. Войдите заново");
  p.seen = Date.now(); if (r.turn !== p.id) no("Сейчас не ваш ход");
  if (b.type === "gift") b = { type: "gift" }; // приз игроку достаётся случайный
  guarded(r, b, () => { if (!play(r, b)) no("Неизвестная кнопка"); }); changed(r);
}

// ——— Пульт ведущего ———
export function host(r: Room, b: Cmd) { guarded(r, b, () => { if (!(r.turn && play(r, b))) command(r, b); }); changed(r); }
function command(r: Room, b: Cmd) {
  const inGame = ["turn", "spin", "letter", "plus", "prize", "word"].includes(r.phase), inSuper = r.phase === "pick" || r.phase === "think";
  const need = () => { if (!inGame) no("Сейчас раунд не идёт"); };
  switch (b.type) {
    case "start": { if (r.phase !== "lobby") no("Игра уже идёт"); if (r.players.length < MIN) no("Нужно хотя бы три игрока"); const n = plan(r)!; intro(r, n.kind, n.title, n.line); break; }
    case "begin": if (r.phase !== "intro") no("Раунд уже идёт"); begin(r); break;
    case "next": {
      if (r.phase !== "round" && r.phase !== "intro") no("Сначала закончите раунд");
      if (b.kind === "extra") intro(r, "extra", `Дополнительный раунд ${r.history.filter((h) => h.kind === "extra").length + 1}`, r.players.map((p) => p.id));
      else if (b.kind === "super") intro(r, "super", "Суперигра", [superFor(r) ?? no("Нет игроков")]);
      else { const n = plan(r) ?? no("Обычные раунды закончились"); intro(r, n.kind, n.title, n.line); } break;
    }
    case "skip": {
      if (!inGame && !inSuper && r.phase !== "intro") no("Пропускать нечего");
      for (const id of r.line) P(r, id).played = true; for (const p of r.players) p.round = 0;
      r.history.push({ title: r.stage!.title, kind: r.stage!.kind, winner: null }); r.task!.open = r.task!.open.map(() => true); r.result = { winner: null, rows: r.line.map((id) => ({ id, d: 0 })) }; r.turn = null; r.msg = "Раунд пропущен"; go(r, "round"); cue(r, "open"); say(r); break;
    }
    case "add": addPlayer(r, b.name, true); break;
    case "remove": {
      const p = P(r, b.player), i = r.line.indexOf(p.id);
      if (r.phase !== "lobby" && r.players.length <= 1) no("Это последний игрок");
      if (i >= 0 && r.phase !== "round" && r.line.length === 1) no("Он единственный в этом раунде. Сначала пропустите раунд");
      const next = r.line[(i + 1) % r.line.length], his = r.turn === p.id;
      r.players = r.players.filter((x) => x !== p); r.line = r.line.filter((x) => x !== p.id);
      if (r.result) r.result = { ...r.result, winner: r.result.winner === p.id ? null : r.result.winner, rows: r.result.rows.filter((x) => x.id !== p.id) };
      if (his) turn(r, next, `${p.name} выходит из игры`); break;
    }
    case "move": {
      const p = P(r, b.player), d = b.d === -1 ? -1 : 1, sw = <T,>(a: T[], i: number) => { const j = i + d; if (i >= 0 && j >= 0 && j < a.length) [a[i], a[j]] = [a[j], a[i]]; };
      if (r.phase === "lobby") sw(r.players, r.players.indexOf(p)); else sw(r.line, r.line.indexOf(p.id)); break;
    }
    case "line": {
      if (r.phase !== "intro") no("Состав меняют до начала раунда"); const p = P(r, b.player);
      if (r.stage!.kind === "super") r.line = [p.id]; else r.line = r.line.includes(p.id) ? r.line.filter((x) => x !== p.id) : [...r.line, p.id]; break;
    }
    case "turn": { need(); const p = P(r, b.player); if (!r.line.includes(p.id)) no("Он не играет в этом раунде"); turn(r, p.id, `Ход переходит: ${p.name}`); break; }
    case "sector": { need(); if (r.phase === "word") no("Сначала закончите со словом"); const i = Number(b.n); if (!SECTORS[i]) no("Нет такого сектора"); roll(r, i, 1600); break; }
    case "open": {
      if (!inGame && r.phase !== "think") no("Сейчас открывать нечего"); const l = norm(String(b.l ?? "")); if (!ABC.includes(l)) no("Нужна одна русская буква"); if (r.letters.includes(l)) no(`Букву «${l}» уже называли`);
      const n = reveal(r, l); cue(r, n ? "yes" : "no"); r.msg = n ? `Ведущий открывает «${l}»` : `Буквы «${l}» нет`; say(r, line("L" + l), line(n ? "yes" : "no").slice(0));
      if (!closed(r.task!)) { if (r.phase === "think") finishSuper(r, true); else finishRound(r, null, line("reveal")); } break;
    }
    case "right": case "wrong": if (!inGame && r.phase !== "think") no("Сейчас никто не отвечает"); if (r.phase === "spin") no("Дождитесь остановки барабана"); answer(r, b.type === "right", ""); break;
    case "reveal": if (r.phase === "think" || r.phase === "pick") { finishSuper(r, false); break; } need(); r.msg = "Слово открывает ведущий"; finishRound(r, null, line("reveal")); break;
    case "minute": if (r.phase !== "think") no("Время сейчас не идёт"); r.step++; r.deadline = Math.max(Date.now(), r.deadline!) + THINK; think(r); break;
    case "score": {
      const p = P(r, b.player), d = Math.round(Number(b.delta)); if (!Number.isFinite(d) || !d || Math.abs(d) > 20000) no("Напишите число до 20 000");
      add(r, p, d, !(inGame && r.line.includes(p.id))); break;
    }
    case "cat": { const c = Number(b.c); if (!Number.isInteger(c) || c < -1 || c >= CATS.length) no("Нет такой категории"); r.cat = c; if (r.phase === "intro") setTask(r); break; }
    case "task": {
      if (!inGame && r.phase !== "intro" && r.phase !== "pick") no("Сейчас задание не поменять");
      const w = b.id === undefined ? undefined : allWords(r).find((x) => x.id === b.id) ?? no("Такого слова нет"); setTask(r, w);
      if (inGame) turn(r, r.turn!, "Новое задание", line("task")); else if (r.phase === "pick") r.msg = `Выберите ${PICKS} буквы`; break;
    }
    case "restart": if (!inGame && !inSuper) no("Раунд ещё не начался"); for (const p of r.players) p.round = 0; setTask(r); begin(r); break;
    case "end": if (r.phase === "lobby" || r.phase === "final") no("Игра сейчас не идёт"); end(r); break;
    case "undo": back(r); break;
    case "again":
      if (r.phase !== "final") no("Сначала закончите игру"); for (const p of r.players) Object.assign(p, { round: 0, total: 0, wins: 0, played: false, gifts: [] });
      r.history = []; r.undo = []; r.result = null; r.line = []; r.letters = []; r.flash = null; r.msg = ""; go(r, "lobby"); say(r); break;
    case "edits": r.edits = cleanEdits(b.edits); break;
    case "music": r.music = !!b.value; break;
    case "voice": r.voice = !!b.value; break;
    case "volume": r.volume = Math.max(0, Math.min(100, Math.round(Number(b.value) || 0))); break;
    default: no("Сейчас эта кнопка не работает");
  }
}

// ——— Что видит каждый экран ———
export function view(r: Room, token: string | null, tv: boolean): View {
  const now = Date.now(), host = token === r.hostToken, me = r.players.find((p) => p.token && p.token === token) ?? null, t = r.task, shown = r.phase !== "intro" && r.phase !== "lobby";
  if (me) me.seen = now; if (tv) r.tvSeen = now;
  return {
    code: r.code, seq: r.seq, phase: r.phase, now, deadline: r.deadline, stage: r.stage, line: r.line, turn: r.turn,
    players: r.players.map((p) => ({ id: p.id, name: p.name, color: p.color, round: p.round, total: p.total, wins: p.wins, online: !p.token || now - p.seen < 15e3, local: !p.token, gifts: p.gifts })),
    // Закрытые буквы на телевизор и телефоны не отправляются вообще. До начала раунда там видна только категория.
    task: t ? { cells: shown ? [...t.w].map((c, i) => ({ c: t.open[i] && c !== " " ? c : null, gap: c === " " })) : [], hint: shown ? t.h : "", cat: CATS[t.c], letters: shown ? only(t.w).length : 0 } : null,
    used: r.letters.map((l) => ({ l, hit: !!t && norm(t.w).includes(l) })), picks: r.picks,
    spin: { id: r.spin.id, rot: r.spin.rot, ms: Math.max(0, r.spin.ms - (now - r.spin.at)), sector: r.phase === "spin" ? null : r.spin.sector }, worth: r.worth,
    msg: r.msg, flash: r.flash, attempt: r.attempt, result: r.result, history: r.history.map(({ title, winner }) => ({ title, winner })),
    cue: r.cue, say: tv || host ? r.say : { id: 0, clips: [] }, music: r.music, voice: r.voice, volume: r.volume, tv: now - r.tvSeen < 12e3, cat: r.cat,
    me: me ? { id: me.id, name: me.name } : null,
    host: host ? { answer: t?.w ?? null, canUndo: r.undo.length > 0, gifts: GIFTS.map((g) => `${g.t} (${g.d === "x2" ? "×2" : "+" + g.d})`), next: r.phase === "round" ? plan(r) : null, superFor: r.players.length ? superFor(r) : null, wordsLeft: fresh(r).length } : null,
  };
}
