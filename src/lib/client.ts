"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { playClips, setVoiceVolume } from "./sound";
import type { View } from "./types";

export async function post<T = unknown>(path: string, token: string | null, body: object = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) });
  } catch { throw new Error("Нет связи с сервером. Проверьте интернет"); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "Что-то пошло не так");
  return data as T;
}

export const mem = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* приватный режим */ } },
  del: (k: string) => { try { localStorage.removeItem(k); } catch { /* приватный режим */ } },
};

/** Подписка на комнату. Обрыв связи лечится сам: поток переподключается, а пока его нет, идёт опрос. */
export function useRoom(code: string, token: string | null, keepHidden = false) {
  const [view, setView] = useState<View | null>(null);
  const [missing, setMissing] = useState(false);
  const [live, setLive] = useState(false);
  const offset = useRef(0);

  useEffect(() => {
    let es: EventSource | null = null, lastMsg = 0, dead = false;
    const apply = (v: View) => {
      if (dead) return;
      const o = v.now - Date.now();
      offset.current = offset.current ? Math.max(offset.current, o) : o; // берём замер с наименьшей задержкой сети
      lastMsg = Date.now(); setView(v); setMissing(false); setLive(true);
    };
    const open = () => {
      es?.close();
      es = new EventSource(`/api/rooms/${code}/stream${token ? `?t=${encodeURIComponent(token)}` : ""}`);
      es.onmessage = (e) => apply(JSON.parse(e.data));
    };
    const poll = async () => {
      try {
        const r = await fetch(`/api/rooms/${code}`, { cache: "no-store", headers: token ? { Authorization: `Bearer ${token}` } : {} });
        if (r.status === 404) { if (!dead) setMissing(true); return; }
        if (r.ok) apply(await r.json());
      } catch { /* попробуем ещё раз */ }
    };
    const watch = setInterval(() => {
      if (document.hidden && !keepHidden) return;
      if (Date.now() - lastMsg > 8000) { setLive(false); poll(); if (!es || es.readyState === 2) open(); }
    }, 2500);
    const vis = () => {
      if (keepHidden) return;
      if (document.hidden) { es?.close(); es = null; } else { poll(); open(); }
    };
    // Бесплатный хостинг засыпает без новых запросов, даже если поток открыт.
    const awake = setInterval(() => { fetch("/api/info").catch(() => {}); }, 4 * 60e3);
    poll(); open();
    document.addEventListener("visibilitychange", vis);
    return () => { dead = true; es?.close(); clearInterval(watch); clearInterval(awake); document.removeEventListener("visibilitychange", vis); };
  }, [code, token, keepHidden]);

  const skin = view?.game === "bluff" ? "blm" : view?.game === "spy" ? "spm" : view?.game === "table" ? "tbm" : "";
  useEffect(() => { if (!skin) return; document.body.classList.add(skin); return () => document.body.classList.remove(skin); }, [skin]);

  return { view, missing, live, offset };
}

/** Сколько миллисекунд осталось до конца фазы. */
export function useLeft(view: View | null, offset: React.RefObject<number>) {
  const calc = useCallback(() => {
    if (!view?.deadline) return 0;
    return Math.max(0, view.deadline - (view.pausedAt ?? Date.now() + offset.current));
  }, [view, offset]);
  const [left, setLeft] = useState(0);
  useEffect(() => { setLeft(calc()); const t = setInterval(() => setLeft(calc()), 100); return () => clearInterval(t); }, [calc]);
  return left;
}

export function useWakeLock() {
  useEffect(() => {
    const get = () => { if (!document.hidden) (navigator as Navigator & { wakeLock?: WakeLock }).wakeLock?.request("screen").catch(() => {}); };
    get(); document.addEventListener("visibilitychange", get);
    return () => document.removeEventListener("visibilitychange", get);
  }, []);
}

// ───────── голос ведущего ─────────
export const canSpeak = () => typeof window !== "undefined" && "speechSynthesis" in window;

function russianVoice() {
  const v = speechSynthesis.getVoices().filter((x) => /^ru/i.test(x.lang));
  const w = (x: SpeechSynthesisVoice) => (/natural|neural|premium|enhanced/i.test(x.name) ? 0 : /google/i.test(x.name) ? 1 : 2) + (/dmitr|pavel|yuri|дмитр|павел|юри/i.test(x.name) ? 0 : 0.1);
  return v.sort((a, b) => w(a) - w(b))[0];
}

/** Произносит текущую реплику. Возвращает "нет русского голоса", если устройство не умеет. */
export function useVoice(view: View | null, enabled: boolean, onDone: (id: number) => void) {
  const [noVoice, setNoVoice] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const done = useRef(0), cb = useRef(onDone);
  cb.current = onDone;
  const vol = useRef(1); vol.current = view?.settings.volume ?? 1;
  const clips = view?.speech.clips.join(",") ?? "";
  useEffect(() => setVoiceVolume(vol.current), [view?.settings.volume]);
  const id = view?.speech.id ?? 0, text = view?.speech.text ?? "", paused = !!view?.pausedAt;

  useEffect(() => {
    if (!enabled) return;
    if (!canSpeak()) { setNoVoice(true); return; }
    const check = () => setNoVoice(!russianVoice());
    speechSynthesis.getVoices();
    const t = setTimeout(check, 2500);
    speechSynthesis.addEventListener?.("voiceschanged", check);
    return () => { clearTimeout(t); speechSynthesis.removeEventListener?.("voiceschanged", check); };
  }, [enabled]);

  useEffect(() => {
    if (!enabled || paused || !id || done.current === id) return;
    if (clips) {
      let off = () => {};
      setSpeaking(true);
      const t = setTimeout(() => { off = playClips(clips.split(","), vol.current, () => { done.current = id; setSpeaking(false); cb.current(id); }); }, 350);
      return () => { clearTimeout(t); off(); setSpeaking(false); };
    }
    if (!canSpeak()) return;
    let stop = false, guard: ReturnType<typeof setTimeout>;
    // Короткими фразами: длинный текст Chrome обрывает на полуслове.
    const parts = text.match(/[^.!?…]+[.!?…]+(?:»)?|[^.!?…]+$/g)?.map((s) => s.trim()).filter(Boolean) ?? [];
    const next = () => {
      clearTimeout(guard);
      if (stop) return;
      const s = parts.shift();
      if (!s) { done.current = id; setSpeaking(false); cb.current(id); return; }
      const u = new SpeechSynthesisUtterance(s), v = russianVoice();
      u.lang = "ru-RU"; if (v) u.voice = v;
      u.volume = vol.current; u.rate = 1.06; u.pitch = 1.02;
      let once = false;
      const go = () => { if (!once) { once = true; next(); } };
      u.onend = go; u.onerror = go;
      (window as unknown as { __u: unknown }).__u = u; // иначе Chrome может выбросить фразу из памяти
      guard = setTimeout(go, 4000 + s.length * 130);
      speechSynthesis.speak(u);
    };
    speechSynthesis.cancel();
    setSpeaking(true);
    const t = setTimeout(next, 350);
    return () => { stop = true; clearTimeout(t); clearTimeout(guard); speechSynthesis.cancel(); setSpeaking(false); };
  }, [id, text, clips, enabled, paused]);

  return { noVoice: noVoice && !clips, speaking };
}
