import { GameError, join } from "@/lib/game";
import { body, run } from "@/lib/http";
import { getRoom } from "@/lib/store";
export const POST = (req: Request, ctx: { params: Promise<{ code: string }> }) => run(async () => {
  const r = await getRoom((await ctx.params).code);
  if (!r) throw new GameError("Такой комнаты нет. Проверьте код");
  return join(r, (await body(req)).name);
});
