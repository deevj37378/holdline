import { getSession } from "@/lib/auth";
import { holderAsk } from "@/lib/people/asks";

export const dynamic = "force-dynamic";

/** The older person's page asks this every few seconds, so an answer appears without a refresh. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const s = await getSession().catch(() => null);
  const view = s && /^[0-9a-f-]{36}$/.test(id) ? await holderAsk(id, s.user.id) : null;
  if (!view) return Response.json({ error: "not_found" }, { status: 404, headers: { "Cache-Control": "no-store" } });
  return Response.json(view, { headers: { "Cache-Control": "no-store" } });
}
