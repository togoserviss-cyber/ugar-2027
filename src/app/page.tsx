"use client";
import { useEffect, useState } from "react";
import { Logo, Wheel } from "@/components/bits";
import { call, mem } from "@/lib/client";
export default function Home() {
  const [code, setCode] = useState(""), [err, setErr] = useState(""), [busy, setBusy] = useState(false), [old, setOld] = useState<string | null>(null);
  useEffect(() => setOld(mem.get("lastRoom")), []);
  const make = async (to: string) => {
    setBusy(true); setErr("");
    try {
      let edits = null; try { edits = JSON.parse(mem.get("edits") ?? "null"); } catch { /* испорчено */ }
      const r = await call<{ code: string; hostToken: string }>("/api/rooms", null, { edits }), last = mem.get("lastRoom"); if (last) mem.del("backup:" + last);
      mem.set("host:" + r.code, r.hostToken); mem.set("lastRoom", r.code); location.href = to + r.code;
    } catch (e) { setErr((e as Error).message); setBusy(false); }
  };
  const go = (to: string, no: string) => { if (/^\d{4}$/.test(code)) location.href = to + code; else setErr(no); };
  return <main className="home"><div className="home-w"><Wheel spin={{ id: 0, rot: 12, ms: 0, sector: null }} /></div><Logo />
    <p className="lead">Крутите барабан, открывайте буквы и забирайте призы. Поле на телевизоре, ходы с телефонов.</p>
    <button className="big gold huge" onClick={() => make("/host/")} disabled={busy}>{busy ? "Создаю…" : "Создать игру"}</button>
    <button className="big line" onClick={() => make("/solo/")} disabled={busy}>Играть на одном компьютере</button>
    {old && <a className="link" href={"/host/" + old}>Вернуться в пульт {old}</a>}
    <form onSubmit={(e) => { e.preventDefault(); go("/play/", "Код состоит из четырёх цифр"); }}><label htmlFor="c">Есть код? Войдите как игрок</label><div className="row add"><input id="c" inputMode="numeric" maxLength={4} placeholder="0000" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} /><button>Войти</button></div><button type="button" className="link" onClick={() => go("/tv/", "Чтобы открыть поле на телевизоре, введите код")}>Открыть этот код как телевизор</button></form>
    {err && <p className="err" role="alert">{err}</p>}</main>;
}
