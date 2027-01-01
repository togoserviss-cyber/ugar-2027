"use client";
import { useEffect, useRef, useState } from "react";
import type { View } from "./types";

export const mem = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* приватный режим */ } },
  del: (k: string) => { try { localStorage.removeItem(k); } catch { /* приватный режим */ } },
};
/** Личный ключ хозяина: по нему сервер узнаёт его библиотеку песен. */
export function owner() {
  let o = mem.get("owner");
  if (!o || !/^[a-f0-9]{32}$/.test(o)) { o = Array.from(crypto.getRandomValues(new Uint8Array(16)), (x) => x.toString(16).padStart(2, "0")).join(""); mem.set("owner", o); }
  return o;
}
export async function call<T = Record<string, unknown>>(path: string, token: string | null, body?: object): Promise<T> {
  let r: Response;
  try {
    r = await fetch(path, { method: body ? "POST" : "GET", cache: "no-store", headers: { ...(body ? { "Content-Type": "application/json" } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body && JSON.stringify(body) });
  } catch { throw new Error("Нет связи с сервером. Проверьте интернет"); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error ?? "Что-то пошло не так");
  return d as T;
}

/** Подписка на комнату. Обрыв связи лечится сам: поток переподключается, а пока его нет, идёт опрос. */
export function useRoom(code: string, token: string | null, tv = false) {
  const [view, setView] = useState<View | null>(null);
  const [missing, setMissing] = useState(false);
  const [live, setLive] = useState(false);
  const offset = useRef(0);
  useEffect(() => {
    let es: EventSource | null = null, last = 0, dead = false, seq = -1;
    const apply = (v: View) => {
      if (dead || (v.seq < seq && seq - v.seq < 50)) return;
      seq = v.seq; const o = v.now - Date.now(); offset.current = offset.current ? Math.max(offset.current, o) : o;
      last = Date.now(); setView(v); setMissing(false); setLive(true);
    };
    const open = () => {
      es?.close(); const p = new URLSearchParams(); if (token) p.set("t", token); if (tv) p.set("tv", "1");
      es = new EventSource(`/api/rooms/${code}/stream?${p}`); es.onmessage = (e) => apply(JSON.parse(e.data));
    };
    const poll = async () => {
      try {
        const r = await fetch(`/api/rooms/${code}${tv ? "?tv=1" : ""}`, { cache: "no-store", headers: token ? { Authorization: `Bearer ${token}` } : {} });
        if (r.status === 404) { if (!dead) setMissing(true); return; }
        if (r.ok) apply(await r.json());
      } catch { /* попробуем ещё раз */ }
    };
    const watch = setInterval(() => { if (Date.now() - last > 9000) { setLive(false); poll(); if (!es || es.readyState === 2) open(); } }, 2500);
    const vis = () => { if (!document.hidden) { poll(); if (!es || es.readyState === 2) open(); } };
    const awake = setInterval(() => { fetch("/api/info").catch(() => {}); }, 4 * 60e3); // бесплатный хостинг засыпает без новых запросов
    poll(); open(); document.addEventListener("visibilitychange", vis);
    return () => { dead = true; es?.close(); clearInterval(watch); clearInterval(awake); document.removeEventListener("visibilitychange", vis); };
  }, [code, token, tv]);
  return { view, missing, live, offset };
}
export function useLeft(deadline: number | null | undefined, offset: React.RefObject<number>) {
  const [l, set] = useState(0);
  useEffect(() => {
    const f = () => set(deadline ? Math.max(0, deadline - Date.now() - offset.current) : 0);
    f(); const t = setInterval(f, 200); return () => clearInterval(t);
  }, [deadline, offset]);
  return l;
}
/** Экран не гаснет, пока идёт игра. */
export function useAwake() {
  useEffect(() => {
    let l: { release(): Promise<void> } | null = null;
    const f = () => { if (!document.hidden) (navigator as unknown as { wakeLock?: { request(t: string): Promise<typeof l> } }).wakeLock?.request("screen").then((x) => { l = x; }).catch(() => {}); };
    f(); document.addEventListener("visibilitychange", f); return () => { document.removeEventListener("visibilitychange", f); l?.release().catch(() => {}); };
  }, []);
}
export const COLORS = ["#ff4fa3", "#3fd0ff", "#ffc94a", "#a77bff", "#5cf2b0", "#ff8a4c", "#6f8dff", "#f5f07a"];
export const plural = (n: number, a: string, b: string, c: string) => { const m = Math.abs(n) % 100, k = m % 10; return m > 10 && m < 20 ? c : k === 1 ? a : k > 1 && k < 5 ? b : c; };
export const fmt = (n: number) => (n < 0 ? "−" : "") + Math.abs(n).toLocaleString("ru-RU");
