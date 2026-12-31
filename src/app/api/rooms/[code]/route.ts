import { tick, touch, view } from "@/lib/engine";
import { auth } from "@/lib/http";
import { getRoom } from "@/lib/store";
export const dynamic = "force-dynamic";
// Запасной способ: если живой поток оборвался, экран спрашивает состояние сам.
export async function GET(req: Request, ctx: { params: Promise<{ code: string }> }) {
  const r = getRoom((await ctx.params).code);
  if (!r) return Response.json({ error: "Комната не найдена. Проверьте код" }, { status: 404 });
  const t = auth(req);
  touch(r, t); tick(r);
  return Response.json({ ...view(r, t), now: Date.now() });
}
