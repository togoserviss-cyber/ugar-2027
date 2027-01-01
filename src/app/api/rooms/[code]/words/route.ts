import { GameError, allWords } from "@/lib/game";
import { bearer, run } from "@/lib/http";
import { getRoom } from "@/lib/store";
export const GET = (req: Request, ctx: { params: Promise<{ code: string }> }) => run(async () => {
  const r = await getRoom((await ctx.params).code);
  if (!r || bearer(req) !== r.hostToken) throw new GameError("Это доступно только ведущему");
  return { words: allWords(r), edits: r.edits, done: r.done };
});
