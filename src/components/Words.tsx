"use client";
import { useCallback, useEffect, useState } from "react";
import { call, mem } from "@/lib/client";
import { CATS, type Edits, type Word } from "@/lib/types";
export default function Words({ code }: { code: string }) {
  const [d, setD] = useState<{ words: Word[]; edits: Edits; done: string[] } | null>(null), [err, setErr] = useState(""), [ok, setOk] = useState(""), [cat, setCat] = useState(-1), [q, setQ] = useState(""), [ed, setEd] = useState<{ id: string; w: string; h: string; c: number } | null>(null), [busy, setBusy] = useState(false);
  const tk = () => mem.get("host:" + code);
  const load = useCallback(() => call<NonNullable<typeof d>>(`/api/rooms/${code}/words`, tk()).then(setD).catch((e) => setErr(e.message)), [code]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { void load(); }, [load]);
  const put = async (edits: Edits, note: string, must?: string) => {
    setBusy(true); setErr(""); setOk("");
    try {
      await call(`/api/rooms/${code}/host`, tk(), { type: "edits", edits }); const n = await call<NonNullable<typeof d>>(`/api/rooms/${code}/words`, tk());
      const x = must && n.words.find((z) => z.id === must), want = must && (edits.add.find((z) => z.id === must) ?? edits.edit[must]);
      setD(n); mem.set("edits", JSON.stringify(n.edits));
      if (must && (!x || (want && x.h !== want.h.trim()))) throw new Error("Слово не подошло: только русские буквы, от 3, до 16 букв в слове, и обязательно подсказка");
      setOk(note); setEd(null);
    } catch (e) { setErr((e as Error).message); } setBusy(false);
  };
  const save = () => {
    if (!ed || !d) return; const e = structuredClone(d.edits), { id, w, h, c } = ed;
    if (id.startsWith("own-")) { const i = e.add.findIndex((x) => x.id === id), n = { id, w, h, c, own: true }; if (i < 0) e.add.unshift(n); else e.add[i] = n; } else e.edit[id] = { w, h, c };
    void put(e, "Сохранено", id);
  };
  const del = (x: Word) => { const e = structuredClone(d!.edits); if (x.own) e.add = e.add.filter((z) => z.id !== x.id); else e.off.push(x.id); void put(e, `«${x.w}» убрано`); };
  const now = async (x: Word) => { setErr(""); setOk(""); try { await call(`/api/rooms/${code}/host`, tk(), { type: "task", id: x.id }); setOk("Слово загадано, оно уже на экране"); } catch (e) { setErr((e as Error).message + ". Загадать слово можно перед раундом или во время хода"); } };
  const form = ed && <form className="word-ed" onSubmit={(e) => { e.preventDefault(); save(); }}><label>Слово<input value={ed.w} maxLength={30} onChange={(e) => setEd({ ...ed, w: e.target.value.toUpperCase() })} /></label><label>Подсказка<input value={ed.h} maxLength={160} onChange={(e) => setEd({ ...ed, h: e.target.value })} /></label><label className="sel">Категория<select value={ed.c} onChange={(e) => setEd({ ...ed, c: Number(e.target.value) })}>{CATS.map((c, i) => <option key={c} value={i}>{c}</option>)}</select></label><div className="row two"><button className="big gold" disabled={busy || !ed.w.trim() || !ed.h.trim()}>Сохранить</button><button type="button" className="big line" onClick={() => setEd(null)}>Отмена</button></div></form>;
  const list = d?.words.filter((x) => (cat < 0 || x.c === cat) && (x.w + x.h).toLowerCase().includes(q.trim().toLowerCase())) ?? [];
  return <main className="phone host"><header className="ph"><b>Слова</b><a className="link" href={"/host/" + code}>К пульту</a></header><p className="dim">Здесь видны ответы. Не показывайте экран игрокам.</p>
    {err && <p className="err" role="alert">{err}</p>}{ok && <p className="note" role="status">{ok}</p>}
    {ed?.id.startsWith("own-") && !d?.words.some((x) => x.id === ed.id) ? <section className="card"><h2>Новое слово</h2>{form}</section> : <button className="big gold" disabled={!d} onClick={() => setEd({ id: "own-" + Math.random().toString(36).slice(2, 10).padEnd(6, "0"), w: "", h: "", c: cat < 0 ? CATS.length - 1 : cat })}>Добавить своё слово</button>}
    <section className="card"><label className="sel">Категория<select value={cat} onChange={(e) => setCat(Number(e.target.value))}><option value={-1}>Все</option>{CATS.map((c, i) => <option key={c} value={i}>{c}</option>)}</select></label><input placeholder="Найти слово" aria-label="Найти слово" value={q} onChange={(e) => setQ(e.target.value)} /><p className="dim">Слов: {list.length}</p>
      <ul className="words">{list.map((x) => <li key={x.id}>{ed?.id === x.id ? form : <><div><b>{x.w}</b>{x.own && <em>своё</em>}{d!.done.includes(x.id) && <em>уже было</em>}<small>{x.h}</small></div><div className="w-act"><button className="link" disabled={busy} onClick={() => now(x)}>загадать</button><button className="link" disabled={busy} onClick={() => setEd({ id: x.id, w: x.w, h: x.h, c: x.c })}>изменить</button><button className="link" disabled={busy} onClick={() => del(x)}>убрать</button></div></>}</li>)}</ul>
      {d && (d.edits.off.length > 0 || Object.keys(d.edits.edit).length > 0) && <button className="link" onClick={() => put({ ...d.edits, off: [], edit: {} }, "Встроенные слова снова как были")}>Вернуть встроенные слова</button>}</section></main>;
}
