"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { COLORS, fmt } from "@/lib/client";
import { sfx } from "@/lib/sound";
import { SECTORS, type View } from "@/lib/types";

export const Logo = () => <div className="logo" role="img" aria-label="Поле чудес — Party Show"><b>Поле чудес</b><i>party show</i></div>;
export const Dot = ({ c }: { c: number }) => <i className="dot" style={{ background: COLORS[c] }} />;
export function Count({ n }: { n: number }) {
  const [x, set] = useState(n), from = useRef(n);
  useEffect(() => {
    const a = from.current, t0 = performance.now(); let id = 0;
    const f = (t: number) => { const k = Math.min(1, Math.max(0, (t - t0) / 800)), v = Math.round(a + (n - a) * (1 - (1 - k) ** 3)); from.current = v; set(v); if (k < 1) id = requestAnimationFrame(f); };
    id = requestAnimationFrame(f); return () => cancelAnimationFrame(id);
  }, [n]);
  return <>{fmt(x)}</>;
}
export const Confetti = ({ n = 70 }: { n?: number }) => <div className="confetti" aria-hidden="true">{Array.from({ length: n }, (_, i) => <i key={i} style={{ left: `${(i * 37.7) % 100}%`, background: COLORS[i % 8], animationDelay: `${-(i * 0.37) % 5}s`, animationDuration: `${3.5 + (i % 5) * 0.7}s` }} />)}</div>;

// ——— Барабан ———
const FILL: Record<string, [string, string]> = { b: ["#1b1b24", "#000"], s: ["#8d96a8", "#4f5768"], prize: ["#ffe27a", "#d98a00"], plus: ["#3ddc97", "#0b7d52"], k1: ["#ffe27a", "#d98a00"] }, PTS: [string, string][] = [["#e8323c", "#96101c"], ["#2f6bff", "#102f9c"], ["#fff3d6", "#e2c68c"]];
const HUE = [0, 1, 0, 0, 2, 0, 0, 1, 0, 2, 0, 1, 0, 0, 1, 2];
const xy = (r: number, a: number) => { const t = ((a - 90) * Math.PI) / 180; return `${(r * Math.cos(t)).toFixed(3)} ${(r * Math.sin(t)).toFixed(3)}`; };
const STEP = 360 / SECTORS.length;
export function Wheel({ spin, ticking = false }: { spin: View["spin"]; ticking?: boolean }) {
  const el = useRef<SVGGElement>(null), first = useRef(true);
  useEffect(() => {
    const e = el.current!; let id = 0;
    const set = (ms: number) => { e.style.transition = ms ? `transform ${ms}ms cubic-bezier(.13,.6,.12,1)` : "none"; e.style.transform = `rotate(${spin.rot}deg)`; };
    if (first.current && spin.ms < 300) set(0);
    else {
      if (first.current) { e.style.transition = "none"; e.style.transform = `rotate(${spin.rot - 400}deg)`; e.getBoundingClientRect(); }
      set(spin.ms);
      // Щелчки идут от настоящего положения барабана, поэтому замедляются вместе с ним.
      if (ticking && spin.ms) { let last = -1; const end = performance.now() + spin.ms; const f = () => { const m = new DOMMatrixReadOnly(getComputedStyle(e).transform), a = (Math.atan2(m.b, m.a) * 180) / Math.PI + 360, k = Math.floor((a + STEP / 2) / STEP) % SECTORS.length; if (k !== last) { if (last >= 0) sfx("tick"); last = k; } if (performance.now() < end) id = requestAnimationFrame(f); }; id = requestAnimationFrame(f); }
    }
    first.current = false; return () => cancelAnimationFrame(id);
  }, [spin.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const face = useMemo(() => SECTORS.map((s, i) => {
    const a = i * STEP, [c0, c1] = FILL[s.k] ?? PTS[HUE[i]], dark = c0 === "#fff3d6" || c0 === "#ffe27a" || s.k === "plus";
    return <g key={i} transform={`rotate(${a})`}><path className="sec-w" data-i={i} d={`M0 0L${xy(88, -STEP / 2)}A88 88 0 0 1 ${xy(88, STEP / 2)}Z`} fill={`url(#w${c0.slice(1)})`} stroke="#ffd667" strokeWidth=".9" /><defs><radialGradient id={`w${c0.slice(1)}`} gradientUnits="userSpaceOnUse" cx="0" cy="0" r="88"><stop offset=".25" stopColor={c1} /><stop offset="1" stopColor={c0} /></radialGradient></defs>
      <text transform="translate(0 -79) rotate(90)" fill={dark ? "#3a1a00" : "#fff"} fontSize={s.k === "pts" ? 15 : s.k === "k1" ? 13.5 : s.t.length > 5 ? 10.4 : 13.5} dominantBaseline="central">{s.t}</text></g>;
  }), []);
  return (
    <svg className="wheel" viewBox="-106 -112 212 218" role="img" aria-label={spin.sector !== null ? `Барабан, сектор ${SECTORS[spin.sector].t}` : "Барабан"}>
      <defs>
        <linearGradient id="gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fff2b0" /><stop offset=".35" stopColor="#e9a51c" /><stop offset=".6" stopColor="#fff0a8" /><stop offset="1" stopColor="#a86200" /></linearGradient>
        <radialGradient id="shine" cx=".35" cy=".2" r=".9"><stop offset="0" stopColor="#fff" stopOpacity=".38" /><stop offset=".45" stopColor="#fff" stopOpacity="0" /><stop offset="1" stopColor="#000" stopOpacity=".35" /></radialGradient>
        <radialGradient id="hub"><stop offset="0" stopColor="#ff6a5f" /><stop offset="1" stopColor="#8e0d1a" /></radialGradient>
      </defs>
      <circle r="103" fill="url(#gold)" /><circle r="98.5" fill="#7a0d18" /><circle r="90" fill="#ffd667" />
      {Array.from({ length: 32 }, (_, i) => <circle key={i} className={i % 2 ? "bulb" : "bulb alt"} r="2.1" cx={xy(94.3, i * 11.25).split(" ")[0]} cy={xy(94.3, i * 11.25).split(" ")[1]} />)}
      <g ref={el} className="rot">{face}{SECTORS.map((_, i) => <circle key={i} r="1.7" fill="url(#gold)" stroke="#7a4b00" strokeWidth=".4" cx={xy(86, (i + 0.5) * STEP).split(" ")[0]} cy={xy(86, (i + 0.5) * STEP).split(" ")[1]} />)}
        <circle r="23" fill="url(#gold)" /><circle r="19.5" fill="url(#hub)" /><path d={Array.from({ length: 10 }, (_, i) => `${i ? "L" : "M"}${xy(i % 2 ? 6 : 14, i * 36)}`).join("") + "Z"} fill="url(#gold)" /></g>
      <circle r="88" fill="url(#shine)" pointerEvents="none" />
      {spin.sector !== null && <path className="won" d={`M${xy(23, -STEP / 2)}L${xy(88, -STEP / 2)}A88 88 0 0 1 ${xy(88, STEP / 2)}L${xy(23, STEP / 2)}`} fill="none" stroke="#fff" strokeWidth="1.6" />}
      <path d="M-8 -110H8L0 -82Z" fill="url(#gold)" stroke="#7a2b00" strokeWidth="1.2" strokeLinejoin="round" /><circle cy="-104" r="2.6" fill="#c3121f" />
    </svg>);
}

// ——— Табло ———
/** Слова раскладываем по строкам, чтобы буквы оставались крупными. */
export function rows(cells: { c: string | null; gap: boolean }[], max = 14) {
  const words: { i: number; c: string | null }[][] = [[]];
  cells.forEach((x, i) => { if (x.gap) words.push([]); else words[words.length - 1].push({ i, c: x.c }); });
  const out: { i: number; c: string | null }[][][] = [];
  for (const w of words) { const l = out[out.length - 1]; if (l && l.reduce((n, z) => n + z.length + 1, 0) + w.length <= max) l.push(w); else out.push([w]); }
  return out;
}
export function Board({ v, pick, w = 108, h = 17, top = 8.4 }: { v: View; pick?: (i: number) => void; w?: number; h?: number; top?: number }) {
  const cells = v.task?.cells ?? [], rs = rows(cells), long = Math.max(1, ...rs.map((r) => r.reduce((n, z) => n + z.length, 0) + (r.length - 1) * 0.6)), size = Math.min(top, w / long, h / Math.max(1, rs.length));
  const open = useRef<Set<number>>(new Set()); let fresh = 0;
  const delay = cells.map((x, i) => (x.c && !open.current.has(i) ? fresh++ * 260 : 0));
  useEffect(() => { open.current = new Set(cells.flatMap((x, i) => (x.c ? [i] : []))); });
  return <div className="board" style={{ fontSize: `${size}em` }} aria-label={cells.map((x) => (x.gap ? " " : x.c ?? "_")).join("")}>{rs.map((r, k) => <div className="brow" key={k}>{r.map((z, j) => <div className="bword" key={j}>{z.map(({ i, c }) => {
    const t = <span className="flip" style={{ transitionDelay: `${delay[i]}ms` }}><i className="front"><span>★</span></i><b className="face"><span>{c ?? ""}</span></b></span>;
    return pick && !c ? <button key={i} className="tile can" aria-label={`Открыть клетку ${i + 1}`} onClick={() => pick(i)}>{t}</button> : <div key={i} className={"tile" + (c ? " on" : "")}>{t}</div>;
  })}</div>)}</div>)}</div>;
}
