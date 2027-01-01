import { run } from "@/lib/http";
import { LibError, ownerOf, saveFile } from "@/lib/library";
export const POST = (req: Request) => run(async () => {
  const o = ownerOf(req);
  if (Number(req.headers.get("content-length") ?? 0) > 9.5 * 1024 * 1024) throw new LibError("Файл больше 9 МБ. Обрежьте его или сохраните как MP3");
  if (req.headers.get("x-rights") !== "yes") throw new LibError("Подтвердите, что у вас есть право использовать этот файл");
  return { id: await saveFile(o, decodeURIComponent(req.headers.get("x-title") ?? ""), Buffer.from(await req.arrayBuffer())) };
});
