import { nameSound } from "@/lib/names";
export async function GET(_: Request, ctx: { params: Promise<{ id: string }> }) {
  const id = (await ctx.params).id, b = /^[a-f0-9]{20}$/.test(id) ? await nameSound(id) : null;
  return b ? new Response(new Uint8Array(b), { headers: { "Content-Type": "audio/wav", "Cache-Control": "public, max-age=604800, immutable" } }) : new Response(null, { status: 404 });
}
