import { view } from "@/lib/game";
import { bearer } from "@/lib/http";
import { getRoom } from "@/lib/store";
export async function GET(req: Request, ctx: { params: Promise<{ code: string }> }) {
  const r = await getRoom((await ctx.params).code);
  if (!r) return Response.json({ error: "Такой комнаты нет. Проверьте код" }, { status: 404 });
  return Response.json(view(r, bearer(req), new URL(req.url).searchParams.has("tv")), { headers: { "Cache-Control": "no-store" } });
}
