import { GameError, act } from "@/lib/game";
import { bearer, body, run } from "@/lib/http";
import { getRoom } from "@/lib/store";
export const POST = (req: Request, ctx: { params: Promise<{ code: string }> }) => run(async () => {
  const r = await getRoom((await ctx.params).code);
  if (!r) throw new GameError("Такой комнаты нет. Проверьте код");
  return act(r, bearer(req), await body(req));
});
