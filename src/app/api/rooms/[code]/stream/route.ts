import { view } from "@/lib/game";
import { getRoom, streams, subscribe } from "@/lib/store";
export const dynamic = "force-dynamic";
// Живой поток: сервер присылает экрану каждое изменение игры в тот же миг.
export async function GET(req: Request, ctx: { params: Promise<{ code: string }> }) {
  const code = (await ctx.params).code, first = await getRoom(code);
  if (!first) return new Response("Нет комнаты", { status: 404 });
  const u = new URL(req.url).searchParams, t = u.get("t"), tv = u.has("tv"), enc = new TextEncoder();
  let stop = () => {};
  const body = new ReadableStream({
    start(c) {
      const send = async () => { const r = await getRoom(code); if (!r) return; try { c.enqueue(enc.encode(`data: ${JSON.stringify(view(r, t, tv))}\n\n`)); } catch { stop(); } };
      const off = subscribe(code, send), beat = setInterval(send, 5000);
      const end = () => { stop(); try { c.close(); } catch { /* уже закрыт */ } };
      stop = () => { off(); clearInterval(beat); streams.delete(end); };
      streams.add(end);
      send();
      req.signal.addEventListener("abort", () => { stop(); try { c.close(); } catch { /* уже закрыт */ } });
    },
    cancel: () => stop(),
  });
  return new Response(body, { headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no" } });
}
