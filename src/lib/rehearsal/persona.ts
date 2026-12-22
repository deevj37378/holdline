import type { Persona } from "@/db/schema";

type ClaimLike = { summary: string; saidBy: string; requestedAction: string; quote: string };

/**
 * Build the rehearsal persona from the case, in code. The relative can edit it
 * before starting. Nothing here is invented about the real person beyond
 * common, editable defaults for fears.
 */
export function personaFromCase(c: { personName: string; claims: ClaimLike[] }): Persona {
  const fromCaller = c.claims.filter((x) => x.requestedAction !== "keep_secret");
  const secrecy = c.claims.filter((x) => x.requestedAction === "keep_secret" || /\b(don'?t|do not|never) tell\b|secret|keep (this|it) (quiet|between)/i.test(x.quote));
  return {
    callsThem: c.personName,
    believes: fromCaller.slice(0, 4).map((x) => x.summary),
    toldToSay: secrecy.slice(0, 3).map((x) => `"${x.quote}"`),
    fears: ["Losing the savings if she doesn't act", "Looking foolish in front of family", "Being told what to do with her own money"],
  };
}

export function clampPersona(p: Persona): Persona {
  const list = (xs: unknown, n: number) =>
    (Array.isArray(xs) ? xs : []).map((x) => String(x).replace(/\u0000/g, "").trim().slice(0, 200)).filter(Boolean).slice(0, n);
  return {
    callsThem: String(p.callsThem ?? "").replace(/\u0000/g, "").trim().slice(0, 60) || "Mum",
    believes: list(p.believes, 5),
    toldToSay: list(p.toldToSay, 4),
    fears: list(p.fears, 4),
  };
}
