"use client";
import { useEffect, useRef } from "react";
import type { View } from "./types";

let ctx: AudioContext | null = null, master: GainNode, music: GainNode, voice: GainNode, fx: GainNode, bed: GainNode, mAn: AnalyserNode, vAn: AnalyserNode;
export function unlock() {
  if (!ctx) {
    const C = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!C) return;
    ctx = new C(); const g = (v: number, to: AudioNode) => { const x = ctx!.createGain(); x.gain.value = v; x.connect(to); return x; };
    master = g(0.8, ctx.destination); mAn = ctx.createAnalyser(); mAn.fftSize = 256; mAn.smoothingTimeConstant = 0.78; mAn.connect(master); vAn = ctx.createAnalyser(); vAn.fftSize = 256; vAn.connect(master);
    music = g(1, mAn); bed = g(0, mAn); voice = g(1.15, vAn); fx = g(0.5, master);
  }
  void ctx.resume();
}
export const unlocked = () => ctx?.state === "running";
export function setVolume(v: number) { if (ctx) master.gain.setTargetAtTime(Math.pow(v / 100, 1.5) * 1.1, ctx.currentTime, 0.05); }

// ——— Фрагменты песен ———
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
let now: { src: AudioBufferSourceNode; gain: GainNode; buf: AudioBuffer; from: number; to: number; at: number } | null = null, held: { buf: AudioBuffer; from: number; to: number } | null = null, ticket = 0;
function begin(buf: AudioBuffer, from: number, to: number) {
  const c = ctx!, src = c.createBufferSource(), gain = c.createGain(), t = c.currentTime + 0.02, len = to - from;
  src.buffer = buf; src.connect(gain); gain.connect(music);
  gain.gain.setValueAtTime(0, t); gain.gain.linearRampToValueAtTime(1, t + 0.03); gain.gain.setValueAtTime(1, t + Math.max(0.04, len - 0.06)); gain.gain.linearRampToValueAtTime(0, t + len);
  src.start(t, from, len); const me = { src, gain, buf, from, to, at: t }; now = me; src.onended = () => { if (now === me) now = null; };
}
function cut() { if (!now || !ctx) return; const { src, gain } = now, t = ctx.currentTime; gain.gain.cancelScheduledValues(t); gain.gain.setTargetAtTime(0, t, 0.03); try { src.stop(t + 0.15); } catch { /* уже остановлен */ } now = null; }
export function stopMusic() { ticket++; held = null; cut(); }
/** Ровно len секунд с отметки start. Если отрывок короче, сдвигаемся к его концу. */
export async function playMusic(url: string, start: number, len: number, afterVoice = false) {
  if (!ctx) return; stopMusic(); const my = ticket;
  const buf = await load(url); if (my !== ticket) return;
  if (afterVoice) { const t0 = Date.now(); while (speaking() && Date.now() - t0 < 5000) { await new Promise((ok) => setTimeout(ok, 60)); if (my !== ticket) return; } }
  const from = Math.max(0, Math.min(start, buf.duration - len)); begin(buf, from, Math.min(buf.duration, from + len));
}
export function pauseMusic() { if (!now || !ctx) return; const p = now.from + Math.max(0, ctx.currentTime - now.at); held = p < now.to - 0.05 ? { buf: now.buf, from: p, to: now.to } : null; cut(); }
export function resumeMusic() { if (held) { const h = held; held = null; begin(h.buf, h.from, h.to); } }
/** Самое громкое место отрывка: обычно это и есть припев. */
export function hook(buf: AudioBuffer, len: number) {
  const d = buf.getChannelData(0), s = buf.sampleRate, e: number[] = [];
  for (let i = 0; i + s / 2 <= d.length; i += s / 2) { let x = 0; for (let k = 0; k < s / 2; k += 8) x += d[i + k] ** 2; e.push(x); }
  const n = Math.min(e.length, Math.round(len * 2)); let best = 0, top = -1;
  for (let i = 0; i + n <= e.length; i++) { let x = 0; for (let k = 0; k < n; k++) x += e[i + k]; if (x > top * 1.02) { top = x; best = i; } }
  return best / 2;
}

// ——— Голос ———
const clips = new Map<string, HTMLAudioElement>(); let vTicket = 0, talk = false, voiceNow: AudioBufferSourceNode | null = null;
export const speaking = () => talk;
export function hush() { vTicket++; talk = false; try { voiceNow?.stop(); } catch { /* тихо */ } voiceNow = null; if (ctx) music.gain.setTargetAtTime(1, ctx.currentTime, 0.1); }
export async function speak(urls: string[]) {
  if (!ctx) return; hush(); if (!urls.length) return; const my = vTicket; talk = true; music.gain.setTargetAtTime(0.28, ctx.currentTime, 0.06);
  const all = urls.map((u) => load(u).catch(() => null));
  for (const p of all) {
    const b = await p; if (my !== vTicket) return; if (!b) continue;
    await new Promise<void>((ok) => { const s = ctx!.createBufferSource(); s.buffer = b; s.connect(voice); s.onended = () => ok(); voiceNow = s; s.start(); });
    if (my !== vTicket) return;
  }
  talk = false; music.gain.setTargetAtTime(1, ctx.currentTime, 0.25);
}

// ——— Уровни для картинки ———
const fb = new Uint8Array(128);
export function spectrum(out: Float32Array) {
  if (!ctx) { out.fill(0); return; } mAn.getByteFrequencyData(fb);
  for (let i = 0; i < out.length; i++) { const a = Math.floor(Math.pow(i / out.length, 1.5) * 92) + 1; out[i] = fb[a] / 255; }
}
export function mouth() { if (!ctx || !talk) return 0; vAn.getByteFrequencyData(fb); let s = 0; for (let i = 2; i < 24; i++) s += fb[i]; return Math.min(1, s / 22 / 150); }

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
export function sfx(k: "open" | "name" | "right" | "wrong" | "steal" | "press" | "tick" | "final" | "join") {
  if (!ctx) return;
  if (k === "open") { noise(0, 0.5, 0.5, 300, 5000); tone(110, 0.1, 0.5, "sawtooth", 0.25, 440); tone(880, 0.45, 0.35, "triangle", 0.25); }
  if (k === "name") { tone(196, 0, 0.18, "sawtooth", 0.2); tone(294, 0.1, 0.18, "sawtooth", 0.2); tone(392, 0.2, 0.4, "sawtooth", 0.22); }
  if (k === "right") [523, 659, 784, 1047].forEach((f, i) => { tone(f, i * 0.08, 0.5, "triangle", 0.35); tone(f * 2, i * 0.08, 0.3, "sine", 0.1); });
  if (k === "wrong") { tone(220, 0, 0.35, "sawtooth", 0.3, 130); tone(165, 0.25, 0.55, "sawtooth", 0.3, 82); }
  if (k === "steal") for (let i = 0; i < 4; i++) tone(i % 2 ? 660 : 990, i * 0.11, 0.1, "square", 0.16);
  if (k === "press") { tone(1400, 0, 0.12, "square", 0.25, 700); noise(0, 0.15, 0.4, 4000, 800); }
  if (k === "tick") tone(1200, 0, 0.05, "square", 0.08);
  if (k === "join") { tone(660, 0, 0.12, "triangle", 0.25); tone(990, 0.1, 0.25, "triangle", 0.25); }
  if (k === "final") { [0, 0.18, 0.36, 0.72].forEach((t, i) => [262, 330, 392, 523].forEach((f) => tone(f * (i === 3 ? 1.335 : 1), t, i === 3 ? 1.8 : 0.16, "sawtooth", 0.12))); noise(0.7, 1.6, 0.4, 7000, 2000); }
}
/** Фоновый бит студии: собственная мелодия, собранная из простых волн. */
let bedTimer: ReturnType<typeof setInterval> | null = null, step = 0, due = 0;
export function setBed(on: boolean, v = 0.2) {
  if (!ctx) return; bed.gain.setTargetAtTime(on ? v : 0, ctx.currentTime, on ? 0.6 : 0.12);
  if (on && !bedTimer) {
    due = ctx.currentTime + 0.1;
    bedTimer = setInterval(() => {
      const c = ctx!; if (due < c.currentTime - 1) due = c.currentTime;
      while (due < c.currentTime + 0.35) {
        const t = due - c.currentTime, s = step % 64, root = [55, 43.65, 65.41, 49][Math.floor(s / 16)];
        if (s % 4 === 0) tone(130, t, 0.22, "sine", 0.9, 42, bed);
        if (s % 2 === 0) tone(root * (s % 4 === 2 ? 2 : 1), t, 0.17, "sawtooth", 0.16, undefined, bed);
        tone(root * [8, 12, 9.6, 16, 12, 9.6][s % 6], t, 0.14, "triangle", 0.09, undefined, bed);
        if (s % 8 === 4) tone(1800, t, 0.05, "square", 0.05, 500, bed);
        step++; due += 0.1293;
      }
    }, 120);
  } else if (!on && bedTimer) { clearInterval(bedTimer); bedTimer = null; }
}

/** Всё, что должен слышать зал: музыка, ведущая и звуки студии по событиям комнаты. */
export function useShow(v: View | null, on: boolean, onError?: (e: string) => void) {
  const was = useRef<{ say: number; play: number; status: string; phase: string; last: number; press: number; n: number } | null>(null);
  useEffect(() => {
    if (!v || !on) { if (was.current) { stopMusic(); hush(); setBed(false); was.current = null; } return; }
    const p = was.current; was.current = { say: v.say.id, play: v.play.id, status: v.play.status, phase: v.phase, last: v.last?.n ?? 0, press: v.presses.length, n: v.players.length };
    setVolume(v.volume); if (v.audio) load(v.audio.url).catch(() => onError?.("Отрывок не загрузился. Нажмите «Повторить» на пульте"));
    if (!p) { setBed(v.music && (v.phase === "lobby" || v.phase === "board" || v.phase === "final")); return; }
    if (v.say.id !== p.say) { if (v.voice && v.say.clips.length) void speak(v.say.clips); else hush(); }
    if (v.play.id !== p.play && v.play.status === "playing" && v.audio) playMusic(v.audio.url, v.audio.start, v.play.mode === "song" ? 14 : v.audio.len, v.play.mode === "clip").catch(() => onError?.("Отрывок не загрузился. Нажмите «Повторить» на пульте"));
    else if (v.play.status !== p.status) { if (v.play.status === "paused") pauseMusic(); else if (v.play.status === "playing") resumeMusic(); else stopMusic(); }
    if (v.phase !== p.phase) {
      setBed(v.music && (v.phase === "lobby" || v.phase === "board" || v.phase === "final"));
      if (v.phase === "cell") sfx("open"); if (v.phase === "ready") sfx("name"); if (v.phase === "steal") sfx("steal"); if (v.phase === "final") sfx("final");
    } else setBed(v.music && (v.phase === "lobby" || v.phase === "board" || v.phase === "final"));
    if (v.presses.length > p.press) sfx("press");
    if (v.last && v.last.n !== p.last) sfx(v.last.ok ? "right" : "wrong");
    if (v.phase === "lobby" && v.players.length > p.n) sfx("join");
  }, [v, on, onError]);
}
