// POST /api/scheme-bot/run
// The bot buttons in the admin panel. Only logged-in ADMINS can run it.
//   { task: "news" }                                    -> new / changed schemes from official announcements
//   { task: "missing", category: "farmers", state: "" } -> running schemes missing from our website ("" = central)

import { verifyUser, rateLimited } from "@/lib/server/verify-user";
import { isAdminUid } from "@/lib/server/firebase-admin";
import { runSchemeBot } from "@/lib/server/scheme-bot";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
export const preferredRegion = "bom1"; // run in Mumbai: Indian government sites answer faster (and some block foreign servers)

export async function POST(request) {
  const user = await verifyUser(request);
  if (!user) return Response.json({ error: "Please log in." }, { status: 401 });
  if (rateLimited(`bot-${user.uid}`, 3)) return Response.json({ error: "The bot was just run a few times. Please wait about a minute, then try again (this protects the free AI limit)." }, { status: 429 });
  try {
    if (!(await isAdminUid(user.uid))) return Response.json({ error: "Only admins can run the bot." }, { status: 403 });
    const body = await request.json().catch(() => ({}));
    const task = ["news", "missing"].includes(body.task) ? body.task : "news";
    const report = await runSchemeBot({
      trigger: "admin",
      by: user.uid,
      task,
      category: String(body.category || ""),
      state: String(body.state || ""),
    });
    return Response.json(report);
  } catch (err) {
    return Response.json({ error: err.message }, { status: err.status || 500 });
  }
}
