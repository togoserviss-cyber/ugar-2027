import { hasDb } from "@/lib/db";
export const dynamic = "force-dynamic";
export const GET = async () => Response.json({ ok: true, database: await hasDb() });
