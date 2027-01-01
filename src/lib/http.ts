import "server-only";
import { GameError } from "./game";
import { LibError } from "./library";
export const bearer = (req: Request) => req.headers.get("authorization")?.replace(/^Bearer /, "") || null;
export async function body(req: Request): Promise<Record<string, unknown>> { try { const b = await req.json(); return b && typeof b === "object" ? b : {}; } catch { return {}; } }
export async function run(f: () => Promise<unknown>) {
  try { return Response.json((await f()) ?? { ok: true }, { headers: { "Cache-Control": "no-store" } }); }
  catch (e) {
    if (e instanceof GameError || e instanceof LibError) return Response.json({ error: e.message }, { status: 400 });
    console.error(e); return Response.json({ error: "Ошибка на сервере. Попробуйте ещё раз" }, { status: 500 });
  }
}
