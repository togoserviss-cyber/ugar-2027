import { GameError } from "@/lib/game";
import { body, run } from "@/lib/http";
import { unpack } from "@/lib/store";
export const POST = (req: Request) => run(async () => { const r = unpack(String((await body(req)).blob ?? "").slice(0, 400_000)); if (!r) throw new GameError("Эту партию не восстановить"); return { code: r.code }; });
