"use client";
import { useEffect, useRef, useState } from "react";
import { mouth, spectrum } from "@/lib/sound";
import { COLORS } from "@/lib/client";

export function Logo() {
  return <div className="logo" role="img" aria-label="Угадай хит — Music Show"><span>Угадай</span><b>хит</b><i>music show</i></div>;
}
export const Dot = ({ c }: { c: number }) => <i className="dot" style={{ background: COLORS[c] }} />;

/** Диджей Вольта: рот двигается по настоящему звуку голоса, голова — по музыке. */
export function Volta({ mood = "calm" }: { mood?: "calm" | "happy" | "sad" | "hot" }) {
  const lip = useRef<SVGEllipseElement>(null), head = useRef<SVGGElement>(null), bars = useRef<SVGGElement>(null), smile = useRef<SVGPathElement>(null);
  useEffect(() => {
    let id = 0, m = 0, b = 0; const s = new Float32Array(10);
    const f = () => {
      m += (mouth() - m) * 0.45; spectrum(s); b += ((s[0] + s[1]) / 2 - b) * 0.3; const t = performance.now() / 1000;
      lip.current?.setAttribute("ry", String(1 + m * 11)); lip.current?.setAttribute("rx", String(10 + m * 3)); if (lip.current) lip.current.style.opacity = m > 0.06 ? "1" : "0"; if (smile.current) smile.current.style.opacity = m > 0.06 ? "0" : "1";
      head.current?.setAttribute("transform", `translate(0 ${(Math.sin(t * 2) * 1.5 + b * 9).toFixed(2)}) rotate(${(Math.sin(t * 1.3) * 2 + m * 2).toFixed(2)} 120 150)`);
      if (bars.current) Array.from(bars.current.children).forEach((c, i) => c.setAttribute("transform", `translate(0 262) scale(1 ${(0.25 + s[i] * 1.5).toFixed(2)}) translate(0 -262)`));
      id = requestAnimationFrame(f);
    };
    id = requestAnimationFrame(f); return () => cancelAnimationFrame(id);
  }, []);
  const brow = mood === "sad" ? 5 : mood === "hot" ? -5 : 0;
  return (
    <svg className="volta" viewBox="0 0 240 280" aria-hidden="true">
      <defs>
        <linearGradient id="vh" x1="0" x2="1" y2="1"><stop offset="0" stopColor="#ff5bb0" /><stop offset=".55" stopColor="#b03cff" /><stop offset="1" stopColor="#3f5bff" /></linearGradient>
        <linearGradient id="vg" x1="0" x2="1"><stop offset="0" stopColor="#2ad4ff" /><stop offset="1" stopColor="#ff2e93" /></linearGradient>
        <linearGradient id="vj" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#3a1a78" /><stop offset="1" stopColor="#170a35" /></linearGradient>
      </defs>
      <path d="M28 280c2-46 34-66 66-70h52c32 4 64 24 66 70z" fill="url(#vj)" /><path d="M94 210l26 34 26-34" fill="none" stroke="#ffc94a" strokeWidth="4" strokeLinejoin="round" /><path d="M128 250l-14 16h10l-6 14" fill="none" stroke="#ffc94a" strokeWidth="5" strokeLinejoin="round" strokeLinecap="round" />
      <g ref={head}>
        <path d="M52 128c-8-62 30-98 74-98 48 0 76 38 66 98-3 24 4 46-10 64-8 10-22 6-26-6H80c-10 20-34 14-32-10 2-16 6-30 4-48z" fill="url(#vh)" />
        <path d="M100 180h40v28c-8 14-32 14-40 0z" fill="#d99a7c" /><path d="M76 118c0-34 18-50 44-50s44 16 44 50c0 42-20 74-44 74s-44-32-44-74z" fill="#f3b797" />
        <path d="M74 112c4-36 30-56 58-50 22 4 34 20 34 46-22 2-44-8-54-26-6 16-20 28-38 30z" fill="url(#vh)" />
        <rect x="76" y="110" width="88" height="27" rx="13" fill="url(#vg)" /><path d="M86 118h26M130 118h12" stroke="#fff" strokeOpacity=".75" strokeWidth="4" strokeLinecap="round" />
        <path d={`M86 ${103 - brow}l22 ${brow - 3}M154 ${103 - brow}l-22 ${brow - 3}`} stroke="#7a2bb5" strokeWidth="5" strokeLinecap="round" />
        <path d="M118 142l-3 10h8" fill="none" stroke="#c9805f" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        <path ref={smile} d={mood === "sad" ? "M108 172q12-8 24 0" : "M106 164q14 13 28 0"} fill="none" stroke="#b3225f" strokeWidth="5" strokeLinecap="round" /><ellipse ref={lip} cx="120" cy="167" rx="10" ry="2" fill="#6d1038" stroke="#d93578" strokeWidth="3" style={{ opacity: 0 }} />
        <path d="M62 126C56 54 92 22 120 22s64 32 58 104" fill="none" stroke="#1b1036" strokeWidth="11" strokeLinecap="round" /><path d="M66 100c2-44 28-70 54-70" fill="none" stroke="#6a45c9" strokeWidth="3" strokeLinecap="round" />
        <rect x="50" y="108" width="25" height="46" rx="12" fill="#1b1036" stroke="#ffc94a" strokeWidth="4" /><rect x="165" y="108" width="25" height="46" rx="12" fill="#1b1036" stroke="#ffc94a" strokeWidth="4" />
      </g>
      <rect x="10" y="244" width="220" height="40" rx="8" fill="#0d0620" stroke="#8b3dff" strokeWidth="3" />
      <g ref={bars}>{Array.from({ length: 10 }, (_, i) => <rect key={i} x={26 + i * 19.5} y="250" width="12" height="24" rx="3" fill={i > 7 ? "#ffc94a" : i > 4 ? "#ff2e93" : "#3f7bff"} />)}</g>
    </svg>
  );
}

/** Живая световая стена: столбики спектра по краю сцены. */
export function Wall() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!, x = c.getContext("2d")!, N = 56, s = new Float32Array(N), y = new Float32Array(N); let id = 0, last = 0;
    const size = () => { c.width = Math.min(1280, innerWidth); c.height = Math.round(c.width * 0.2); }; size(); addEventListener("resize", size);
    const f = (t: number) => {
      id = requestAnimationFrame(f); if (t - last < 30) return; last = t; spectrum(s); const W = c.width, H = c.height, w = W / N; x.clearRect(0, 0, W, H);
      for (let i = 0; i < N; i++) {
        const k = Math.abs(i - N / 2 + 0.5) * 2, v = Math.max(s[Math.min(N - 1, Math.floor(k))], 0.05 + 0.035 * Math.sin(t / 700 + i * 0.5)); y[i] = Math.max(v, y[i] - 0.03);
        const rows = Math.ceil(y[i] * 15); for (let r = 0; r < rows; r++) { x.fillStyle = r > 11 ? "#ffc94a" : r > 7 ? "#ff2e93" : `hsl(${232 + r * 6 + (i / N) * 40} 95% 62%)`; x.globalAlpha = 0.85 - r * 0.02; x.fillRect(i * w + 2, H - (r + 1) * (H / 15) + 2, w - 4, H / 15 - 3); }
      }
    };
    id = requestAnimationFrame(f); return () => { cancelAnimationFrame(id); removeEventListener("resize", size); };
  }, []);
  return <canvas ref={ref} className="wall" aria-hidden="true" />;
}

/** Круговая звуковая волна вокруг стоимости. */
export function Ring({ hot }: { hot?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null), h = useRef(hot); h.current = hot;
  useEffect(() => {
    const c = ref.current!, x = c.getContext("2d")!, N = 48, s = new Float32Array(N), y = new Float32Array(N); let id = 0, last = 0; c.width = c.height = 720;
    const f = (t: number) => {
      id = requestAnimationFrame(f); if (t - last < 30) return; last = t; spectrum(s); x.clearRect(0, 0, 720, 720); x.lineCap = "round"; x.lineWidth = 9;
      for (let i = 0; i < N * 2; i++) {
        const k = i < N ? i : N * 2 - 1 - i; y[k] += (s[k] - y[k]) * 0.25; const a = (i / (N * 2)) * Math.PI * 2 - Math.PI / 2, r = 222, l = 8 + y[k] * 120;
        x.strokeStyle = h.current ? `hsl(${42 - y[k] * 20} 100% 62%)` : `hsl(${225 + (k / N) * 110} 100% ${58 + y[k] * 12}%)`; x.beginPath(); x.moveTo(360 + Math.cos(a) * r, 360 + Math.sin(a) * r); x.lineTo(360 + Math.cos(a) * (r + l), 360 + Math.sin(a) * (r + l)); x.stroke();
      }
    };
    id = requestAnimationFrame(f); return () => cancelAnimationFrame(id);
  }, []);
  return <canvas ref={ref} className="ring" aria-hidden="true" />;
}
/** Число, которое докручивается до нового значения. */
export function Count({ n, f }: { n: number; f: (n: number) => string }) {
  const [v, set] = useState(n), cur = useRef(n);
  useEffect(() => { const a = cur.current, t0 = performance.now(); let id = 0; const s = (t: number) => { const k = Math.min(1, Math.max(0, (t - t0) / 700)), x = Math.round(a + (n - a) * (1 - (1 - k) ** 3)); cur.current = x; set(x); if (k < 1) id = requestAnimationFrame(s); }; id = requestAnimationFrame(s); return () => cancelAnimationFrame(id); }, [n]);
  return <>{f(v)}</>;
}
