import { newRoom } from "@/lib/game";
import { run } from "@/lib/http";
import { loadLib, ownerOf } from "@/lib/library";
import { warmVoice } from "@/lib/names";
import { freeCode, put } from "@/lib/store";
export const POST = (req: Request) => run(async () => {
  const owner = ownerOf(req); await loadLib(owner);
  const r = newRoom(await freeCode(), owner); put(r); warmVoice();
  return { code: r.code, hostToken: r.hostToken };
});
