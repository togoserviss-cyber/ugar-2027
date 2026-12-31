import { tick, touch, view } from "@/lib/engine";
import { getRoom, save } from "@/lib/store";
export const dynamic = "force-dynamic";
// Живой поток: сервер сам присылает экрану каждое изменение игры.
export async function GET(req: Request, ctx: { params: Promise<{ code: string }> }) {
  const code = (await ctx.params).code;
  if (!getRoom(code)) return new Response("Нет комнаты", { status: 404 });
  const t = new URL(req.url).searchParams.get("t");
  const enc = new TextEncoder();
  let timer: NodeJS.Timeout | undefined;
  const stop = () => clearInterval(timer);
  const body = new ReadableStream({
    start(c) {
      let last = "", beat = 0;
      const step = () => {
        const r = getRoom(code);
        if (!r) return;
        try {
          const before = r.phaseId;
          touch(r, t); tick(r);
          if (r.phaseId !== before) save();
          const s = JSON.stringify(view(r, t));
          if (s !== last || Date.now() - beat > 5000) {
            last = s; beat = Date.now();
            c.enqueue(enc.encode(`data: ${s.slice(0, -1)},"now":${Date.now()}}\n\n`));
          }
        } catch (e) { stop(); if (!req.signal.aborted) console.error(e); }
      };
      step(); timer = setInterval(step, 200);
      req.signal.addEventListener("abort", () => { stop(); try { c.close(); } catch { /* уже закрыт */ } });
    },
    cancel: stop,
  });
  return new Response(body, { headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no" } });
}
