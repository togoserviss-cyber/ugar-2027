import { answer } from "@/lib/engine";
import { act } from "@/lib/http";
export const POST = (req: Request, ctx: { params: Promise<{ code: string }> }) => act(req, ctx, (r, t, b) => answer(r, t, b.choice));
