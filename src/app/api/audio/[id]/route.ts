import { readFile } from "@/lib/library";
export async function GET(_: Request, ctx: { params: Promise<{ id: string }> }) {
  const id = (await ctx.params).id, f = /^[a-f0-9]{32}$/.test(id) ? await readFile(id) : null;
  return f ? new Response(new Uint8Array(f.bytes), { headers: { "Content-Type": f.mime, "Cache-Control": "private, max-age=86400", "X-Content-Type-Options": "nosniff" } }) : new Response(null, { status: 404 });
}
