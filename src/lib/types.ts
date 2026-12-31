// Типы, общие для сервера и экранов.
export type Phase =
  | "lobby" | "intro" | "reading" | "question" | "drum"
  | "reveal" | "leaderboard" | "suspense" | "final"
  | "rules" | "fact" | "write" | "hunt" | "unmask" | "truth" // «Блеф»
  | "spyrules" | "deal" | "word" | "words" | "phrase" | "talk" | "accuse" | "verdict" | "guess" | "place"; // «Шпион»

export type Game = "quiz" | "bluff" | "spy";

export type Settings = {
  answerSec: number;
  perRound: number;
  facts: number; writeSec: number; huntSec: number; // «Блеф»
  spyRounds: number; talkMin: number; // «Шпион»
  voice: boolean;
  volume: number; // 0..1
  from: "tv" | "host"; // откуда звучит ведущий: телевизор или телефон хозяина
  auto: boolean; // вопросы внутри раунда идут сами
  base: string; // адрес, который зашит в QR-код
};

export type PublicPlayer = {
  id: string; name: string; hue: number; score: number; rank: number; moved: number;
  online: boolean; claimed: boolean; bot: boolean;
};

type Title = { n: number; names: string[] } | null;
export type BluffView = {
  n: number; total: number; double: boolean; fact: string; ask: string;
  options: { id: string; text: string }[]; done: string[];
  unmask: { id: string; text: string; authors: string[]; house: boolean; by: string[]; step: number; steps: number } | null;
  truth: { text: string; why: string; by: string[]; lies: { text: string; authors: string[]; fooled: number; laughs: number }[] } | null;
  awards: Record<string, number>;
  titles: { liar: Title; sleuth: Title; funny: Title } | null;
  me: { lie: string | null; own: string[]; pick: string | null; laugh: string | null } | null;
};

type Spot = { id: string; text: string; emoji: string };
export type SpyView = {
  n: number; total: number; places: Spot[]; crew: string[];
  clues: Record<string, { word: string | null; phrase: string | null }>; ready: string[]; done: string[];
  verdict: { top: string[]; votes: Record<string, string>; caught: boolean; early: boolean; spy: string } | null;
  place: (Spot & { joke: string }) | null; guess: { text: string; right: boolean } | null;
  awards: Record<string, number>;
  titles: { spy: Title; sleuth: Title; blamed: Title } | null;
  me: { in: boolean; spy: boolean; place: Spot | null; role: string | null; vote: string | null; guess: string | null; clue: string | null } | null;
};

export type View = {
  game: Game; bluff: BluffView | null; spy: SpyView | null;
  now: number;
  code: string;
  phase: Phase;
  phaseId: number;
  deadline: number | null;
  duration: number;
  pausedAt: number | null;
  settings: Settings;
  round: { n: number; total: number; theme: number; title: string; sub: string } | null;
  q: {
    n: number; total: number; text: string; points: number; vote: boolean;
    emoji: string | null; pic: { src: string; by: string } | null;
    options: { id: string; text: string }[];
  } | null;
  answered: string[];
  reveal: {
    correct: string[]; explain: string;
    counts: Record<string, number>; awards: Record<string, number>;
    choices: Record<string, string>;
  } | null;
  players: PublicPlayer[];
  speech: { id: number; text: string; clips: string[] };
  me: { id: string; choice: string | null } | null;
  isHost: boolean;
};
