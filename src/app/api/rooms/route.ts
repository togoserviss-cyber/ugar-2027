import { baseFor, newRoom } from "@/lib/store";
export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  const r = newRoom(baseFor(req));
  return Response.json({ code: r.code, token: r.hostToken });
}
