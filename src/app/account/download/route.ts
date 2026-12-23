import { getSession } from "@/lib/auth";
import { hit } from "@/lib/ai/guard";
import { exportData } from "@/lib/account";

/** "Download my data": a JSON file of everything HoldLine holds about you. Never cached. */
export async function GET() {
  const s = await getSession().catch(() => null);
  if (!s) return new Response("Not found", { status: 404 });
  if (!(await hit("export", s.user.id, 10))) return new Response("Please wait a few minutes and try again.", { status: 429 });
  const data = await exportData(s.user.id);
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="holdline-my-data-${new Date().toISOString().slice(0, 10)}.json"`,
      "cache-control": "no-store",
    },
  });
}
