import { GameError } from "@/lib/game";
import { bearer, run } from "@/lib/http";
import { getRoom, pack } from "@/lib/store";
export const GET = (req: Request, ctx: { params: Promise<{ code: string }> }) => run(async () => {
  const r = await getRoom((await ctx.params).code);
  if (!r || bearer(req) !== r.hostToken) throw new GameError("Это доступно только ведущему");
  return { blob: pack(r) };
});
