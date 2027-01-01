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
  knock: () => { note(70, 0, 0.6, "sine", 0.8, 34); note(70, 0.45, 0.8, "sine", 0.8, 30); hit(0.45, 0.6, 500, 0.4); note(233, 0.5, 1.8, "sawtooth", 0.08); note(247, 0.5, 1.8, "sawtooth", 0.08); },
  coin: () => { note(1568, 0, 0.12, "sine", 0.12); note(2093, 0.07, 0.3, "sine", 0.12); },
  board: () => { [392, 494, 587, 784].forEach((f, i) => brass(f, i * 0.13, 0.35)); },
  win: () => {
    const m: [number, number, number][] = [[523, 0, .2], [523, .2, .2], [523, .4, .2], [698, .6, .55], [880, 1.15, .55], [784, 1.7, .2], [880, 1.9, .2], [932, 2.1, .4], [1047, 2.5, 1.4]];
    m.forEach(([f, a, l]) => { brass(f, a, l); brass(f * 0.75, a, l); });
    for (let i = 0; i < 9; i++) { const t = 0.6 + i * 0.55; note(300, t, 0.5, "sine", 0.06, 1500); hit(t + 0.5, 0.7, 1800, 0.3); }
  },
};

// ───────── музыка «Последнего за столом»: низкий гул, сердцебиение и редкие ноты ─────────
export type Mood = "calm" | "tense" | "vote" | "end" | null;
let mood: Mood = null, bed: GainNode | null = null, loop: ReturnType<typeof setInterval> | null = null, beat = 0;
export function music(next: Mood, volume: number, duck: boolean) {
  if (!ctx) return;
  if (!bed) { bed = ctx.createGain(); bed.gain.value = 0; bed.connect(ctx.destination); }
  bed.gain.setTargetAtTime(next ? volume * (duck ? 0.12 : 0.34) : 0, ctx.currentTime, 0.4);
  if (next === mood) return;
  mood = next; if (loop) clearInterval(loop); loop = null;
  if (!next) return;
  const step = { calm: 1100, tense: 850, vote: 620, end: 1000 }[next];
  const tone = (f: number, len: number, g: number, type: OscillatorType, cut: number, at = 0) => {
    const t = ctx!.currentTime + at, o = ctx!.createOscillator(), a = ctx!.createGain(), l = ctx!.createBiquadFilter();
    o.type = type; o.frequency.value = f; l.type = "lowpass"; l.frequency.value = cut;
    a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + Math.min(0.5, len * 0.25)); a.gain.linearRampToValueAtTime(0, t + len);
    o.connect(l); l.connect(a); a.connect(bed!); o.start(t); o.stop(t + len + 0.05);
  };
  const thud = (at: number, g: number) => { const t = ctx!.currentTime + at, o = ctx!.createOscillator(), a = ctx!.createGain(); o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(38, t + 0.16); a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(0.001, t + 0.3); o.connect(a); a.connect(bed!); o.start(t); o.stop(t + 0.35); };
  const roots = next === "end" ? [55, 43.65, 65.41, 49] : [55, 55, 51.91, 41.2], notes = [440, 523.25, 659.25, 622.25, 329.63, 392];
  const play = () => {
    const root = roots[Math.floor(beat / 8) % 4], s = step / 1000;
    if (beat % 8 === 0) { tone(root, s * 8.4, 0.42, "sawtooth", 230); tone(root * 1.5, s * 8.4, 0.16, "sawtooth", 320); tone(root * 2.378, s * 8.4, 0.1, "triangle", 700); }
    if (next !== "calm" || beat % 2 === 0) { thud(0, next === "vote" ? 0.8 : 0.5); if (next !== "end") thud(0.22, 0.35); }
    if (beat % 4 === 2) { const f = notes[(beat * 7) % notes.length] * (next === "tense" ? 0.5 : 1); tone(f, 2.6, 0.1, "sine", 2400); tone(f * 2, 1.6, 0.03, "sine", 4000, 0.02); }
    if (next === "vote") tone(root * 4, 0.12, 0.12, "square", 900, s / 2);
    beat++;
  };
  play(); loop = setInterval(play, step);
}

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
