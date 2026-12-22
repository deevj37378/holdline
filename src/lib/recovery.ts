/**
 * Recovery file: a printable summary for the bank and police, built by code
 * from the case. No AI. It states only what's recorded, and marks gaps.
 */
import { defang } from "@/lib/checks/domain";

type PaymentIn = { status: string; amount: string | null; currency: string | null; payee: string | null; method: string | null; date: string | null; reason: string | null };
type ClaimIn = { summary: string; saidBy: string; quote: string; status: string; domains: string[] };
type AccountIn = { kind: string; givenBy: string; givenTo: string | null; occurredOn: string | null; createdAt: Date; text: string };
type EventIn = { text: string; occurredOn: string | null; createdAt: Date };

export type RecoveryInput = {
  personName: string;
  orgs: { name: string; orgType: string }[];
  payments: PaymentIn[];
  claims: ClaimIn[];
  accounts: AccountIn[];
  events: EventIn[];
  bankContacted: string;
};

export type RecoveryFile = {
  timeline: { when: string; what: string }[];
  payments: { status: string; amount: string; to: string; how: string; when: string }[];
  evidence: string[];
  websites: string[];
  draftReport: string;
  gaps: string[];
};

const STATUS_WORDS: Record<string, string> = {
  contradicted: "contradicted by a check",
  supported: "supported by a check",
  cannot_confirm: "could not be confirmed",
  not_checked: "not checked",
};

const dateOf = (d: Date) => d.toISOString().slice(0, 10);

export function buildRecoveryFile(i: RecoveryInput): RecoveryFile {
  const timeline = [
    ...i.accounts.map((a) => ({
      at: a.createdAt.getTime(),
      when: a.occurredOn ?? `Recorded ${dateOf(a.createdAt)}`,
      what:
        a.kind === "message"
          ? `Message received by ${a.givenTo ?? i.personName}${a.givenBy && a.givenBy !== "The sender" ? ` from ${a.givenBy}` : ""}.`
          : a.kind === "shared_by_person"
            ? `${a.givenBy} shared an account of what happened (through a link).`
            : `${a.givenBy} gave an account${a.givenTo ? ` to ${a.givenTo}` : ""}.`,
    })),
    ...i.events.map((e) => ({ at: e.createdAt.getTime(), when: e.occurredOn ?? `Recorded ${dateOf(e.createdAt)}`, what: e.text })),
  ]
    .sort((a, b) => a.at - b.at)
    .map(({ when, what }) => ({ when, what }));

  const payments = i.payments.map((p) => ({
    status: p.status === "made" ? "Made" : "Planned",
    amount: p.amount ? `${p.amount}${p.currency ? ` ${p.currency}` : ""}` : "Amount not known",
    to: p.payee ?? "Not known",
    how: p.method && p.method !== "unknown" ? p.method.replace(/_/g, " ") : "Not known",
    when: p.date ?? "Not known",
  }));

  const websites = [...new Set(i.claims.flatMap((c) => c.domains))].map(defang);
  const evidence = [
    ...(i.accounts.some((a) => a.kind === "message") ? ["The original messages (texts, emails, chats): keep them, don't delete. Screenshots too."] : []),
    "Phone call log showing the times and numbers of the calls.",
    ...(i.payments.some((p) => p.status === "made") ? ["Bank statements or app screenshots showing each payment, with the payee details and reference."] : []),
    ...(websites.length ? [`Screenshots of the website${websites.length > 1 ? "s" : ""} named in the messages (don't log in or type anything): ${websites.join(", ")}.`] : []),
    "Names, job titles and any reference numbers the callers gave.",
    "Any apps installed at the caller's request, and when.",
  ];

  const org = i.orgs.find((o) => ["bank", "police", "government"].includes(o.orgType))?.name;
  const made = i.payments.filter((p) => p.status === "made");
  const planned = i.payments.filter((p) => p.status === "planned");
  const fmt = (p: PaymentIn) => `${p.amount ?? "an unknown amount"}${p.currency ? ` ${p.currency}` : ""}${p.payee ? ` to ${p.payee}` : ""}${p.method && p.method !== "unknown" ? ` by ${p.method.replace(/_/g, " ")}` : ""}${p.date ? ` (${p.date})` : ""}`;
  const lines = [
    `I am reporting a suspected fraud affecting ${i.personName}.`,
    org ? `Someone contacted ${i.personName} claiming to be from ${org}.` : `Someone contacted ${i.personName} and asked for money.`,
    ...i.claims.slice(0, 6).map((c) => `- ${c.saidBy} said: "${defang(c.quote)}" (${STATUS_WORDS[c.status] ?? c.status}).`),
    made.length ? `Payments made: ${made.map(fmt).join("; ")}.` : "No payment is known to have been made yet.",
    ...(planned.length ? [`Payments planned: ${planned.map(fmt).join("; ")}.`] : []),
    i.bankContacted === "yes" ? "The bank has been told." : "The bank has not yet been told, or we don't know.",
    "I can provide the messages, call times and payment records listed below.",
  ];

  const gaps = [
    ...(i.payments.some((p) => !p.amount) ? ["The amount of at least one payment"] : []),
    ...(i.payments.some((p) => !p.payee) ? ["Who at least one payment went to"] : []),
    ...(i.payments.some((p) => !p.date) ? ["The date of at least one payment"] : []),
    ...(i.bankContacted !== "yes" ? ["Whether the bank has been told"] : []),
  ];

  return { timeline, payments, evidence, websites, draftReport: lines.join("\n"), gaps };
}
