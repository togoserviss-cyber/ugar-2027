export type Phase = "lobby" | "intro" | "turn" | "spin" | "letter" | "plus" | "prize" | "word" | "pick" | "think" | "round" | "final";
export type Kind = "q" | "final" | "extra" | "super";
export type Sector = { k: "pts" | "k1" | "b" | "s" | "prize" | "plus"; n: number; t: string };
/** Порядок секторов на барабане, по часовой стрелке от верхнего. */
export const SECTORS: Sector[] = ([["pts", 500], ["pts", 100], ["b", 0], ["pts", 300], ["pts", 200], ["prize", 0], ["pts", 400], ["pts", 100], ["s", 0], ["pts", 500], ["plus", 100], ["pts", 200], ["pts", 300], ["k1", 100], ["pts", 400], ["pts", 200]] as [Sector["k"], number][])
  .map(([k, n]) => ({ k, n, t: k === "pts" ? String(n) : k === "k1" ? "+1000" : k === "b" ? "Банкрот" : k === "s" ? "Пропуск" : k === "prize" ? "Приз" : "Плюс" }));
export const CATS = ["Кино и сериалы", "Музыка", "Еда", "Животные", "Города и страны", "Известные личности", "Предметы", "Праздники", "Разное"];
export const ABC = [..."АБВГДЕЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ"];
export type Word = { id: string; w: string; h: string; c: number; own?: boolean };
/** Правки ведущего к базе слов. Хранятся в его браузере. */
export type Edits = { add: Word[]; edit: Record<string, { w: string; h: string; c: number }>; off: string[] };
export type PlayerView = { id: string; name: string; color: number; round: number; total: number; wins: number; online: boolean; local: boolean; gifts: string[] };
export type View = {
  code: string; seq: number; phase: Phase; now: number; deadline: number | null;
  stage: { kind: Kind; title: string } | null; line: string[]; turn: string | null;
  players: PlayerView[];
  task: { cells: { c: string | null; gap: boolean }[]; hint: string; cat: string; letters: number } | null;
  used: { l: string; hit: boolean }[]; picks: string[];
  spin: { id: number; rot: number; ms: number; sector: number | null }; worth: number;
  msg: string; flash: { n: number; id: string; d: number } | null; attempt: { text: string; ok: boolean } | null;
  result: { winner: string | null; rows: { id: string; d: number }[]; solo?: boolean } | null; history: { title: string; winner: string | null }[];
  cue: { id: number; k: string }; say: { id: number; clips: string[] };
  music: boolean; voice: boolean; volume: number; tv: boolean; cat: number;
  me: { id: string; name: string } | null;
  host: null | { answer: string | null; canUndo: boolean; gifts: string[]; next: { kind: Kind; title: string; line: string[] } | null; superFor: string | null; wordsLeft: number };
};
