import "server-only";
import { createHash } from "crypto";
import { LINES } from "./lines";
export const clip = (t: string) => `/voice/${createHash("sha1").update(t).digest("hex").slice(0, 12)}.mp3`;
const lastPick = new Map<string, number>();
/** Случайная фраза без повтора подряд. */
export function line(k: keyof typeof LINES | string): string {
  const a = LINES[k]; let i = Math.floor(Math.random() * a.length);
  if (a.length > 1 && lastPick.get(k) === i) i = (i + 1) % a.length;
  lastPick.set(k, i); return clip(a[i]);
}
