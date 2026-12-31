"use client";
// Все звуки шоу синтезируются прямо в браузере, без файлов и авторских прав.
let ctx: AudioContext | null = null, out: GainNode;
export function unlockSound() {
  try {
    ctx ??= new (window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    if (!out) { out = ctx.createGain(); out.connect(ctx.destination); }
    ctx.resume();
  } catch { /* на этом устройстве звука нет */ }
}
export const setSoundVolume = (v: number) => { if (out) out.gain.value = v * 0.55; };

function note(f: number, at: number, len: number, type: OscillatorType = "triangle", g = 0.3, slide = 0) {
  if (!ctx) return;
  const t = ctx.currentTime + at, o = ctx.createOscillator(), a = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + len);
  a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + 0.015); a.gain.exponentialRampToValueAtTime(0.001, t + len);
  o.connect(a); a.connect(out); o.start(t); o.stop(t + len + 0.05);
}
function hit(at: number, len: number, freq: number, g: number, type: BiquadFilterType = "lowpass") {
  if (!ctx) return;
  const t = ctx.currentTime + at, n = Math.floor(ctx.sampleRate * len), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), a = ctx.createGain();
  s.buffer = b; f.type = type; f.frequency.value = freq; a.gain.value = g;
  s.connect(f); f.connect(a); a.connect(out); s.start(t);
}
const brass = (f: number, at: number, len: number) => { note(f, at, len, "sawtooth", 0.13); note(f * 1.005, at, len, "sawtooth", 0.1); note(f / 2, at, len, "triangle", 0.2); };
const drum = (sec: number) => { for (let t = 0; t < sec; t += 0.055) hit(t, 0.07, 700, 0.12 + 0.4 * (t / sec)); hit(sec, 0.9, 5000, 0.5, "highpass"); note(90, sec, 0.5, "sine", 0.7, 40); };

export const sfx = {
  join: () => { note(660, 0, 0.18); note(990, 0.09, 0.3); },
  fanfare: () => { [[392, 0, .16], [392, .17, .16], [392, .34, .16], [523, .51, .5], [466, 1.0, .2], [523, 1.2, .9]].forEach(([f, a, l]) => { brass(f, a, l); brass(f * 1.26, a, l); }); hit(1.2, 1, 5000, 0.35, "highpass"); },
  ask: () => { note(330, 0, 0.2); note(440, 0.12, 0.2); note(554, 0.24, 0.4); },
  go: () => { note(880, 0, 0.35, "square", 0.12); },
  tick: (hard: boolean) => note(hard ? 1100 : 760, 0, 0.07, "square", hard ? 0.16 : 0.07),
  lock: () => { note(220, 0, 0.5, "sawtooth", 0.2, 90); },
  tap: () => note(1200, 0, 0.09, "sine", 0.18),
  drum,
  right: () => { [523, 659, 784, 1047].forEach((f, i) => note(f, i * 0.09, 0.4, "triangle", 0.28)); [1568, 2093, 2637].forEach((f, i) => note(f, 0.4 + i * 0.07, 0.5, "sine", 0.1)); },
  nobody: () => { [392, 370, 349, 330].forEach((f, i) => note(f, i * 0.26, i === 3 ? 0.9 : 0.24, "sawtooth", 0.13)); },
  stamp: () => { note(95, 0, 0.5, "sine", 0.8, 38); hit(0, 0.35, 900, 0.7); [330, 311, 220].forEach((f, i) => note(f, 0.12 + i * 0.16, i === 2 ? 0.6 : 0.16, "sawtooth", 0.14)); },
  board: () => { [392, 494, 587, 784].forEach((f, i) => brass(f, i * 0.13, 0.35)); },
  win: () => {
    const m: [number, number, number][] = [[523, 0, .2], [523, .2, .2], [523, .4, .2], [698, .6, .55], [880, 1.15, .55], [784, 1.7, .2], [880, 1.9, .2], [932, 2.1, .4], [1047, 2.5, 1.4]];
    m.forEach(([f, a, l]) => { brass(f, a, l); brass(f * 0.75, a, l); });
    for (let i = 0; i < 9; i++) { const t = 0.6 + i * 0.55; note(300, t, 0.5, "sine", 0.06, 1500); hit(t + 0.5, 0.7, 1800, 0.3); }
  },
};

// ───────── записанный голос ведущего ─────────
const cache = new Map<string, Promise<AudioBuffer>>();
let voiceOut: GainNode | null = null, meter: AnalyserNode | null = null;
export const setVoiceVolume = (v: number) => { if (voiceOut) voiceOut.gain.value = v * 1.25; };
export const audioReady = () => ctx?.state === "running";
function load(id: string) {
  let p = cache.get(id);
  if (!p) {
    p = fetch(`/voice/${id}.mp3`).then((r) => { if (!r.ok) throw new Error("нет записи"); return r.arrayBuffer(); })
      .then((b) => new Promise<AudioBuffer>((ok, no) => { ctx!.decodeAudioData(b, ok, no); }));
    p.catch(() => cache.delete(id));
    cache.set(id, p);
  }
  return p;
}
/** Проигрывает реплики подряд, двигает рот ведущего. Возвращает функцию остановки. */
export function playClips(ids: string[], volume: number, done: (ok: boolean) => void) {
  let stop = false, src: AudioBufferSourceNode | null = null, raf = 0;
  const end = (ok: boolean) => { cancelAnimationFrame(raf); document.documentElement.style.setProperty("--m", "0"); if (!stop) { stop = true; done(ok); } };
  (async () => {
    if (!ctx) return end(false);
    if (!voiceOut) { voiceOut = ctx.createGain(); meter = ctx.createAnalyser(); meter.fftSize = 512; voiceOut.connect(meter); meter.connect(ctx.destination); }
    setVoiceVolume(volume);
    const data = new Uint8Array(meter!.fftSize); let m = 0;
    const move = () => {
      meter!.getByteTimeDomainData(data);
      let s = 0; for (const x of data) s += (x - 128) ** 2;
      m += (Math.min(1, Math.sqrt(s / data.length) / 24) - m) * 0.45;
      document.documentElement.style.setProperty("--m", m.toFixed(2));
      raf = requestAnimationFrame(move);
    };
    try {
      const bufs = await Promise.all(ids.map(load));
      if (stop) return;
      move();
      for (const b of bufs) {
        if (stop) return;
        await new Promise<void>((ok) => { src = ctx!.createBufferSource(); src.buffer = b; src.connect(voiceOut!); src.onended = () => ok(); src.start(); });
      }
      end(true);
    } catch { end(false); }
  })();
  return () => { stop = true; cancelAnimationFrame(raf); document.documentElement.style.setProperty("--m", "0"); try { src?.stop(); } catch { /* ещё не начался */ } };
}
