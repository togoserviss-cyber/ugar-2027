export type Phase = "lobby" | "board" | "cell" | "ready" | "play" | "answer" | "decide" | "steal" | "stealAnswer" | "reveal" | "final";
export type Song = { title: string; artist: string; src: { kind: "deezer"; id: number } | { kind: "file"; id: string }; start: number; len: number; cover?: string; link?: string };
export type Play = { id: number; mode: "clip" | "song"; status: "playing" | "paused" | "stopped" };
export type PlayerView = { id: string; name: string; color: number; score: number; right: number; wrong: number; online: boolean; bot: boolean; voiced: boolean };
export type CellView = { ready: boolean; used: boolean; by: string | null; ok: boolean | null };
export type View = {
  code: string; seq: number; phase: Phase; now: number; deadline: number | null; set: "A" | "B";
  cats: string[]; values: number[]; cells: CellView[]; left: number;
  players: PlayerView[]; chooser: string | null; suggest: string | null; turns: boolean; after: string | null;
  cell: number | null; main: string | null; stealer: string | null; stealUsed: boolean;
  presses: { id: string; ms: number }[]; pressed: boolean;
  play: Play; audio: { url: string; start: number; len: number } | null;
  song: { title: string; artist: string; cover?: string; link?: string } | null;
  last: { id: string; delta: number; ok: boolean; n: number } | null;
  say: { id: number; clips: string[] };
  music: boolean; voice: boolean; volume: number; tv: boolean;
  me: { id: string; name: string } | null;
  host: null | { secret: { title: string; artist: string } | null; botSays: boolean | null; canUndo: boolean; error: string | null };
};
