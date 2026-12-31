import { join } from "@/lib/engine";
import { act } from "@/lib/http";
export const POST = (req: Request, ctx: { params: Promise<{ code: string }> }) => act(req, ctx, (r, _t, b) => join(r, b.name));
