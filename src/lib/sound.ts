"use client";
import { useEffect, useRef } from "react";
import type { View } from "./types";

let ctx: AudioContext | null = null, master: GainNode, duck: GainNode, voice: GainNode, fx: GainNode, bed: GainNode;
export function unlock() {
  if (!ctx) {
    const C = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!C) return;
    ctx = new C(); const g = (v: number, to: AudioNode) => { const x = ctx!.createGain(); x.gain.value = v; x.connect(to); return x; };
    master = g(0.8, ctx.destination); 
    duck = g(1, master); bed = g(0, duck); voice = g(1.2, master); fx = g(0.5, master);
  }
  void ctx.resume();
}
export const unlocked = () => ctx?.state === "running";
export function setVolume(v: number) { if (ctx) master.gain.setTargetAtTime(Math.pow(v / 100, 1.5) * 1.1, ctx.currentTime, 0.05); }

// ——— Загрузка записей ———
const bufs = new Map<string, Promise<AudioBuffer>>();
export function load(url: string): Promise<AudioBuffer> {
  let p = bufs.get(url);
  if (!p) {
    p = (async () => {
      for (let n = 0; ; n++) try {
        const r = await fetch(url); if (!r.ok) throw new Error("Звук не загрузился: " + r.status);
        const b = await r.arrayBuffer(); return await new Promise<AudioBuffer>((ok, bad) => { ctx!.decodeAudioData(b, ok, bad); });
      } catch (e) { if (n >= 2) throw e; await new Promise((ok) => setTimeout(ok, 500)); }
    })();
    p.catch(() => bufs.delete(url)); bufs.set(url, p); if (bufs.size > 40) bufs.delete(bufs.keys().next().value!);
  }
  return p;
}
// ——— Голос ———
let vTicket = 0, voiceNow: AudioBufferSourceNode | null = null;
export function hush() { vTicket++; try { voiceNow?.stop(); } catch { /* тихо */ } voiceNow = null; if (ctx) duck.gain.setTargetAtTime(1, ctx.currentTime, 0.1); }
export async function speak(urls: string[]) {
  if (!ctx) return; hush(); if (!urls.length) return; const my = vTicket; duck.gain.setTargetAtTime(0.28, ctx.currentTime, 0.06);
  const all = urls.map((u) => load(u).catch(() => null));
  for (const p of all) {
    const b = await p; if (my !== vTicket) return; if (!b) continue;
    await new Promise<void>((ok) => { const s = ctx!.createBufferSource(); s.buffer = b; s.connect(voice); s.onended = () => ok(); voiceNow = s; s.start(); });
    if (my !== vTicket) return;
  }
  duck.gain.setTargetAtTime(1, ctx.currentTime, 0.25);
}

// ——— Звуки студии ———
function tone(f: number, t: number, d: number, type: OscillatorType = "sine", v = 0.3, to?: number, dest: AudioNode = fx) {
  const c = ctx!, o = c.createOscillator(), g = c.createGain(), s = c.currentTime + t; o.type = type; o.frequency.setValueAtTime(f, s); if (to) o.frequency.exponentialRampToValueAtTime(to, s + d);
  g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(v, s + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, s + d); o.connect(g); g.connect(dest); o.start(s); o.stop(s + d + 0.02);
}
function noise(t: number, d: number, v: number, f0: number, f1: number) {
  const c = ctx!, n = c.sampleRate * d, b = c.createBuffer(1, n, c.sampleRate), x = b.getChannelData(0); for (let i = 0; i < n; i++) x[i] = Math.random() * 2 - 1;
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), at = c.currentTime + t; s.buffer = b; f.type = "bandpass"; f.Q.value = 1.2; f.frequency.setValueAtTime(f0, at); f.frequency.exponentialRampToValueAtTime(f1, at + d);
  g.gain.setValueAtTime(v, at); g.gain.exponentialRampToValueAtTime(0.0001, at + d); s.connect(f); f.connect(g); g.connect(fx); s.start(at);
}
const chord = (fs: number[], t: number, d: number, v = 0.1, type: OscillatorType = "sawtooth", dest?: AudioNode) => fs.forEach((f) => tone(f, t, d, type, v, undefined, dest));
export function sfx(k: string) {
  if (!ctx) return;
  if (k === "tick") { tone(2100, 0, 0.035, "square", 0.13, 900); noise(0, 0.03, 0.25, 3000, 1500); }
  if (k === "spin") noise(0, 0.7, 0.35, 250, 1600);
  if (k === "land") { tone(523, 0, 0.15, "triangle", 0.3); tone(784, 0.1, 0.35, "triangle", 0.3); }
  if (k === "yes") [784, 988, 1175, 1568].forEach((f, i) => { tone(f, i * 0.09, 0.55, "triangle", 0.3); tone(f * 2, i * 0.09, 0.3, "sine", 0.08); });
  if (k === "no" || k === "bad") { tone(233, 0, 0.3, "sawtooth", 0.25, 180); tone(175, 0.25, 0.55, "sawtooth", 0.25, 110); }
  if (k === "bankrupt") { [392, 370, 349, 262].forEach((f, i) => tone(f, i * 0.28, i === 3 ? 0.9 : 0.27, "sawtooth", 0.2, i === 3 ? 180 : f * 0.97)); }
  if (k === "prize") { for (let i = 0; i < 10; i++) tone(700 + i * 130, i * 0.045, 0.16, "triangle", 0.2); chord([523, 659, 784], 0.5, 0.7, 0.13); }
  if (k === "gift") { chord([392, 494, 587], 0, 0.16); chord([523, 659, 784, 1047], 0.18, 0.9, 0.12); noise(0.18, 0.9, 0.25, 7000, 3000); }
  if (k === "intro") { chord([262, 330, 392], 0, 0.2); chord([294, 370, 440], 0.22, 0.2); chord([392, 494, 587, 784], 0.44, 0.9, 0.11); }
  if (k === "open") [523, 587, 659, 784].forEach((f, i) => tone(f, i * 0.12, 0.3, "triangle", 0.25));
  if (k === "lose") { chord([220, 262, 311], 0, 0.5); chord([196, 233, 294], 0.5, 1.1); }
  if (k === "join") { tone(660, 0, 0.12, "triangle", 0.25); tone(990, 0.1, 0.25, "triangle", 0.25); }
  if (k === "win" || k === "final") { [[262, 330, 392], [262, 330, 392], [262, 330, 392], [349, 440, 523], [392, 494, 587], [523, 659, 784, 1047]].forEach((c, i) => chord(c, [0, 0.16, 0.32, 0.48, 0.8, 1.12][i], i === 5 ? 1.9 : 0.24, 0.11)); noise(1.1, 2, 0.4, 7000, 2000); }
}
/** Праздничная музыка студии: собственный мотив из простых волн. */
let bedTimer: ReturnType<typeof setInterval> | null = null, step = 0, due = 0;
const ROOTS = [130.8, 110, 87.3, 98], TUNE = [16, 0, 19, 16, 24, 0, 19, 0, 21, 0, 24, 21, 16, 0, 12, 0, 17, 0, 21, 17, 24, 0, 21, 0, 19, 0, 23, 19, 26, 0, 23, 0];
export function setBed(on: boolean, v = 0.16) {
  if (!ctx) return; bed.gain.setTargetAtTime(on ? v : 0, ctx.currentTime, on ? 0.6 : 0.15);
  if (on && !bedTimer) {
    due = ctx.currentTime + 0.1;
    bedTimer = setInterval(() => {
      const c = ctx!; if (due < c.currentTime - 1) due = c.currentTime;
      while (due < c.currentTime + 0.35) {
        const t = due - c.currentTime, s = step % 32, r = ROOTS[Math.floor(s / 8)], minor = s >= 8 && s < 16;
        if (s % 4 === 0) tone(r / (s % 8 === 4 ? 1.335 : 1), t, 0.28, "triangle", 0.6, undefined, bed);
        if (s % 4 === 2) chord([r * 2, r * (minor ? 2.378 : 2.52), r * 3], t, 0.12, 0.09, "sawtooth", bed);
        if (TUNE[s]) tone(130.8 * 2 ** (TUNE[s] / 12), t, 0.24, "triangle", 0.28, undefined, bed);
        step++; due += 0.16;
      }
    }, 120);
  } else if (!on && bedTimer) { clearInterval(bedTimer); bedTimer = null; }
}

/** Всё, что слышит зал: голос ведущего, музыка и звуки студии по событиям комнаты. */
export function useShow(v: View | null, on: boolean) {
  const was = useRef<{ say: number; cue: number; n: number } | null>(null);
  useEffect(() => {
    if (!v || !on) { if (was.current) { hush(); setBed(false); was.current = null; } return; }
    const p = was.current; was.current = { say: v.say.id, cue: v.cue.id, n: v.players.length };
    setVolume(v.volume); setBed(v.music && ["lobby", "intro", "round", "final", "think"].includes(v.phase), v.phase === "think" ? 0.1 : 0.16);
    if (!p) return;
    if (v.cue.id !== p.cue) sfx(v.cue.k);
    if (v.say.id !== p.say) { if (v.voice && v.say.clips.length) void speak(v.say.clips); else hush(); }
    if (v.phase === "lobby" && v.players.length > p.n) sfx("join");
  }, [v, on]);
}
