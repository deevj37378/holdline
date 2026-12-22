import "server-only";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";

export type Role = "owner" | "helper";

export class NotFoundError extends Error {
  status = 404 as const;
  constructor() {
    super("Case not found");
  }
}

/**
 * The one authorisation gate. Every case read and write goes through here.
 * Returns 404 (not 403) for cases the user can't see, so existence isn't leaked.
 */
export async function requireCaseAccess(caseId: string, userId: string, need: Role = "helper") {
  if (typeof caseId !== "string" || caseId.length > 64) throw new NotFoundError();
  const [m] = await db
    .select({ role: schema.caseMember.role, displayName: schema.caseMember.displayName })
    .from(schema.caseMember)
    .where(and(eq(schema.caseMember.caseId, caseId), eq(schema.caseMember.userId, userId)))
    .limit(1);
  if (!m) throw new NotFoundError();
  if (need === "owner" && m.role !== "owner") throw new NotFoundError();
  return { role: m.role as Role, displayName: m.displayName };
}
