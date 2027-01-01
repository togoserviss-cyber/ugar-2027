import { run } from "@/lib/http";
import { LibError, ownerOf, searchSongs } from "@/lib/library";
export const GET = (req: Request) => run(async () => {
  ownerOf(req); const q = new URL(req.url).searchParams.get("q")?.trim() ?? "";
  if (q.length < 2) throw new LibError("Напишите название песни или исполнителя");
  try { return { songs: await searchSongs(q) }; } catch { throw new LibError("Каталог не отвечает. Попробуйте ещё раз"); }
});
