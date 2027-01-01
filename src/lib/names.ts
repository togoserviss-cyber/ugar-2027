import "server-only";
import { fork, type ChildProcess } from "child_process";
import { createHash } from "crypto";
import { existsSync } from "fs";
import { q } from "./db";
import { BOTS, NAMES } from "./lines";
import { clip } from "./voice";

const root = () => process.env.APP_DIR ?? /* turbopackIgnore: true */ process.cwd();
const dict = new Map([...NAMES, ...BOTS].map((n) => [key(n), n]));
function key(s: string) { return s.toLowerCase().replace(/ё/g, "е").replace(/[^a-zа-я]/g, ""); }

const TWO: [string, string][] = [["shch", "щ"], ["sch", "ш"], ["sh", "ш"], ["ch", "ч"], ["zh", "ж"], ["kh", "х"], ["ya", "я"], ["yu", "ю"], ["yo", "ё"], ["ja", "я"], ["ju", "ю"], ["ph", "ф"], ["th", "т"], ["ck", "к"], ["ee", "и"], ["oo", "у"], ["qu", "кв"], ["iy", "ий"]];
const ONE: Record<string, string> = { a: "а", b: "б", c: "к", d: "д", e: "е", f: "ф", g: "г", h: "х", i: "и", j: "й", k: "к", l: "л", m: "м", n: "н", o: "о", p: "п", q: "к", r: "р", s: "с", t: "т", u: "у", v: "в", w: "в", x: "кс", y: "и", z: "з", ā: "а", č: "ч", ē: "е", ģ: "г", ī: "и", ķ: "к", ļ: "ль", ņ: "нь", š: "ш", ū: "у", ž: "ж" };
function cyr(s: string) {
  let t = s.toLowerCase();
  for (const [a, b] of TWO) t = t.split(a).join(b);
  return [...t].map((c) => ONE[c] ?? c).join("");
}

/** Чем озвучить ник: готовые записи, если имя известно; иначе звук, сделанный на сервере. */
export async function voiceFor(name: string): Promise<string[]> {
  const words = name.replace(/[_\-.]+/g, " ").replace(/([а-яёa-z])([А-ЯЁA-Z])/g, "$1 $2").replace(/[^\p{L}\p{N} ]/gu, " ").trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const whole = dict.get(key(words.join("")));
  if (whole) return [clip(whole + "!")];
  const noNum = words.map((w) => w.replace(/\d+/g, "")).filter(Boolean);
  const parts = noNum.map((w) => dict.get(key(w)) ?? dict.get(key(cyr(w))));
  if (parts.length && parts.length <= 2 && parts.every(Boolean)) return parts.map((p) => clip(p + "!"));
  const text = words.map(cyr).join(" ").slice(0, 40) + "!";
  const id = createHash("sha1").update(text).digest("hex").slice(0, 20);
  if (!(await nameSound(id)) && !(await speak(id, text))) return [];
  return ["/api/name/" + id];
}

type G = { cache: Map<string, Buffer>; kid: ChildProcess | null; wait: Map<string, (b: Buffer | null) => void>; idle?: NodeJS.Timeout };
const g: G = ((globalThis as { __hitnames?: G }).__hitnames ??= { cache: new Map(), kid: null, wait: new Map() });
export async function nameSound(id: string): Promise<Buffer | null> {
  const c = g.cache.get(id); if (c) return c;
  const [row] = await q<{ bytes: Buffer }>("select bytes from names where id=$1", [id]);
  if (row) keep(id, row.bytes);
  return row?.bytes ?? null;
}
function keep(id: string, b: Buffer) { if (g.cache.size > 300) g.cache.delete(g.cache.keys().next().value!); g.cache.set(id, b); }

/** Будим голос заранее, чтобы первый ник не ждал загрузки модели. */
export const warmVoice = () => void speak("warm", "Привет!").catch(() => null);
function speak(id: string, text: string): Promise<Buffer | null> {
  const model = root() + "/models/ru";
  if (!existsSync(model)) return Promise.resolve(null);
  if (!g.kid) {
    const kid = (g.kid = fork(/* turbopackIgnore: true */ root() + "/scripts/tts.cjs", [model], { execArgv: ["--max-old-space-size=64"], stdio: ["ignore", "ignore", "inherit", "ipc"] }));
    kid.on("message", (m: { id: string; wav?: string; error?: string }) => {
      const b = m.wav ? Buffer.from(m.wav, "base64") : null;
      if (b && m.id !== "warm") { keep(m.id, b); void q("insert into names(id,bytes) values($1,$2) on conflict do nothing", [m.id, b]); } else if (m.error) console.error("Голос:", m.error);
      g.wait.get(m.id)?.(b); g.wait.delete(m.id);
    });
    kid.on("exit", () => { if (g.kid === kid) g.kid = null; for (const f of g.wait.values()) f(null); g.wait.clear(); });
  }
  clearTimeout(g.idle);
  g.idle = setTimeout(() => g.kid?.kill(), 90e3); // освобождаем память, когда новых ников нет
  return new Promise((ok) => {
    const prev = g.wait.get(id);
    const t = setTimeout(() => { g.wait.delete(id); done(null); }, 45e3);
    const done = (b: Buffer | null) => { clearTimeout(t); prev?.(b); ok(b); };
    g.wait.set(id, done);
    g.kid!.send({ id, text });
  });
}
