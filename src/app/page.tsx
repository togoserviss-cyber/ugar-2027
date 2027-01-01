"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Host, Logo, Sky } from "@/components/bits";
import { mem, post } from "@/lib/client";

export default function Home() {
  const router = useRouter();
  const [code, setCode] = useState(""), [err, setErr] = useState(""), [busy, setBusy] = useState(false), [mine, setMine] = useState<string | null>(null);
  useEffect(() => setMine(mem.get("lastHost")), []);

  async function create(game: "quiz" | "bluff" | "spy" | "table", demo = false) {
    setBusy(true); setErr("");
    try {
      const r = await post<{ code: string; token: string }>("/api/rooms", null);
      mem.set(`host:${r.code}`, r.token); mem.set("lastHost", r.code);
      if (game !== "quiz") await post(`/api/rooms/${r.code}/host`, r.token, { type: "game", value: game });
      if (demo) await post(`/api/rooms/${r.code}/host`, r.token, { type: "bots" });
      if (demo && game === "table") await post(`/api/rooms/${r.code}/host`, r.token, { type: "fast", value: true });
      router.push(`/host/${r.code}`);
    } catch (e) { setErr((e as Error).message); setBusy(false); }
  }
  function go(where: "play" | "tv") {
    if (!/^\d{4}$/.test(code)) return setErr("Введите четыре цифры кода с экрана телевизора");
    router.push(`/${where}/${code}`);
  }

  return (
    <main className="page home">
      <Sky burst={0} rain={false} />
      <div className="home-top"><Host talking={false} /><Logo /></div>
      <form className="card" onSubmit={(e) => { e.preventDefault(); go("play"); }}>
        <h2>Есть код комнаты?</h2>
        <input className="code-in" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 4))} inputMode="numeric" autoComplete="off" placeholder="0000" aria-label="Код комнаты" />
        <div className="two">
          <button className="btn gold">Я игрок</button>
          <button type="button" className="btn" onClick={() => go("tv")}>Это телевизор</button>
        </div>
      </form>
      <div className="card">
        <h2>Вы хозяин праздника?</h2>
        <button className="btn red" disabled={busy} onClick={() => create("quiz")}>Новая викторина</button>
        <button className="btn bluff" disabled={busy} onClick={() => create("bluff")}>Новый «Блеф»</button>
        <button className="btn spy" disabled={busy} onClick={() => create("spy")}>Новый «Шпион»</button>
        <button className="btn table" disabled={busy} onClick={() => create("table")}>Последний за столом</button>
        <button className="btn ghost" disabled={busy} onClick={() => create("bluff", true)}>Попробовать «Блеф» с ботами</button>
        {mine && <button className="btn ghost" onClick={() => router.push(`/host/${mine}`)}>Вернуться в комнату {mine}</button>}
      </div>
      {err && <p className="err" role="alert">{err}</p>}
    </main>
  );
}
