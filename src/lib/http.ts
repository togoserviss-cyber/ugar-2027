import "server-only";
import { GameError, tick, type Room } from "./engine";
import { getRoom, save } from "./store";

export const auth = (req: Request) => req.headers.get("authorization")?.replace(/^Bearer /, "") || null;

/** Общая обёртка для команд: находит комнату, выполняет, сохраняет, понятно сообщает об ошибке. */
export async function act(req: Request, ctx: { params: Promise<{ code: string }> }, fn: (r: Room, t: string | null, body: Record<string, unknown>) => unknown) {
  const room = getRoom((await ctx.params).code);
  if (!room) return Response.json({ error: "Комната не найдена. Проверьте код" }, { status: 404 });
  try {
    const body = await req.json().catch(() => ({}));
    tick(room);
    const out = fn(room, auth(req), body && typeof body === "object" ? body : {});
    save();
    return Response.json(out ?? { ok: true });
  } catch (e) {
    if (e instanceof GameError) return Response.json({ error: e.message }, { status: 400 });
    console.error(e);
    return Response.json({ error: "Ошибка сервера" }, { status: 500 });
  }
}
