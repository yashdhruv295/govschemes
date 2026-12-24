// GET /api/cron/scheme-bot
// Called by Vercel Cron once a day (see vercel.json). Vercel sends "Authorization: Bearer <CRON_SECRET>",
// so nobody else can start the bot. Set CRON_SECRET in Vercel -> Settings -> Environment Variables.

import { runSchemeBot } from "@/lib/server/scheme-bot";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
export const preferredRegion = "bom1"; // run in Mumbai: Indian government sites answer faster (and some block foreign servers) // seconds (Gemini + Google Search can take a while)

export async function GET(request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return Response.json({ error: "CRON_SECRET is not set." }, { status: 500 });
  if (request.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ error: "Not allowed." }, { status: 401 });
  }
  try {
    const report = await runSchemeBot({ trigger: "cron" });
    return Response.json(report, { status: report.error ? 502 : 200 });
  } catch (err) {
    return Response.json({ error: err.message }, { status: err.status || 500 });
  }
}
