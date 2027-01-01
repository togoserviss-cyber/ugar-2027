import "server-only";
import { randomBytes } from "crypto";
import { audioUrl, loadLib, songAt, type SetId } from "./library";
import { BOTS } from "./lines";
import { voiceFor } from "./names";
import { changed, live, rooms, watchers } from "./store";
import type { Phase, Play, Song, View } from "./types";
import { clip, line } from "./voice";

export class GameError extends Error {}
const no = (m: string): never => { throw new GameError(m); };
export const CATS = ["Русские хиты", "Мировые хиты", "90-е и 2000-е", "Кино и сериалы", "Угадай за 3 секунды", "Языки", "Песни из мультиков"];
export const VALUES = [100, 200, 300, 400, 500];
export const CELLS = CATS.length * VALUES.length;
const MAX = 8, ANSWER = 20e3, STEAL = 18e3, SONG = 14;

type Player = { id: string; token: string; name: string; color: number; score: number; right: number; wrong: number; picks: number; bot: boolean; seen: number; voice: string[] };
type Cell = { used: boolean; by: string | null; ok: boolean | null; broken?: boolean };
export type Room = {
  code: string; hostToken: string; owner: string; seq: number; touched: number; phase: Phase; deadline: number | null; set: SetId;
  players: Player[]; cells: Cell[]; chooser: string | null;
  cur: { i: number; song: Song; url: string; main: string | null; stealer: string | null; stealUsed: boolean; steal: { at: number; presses: { id: string; at: number }[] } | null; bot: boolean | null } | null;
  play: Play; last: View["last"]; say: { id: number; clips: string[] }; music: boolean; voice: boolean; volume: number; tvSeen: number; error: string | null;
  opened: number; undo: null | Pick<Room, "players" | "cells" | "phase" | "deadline" | "last" | "chooser" | "cur">; restored?: boolean; step: number; rest: number; since: number; turns?: boolean; first?: number;
};
const key = () => randomBytes(16).toString("hex");
const fresh = (): Cell[] => Array.from({ length: CELLS }, () => ({ used: false, by: null, ok: null }));
const clean = (s: unknown) => String(s ?? "").replace(/[\p{C}<>]/gu, "").replace(/\s+/g, " ").trim().slice(0, 16);

export function newRoom(code: string, owner: string): Room {
  return { code, hostToken: key(), owner, seq: 0, touched: Date.now(), phase: "lobby", deadline: null, set: "A", players: [], cells: fresh(), chooser: null, cur: null,
    play: { id: 0, mode: "clip", status: "stopped" }, last: null, say: { id: 0, clips: [] }, music: true, voice: true, volume: 80, tvSeen: 0, error: null, opened: 0, undo: null, step: 0, rest: 0, since: 0, turns: true, first: 0 };
}
const P = (r: Room, id: unknown) => r.players.find((p) => p.id === id) ?? no("Такого игрока нет");
const say = (r: Room, ...clips: (string | string[])[]) => { r.say = { id: r.say.id + 1, clips: clips.flat() }; };
const nm = (p: Player) => (p.voice.length ? p.voice : []);
const ready = (r: Room, i: number) => !r.cells[i].broken && !!songAt(r.owner, r.set, i);
const left = (r: Room) => r.cells.filter((c, i) => !c.used && ready(r, i)).length;
const top = (r: Room) => [...r.players].sort((a, b) => b.score - a.score || b.right - a.right);

/** Очередь: сначала те, кто отвечал реже, при равенстве — по кругу в порядке входа. Перехваты не считаются. */
const byTurn = (r: Room) => !(r.turns === false);
function queue(r: Room): Player[] {
  const n = r.players.length, at = new Map(r.players.map((p, i) => [p.id, (i - (r.first ?? 0) + n) % n]));
  return [...r.players].sort((a, b) => a.picks - b.picks || at.get(a.id)! - at.get(b.id)!);
}

// ——— Часы ———
/** Отложенное действие. Если ведущий уже ушёл дальше (сменился step), оно не сработает. */
function later(r: Room, ms: number, f: () => void) {
  const s = r.step;
  setTimeout(() => { if (live(r.code) !== r || r.step !== s) return; try { f(); changed(r); } catch (e) { if (!(e instanceof GameError)) console.error(e); } }, ms);
}
function go(r: Room, phase: Phase, ms: number | null = null) {
  r.phase = phase; r.step++; r.deadline = ms ? Date.now() + ms : null; r.error = null;
}
function sound(r: Room, mode: Play["mode"]) {
  r.play = { id: r.play.id + 1, mode, status: "playing" };
  r.rest = (mode === "song" ? SONG : r.cur!.song.len) * 1000 + (mode === "song" ? 800 : 400); watchEnd(r);
}
/** Когда фрагмент доиграл, пульт должен это увидеть. Пауза время не тратит. */
function watchEnd(r: Room) {
  const id = r.play.id, at = (r.since = Date.now());
  setTimeout(() => { if (live(r.code) === r && r.play.id === id && r.play.status === "playing" && r.since === at) { stop(r); changed(r); } }, r.rest);
}

// ——— Игроки ———
export async function join(r: Room, raw: unknown) {
  const name = clean(raw);
  if (!name) no("Напишите имя");
  const gate = () => {
    if (r.phase !== "lobby") no("Игра уже началась, список участников закрыт");
    if (r.players.length >= MAX) no("Все восемь мест заняты");
    if (r.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) no("Такое имя уже есть. Добавьте букву или цифру");
  };
  gate();
  const p = addPlayer(r, name, false);
  changed(r);
  voiceFor(name).then((v) => { p.voice = v; if (r.phase === "lobby" && r.players.includes(p)) say(r, v.length ? v : line("guest"), line("joined")); changed(r); }).catch((e) => console.error("Имя:", e));
  return { token: p.token, id: p.id };
}
function addPlayer(r: Room, name: string, bot: boolean): Player {
  const color = Array.from({ length: MAX }, (_, i) => i).find((i) => !r.players.some((p) => p.color === i)) ?? 0;
  const p: Player = { id: randomBytes(4).toString("hex"), token: key(), name, color, score: 0, right: 0, wrong: 0, picks: 0, bot, seen: Date.now(), voice: bot ? [clip(name + "!")] : [] };
  r.players.push(p); return p;
}

// ——— Ход игры ———
async function pick(r: Room, i: number) {
  if (r.phase !== "board") no("Сначала закончите текущую ячейку");
  if (!Number.isInteger(i) || i < 0 || i >= CELLS) no("Нет такой ячейки");
  if (r.cells[i].used) no("Эта ячейка уже сыграна");
  const song = songAt(r.owner, r.set, i);
  if (!song) no("Ячейка не подготовлена: добавьте песню в библиотеке");
  const step = r.step;
  let url: string | null = null, down = false;
  try { url = await audioUrl(song!); } catch { down = true; }
  if (r.step !== step || r.phase !== "board") no("Уже открыта другая ячейка");
  if (down) no("Музыкальный каталог не отвечает. Нажмите ячейку ещё раз");
  if (!url) { r.cells[i].broken = true; changed(r); no("У этой песни пропал отрывок. Выберите другую ячейку или замените песню"); }
  r.cur = { i, song: song!, url: url!, main: null, stealer: null, stealUsed: false, steal: null, bot: null };
  r.undo = null; r.last = null; r.play = { ...r.play, mode: "clip", status: "stopped" };
  const m = byTurn(r) ? queue(r)[0] : null;
  if (m) r.cur.main = m.id;
  go(r, m ? "ready" : "cell"); say(r, line("cat" + Math.floor(i / 5)), line("val" + (i % 5)), ...(m ? [line("choose"), nm(m)] : []));
}
function launch(r: Room) {
  const c = r.cur!; go(r, "play"); sound(r, "clip"); r.say = { id: r.say.id + 1, clips: [] };
  const m = P(r, c.main);
  if (m.bot) later(r, 3500 + Math.random() * 3000, () => mainSays(r, m, Math.random() < 0.7 ? "know" : "dunno"));
}
function mainSays(r: Room, p: Player, what: string) {
  const c = r.cur;
  if (!c || c.main !== p.id) no("Сейчас отвечает другой игрок");
  if (r.phase !== "play") no("Подождите, пока зазвучит музыка");
  if (what === "know") {
    stop(r); go(r, "answer", ANSWER); say(r, line("know")); if (p.bot) c!.bot = Math.random() < 0.6;
  } else if (what === "dunno") openSteal(r, line("dunno"));
  else if (what === "pass") { stop(r); go(r, "decide"); say(r, line("pass")); }
  else no("Неизвестная кнопка");
}
function stop(r: Room) { if (r.play.status !== "stopped") r.play = { ...r.play, status: "stopped" }; }
function openSteal(r: Room, intro?: string) {
  const c = r.cur!;
  if (c.stealUsed) no("Перехват в этой ячейке уже был");
  const rest = r.players.filter((p) => p.id !== c.main);
  c.stealUsed = true; c.stealer = null; c.bot = null; c.steal = { at: Date.now(), presses: [] };
  go(r, "steal", STEAL); sound(r, "clip"); say(r, intro ?? line("steal"));
  later(r, STEAL, () => { stop(r); go(r, "decide"); say(r, line("nobody")); });
  for (const p of rest) if (p.bot && Math.random() < 0.55) { const s = r.step; setTimeout(() => { if (r.step === s && live(r.code) === r) { press(r, p); changed(r); } }, 2500 + Math.random() * 6000); }
}
function press(r: Room, p: Player) {
  const c = r.cur;
  if (!c?.steal || c.main === p.id) no("Перехватывают остальные игроки");
  // После первого нажатия ещё секунду записываем остальных: ведущий увидит, кто на сколько отстал.
  const late = r.phase === "stealAnswer" && Date.now() - c!.steal!.presses[0].at < 1200;
  if (r.phase !== "steal" && !late) no("Перехват уже закрыт");
  if (c!.steal!.presses.some((x) => x.id === p.id)) return;
  c!.steal!.presses.push({ id: p.id, at: Date.now() });
  if (r.phase === "steal") { stop(r); give(r, p); }
}
function give(r: Room, p: Player) {
  const c = r.cur!; c.stealer = p.id; c.bot = p.bot ? Math.random() < 0.55 : null;
  go(r, "stealAnswer", ANSWER); say(r, line("caught"), nm(p));
}
function judge(r: Room, ok: boolean) {
  const c = r.cur!, steal = r.phase === "stealAnswer";
  if (r.phase !== "answer" && !steal) no("Сейчас никто не отвечает");
  const { players, cells, phase, deadline, last, chooser, cur } = r;
  r.undo = structuredClone({ players, cells, phase, deadline, last, chooser, cur });
  const p = P(r, steal ? c.stealer : c.main), v = VALUES[c.i % 5];
  const d = ok ? (steal ? v / 2 : v) : -v / 2;
  p.score += d; if (ok) { p.right++; if (!byTurn(r)) r.chooser = p.id; r.cells[c.i].by = p.id; } else p.wrong++;
  r.last = { id: p.id, delta: d, ok, n: (r.last?.n ?? r.seq) + 1 };
  if (ok) { say(r, line(steal ? "stealok" : "right")); reveal(r, true); }
  else { go(r, "decide"); say(r, line(steal ? "stealno" : "wrong")); }
}
function reveal(r: Room, ok: boolean) {
  const c = r.cur!; r.cells[c.i].used = true; r.cells[c.i].ok = ok;
  go(r, "reveal"); sound(r, "song"); r.opened++;
  if (!ok) say(r, line("reveal"));
}
function next(r: Room) {
  stop(r); r.cur = null; r.undo = null; const n = left(r);
  if (!n) return finish(r);
  go(r, "board"); if (byTurn(r)) r.chooser = queue(r)[0].id;
  const t = top(r), lead = t[0] && t[0].score > (t[1]?.score ?? 0) ? t[0] : null;
  if (n === 1) say(r, line("last1")); else if (n === 5) say(r, line("last5")); else if (r.opened === Math.floor(CELLS / 2)) say(r, line("half"));
  else if (lead && r.opened % 6 === 0) say(r, line("lead"), nm(lead)); else say(r, line("board"));
}
function finish(r: Room) {
  stop(r); r.cur = null; r.undo = null; r.last = null; go(r, "final"); const t = top(r);
  say(r, line("final"), t[1] && t[1].score === t[0].score && t[1].right === t[0].right ? [line("tie")] : [line("winner"), ...nm(t[0])], line("bye"));
}

// ——— Пульт ведущего ———
export async function host(r: Room, b: Record<string, unknown>) {
  const inCell = !!r.cur && ["cell", "ready", "play", "answer", "decide", "steal", "stealAnswer", "reveal"].includes(r.phase);
  switch (b.type) {
    case "start":
      if (r.phase !== "lobby") no("Игра уже идёт");
      if (r.players.length < 2) no("Нужно хотя бы два игрока");
      if (!left(r)) no("В наборе нет ни одной готовой песни");
      r.first = Math.floor(Math.random() * r.players.length); r.chooser = r.players[r.first].id; go(r, "board"); say(r, line("start"), byTurn(r) ? line("turns") : []); break;
    case "pick": await pick(r, Number(b.cell)); break;
    case "cancel": if (r.phase !== "cell" && r.phase !== "ready") no("Музыка уже прозвучала"); r.cur = null; go(r, "board"); say(r); break;
    case "choose": {
      if (r.phase !== "cell" && r.phase !== "ready") no("Сначала откройте ячейку");
      const p = P(r, b.player); r.cur!.main = p.id; go(r, "ready"); say(r, line("choose"), nm(p)); break;
    }
    case "play": if (r.phase !== "ready") no("Сначала выберите участника"); P(r, r.cur!.main).picks++; launch(r); break;
    case "pause": if (r.play.status !== "playing") no("Музыка сейчас не играет"); r.play = { ...r.play, status: "paused" }; r.rest = Math.max(300, r.rest - (Date.now() - r.since)); break;
    case "resume": if (r.play.status !== "paused") no("Музыка не на паузе"); r.play = { ...r.play, status: "playing" }; watchEnd(r); break;
    case "repeat": if (!inCell || r.phase === "cell" || r.phase === "ready") no("Пока нечего повторять"); sound(r, r.phase === "reveal" ? "song" : "clip"); r.say = { id: r.say.id + 1, clips: [] }; break;
    case "stop": stop(r); break;
    case "know": if (r.phase !== "play") no("Сейчас это нельзя"); mainSays(r, P(r, r.cur!.main), "know"); break;
    case "correct": judge(r, true); break;
    case "wrong": judge(r, false); break;
    case "steal": if (r.phase !== "decide" && r.phase !== "play") no("Перехват сейчас открыть нельзя"); openSteal(r); break;
    case "give": {
      const p = P(r, b.player);
      if (r.phase !== "stealAnswer" && r.phase !== "steal") no("Сейчас нет перехвата");
      if (p.id === r.cur!.main) no("Этот игрок уже отвечал");
      stop(r); give(r, p); break;
    }
    case "reveal": if (!inCell || ["cell", "ready", "reveal"].includes(r.phase)) no("Сейчас раскрывать нечего"); reveal(r, false); break;
    case "next": if (r.phase !== "reveal") no("Сначала раскройте песню"); next(r); break;
    case "undo": {
      if (!r.undo || (r.phase !== "reveal" && r.phase !== "decide")) no("Отменять нечего");
      const u = r.undo!; stop(r); r.opened = u.cells.filter((c) => c.used).length; Object.assign(r, u, { undo: null, step: r.step + 1, deadline: null }); say(r); break;
    }
    case "score": {
      const p = P(r, b.player), d = Math.round(Number(b.delta));
      if (!Number.isFinite(d) || !d || Math.abs(d) > 5000) no("Напишите число до 5000"); p.score += d; r.last = { id: p.id, delta: d, ok: d > 0, n: (r.last?.n ?? r.seq) + 1 }; r.undo = null; break;
    }
    case "finish": if (r.phase === "lobby" || r.phase === "final") no("Игра сейчас не идёт"); finish(r); break;
    case "restart":
      if (r.phase !== "final") no("Сначала закончите игру");
      r.set = r.set === "A" ? "B" : "A"; r.cells = fresh(); r.opened = 0; r.last = null; r.chooser = null; for (const p of r.players) Object.assign(p, { score: 0, right: 0, wrong: 0, picks: 0 }); go(r, "lobby"); say(r); break;
    case "set": if (r.phase !== "lobby") no("Набор меняют до начала игры"); if (b.value !== "A" && b.value !== "B") no("Нет такого набора"); r.set = b.value as SetId; break;
    case "kick": if (r.phase !== "lobby") no("После старта список участников не меняется"); P(r, b.player); r.players = r.players.filter((p) => p.id !== b.player); break;
    case "bots": {
      if (r.phase !== "lobby") no("Ботов добавляют до начала игры");
      let n = 0; for (const name of BOTS) if (n < 3 && r.players.length < MAX && !r.players.some((p) => p.name === name)) { addPlayer(r, name, true); n++; }
      if (!n) no("Больше ботов добавить нельзя"); break;
    }
    case "turns": r.turns = !!b.value; if (r.turns && r.phase === "board") r.chooser = queue(r)[0].id; break;
    case "music": r.music = !!b.value; break;
    case "voice": r.voice = !!b.value; break;
    case "volume": r.volume = Math.max(0, Math.min(100, Math.round(Number(b.value) || 0))); break;
    default: no("Неизвестная команда");
  }
  changed(r);
}
export function act(r: Room, token: string | null, b: Record<string, unknown>) {
  const p = r.players.find((x) => !x.bot && x.token === token) ?? no("Вас нет в этой игре. Войдите заново");
  p.seen = Date.now();
  if (b.type === "press") { if (r.phase !== "steal" && r.phase !== "stealAnswer") no("Перехват закрыт"); press(r, p); }
  else if (b.type === "know" || b.type === "dunno" || b.type === "pass") mainSays(r, p, b.type);
  else no("Неизвестная кнопка");
  changed(r);
}
/** Библиотеку поменяли: обновить доски всех комнат этого хозяина. */
export function libChanged(owner: string, cell?: number) {
  for (const r of rooms()) if (r.owner === owner) { if (cell !== undefined) r.cells[cell].broken = false; changed(r); }
}

// ——— Что видит каждый экран ———
export function view(r: Room, token: string | null, tv: boolean): View {
  const now = Date.now(), host = token === r.hostToken, me = r.players.find((p) => !p.bot && p.token === token) ?? null, c = r.cur, open = r.phase === "reveal";
  if (me) me.seen = now;
  if (tv) r.tvSeen = now;
  const rest = r.players.length ? queue(r) : [], nowId = r.phase === "board" ? r.chooser : c?.main ?? null;
  return {
    code: r.code, seq: r.seq, phase: r.phase, now, deadline: r.deadline, set: r.set, cats: CATS, values: VALUES, left: left(r),
    cells: r.cells.map((x, i) => ({ ready: x.used || ready(r, i), used: x.used, by: x.by, ok: x.ok })),
    players: r.players.map((p) => ({ id: p.id, name: p.name, color: p.color, score: p.score, right: p.right, wrong: p.wrong, online: p.bot || now - p.seen < 15e3, bot: p.bot, voiced: p.voice.length > 0 })),
    chooser: r.chooser, suggest: host ? rest[0]?.id ?? null : null,
    turns: byTurn(r), after: byTurn(r) && left(r) > (r.phase === "reveal" ? 0 : 1) ? rest.find((p) => p.id !== nowId)?.id ?? null : null,
    cell: c?.i ?? null, main: c?.main ?? null, stealer: c?.stealer ?? null, stealUsed: !!c?.stealUsed,
    presses: c?.steal ? c.steal.presses.map((x) => ({ id: x.id, ms: x.at - c.steal!.presses[0].at })) : [],
    pressed: !!me && !!c?.steal?.presses.some((x) => x.id === me.id),
    play: r.play,
    // Адрес звука получают только телевизор и пульт; название песни до раскрытия не получает никто, кроме ведущего.
    audio: c && (tv || host) ? { url: c.url, start: c.song.start, len: c.song.len } : null,
    song: c && open ? { title: c.song.title, artist: c.song.artist, cover: c.song.cover, link: c.song.link } : null,
    last: r.last, say: tv || host ? r.say : { id: 0, clips: [] }, music: r.music, voice: r.voice, volume: r.volume, tv: now - r.tvSeen < 12e3,
    me: me ? { id: me.id, name: me.name } : null,
    host: host ? { secret: c ? { title: c.song.title, artist: c.song.artist } : null, botSays: r.phase === "answer" || r.phase === "stealAnswer" ? c?.bot ?? null : null, canUndo: !!r.undo && (r.phase === "reveal" || r.phase === "decide"), error: r.error } : null,
  };
}
export const warm = (r: Room) => loadLib(r.owner);
export { watchers };
