// Типы, общие для сервера и экранов.
export type Phase =
  | "lobby" | "intro" | "reading" | "question" | "drum"
  | "reveal" | "leaderboard" | "suspense" | "final";

export type Settings = {
  answerSec: number;
  perRound: number;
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

export type View = {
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
