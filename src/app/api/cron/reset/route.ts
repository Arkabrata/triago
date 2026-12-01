import { db } from "@/lib/db";
import { DEMO_MODE } from "@/lib/demo";
import { resetDemo } from "@/lib/demo-seed";

export const dynamic = "force-dynamic";

/** Nightly demo reset, called by Vercel Cron (see vercel.json) with the CRON_SECRET bearer token. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!DEMO_MODE || !secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Not found", { status: 404 });
  }
  await resetDemo(db);
  return Response.json({ reset: true, at: new Date().toISOString() });
}
