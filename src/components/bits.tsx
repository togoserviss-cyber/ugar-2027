"use client";
import { useEffect, useRef } from "react";

/** Феликс Гирляндов, ведущий. Рот двигается по громкости записи: переменная --m на корневом элементе. */
export function Host({ talking, mood = "ok" }: { talking: boolean; mood?: "ok" | "wow" }) {
  return (
    <svg className={`mc ${talking ? "talk" : ""} ${mood}`} viewBox="0 0 340 380" role="img" aria-label="Ведущий Феликс Гирляндов">
      <defs>
        <linearGradient id="skin" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stopColor="#ffd9b8" /><stop offset=".55" stopColor="#f0b78d" /><stop offset="1" stopColor="#c98560" /></linearGradient>
        <linearGradient id="neck" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#a9653f" /><stop offset="1" stopColor="#dfa077" /></linearGradient>
        <linearGradient id="velvet" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stopColor="#d3243f" /><stop offset=".5" stopColor="#9c1229" /><stop offset="1" stopColor="#560714" /></linearGradient>
        <linearGradient id="hair" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stopColor="#6b412a" /><stop offset=".5" stopColor="#3a2015" /><stop offset="1" stopColor="#1f100a" /></linearGradient>
        <linearGradient id="gold" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stopColor="#fff0b8" /><stop offset=".5" stopColor="#e8b04a" /><stop offset="1" stopColor="#8f5a14" /></linearGradient>
        <linearGradient id="satin" x1="0" x2="1"><stop offset="0" stopColor="#3a3340" /><stop offset=".5" stopColor="#15111a" /><stop offset="1" stopColor="#2c2633" /></linearGradient>
        <radialGradient id="iris"><stop offset=".25" stopColor="#0c1f1b" /><stop offset=".3" stopColor="#2f8f7a" /><stop offset="1" stopColor="#14584a" /></radialGradient>
        <radialGradient id="blush"><stop offset="0" stopColor="#f0705a" stopOpacity=".5" /><stop offset="1" stopColor="#f0705a" stopOpacity="0" /></radialGradient>
      </defs>
      <g className="mc-body">
        <path d="M14 380c2-70 26-98 92-114h128c66 16 90 44 92 114z" fill="url(#velvet)" />
        <path d="M122 262l48 118 48-118z" fill="#fbf6ea" /><path d="M170 300v80" stroke="#d8cfbb" strokeWidth="2" />
        <circle cx="170" cy="322" r="3.4" fill="#15111a" /><circle cx="170" cy="348" r="3.4" fill="#15111a" />
        <path d="M124 256L92 286l26 10-10 14 58 70zM216 256l32 30-26 10 10 14-58 70z" fill="url(#satin)" />
        <path d="M244 326l34-6-3 20-29 3z" fill="#fff0b8" /><path d="M246 326l8-14 9 11 8-12 6 9z" fill="#e8b04a" />
        {[[42, 340], [60, 306], [76, 352], [290, 300], [304, 346], [262, 290], [82, 322], [280, 362]].map(([x, y], i) => <path key={i} className="glint" style={{ animationDelay: `${i * 0.37}s` }} d={`M${x} ${y - 5}l1.5 3.5 3.5 1.5-3.5 1.5-1.5 3.5-1.5-3.5-3.5-1.5 3.5-1.5z`} fill="#fff0c8" />)}
      </g>
      <g className="mc-head">
        <path d="M138 206h64v46q-32 30-64 0z" fill="url(#neck)" />
        <path d="M170 262l-40-18q-8 18 0 36zM170 262l40-18q8 18 0 36z" fill="url(#gold)" /><rect x="160" y="250" width="20" height="24" rx="6" fill="#b87f28" />
        <ellipse cx="91" cy="140" rx="13" ry="21" fill="#dc9c72" /><ellipse cx="249" cy="140" rx="13" ry="21" fill="#c07f59" />
        <path d="M94 110c0-52 34-76 76-76s76 24 76 76c0 52-10 82-34 104q-20 18-42 18t-42-18c-24-22-34-52-34-104z" fill="url(#skin)" />
        <path d="M107 178q14 44 63 48 49-4 63-48-6 34-23 48-18 16-40 16t-40-16q-17-14-23-48z" fill="#5a3524" opacity=".22" />
        <circle cx="118" cy="166" r="20" fill="url(#blush)" /><circle cx="222" cy="166" r="20" fill="url(#blush)" />
        <g className="mc-eyes">
          <path d="M112 136q20-20 42 0-20 16-42 0zM186 136q22-20 42 0-22 16-42 0z" fill="#fffdf6" />
          <g className="mc-gaze"><circle cx="134" cy="134" r="10" fill="url(#iris)" /><circle cx="207" cy="134" r="10" fill="url(#iris)" /><circle cx="137.500" cy="130" r="3" fill="#fff" /><circle cx="210.500" cy="130" r="3" fill="#fff" /></g>
          <path d="M110 137q22-24 46-1M184 136q24-23 46 1" fill="none" stroke="#2b160e" strokeWidth="4.500" strokeLinecap="round" />
        </g>
        <path className="mc-brow" d="M106 112q22-18 48-6M186 104q28-12 48 10" fill="none" stroke="#33190f" strokeWidth="9" strokeLinecap="round" />
        <path d="M168 134q-10 28-12 34 6 8 22 5" fill="none" stroke="#b36f49" strokeWidth="4" strokeLinecap="round" /><path d="M170 130l3 34" stroke="#ffe7d0" strokeWidth="5" strokeLinecap="round" opacity=".55" />
        <path d="M170 183q-10-9-22-5-14 5-26-3 8 17 26 16 14-1 22-6 8 5 22 6 18 1 26-16-12 8-26 3-12-4-22 5z" fill="#33190f" />
        <path className="mc-smile" d="M138 198q32 24 64-2-8 26-32 26t-32-24z" fill="#fff" stroke="#8c3a30" strokeWidth="3" strokeLinejoin="round" />
        <g className="mc-mouth"><path d="M142 196q28-8 56 0-2 32-28 32t-28-32z" fill="#4d0f14" /><path d="M146 197q24-6 48 0l-2 7q-22 4-44 0z" fill="#fff" /><path d="M152 220q18-12 36 0-8 8-18 8t-18-8z" fill="#e0685f" /></g>
        <path d="M90 122c-10-50 18-98 76-104 28-3 40-12 52-14-4 10-8 14-12 16 32 4 54 38 45 102-6-10-9-28-14-40-20 6-54 4-78-12-2 10-10 18-22 20-22 4-36 10-47 32z" fill="url(#hair)" />
        <path d="M112 70q22-34 66-36M126 78q18-28 56-32M196 38q28 8 38 38" fill="none" stroke="#a06a45" strokeWidth="4" strokeLinecap="round" opacity=".6" />
      </g>
      <g className="mc-mic">
        <path d="M58 380l14-70 24 4-8 66z" fill="#7a0d20" /><path d="M62 330q-2-26 18-34 22-4 28 12 2 20-12 30-18 8-34-8z" fill="url(#skin)" /><path d="M68 308q14 2 30-6M66 320q18 2 36-6" stroke="#b36f49" strokeWidth="2.5" fill="none" />
        <path d="M80 340l20-66 14 5-18 66z" fill="url(#satin)" /><circle cx="112" cy="258" r="21" fill="url(#gold)" /><path d="M94 250q18-10 36 2M92 260q20-8 40 2M97 271q16-6 30 0M104 240q-6 18 0 36M118 239q6 18 0 38" stroke="#8f5a14" strokeWidth="1.800" fill="none" />
      </g>
    </svg>
  );
}

/** Рамка из лампочек. На вопросе это таймер: лампы гаснут по кругу. */
export function Bulbs({ frac }: { frac: number | null }) {
  const X = 26, Y = 14, pos: [number, number][] = [];
  for (let i = 0; i < X; i++) pos.push([(i + 0.5) / X, 0]);
  for (let i = 0; i < Y; i++) pos.push([1, (i + 0.5) / Y]);
  for (let i = X - 1; i >= 0; i--) pos.push([(i + 0.5) / X, 1]);
  for (let i = Y - 1; i >= 0; i--) pos.push([0, (i + 0.5) / Y]);
  const lit = frac === null ? pos.length : Math.ceil(frac * pos.length);
  return (
    <div className={`bulbs ${frac === null ? "chase" : frac < 0.27 ? "hot" : ""}`} aria-hidden>
      {pos.map(([x, y], i) => <i key={i} className={i < lit ? "" : "off"} style={{ left: `${x * 100}%`, top: `${y * 100}%`, animationDelay: `${(i % 4) * 0.3}s` }} />)}
    </div>
  );
}

/** Снег всегда, конфетти — по команде. */
export function Sky({ burst, rain }: { burst: number; rain: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null), api = useRef<(n: number) => void>(() => {}), raining = useRef(rain);
  raining.current = rain;
  useEffect(() => {
    const c = ref.current!, x = c.getContext("2d")!;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    type C = { x: number; y: number; vx: number; vy: number; s: number; r: number; vr: number; c: string };
    let conf: C[] = [];
    const cols = ["#ffd27a", "#ff5a4f", "#7fe3d6", "#fff4dc", "#e0a93b"];
    const fit = () => { c.width = Math.min(1920, innerWidth); c.height = c.width * innerHeight / innerWidth; };
    fit(); addEventListener("resize", fit);
    const snow = Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random(), r: 0.6 + Math.random() * 2.2, v: 0.0004 + Math.random() * 0.0009, p: Math.random() * 6 }));
    const piece = (px: number, py: number, vx: number, vy: number): C => ({ x: px, y: py, vx, vy, s: 6 + Math.random() * 9, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.3, c: cols[Math.floor(Math.random() * cols.length)] });
    api.current = (n) => { if (!calm) for (let i = 0; i < n; i++) { const l = i % 2; conf.push(piece(l ? 0 : c.width, c.height * 0.75, (l ? 1 : -1) * (5 + Math.random() * 16), -8 - Math.random() * 17)); } };
    const draw = () => {
      x.clearRect(0, 0, c.width, c.height);
      x.fillStyle = "rgba(255,244,220,.55)";
      for (const s of snow) {
        s.y += s.v; if (s.y > 1) { s.y = -0.02; s.x = Math.random(); }
        x.beginPath(); x.arc((s.x + Math.sin(s.y * 9 + s.p) * 0.012) * c.width, s.y * c.height, s.r, 0, 7); x.fill();
      }
      if (raining.current && !calm && conf.length < 260) conf.push(piece(Math.random() * c.width, -20, (Math.random() - 0.5) * 2, 2 + Math.random() * 2));
      conf = conf.filter((p) => p.y < c.height + 30);
      for (const p of conf) {
        p.vy = Math.min(p.vy + 0.32, 4.5); p.vx *= 0.985; p.x += p.vx; p.y += p.vy; p.r += p.vr;
        x.save(); x.translate(p.x, p.y); x.rotate(p.r); x.fillStyle = p.c; x.fillRect(-p.s / 2, -p.s / 4 * Math.cos(p.r * 2), p.s, p.s / 2 * Math.cos(p.r * 2)); x.restore();
      }
      raf = requestAnimationFrame(draw);
    };
    draw();
    return () => { cancelAnimationFrame(raf); removeEventListener("resize", fit); };
  }, []);
  useEffect(() => { if (burst) api.current(170); }, [burst]);
  return <canvas ref={ref} className="sky" aria-hidden />;
}

export const LETTERS = ["А", "Б", "В", "Г"];
export const Face = ({ name, hue }: { name: string; hue: number }) => <b className={`face h${hue}`} aria-hidden>{name.replace(/^Бот /, "").slice(0, 1).toUpperCase()}</b>;
export const Logo = () => (
  <h1 className="logo"><span>Новогодний</span><strong>Угар</strong><em>AI Show 2027</em></h1>
);
export const BluffLogo = () => (
  <h1 className="logo bl-logo"><span>Новогодний</span><strong>Блеф</strong><em>Детектор лжи включён</em></h1>
);
export const SpyLogo = () => (
  <h1 className="logo sp-logo"><span>Новогодний</span><strong>Шпион</strong><em>Совершенно секретно</em></h1>
);
export const TableLogo = () => (
  <h1 className="logo tb-logo"><span>Последний</span><strong>За столом</strong><em>Шесть мест, один победитель</em></h1>
);
