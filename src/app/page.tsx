"use client";
import { useEffect, useState } from "react";
import { Logo, Volta } from "@/components/bits";
import { call, mem, owner } from "@/lib/client";
export default function Home() {
  const [code, setCode] = useState(""), [err, setErr] = useState(""), [busy, setBusy] = useState(false), [old, setOld] = useState<string | null>(null);
  useEffect(() => setOld(mem.get("lastRoom")), []);
  const make = async () => {
    setBusy(true); setErr("");
    try { const r = await call<{ code: string; hostToken: string }>("/api/rooms", owner(), {}); mem.set("host:" + r.code, r.hostToken); mem.set("lastRoom", r.code); location.href = "/host/" + r.code; }
    catch (e) { setErr((e as Error).message); setBusy(false); }
  };
  return (
    <main className="home"><div className="home-top"><Logo /><div className="volta-box"><Volta mood="happy" /></div></div>
      <p className="lead">Телевизор играет хиты, телефоны становятся кнопками, а диджей Вольта объявляет каждого по имени.</p>
      <button className="big pink" onClick={make} disabled={busy}>{busy ? "Создаю…" : "Создать игру"}</button>
      {old && <a className="big line" href={"/host/" + old}>Вернуться в пульт {old}</a>}
      <form onSubmit={(e) => { e.preventDefault(); if (/^\d{4}$/.test(code)) location.href = "/play/" + code; else setErr("Код состоит из четырёх цифр"); }}>
        <label htmlFor="c">Есть код? Войдите как игрок</label><div className="row"><input id="c" inputMode="numeric" maxLength={4} placeholder="0000" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} /><button>Войти</button></div>
        <button type="button" className="link" onClick={() => { if (/^\d{4}$/.test(code)) location.href = "/tv/" + code; else setErr("Чтобы открыть сцену на телевизоре, введите код"); }}>Открыть этот код как телевизор</button></form>
      {err && <p className="err" role="alert">{err}</p>}
      <a className="link" href="/library">Библиотека песен</a>
    </main>);
}
