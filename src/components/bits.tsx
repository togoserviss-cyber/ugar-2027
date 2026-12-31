"use client";
import { useEffect, useRef } from "react";

/** Гирляндий, виртуальный ведущий: телевизор с бабочкой и гирляндой. */
export function Host({ talking, mood = "ok" }: { talking: boolean; mood?: "ok" | "wow" }) {
  const lamps = ["#ff5a4f", "#ffd27a", "#7fe3d6", "#ff5a4f", "#ffd27a", "#7fe3d6", "#ff5a4f"];
  return (
    <svg className={`mc ${talking ? "talk" : ""} ${mood}`} viewBox="0 0 200 240" role="img" aria-label="Ведущий Гирляндий">
      <path d="M52 240c0-46 14-62 48-62s48 16 48 62z" fill="#a3142c" />
      <path d="M84 180l16 40 16-40z" fill="#fff4dc" />
      <path d="M100 186l-26-13v27zM100 186l26-13v27z" fill="#ffd27a" /><circle cx="100" cy="186" r="6" fill="#d99a2b" />
      <g className="mc-head">
        <path d="M78 34L60 6M122 34l18-28" stroke="#ffd27a" strokeWidth="5" strokeLinecap="round" />
        <circle cx="60" cy="7" r="7" fill="#ff5a4f" /><circle cx="140" cy="7" r="7" fill="#7fe3d6" />
        <rect x="22" y="32" width="156" height="132" rx="26" fill="#7b4a24" /><rect x="29" y="39" width="142" height="118" rx="20" fill="#95602f" />
        <rect x="38" y="50" width="124" height="96" rx="24" fill="#06231f" stroke="#ffd27a" strokeWidth="3" />
        <g className="mc-eyes" fill="#ffd27a"><rect x="64" y="72" width="16" height="24" rx="8" /><rect x="120" y="72" width="16" height="24" rx="8" /></g>
        <path className="mc-brow" d="M60 65q12-8 24-2M116 60q12-6 24 4" stroke="#ffd27a" strokeWidth="4" fill="none" strokeLinecap="round" />
        <path className="mc-smile" d="M76 114q24 20 48 0" stroke="#ff8d7a" strokeWidth="6" fill="none" strokeLinecap="round" />
        <ellipse className="mc-mouth" cx="100" cy="120" rx="20" ry="11" fill="#ff8d7a" />
        <path d="M24 40q38 24 76 4t76-4" fill="none" stroke="#0d3d35" strokeWidth="3" />
        {lamps.map((c, i) => <circle key={i} className="lamp" style={{ animationDelay: `${i * 0.21}s` }} cx={28 + i * 24} cy={[43, 51, 52, 45, 40, 42, 41][i] + 4} r="6" fill={c} />)}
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
