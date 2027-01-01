import { newRoom } from "@/lib/game";
import { body, run } from "@/lib/http";
import { warmVoice } from "@/lib/names";
import { freeCode, put } from "@/lib/store";
export const POST = (req: Request) => run(async () => { const r = newRoom(freeCode(), (await body(req)).edits); put(r); warmVoice(); return { code: r.code, hostToken: r.hostToken }; });
