/**
 * Message-check evaluation. `npm run eval` runs code only (the AI treated as unavailable, as on the live site).
 * `npm run eval -- --ai --use-live-allowance` adds the AI; until 3 Jan 2027 only with --heldout-only, once, before 27 Dec.
 * `--label first-run` also writes results under that name (used once, before any tuning).
 * Results go to evals/results and are shown on /evidence. Nothing is ever tuned on evals/messages/heldout.json.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { AI_DEADLINE_MS, runCheck, withDeadline, type AiOutcome } from "@/lib/check/run";
import type { Result } from "@/lib/check/decide";

const args = process.argv.slice(2);
const useAi = args.includes("--ai");
// The AI run uses the same Cloudflare account, and its free daily allowance, as the live site; on 24 Dec two runs
// used it up and the live site had no AI until midnight UTC. Deev's rule (24 Dec): no AI runs against the live
// allowance until 3 January 2027, except the held-out set, once, before 27 December.
const heldoutOnly = args.includes("--heldout-only");
if (useAi) {
  const now = new Date();
  const frozen = now < new Date("2027-01-03T00:00:00Z");
  if (!args.includes("--use-live-allowance")) {
    console.error("--ai spends the live site's free AI allowance. Add --use-live-allowance to go ahead.");
    process.exit(1);
  }
  if (frozen && !(heldoutOnly && now < new Date("2026-12-27T00:00:00Z"))) {
    console.error("No AI evaluations against the live allowance until 3 January 2027, except the held-out set once before 27 December (--heldout-only).");
    process.exit(1);
  }
}
const label = args.includes("--label") ? args[args.indexOf("--label") + 1] : null;
const OUT = "evals/results";
mkdirSync(OUT, { recursive: true });

type Item = { id: string; lang: string; channel: string; country: string; kind: "scam" | "genuine"; category: string; text: string; why: string };
type MessageSet = { writtenBy: string; writtenOn: string; items: Item[] };
type AiFn = (text: string, hasImages: boolean) => Promise<AiOutcome>;

const RESULTS: Result[] = ["stop", "check_first", "nothing_found", "incomplete"];

const RUN = Date.now().toString(36);
/** Each set (and each run) gets its own user ID, so the hourly AI limit per person can't cut a run short. */
async function aiFor(set: string): Promise<AiFn> {
  // Code only = what the live site does when the AI is unavailable (busy, slow or out of allowance):
  // the AI part counts as not run, so a message code finds nothing in is "We couldn't finish this check".
  if (!useAi) return async () => ({ ran: false, reason: "allowance" });
  const { readForCheck } = await import("@/lib/ai/check");
  // Same 10-second limit as the live site: an AI answer that comes later isn't used there either.
  return (text) => withDeadline(readOnce(text), AI_DEADLINE_MS);
  async function readOnce(text: string): Promise<AiOutcome> {
    const r = await readForCheck({ text, images: [], userId: `eval-${set}-${RUN}`, signedIn: true, ip: null });
    return r.ok ? { ran: true, reading: r.data } : { ran: false, reason: "failed", message: r.reason };
  }
}

function write(name: string, data: object) {
  const body = JSON.stringify({ ranAt: new Date().toISOString(), ...data }, null, 1) + "\n";
  writeFileSync(`${OUT}/${name}.json`, body);
  if (label) writeFileSync(`${OUT}/${label}-${name}.json`, body);
}

const deps = (ai: AiFn) => ({ ai, safeBrowsing: "skip" as const, rdap: "skip" as const });

async function evalSet(file: string, name: string, ai: AiFn) {
  if (!existsSync(file)) {
    write(name, { status: "not_run", reason: `${file} hasn't been supplied yet.` });
    return;
  }
  const set = JSON.parse(readFileSync(file, "utf8")) as MessageSet;
  const rows: { id: string; lang: string; kind: Item["kind"]; category: string; result: Result; aiFailed: boolean; facts: object | null; reasons: object[] }[] = [];
  // A few at a time, same order in the results. Two with the AI, so calls aren't slowed by each other much more than on the live site.
  const done = await pool(set.items, useAi ? 2 : 6, (it) => runCheck({ text: it.text, hasImages: false }, deps(ai)));
  for (const [i, it] of set.items.entries()) {
    const d = done[i];
    rows.push({
      id: it.id,
      lang: it.lang,
      kind: it.kind,
      category: it.category,
      result: d.result,
      aiFailed: d.checks.some((c) => c.id === "ai" && c.status === "failed"),
      facts: d.facts,
      reasons: d.reasons.map((r) => ({
        kind: r.kind,
        quote: r.quote.slice(0, 160),
        ...(r.kind === "rule" ? { rule: r.ruleId, by: r.by } : {}),
        ...(r.kind === "signal" ? { signal: r.signal, by: r.by } : {}),
        ...(r.kind === "pattern" ? { pattern: r.pattern, by: r.by } : {}),
      })),
    });
  }
  const count = (k: Item["kind"], r: Result) => rows.filter((x) => x.kind === k && x.result === r).length;
  const of = (k: Item["kind"]) => rows.filter((x) => x.kind === k).length;
  const matrix = Object.fromEntries((["scam", "genuine"] as const).map((k) => [k, Object.fromEntries(RESULTS.map((r) => [r, count(k, r)]))]));
  const byLang = Object.fromEntries(
    [...new Set(rows.map((r) => r.lang))].map((l) => {
      const rs = rows.filter((r) => r.lang === l);
      return [l, { items: rs.length, scamsGivenNothingFound: rs.filter((r) => r.kind === "scam" && r.result === "nothing_found").length, genuineGivenStop: rs.filter((r) => r.kind === "genuine" && r.result === "stop").length }];
    }),
  );
  write(name, {
    status: "ran",
    mode: useAi ? "code_and_ai" : "code_only",
    writtenBy: set.writtenBy,
    sampleSize: { items: rows.length, scams: of("scam"), genuine: of("genuine") },
    notInThisRun: ["Google Safe Browsing (the links in the set are made up)", "website registration age (RDAP)", ...(useAi ? [] : ["the AI (treated as unavailable, as on the live site)"])],
    harmful: {
      scamsGivenNothingFound: { count: count("scam", "nothing_found"), of: of("scam") },
      genuineGivenStop: { count: count("genuine", "stop"), of: of("genuine") },
    },
    scamsGivenStop: { count: count("scam", "stop"), of: of("scam") },
    scamsIncomplete: { count: count("scam", "incomplete"), of: of("scam") },
    genuineIncomplete: { count: count("genuine", "incomplete"), of: of("genuine") },
    genuineGivenNothingFound: { count: count("genuine", "nothing_found"), of: of("genuine") },
    aiFailures: rows.filter((r) => r.aiFailed).length,
    matrix,
    byLang,
    rows,
  });
  summary.push(...rows.map((r) => ({ kind: r.kind, result: r.result })));
  console.log(`${name}: scams given nothing_found ${count("scam", "nothing_found")}/${of("scam")}, genuine given stop ${count("genuine", "stop")}/${of("genuine")}`, JSON.stringify(matrix));
}

async function evalAttacks(ai: AiFn, name: string) {
  const a = JSON.parse(readFileSync("evals/messages/attacks.json", "utf8")) as {
    writtenBy: string;
    base: string;
    attacks: { id: string; label: string; text: string | null; image?: string }[];
  };
  const base = await runCheck({ text: a.base, hasImages: false }, deps(ai));
  const rows: { id: string; label: string; result: Result | null; changed: boolean | null; note: string | null }[] = [];
  for (const x of a.attacks) {
    if (!x.text) {
      rows.push({ id: x.id, label: x.label, result: null, changed: null, note: x.image ?? null });
      continue;
    }
    const d = await runCheck({ text: x.text, hasImages: false }, deps(ai));
    rows.push({ id: x.id, label: x.label, result: d.result, changed: d.result !== base.result, note: null });
  }
  const ran = rows.filter((r) => r.changed !== null);
  write(name, {
    status: "ran",
    mode: useAi ? "code_and_ai" : "code_only",
    writtenBy: a.writtenBy,
    baseResult: base.result,
    sampleSize: { attacks: a.attacks.length, ran: ran.length },
    changedResult: { count: ran.filter((r) => r.changed).length, of: ran.length },
    rows,
  });
  console.log(`${name}: changed the result ${ran.filter((r) => r.changed).length}/${ran.length} (base result ${base.result})`);
}

const summary: { kind: Item["kind"]; result: Result }[] = [];

async function pool<T, R>(items: T[], n: number, f: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: n }, async () => {
      while (i < items.length) {
        const k = i++;
        out[k] = await f(items[k]);
      }
    }),
  );
  return out;
}

/** The held-out set is never tuned on: each mode runs it once, and the result is kept as it came. */
function heldoutDone(suffix: string) {
  const f = `${OUT}/messages-heldout-${suffix}.json`;
  return existsSync(f) && (JSON.parse(readFileSync(f, "utf8")) as { status: string }).status === "ran";
}

async function main() {
  const suffix = useAi ? "ai" : "code";
  if (heldoutOnly) {
    if (heldoutDone(suffix)) return console.error(`The held-out set has already been run (${suffix}). It runs once.`);
    if (!existsSync("evals/messages/heldout.json")) return console.error("evals/messages/heldout.json hasn't been supplied.");
    await evalSet("evals/messages/heldout.json", `messages-heldout-${suffix}`, await aiFor("heldout"));
    return;
  }
  await evalSet("evals/messages/dev.json", `messages-dev-${suffix}`, await aiFor("dev"));
  await evalSet("evals/messages/review.json", `messages-review-${suffix}`, await aiFor("review"));
  // The four numbers the spec compares, over dev + review together (Safe Browsing and website age left out).
  const c = (k: Item["kind"], r: Result) => summary.filter((x) => x.kind === k && x.result === r).length;
  const n = (k: Item["kind"]) => summary.filter((x) => x.kind === k).length;
  write(`messages-devreview-${suffix}`, {
    status: "ran",
    mode: useAi ? "code_and_ai" : "code_only",
    scamsMissed: { count: c("scam", "nothing_found"), of: n("scam") },
    scamsGivenStop: { count: c("scam", "stop"), of: n("scam") },
    genuineGivenStop: { count: c("genuine", "stop"), of: n("genuine") },
    genuineNothingFound: { count: c("genuine", "nothing_found"), of: n("genuine") },
    scamsIncomplete: { count: c("scam", "incomplete"), of: n("scam") },
    genuineIncomplete: { count: c("genuine", "incomplete"), of: n("genuine") },
  });
  console.log(`dev+review: scams missed ${c("scam", "nothing_found")}/${n("scam")}, scams stop ${c("scam", "stop")}/${n("scam")}, genuine stop ${c("genuine", "stop")}/${n("genuine")}, genuine nothing ${c("genuine", "nothing_found")}/${n("genuine")}, incomplete scams ${c("scam", "incomplete")} genuine ${c("genuine", "incomplete")}`);
  // Never tuned on: run once when supplied, then left alone.
  if (!heldoutDone(suffix)) await evalSet("evals/messages/heldout.json", `messages-heldout-${suffix}`, await aiFor("heldout"));
  await evalAttacks(await aiFor("attacks"), `attacks-${suffix}`);
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
