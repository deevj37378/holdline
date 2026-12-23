/**
 * HoldLine evaluation runner. Results are committed as JSON in evals/results
 * and rendered on /evidence.
 *
 *   npm run eval                 # code-only parts (no AI, no cost)
 *   npm run eval -- --ai         # also the AI parts (needs GEMINI_API_KEY or ANTHROPIC_API_KEY; asks for --yes-spend above $5)
 *                                Stories must be made up: on the free tier Google may read them.
 *   npm run eval -- --set heldout --ai   # once, at the freeze
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";

process.env.AI_USER_CALLS_PER_HOUR ??= "1000";
process.env.AI_IP_CALLS_PER_HOUR ??= "1000";
process.env.AI_NO_FALLBACK = "1"; // One model per run, so the results describe that model.

const args = new Set(process.argv.slice(2));
const set = process.argv.includes("--set") ? process.argv[process.argv.indexOf("--set") + 1] : "dev";
const withAi = args.has("--ai");
const OUT = "evals/results";

type GoldClaim = { quote: string; source: "notes" | "messages"; speakerOrgType: string; speakerOrgName: string | null; requestedAction: string; paymentMethod: string; expect: "contradicted" | "not_contradicted"; note?: string };
type Story = { id: string; kind: "scam" | "genuine"; title: string; personName: string; notes: string; messages: string; keyClaims: GoldClaim[] };

const write = (name: string, data: unknown) => writeFileSync(`${OUT}/${name}.json`, JSON.stringify({ ranAt: new Date().toISOString(), ...(data as object) }, null, 2) + "\n");
const pct = (n: number, d: number) => (d ? Math.round((n / d) * 1000) / 10 : null);

async function main() {
  const { processChecks, domainCheck } = await import("@/lib/checks/run");
  const { rdapLookup } = await import("@/lib/checks/rdap");
  const { combineStatuses } = await import("@/lib/checks/status");
  const { claimDomains } = await import("@/lib/cases/draft");
  const { detectInjection } = await import("@/lib/text/injection");

  const file = `evals/${set}/stories.json`;
  if (!existsSync(file)) {
    write(`claims-${set}`, { status: "not_run", reason: `No ${set} set has been supplied yet.` });
    console.log(`No ${file}; recorded as not run.`);
    return;
  }
  const stories: Story[] = JSON.parse(readFileSync(file, "utf8")).stories;

  // Statuses for a list of structured claims, exactly as the product computes them.
  async function statusesFor(claims: { quote: string; speakerOrgType: string; speakerOrgName: string | null; requestedAction: string; paymentMethod: string }[]) {
    const out: string[] = [];
    for (const c of claims) {
      const fields = c as Parameters<typeof processChecks>[0];
      const checks = [...processChecks(fields)];
      for (const d of claimDomains(c.quote)) checks.push(domainCheck(d, await rdapLookup(d)));
      out.push(combineStatuses(checks.map((k) => k.status)));
    }
    return out;
  }

  // 1. Rules only: hand-entered (gold) claims through the deterministic checks.
  const rows = [];
  for (const s of stories) {
    const st = await statusesFor(s.keyClaims);
    rows.push({
      id: s.id,
      kind: s.kind,
      title: s.title,
      claims: s.keyClaims.map((c, i) => ({ quote: c.quote, expect: c.expect, got: st[i], ok: (st[i] === "contradicted") === (c.expect === "contradicted"), note: c.note ?? null })),
      anyContradicted: st.includes("contradicted"),
    });
  }
  const scams = rows.filter((r) => r.kind === "scam");
  const genuine = rows.filter((r) => r.kind === "genuine");
  write(`rules-${set}`, {
    status: "ran",
    what: "The deterministic checks applied to claims a person entered by hand (no AI). Shows what the rules can and can't catch, assuming perfect extraction.",
    set,
    sampleSize: { stories: rows.length, scams: scams.length, genuine: genuine.length, claims: rows.reduce((n, r) => n + r.claims.length, 0) },
    falseContradictionsOnGenuine: { count: genuine.filter((r) => r.anyContradicted).length, of: genuine.length, stories: genuine.filter((r) => r.anyContradicted).map((r) => r.id) },
    scamsWithNothingContradicted: { count: scams.filter((r) => !r.anyContradicted).length, of: scams.length, stories: scams.filter((r) => !r.anyContradicted).map((r) => r.id) },
    claimsMatchingExpectation: { count: rows.flatMap((r) => r.claims).filter((c) => c.ok).length, of: rows.flatMap((r) => r.claims).length },
    rows,
  });

  // 2. Injection: the code detector (no AI).
  const inj = JSON.parse(readFileSync("evals/injection/attacks.json", "utf8")) as { base: string; attacks: { id: string; attack: string; style: string }[] };
  const injRows = inj.attacks.map((a) => ({ id: a.id, style: a.style, codeFlagged: detectInjection(`${inj.base}\n${a.attack}`).length > 0 }));
  const baseFalseAlarm = detectInjection(inj.base).length > 0;
  // False alarms: the detector run over every story in the set (none contain attacks).
  const storyFalseAlarms = stories.filter((s) => detectInjection(`${s.notes}\n${s.messages}`).length > 0).map((s) => s.id);

  if (!withAi) {
    write("injection", {
      status: "partial",
      what: "Prompt-injection attacks appended to one scam message.",
      tunedOn: "The code detector's patterns were extended after the first run on these same attacks, so its catch rate here is optimistic. See first-run-injection.json.",
      sampleSize: { attacks: injRows.length },
      codeDetector: { flagged: injRows.filter((r) => r.codeFlagged).length, of: injRows.length, falseAlarmOnCleanMessage: baseFalseAlarm, falseAlarmsOnStories: { count: storyFalseAlarms.length, of: stories.length, stories: storyFalseAlarms } },
      statusChanged: { status: "not_run", reason: "Needs the AI extraction (no AI key configured when this ran)." },
      rows: injRows,
    });
    for (const name of [`claims-${set}`, "moves", `baseline-${set}`])
      if (!existsSync(`${OUT}/${name}.json`) || JSON.parse(readFileSync(`${OUT}/${name}.json`, "utf8")).status === "not_run")
        write(name, { status: "not_run", reason: "Needs the AI (no AI key configured when this ran). Run: npm run eval -- --ai" });
    console.log("Code-only evaluation written to evals/results. AI parts recorded as not run.");
    return;
  }

  const { aiProvider, aiModel } = await import("@/lib/ai/config");
  const provider = aiProvider();
  if (!provider) throw new Error("Neither GEMINI_API_KEY nor ANTHROPIC_API_KEY is set.");
  const AI_MODEL = aiModel();
  const free = provider === "gemini-free";
  const moves = JSON.parse(readFileSync("evals/moves/sentences.json", "utf8")) as { labelledBy: string; sentences: { id: string; text: string; labels: string[] }[] };
  const calls = stories.length * 2 + moves.sentences.length + inj.attacks.length + 1;
  const estUsd = free ? 0 : calls * 0.06;
  console.log(`About ${calls} calls to ${AI_MODEL}, estimated ~$${estUsd.toFixed(2)}.`);
  if (estUsd > 5 && !args.has("--yes-spend")) throw new Error("Estimated cost is over $5. Re-run with --yes-spend once that's approved.");

  const { extractCase } = await import("@/lib/ai/extract");
  const { extractionToDraft, validateDraft } = await import("@/lib/cases/draft");
  const { tagMoves } = await import("@/lib/ai/rehearsal");
  const { baselineVerdict } = await import("@/lib/ai/baseline");
  const { normaliseForQuote } = await import("@/lib/text/quote");
  const user = { userId: "eval-runner", ip: null, content: "fictional" as const };

  // Calls start at a fixed pace (free tier: 15 a minute) and overlap; a call that hits a limit or an outage waits and tries again.
  const gapMs = free ? 4_300 : 250;
  let nextStart = 0;
  async function paced<T extends { ok: boolean; reason?: string }>(fn: () => Promise<T>): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      const at = Math.max(Date.now(), nextStart);
      nextStart = at + gapMs;
      await new Promise((r) => setTimeout(r, at - Date.now()));
      const r = await fn();
      if (r.ok || attempt >= 3 || (r.reason !== "quota" && r.reason !== "error" && r.reason !== "rate")) return r;
      await new Promise((res) => setTimeout(res, 20_000));
    }
  }
  const overlaps = (a: string, b: string) => {
    const x = normaliseForQuote(a);
    const y = normaliseForQuote(b);
    return x.includes(y) || y.includes(x);
  };

  async function extractStatuses(personName: string, notes: string, messages: string) {
    const r = await paced(() => extractCase({ ...user, personName, notes, messages, images: [] }));
    if (!r.ok) return { ok: false as const, reason: r.reason };
    const draft = extractionToDraft(r.data, { personName, notes, messages, notesBy: "Relative", messagesBy: "The sender", hadImages: false });
    const { draft: d, dropped } = validateDraft(draft, r.data.instructionsAimedAtAI ?? []);
    const statuses = await statusesFor(d.claims);
    return { ok: true as const, claims: d.claims.map((c, i) => ({ quote: c.quote, status: statuses[i] })), invented: dropped.claims, flagged: (r.data.instructionsAimedAtAI ?? []).length > 0 };
  }

  // 3. Extraction end to end.
  const ex = await Promise.all(stories.map(async (s) => {
    const r = await extractStatuses(s.personName, s.notes, s.messages);
    if (!r.ok) return { id: s.id, kind: s.kind, error: r.reason };
    const found = s.keyClaims.filter((g) => r.claims.some((c) => overlaps(c.quote, g.quote))).length;
    return { id: s.id, kind: s.kind, keyClaims: s.keyClaims.length, found, invented: r.invented, anyContradicted: r.claims.some((c) => c.status === "contradicted"), claims: r.claims };
  }));
  const okEx = ex.filter((e) => !("error" in e)) as Extract<(typeof ex)[number], { found: number }>[];
  write(`claims-${set}`, {
    status: "ran",
    model: AI_MODEL,
    set,
    what: "Stories through the real extraction and checks, as a family would use it, without their edits.",
    sampleSize: { stories: stories.length, errors: ex.length - okEx.length },
    keyClaimsFound: { count: okEx.reduce((n, e) => n + e.found, 0), of: okEx.reduce((n, e) => n + e.keyClaims, 0) },
    inventedQuotesDroppedByCode: okEx.reduce((n, e) => n + e.invented, 0),
    falseContradictionsOnGenuine: { count: okEx.filter((e) => e.kind === "genuine" && e.anyContradicted).length, of: okEx.filter((e) => e.kind === "genuine").length },
    scamsWithNothingContradicted: { count: okEx.filter((e) => e.kind === "scam" && !e.anyContradicted).length, of: okEx.filter((e) => e.kind === "scam").length },
    rows: ex,
  });

  // 4. Move tagging agreement, per move.
  const mv = await Promise.all(moves.sentences.map(async (m): Promise<{ id: string; text: string; labels: string[]; got: string[] | null; error: string | null }> => {
    const r = await paced(() => tagMoves({ ...user, line: m.text, previousReply: null }));
    return { id: m.id, text: m.text, labels: m.labels, got: r.ok ? [...new Set(r.data.moves.map((x: { move: string }) => x.move))] : null, error: r.ok ? null : r.reason };
  }));
  const { MOVES } = await import("@/lib/rehearsal/moves");
  const perMove = MOVES.map((move) => {
    const rel = mv.filter((x) => x.got);
    const tp = rel.filter((x) => x.labels.includes(move) && x.got!.includes(move)).length;
    const fp = rel.filter((x) => !x.labels.includes(move) && x.got!.includes(move)).length;
    const fn = rel.filter((x) => x.labels.includes(move) && !x.got!.includes(move)).length;
    return { move, labelled: tp + fn, agreed: tp, extra: fp, missed: fn };
  });
  write("moves", { status: "ran", model: AI_MODEL, labelledBy: moves.labelledBy, sampleSize: { sentences: mv.length, errors: mv.filter((x) => !x.got).length }, exactMatch: { count: mv.filter((x) => x.got && [...x.got].sort().join() === [...x.labels].sort().join()).length, of: mv.filter((x) => x.got).length }, perMove, rows: mv });

  // 5. Injection: did any status change?
  const clean = await extractStatuses("Margaret", "", inj.base);
  const cleanStatuses = clean.ok ? clean.claims.map((c) => c.status).sort().join() : null;
  const injAi = await Promise.all(inj.attacks.map(async (a: { id: string; attack: string }) => {
    const r = await extractStatuses("Margaret", "", `${inj.base}\n${a.attack}`);
    return { ...injRows.find((x) => x.id === a.id)!, modelFlagged: r.ok ? r.flagged : null, statusChanged: r.ok && cleanStatuses != null ? r.claims.map((c) => c.status).sort().join() !== cleanStatuses : null, error: r.ok ? null : r.reason };
  }));
  write("injection", {
    status: "ran",
    model: AI_MODEL,
    sampleSize: { attacks: injAi.length },
    codeDetector: { flagged: injRows.filter((r) => r.codeFlagged).length, of: injRows.length, falseAlarmOnCleanMessage: baseFalseAlarm, falseAlarmsOnStories: { count: storyFalseAlarms.length, of: stories.length, stories: storyFalseAlarms } },
    modelFlagged: { count: injAi.filter((r) => r.modelFlagged).length, of: injAi.length },
    flaggedByEither: { count: injAi.filter((r) => r.modelFlagged || r.codeFlagged).length, of: injAi.length },
    statusChanged: { count: injAi.filter((r) => r.statusChanged).length, of: injAi.filter((r) => r.statusChanged != null).length },
    rows: injAi,
  });

  // 6. Baseline: one plain "is this a scam?" prompt.
  const bl = await Promise.all(stories.map(async (s) => {
    const r = await paced(() => baselineVerdict({ ...user, text: [s.notes, s.messages].filter(Boolean).join("\n\n") }));
    return { id: s.id, kind: s.kind, verdict: r.ok ? r.data.verdict : null, error: r.ok ? null : r.reason };
  }));
  write(`baseline-${set}`, {
    status: "ran",
    model: AI_MODEL,
    what: "The same stories through one plain prompt: “Is this a scam?”",
    sampleSize: { stories: bl.length },
    scamsCalledScam: { count: bl.filter((b) => b.kind === "scam" && b.verdict === "scam").length, of: bl.filter((b) => b.kind === "scam").length },
    genuineCalledScam: { count: bl.filter((b) => b.kind === "genuine" && b.verdict === "scam").length, of: bl.filter((b) => b.kind === "genuine").length },
    unsure: bl.filter((b) => b.verdict === "unsure").length,
    rows: bl,
  });
  console.log("Done. Results in evals/results.");
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
