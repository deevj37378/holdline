/**
 * Every English string the translated screens can show, so a test can prove Spanish and Hindi
 * have all of them (no page mixes languages). Two sources:
 *  1. literals passed to t("…") (and error/message literals that are shown through t) in the translated files;
 *  2. what the lib code produces, by running it with a t that records every key.
 */
import { readFileSync } from "node:fs";
import { HEADINGS } from "@/lib/check/decide";
import { present } from "@/lib/check/present";
import { runCheck, TRICK_WORDS, AI_SLOW_NOTE, AI_BUSY_NOTE, AI_ALLOWANCE_NOTE } from "@/lib/check/run";
import { RULES } from "@/lib/check/rules";
import { ADVICE, PATTERNS } from "@/lib/check/patterns";
import { THREAT_WORDS } from "@/lib/check/google-words";
import { ASK_LABELS, ASKS, CALLER_LABELS, CALLER_TYPES, decideCall, WHO_CALLED, YNU, type CallAnswers } from "@/lib/check/call";
import { ASKER, ASKER_LABELS, decidePayment, FOLLOW_UP_QUESTIONS, FOLLOW_UPS, METHOD, METHOD_LABELS as PAY_METHOD_LABELS, PAYEE, PAYEE_LABELS, paySummary, PURPOSE, PURPOSE_LABELS, type PayAnswers } from "@/lib/pay/questions";
import { buildHelp, HAPPENED, HAPPENED_LABELS, METHOD_LABELS, PAYMENT_METHODS, type Happened } from "@/lib/emergency/happened";
import { bankScript } from "@/lib/emergency/plan";
import { COUNTRY_CODES, PACKS } from "@/lib/emergency/packs";
import type { T } from "@/lib/i18n/core";
import type { Decision } from "@/lib/check/decide";

export const TRANSLATED_FILES = [
  "src/app/page.tsx",
  "src/app/check/Checker.tsx",
  "src/app/check/ResultView.tsx",
  "src/app/check/AskBox.tsx",
  "src/app/check/ReportIt.tsx",
  "src/app/check/CallQuestions.tsx",
  "src/app/check/actions.ts",
  "src/app/pay/PayFlow.tsx",
  "src/app/pay/page.tsx",
  "src/app/pay/RemindMe.tsx",
  "src/app/emergency/page.tsx",
  "src/app/emergency/EmergencyFlow.tsx",
  "src/app/emergency/OfflineReady.tsx",
  "src/app/people/page.tsx",
  "src/app/people/PeopleParts.tsx",
  "src/app/people/actions.ts",
  "src/app/asks/[id]/page.tsx",
  "src/app/asks/[id]/AskStatus.tsx",
  "src/app/asks/[id]/AnswerButtons.tsx",
  "src/app/asks/[id]/CaseFromAsk.tsx",
  "src/app/join/[token]/page.tsx",
  "src/app/join/[token]/AcceptInvite.tsx",
  "src/app/share/ShareInbox.tsx",
  "src/app/people/loading.tsx",
  "src/components/SiteHeader.tsx",
  "src/components/BottomNav.tsx",
  "src/components/MoneyMovingLink.tsx",
  "src/components/ShareBox.tsx",
  "src/components/PushSetup.tsx",
  "src/components/CopyButton.tsx",
  "src/lib/people/asks.ts",
  "src/lib/people/repo.ts",
  "src/lib/uploads.ts",
];

const STR = String.raw`"((?:[^"\\]|\\.)*)"`;
const unescape = (s: string) => JSON.parse(`"${s}"`) as string;

/** t("…") literals, and literals that are shown through t: errors, messages, labels, maps of words. */
export function staticKeys(): Set<string> {
  const keys = new Set<string>();
  const patterns = [
    new RegExp(String.raw`\bt\(\s*` + STR, "g"),
    new RegExp(String.raw`\berror:\s*` + STR, "g"),
    new RegExp(String.raw`\b(?:setError|setMsg|setDone)\(\s*` + STR, "g"),
    new RegExp(String.raw`\bwhy:\s*` + STR, "g"),
    new RegExp(String.raw`\blabel:\s*` + STR, "g"),
    new RegExp(String.raw`\bword:\s*` + STR, "g"),
    new RegExp(String.raw`\b(?:legend|big|heading|title)\(\s*` + STR, "g"),
    new RegExp(String.raw`\bBUSY\s*=\s*` + STR, "g"),
    new RegExp(String.raw`\bCANT_STOP\s*=\s*` + STR, "g"),
    new RegExp(String.raw`\bTELL_TEXT\s*=\s*` + STR, "g"),
    new RegExp(String.raw`\?\s*` + STR + String.raw`\s*:\s*` + STR, "g"),
  ];
  for (const f of TRANSLATED_FILES) {
    let src = "";
    try {
      src = readFileSync(f, "utf8");
    } catch {
      continue;
    }
    for (const re of patterns)
      for (const m of src.matchAll(re))
        for (const g of m.slice(1)) {
          if (g === undefined) continue;
          const v = unescape(g);
          // Only words a person reads: skip ids, paths, classes and the like.
          if (/[A-Za-z]/.test(v) && /\s/.test(v.trim()) ? true : /^[A-Z][a-z]+[.?!…]?$/.test(v)) if (!/^(use client|use server)$/.test(v) && !/^[a-z_-]+$/.test(v) && !/[{}]=|className|^\/|https?:/.test(v)) keys.add(v);
        }
    // Records of words: { x: "Words", … } in STATUS_WORD, WORDS, NAMES, PROBLEM, RESULT, SHAPE, CHECK/YOU.
    for (const block of src.matchAll(/(?:STATUS_WORD|WORDS|NAMES|PROBLEM|RESULT|SHAPE|LOOK)\b[^=]*=\s*\{([\s\S]*?)\n?\}\s*(?:as const)?;/g))
      for (const m of block[1].matchAll(new RegExp(STR, "g"))) {
        const v = unescape(m[1]);
        if (/[A-Za-z]{2}/.test(v) && !/^(border|text|octagon|triangle|circle|gap$)/.test(v)) keys.add(v);
      }
  }
  return keys;
}

/** Runs the lib code with a recording t. */
export async function dynamicKeys(): Promise<Set<string>> {
  const keys = new Set<string>();
  const rec: T = (s) => {
    keys.add(s);
    return s;
  };
  const add = (...xs: (string | undefined | null)[]) => xs.forEach((x) => x && keys.add(x));

  add(...Object.values(HEADINGS), AI_SLOW_NOTE, AI_BUSY_NOTE, AI_ALLOWANCE_NOTE, ...Object.values(TRICK_WORDS), ...RULES.map((r) => r.reason), ...PATTERNS.map((p) => p.name));
  for (const a of Object.values(ADVICE)) add(a.title, a.detail);
  for (const w of Object.values(THREAT_WORDS)) add(w.label);
  add(...Object.values(CALLER_LABELS), ...Object.values(ASK_LABELS));
  add(...Object.values(PAYEE_LABELS), ...Object.values(PAY_METHOD_LABELS), ...Object.values(PURPOSE_LABELS), ...Object.values(ASKER_LABELS), ...Object.values(FOLLOW_UP_QUESTIONS));
  add(...Object.values(HAPPENED_LABELS), ...Object.values(METHOD_LABELS));
  add('One or two letters away from "{name}".', 'Spelled to look like "{name}".', 'Uses letters from another alphabet that look like "{name}".');

  // Messages: every evaluation message through the code checks, presented.
  for (const f of ["dev", "review", "attacks"]) {
    const j = JSON.parse(readFileSync(`evals/messages/${f}.json`, "utf8")) as { items?: { text: string }[]; base?: string; attacks?: { text?: string; inject?: string }[] };
    const items = j.items ?? (j.attacks ?? []).map((x) => ({ text: x.text ?? `${j.base ?? ""}\n${x.inject ?? ""}` }));
    for (const it of items) {
      const d = await runCheck({ text: it.text, hasImages: false }, { ai: async () => ({ ran: false, reason: "not_configured" }), safeBrowsing: "skip", rdap: "skip" });
      present(d, rec);
    }
  }
  // Every finding kind, with sample values, and the AI states.
  const base = (findings: Decision["reasons"], extra: Partial<Decision> = {}): Decision => ({
    result: "check_first",
    heading: HEADINGS.check_first,
    reasons: findings,
    checks: [],
    couldntCheckAll: false,
    ...extra,
  } as Decision);
  present(base([{ level: "stop", kind: "dangerous_link", quote: "x", threat: "SOCIAL_ENGINEERING" }]), rec);
  present(base([{ level: "check_first", kind: "new_domain", quote: "x", days: 0 }, { level: "check_first", kind: "new_domain", quote: "x", days: 1 }, { level: "check_first", kind: "new_domain", quote: "x", days: 5 }]), rec);
  present(base([{ level: "check_first", kind: "brand_mention", quote: "x", org: "PayPal", official: "paypal.com" }]), rec);
  present(base([{ level: "stop", kind: "lookalike", quote: "x", org: "PayPal", official: "paypal.com", reason: 'One or two letters away from "paypal".' }]), rec);
  present(base([{ level: "check_first", kind: "injection", quote: "x", label: "x" }, { level: "check_first", kind: "possible_rule", quote: "x", ruleId: "share_code", reason: RULES[0].reason }, { level: "check_first", kind: "screenshot_only", quote: "" }]), rec);
  for (const result of ["stop", "check_first", "nothing_found"] as const) {
    present(base([], { result, heading: HEADINGS[result], couldntCheckAll: true, checks: [{ id: "ai", label: "x", status: "failed", note: AI_BUSY_NOTE }] }), rec);
    present(base([{ level: "check_first", kind: "lookalike", quote: "x", org: "PayPal", official: "paypal.com", reason: TRICK_WORDS.brand_subdomain } as never], { result, heading: HEADINGS[result] }), rec);
    present(base([], { result, heading: HEADINGS[result], checks: [{ id: "screenshots", label: "Reading your pictures", status: "failed" }] }), rec);
  }
  // Check labels and notes, from the code that writes them.
  for (const f of ["src/lib/check/run.ts", "src/lib/check/call.ts"]) {
    const src = readFileSync(f, "utf8");
    for (const m of src.matchAll(new RegExp(String.raw`\b(?:label|note):\s*(?:[^"\n]*\?\s*)?` + STR + String.raw`(?:\s*:\s*` + STR + ")?", "g")))
      for (const g of m.slice(1)) if (g) add(unescape(g));
  }
  add(...readFileSync("src/lib/check/run.ts", "utf8").matchAll(new RegExp(String.raw`\?\s*` + STR, "g")).map((m) => unescape(m[1])).filter((x) => /\s/.test(x)));

  // Phone calls: every answer combination.
  for (const caller of CALLER_TYPES)
    for (const asked of [...ASKS.map((x) => [x]), ["money", "code_or_password", "card_details", "install_app", "stay_on_line"]] as CallAnswers["asked"][])
      for (const secret of YNU)
        for (const whoCalled of WHO_CALLED) present(decideCall({ caller, asked, secret, threat: secret, whoCalled }), rec, true);

  // Payments: a wide sample of combinations, and the summary sent to contacts.
  const ynu = ["yes", "no", "not_sure"] as const;
  let i = 0;
  for (const payee of PAYEE)
    for (const method of METHOD)
      for (const purpose of PURPOSE)
        for (const asker of ASKER) {
          i++;
          const f = ynu[i % 3];
          const a: PayAnswers = { payee, method, purpose, asker, amount: "", website: "", contactedFirst: f, gaveDetails: ynu[(i + 1) % 3], detailsChanged: ynu[(i + 2) % 3], secret: f, onPhone: ynu[(i + 1) % 3], metInPerson: ynu[(i + 2) % 3] };
          present(decidePayment(a), rec, true);
          if (i % 50 === 0) paySummary(a, rec);
        }
  for (const k of FOLLOW_UPS) add(FOLLOW_UP_QUESTIONS[k]);

  // Help now: each thing that happened, pairs, all of them; every country, method and caller.
  const sets: Happened[][] = [...HAPPENED.map((h) => [h]), ["paid", "remote_access", "gave_password"], ["gave_card", "gave_code"], [...HAPPENED]];
  for (const country of COUNTRY_CODES)
    for (const happened of sets)
      for (const method of PAYMENT_METHODS)
        for (const caller of ["self", "relative"] as const) buildHelp({ country, happened, method, caller }, rec);
  for (const method of PAYMENT_METHODS)
    for (const caller of ["self", "relative"] as const)
      for (const when of ["about_to_pay", "last_24_hours"] as const)
        for (const accessOnly of [true, false]) bankScript({ country: "US", method, when, remoteAccess: "yes", caller, accessOnly }, rec);
  for (const p of Object.values(PACKS)) {
    if (!p) continue;
    add(p.name, p.emergencyNote, ...p.regionNotes, ...[...p.report, ...p.support, ...(p.bankHelp ? [p.bankHelp] : [])].flatMap((c) => [c.label, c.note]));
  }
  add("Somewhere else");
  return keys;
}

/** Tailwind class lists picked up by the ternary pattern, e.g. "border-2 border-ink". */
const CLASSES = /^(?:[a-z][a-z0-9:]*-[a-z0-9:-]+\s*)+$/;

export async function allKeys(): Promise<string[]> {
  return [...new Set([...staticKeys(), ...(await dynamicKeys())])].filter((k) => /[A-Za-z]/.test(k) && k.length > 1 && !CLASSES.test(k)).sort();
}
