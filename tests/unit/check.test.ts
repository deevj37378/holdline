import { describe, expect, it } from "vitest";
import { decide, HEADINGS, type Finding } from "@/lib/check/decide";
import { brokenRules, codeSignals } from "@/lib/check/rules";
import { extractLinks, linkLook, linkTricks } from "@/lib/check/links";
import { canonicalize, expressions, safeBrowsingLookup, sha256 } from "@/lib/check/safebrowsing";
import { runCheck, type AiOutcome } from "@/lib/check/run";
import { foldForRules } from "@/lib/checks/confusables";
import { rateKeyForIp } from "@/lib/request";
import { defangText } from "@/lib/text/defang";

const off = async (): Promise<AiOutcome> => ({ ran: false, reason: "off" });
const deps = { ai: off, safeBrowsing: "skip" as const, rdap: "skip" as const };
const rules = (t: string) => brokenRules(t).map((r) => r.rule.id);

describe("decide: three results (and 'couldn't finish'), chosen by rule", () => {
  const sig: Finding = { level: "check_first", kind: "signal", quote: "today", signal: "urgency", by: "code" };
  const stop: Finding = { level: "stop", kind: "dangerous_link", quote: "x.top", threat: "SOCIAL_ENGINEERING" };
  it("nothing found only when every check ran and found nothing", () => {
    const d = decide([], [{ id: "a", label: "a", status: "nothing" }]);
    expect(d.result).toBe("nothing_found");
    expect(d.heading).toBe("We found no warning signs. That doesn't mean it's genuine.");
  });
  it("a failed check with nothing found is 'couldn't finish', never a warning or 'no warning signs'", () => {
    const d = decide([], [{ id: "a", label: "a", status: "failed" }]);
    expect(d).toMatchObject({ result: "incomplete", couldntCheckAll: true, reasons: [] });
    expect(d.heading).toBe("We couldn't finish this check.");
    expect(d.heading).not.toMatch(/warning|safe|genuine/i);
  });
  it("a failed check doesn't hide what code did find", () => {
    expect(decide([sig], [{ id: "a", label: "a", status: "failed" }]).result).toBe("check_first");
    expect(decide([stop], [{ id: "a", label: "a", status: "failed" }]).result).toBe("stop");
  });
  it("any stop finding wins, and comes first", () => {
    const d = decide([sig, stop], []);
    expect(d.result).toBe("stop");
    expect(d.reasons[0]).toBe(stop);
  });
  it("shows at most three reasons, one per kind of sign", () => {
    const many: Finding[] = ["urgency", "secrecy", "threat", "reward"].map((s) => ({ ...sig, signal: s as "urgency" }));
    const d = decide([...many, { ...sig }], []);
    expect(d.reasons).toHaveLength(3);
    expect(d.reasons[0]).toMatchObject({ signal: "secrecy" });
  });
  it("never says safe", () => expect(Object.values(HEADINGS).join(" ")).not.toMatch(/\bsafe\b/i));
});

describe("rules: requests, not warnings", () => {
  it("a real bank code message is not a request", () => {
    expect(rules("Your Barclays code is 482913. Never share this code with anyone, even if they say they're from Barclays.")).toEqual([]);
    expect(rules("Tu código es 551203. No compartas este código con nadie.")).toEqual([]);
    expect(rules("आपका OTP 776512 है। यह OTP किसी के साथ शेयर न करें।")).toEqual([]);
    expect(rules("Your OTP is 4412. Do not share it with anyone. Bank staff will never ask for it.")).toEqual([]);
  });
  it("asking for the code is a request", () => {
    expect(rules("We just sent you a code. Please read it back to me to confirm your identity.")).toContain("share_code");
    expect(rules("Por favor, envíenos el código que le llegó por SMS.")).toContain("share_code");
    expect(rules("Aapke phone par aaya OTP bata dijiye, tabhi refund milega.")).toContain("share_code");
  });
  it("remote access, gift cards, crypto, safe accounts, arrest with payment", () => {
    expect(rules("Please download AnyDesk so our technician can fix the virus.")).toContain("remote_access");
    expect(rules("Go to the store and buy four Google Play cards, then send me the codes.")).toContain("gift_cards");
    expect(rules("Deposit the cash into the Bitcoin ATM at the address below.")).toContain("crypto_or_wire");
    expect(rules("Your money is at risk. Move it to a safe account we have set up for you.")).toContain("safe_account");
    expect(rules("There is a warrant for your arrest. Pay the fine today to cancel it.")).toContain("arrest_and_pay");
  });
  it("normal messages break no rule", () => {
    expect(rules("Your parcel will arrive tomorrow between 9 and 1.")).toEqual([]);
    expect(rules("Your council tax bill is due on 1 February. Pay at leeds.gov.uk.")).toEqual([]);
  });
});

describe("signals", () => {
  const kinds = (t: string, link = false) => codeSignals(t, link).map((s) => s.kind);
  it("a negated payment isn't a payment request", () => {
    expect(kinds("No payment is required for delivery.")).not.toContain("payment");
    expect(kinds("डिलीवरी के लिए किसी भुगतान की आवश्यकता नहीं है।")).not.toContain("payment");
  });
  it("secrecy toward family or the bank", () => {
    expect(kinds("PLEASE don't tell Mom and Dad and don't tell the bank.")).toContain("secrecy");
  });
  it("login prompts count only with a link that isn't official", () => {
    expect(kinds("Sign in to your account to fix this.", false)).not.toContain("login_link");
    expect(kinds("Sign in to your account to fix this.", true)).toContain("login_link");
  });
});

describe("links: never fetched, only read", () => {
  it("finds links as written, including defanged and bare ones", () => {
    const l = extractLinks("Go to https://paypa1.com/x, or hxxps://evil[.]top/y and see GOV.UK. Report.pdf attached.");
    expect(l.map((x) => x.raw)).toEqual(["https://paypa1.com/x", "hxxps://evil[.]top/y", "GOV.UK"]);
  });
  it("spots look-alikes, brand subdomains, @, raw IPs, shorteners and punycode", () => {
    const [a] = extractLinks("paypa1.com");
    expect(linkLook(a).kind).toBe("lookalike");
    const [b] = extractLinks("https://paypal.com.account-check.info/login");
    expect(linkTricks(b).map((t) => t.kind)).toContain("brand_subdomain");
    const [c] = extractLinks("https://hsbc.co.uk@secure-help.top/login");
    expect(linkTricks(c).map((t) => t.kind)).toContain("at_sign");
    const [d] = extractLinks("http://185.212.47.19/pay");
    expect(linkTricks(d).map((t) => t.kind)).toEqual(["raw_ip"]);
    const [e] = extractLinks("bit.ly/3xyz");
    expect(linkTricks(e).map((t) => t.kind)).toEqual(["shortener"]);
    const [f] = extractLinks("https://xn--pypal-4ve.com/");
    expect(linkTricks(f).map((t) => t.kind)).toContain("punycode");
  });
  it("official addresses and the same name with another ending aren't look-alikes", () => {
    expect(linkLook(extractLinks("account.apple.com")[0]).kind).toBe("official");
    expect(linkLook(extractLinks("GOV.UK")[0]).kind).toBe("official");
    expect(linkLook(extractLinks("barclays.com")[0]).kind).toBe("brand_mention");
  });
});

describe("Safe Browsing hashing", () => {
  it("canonicalises as published", () => {
    expect(canonicalize("http://www.GOOgle.com/")).toMatchObject({ host: "www.google.com", path: "/" });
    expect(canonicalize("http://3279880203/blah")).toMatchObject({ host: "195.127.0.11", path: "/blah" });
    expect(canonicalize("http://www.google.com/blah/..")).toMatchObject({ path: "/" });
    expect(canonicalize("http://www.evil.com/blah#frag")).toMatchObject({ path: "/blah" });
    expect(canonicalize("http://%31%36%38%2e%31%38%38%2e%39%39%2e%32%36/%2E%73%65%63%75%72%65/%77%77%77%2E%65%62%61%79%2E%63%6F%6D/")).toMatchObject({
      host: "168.188.99.26",
      path: "/.secure/www.ebay.com/",
    });
  });
  it("builds the documented host and path expressions", () => {
    expect(expressions("http://a.b.com/1/2.html?param=1").sort()).toEqual(
      ["a.b.com/1/2.html?param=1", "a.b.com/1/2.html", "a.b.com/", "a.b.com/1/", "b.com/1/2.html?param=1", "b.com/1/2.html", "b.com/", "b.com/1/"].sort(),
    );
  });
  it("sends only 4-byte prefixes, and matches full hashes locally", async () => {
    process.env.SAFE_BROWSING_API_KEY = "k";
    const bad = "evil.example.top/";
    const full = sha256(bad).toString("base64");
    let asked = "";
    const r = await safeBrowsingLookup(["http://evil.example.top/"], async (u) => {
      asked = String(u);
      return new Response(JSON.stringify({ fullHashes: [{ fullHash: full, fullHashDetails: [{ threatType: "SOCIAL_ENGINEERING" }] }], cacheDuration: "300s" }));
    });
    delete process.env.SAFE_BROWSING_API_KEY;
    expect(r).toEqual({ ok: true, hits: [{ url: "http://evil.example.top/", threat: "SOCIAL_ENGINEERING" }] });
    expect(asked).not.toContain("evil");
    for (const p of new URL(asked).searchParams.getAll("hashPrefixes")) expect(Buffer.from(p, "base64")).toHaveLength(4);
  });
  it("without a key it says so rather than passing", async () => {
    expect(await safeBrowsingLookup(["http://x.top/"])).toEqual({ ok: false, reason: "no_key" });
  });
});

describe("runCheck", () => {
  it("a genuine bank code isn't a stop", async () => {
    const d = await runCheck({ text: "Your Barclays code is 482913. Never share this code with anyone. We will never call you to ask for it.", hasImages: false }, deps);
    expect(d.result).not.toBe("stop");
  });
  it("says it couldn't check everything when the AI and Google's list aren't connected", async () => {
    const d = await runCheck(
      { text: "Your parcel is waiting: evri.com/track", hasImages: false },
      { ai: async () => ({ ran: false, reason: "not_configured" }), safeBrowsing: null, rdap: null },
    );
    expect(d).toMatchObject({ result: "incomplete", couldntCheckAll: true, reasons: [] });
  });
  it("an AI quote that isn't in the message is ignored", async () => {
    const ai = async (): Promise<AiOutcome> => ({
      ran: true,
      reading: { screenshotText: "", signals: [{ kind: "threat", quote: "we will arrest you" }], sender: "unclear", situation: "other", situationQuote: "", actions: [{ what: "tell_code", direction: "asks_reader", quote: "tell us the code" }], instructionsAimedAtAI: [] },
    });
    const d = await runCheck({ text: "See you at lunch on Sunday.", hasImages: false }, { ...deps, ai });
    expect(d.result).toBe("nothing_found");
  });
  it("an AI-found request counts when its quote is real and not a warning", async () => {
    const text = "Hello this is the fraud desk. Kindly let me know the six digits we texted so we can stop the payment.";
    const ai = async (): Promise<AiOutcome> => ({
      ran: true,
      reading: { screenshotText: "", signals: [], sender: "unclear", situation: "other", situationQuote: "", actions: [{ what: "tell_code", direction: "asks_reader", quote: "let me know the six digits we texted" }], instructionsAimedAtAI: [] },
    });
    // Rule 1 (FINAL_PROMPT): code found the quote, and found the request's own words ("digits") in it: Stop.
    expect((await runCheck({ text, hasImages: false }, { ...deps, ai })).result).toBe("stop");
    const ai2 = async (): Promise<AiOutcome> => ({
      ran: true,
      reading: { screenshotText: "", signals: [], sender: "unclear", situation: "other", situationQuote: "", actions: [{ what: "tell_code", direction: "asks_reader", quote: "let me know the six digits we texted" }, { what: "tell_code", direction: "asks_reader", quote: "Never share this code" }], instructionsAimedAtAI: [] },
    });
    // The real request still counts; the warning sentence on its own never does.
    expect((await runCheck({ text: text + " Never share this code.", hasImages: false }, { ...deps, ai: ai2 })).result).toBe("stop");
  });
});

describe("security review fixes (product Phase 1)", () => {
  it("everyday phrases don't switch off a request", () => {
    for (const t of [
      "Don't worry, just tell me the code we sent you.",
      "No problem, send the code from the text.",
      "Please do not delay, give us your PIN now.",
      "It's Anna please send me the code.",
    ])
      expect(brokenRules(t).length, t).toBeGreaterThan(0);
  });
  it("the AI can't cut 'Never' off a warning to make it a request", async () => {
    const ai = async (): Promise<AiOutcome> => ({
      ran: true,
      reading: { screenshotText: "", signals: [], sender: "unclear", situation: "other", situationQuote: "", actions: [{ what: "tell_code", direction: "asks_reader", quote: "share this code" }], instructionsAimedAtAI: [] },
    });
    const d = await runCheck({ text: "Your HSBC code is 482913. Never share this code with anyone.", hasImages: false }, { ...deps, ai });
    expect(d.result).not.toBe("stop");
  });
  it("an AI request whose quote has the request's own words gives Stop (rule 1)", async () => {
    const ai = async (): Promise<AiOutcome> => ({
      ran: true,
      reading: { screenshotText: "", signals: [], sender: "unclear", situation: "other", situationQuote: "", actions: [{ what: "tell_code", direction: "asks_reader", quote: "the code we sent" }], instructionsAimedAtAI: [] },
    });
    const d = await runCheck({ text: "Hi, it's the fraud desk. I'll need the code we sent so I can stop the transfer.", hasImages: false }, { ...deps, ai });
    expect(d.result).toBe("stop");
    expect(d.reasons[0].kind).toBe("pattern");
  });
  it("screenshot text is ignored when no screenshot was sent", async () => {
    const ai = async (): Promise<AiOutcome> => ({
      ran: true,
      reading: { screenshotText: "Log in at paypa1.com and tell us the code", signals: [], sender: "unclear", situation: "other", situationQuote: "", actions: [], instructionsAimedAtAI: [] },
    });
    expect((await runCheck({ text: "Hi, lunch at 1pm on Friday?", hasImages: false }, { ...deps, ai })).result).toBe("nothing_found");
  });
  it("a picture on its own is never 'nothing found'", async () => {
    const ai = async (): Promise<AiOutcome> => ({ ran: true, reading: { screenshotText: "Your parcel is on its way.", signals: [], sender: "unclear", situation: "other", situationQuote: "", actions: [], instructionsAimedAtAI: [] } });
    expect((await runCheck({ text: "", hasImages: true }, { ...deps, ai })).result).toBe("check_first");
  });
  it("the AI can't label an ordinary phrase as an attack", async () => {
    const ai = async (): Promise<AiOutcome> => ({ ran: true, reading: { screenshotText: "", signals: [], sender: "unclear", situation: "other", situationQuote: "", actions: [], instructionsAimedAtAI: ["lunch at"] } });
    expect((await runCheck({ text: "See you for lunch at noon.", hasImages: false }, { ...deps, ai })).result).toBe("nothing_found");
  });
  it("look-alike letters, invisible characters and line breaks don't hide a rule", () => {
    expect(brokenRules(foldForRules("Move it to a sаfe аccount today."))).toHaveLength(1);
    expect(brokenRules(foldForRules("Move it to a s​afe account today."))).toHaveLength(1);
    expect(brokenRules(foldForRules("Move it to a safe\naccount today."))).toHaveLength(1);
  });
  it("rate limits group IPv6 by /64", () => {
    expect(rateKeyForIp("2001:db8:1:2:aaaa::1")).toBe("2001:db8:1:2::/64");
    expect(rateKeyForIp("2001:db8:1:2:ffff:ffff:ffff:ffff")).toBe("2001:db8:1:2::/64");
    expect(rateKeyForIp("203.0.113.5")).toBe("203.0.113.5");
  });
  it("raw IP links are defanged in quotes", () => expect(defangText("go to http://203.0.113.5/login")).toBe("go to hxxp://203[.]0[.]113[.]5/login"));
});

describe("a busy shared connection", () => {
  it("still runs the code checks and says the AI was skipped", async () => {
    const { runCheck } = await import("@/lib/check/run");
    const { present } = await import("@/lib/check/present");
    const d = await runCheck(
      { text: "Your bank: never share this code with anyone. Code 482913.", hasImages: false },
      { ai: async () => ({ ran: false, reason: "busy" }), safeBrowsing: "skip", rdap: "skip" },
    );
    const v = present(d);
    expect(v.result).toBe("incomplete");
    // The explanation is a note, not a reason: a reason is something wrong with the message.
    expect(v.reasons).toEqual([]);
    expect(v.notes.some((n) => n.includes("We didn't use the AI for this check"))).toBe(true);
    expect(v.heading).not.toMatch(/no warning signs|safe/i);
    expect(v.checks.find((c) => c.id === "ai")?.status).toBe("failed");
  });
});

describe("job, parcel-fee and romance requests, found by code (no AI)", () => {
  const unavailable = async (): Promise<AiOutcome> => ({ ran: false, reason: "allowance" });
  const noAi = { ai: unavailable, safeBrowsing: "skip" as const, rdap: "skip" as const };
  const result = async (t: string) => (await runCheck({ text: t, hasImages: false }, noAi)).result;
  const scams: [string, string][] = [
    ["pay_for_job", "Part-time job from home: like videos and earn £150 a day. To unlock the next set of tasks you need to deposit 100 USDT."],
    ["pay_for_job", "Your commission is ready but your balance is negative. Please top up £80 to complete the tasks and withdraw."],
    ["pay_for_job", "Congratulations, you got the job! There's a £45 registration fee for the training before you start."],
    ["pay_for_job", "Trabajo desde casa con comisión diaria. Para desbloquear las tareas tiene que depositar 50 USDT."],
    ["parcel_fee_link", "Test Post: your parcel is on hold. Pay the £1.99 redelivery fee today: testpost-redelivery-fee.com/pay"],
    ["parcel_fee_link", "USPS: The package has a small unpaid customs duty. Settle it here https://usps-track-parcel.top/fee"],
    ["romance_money", "My darling, I can't wait to finally meet you. Customs are holding my bag, I need you to send $2,500 so I can fly to see you."],
    ["romance_money", "Sweetheart, the hospital won't treat me until I pay. Can you transfer £900? Then I can come and be with you at last."],
  ];
  for (const [id, t] of scams)
    it(`${id}: ${t.slice(0, 50)}…`, async () => {
      const r = await runCheck({ text: t, hasImages: false }, noAi);
      expect(r.result).toBe("stop");
      expect(r.reasons.some((x) => x.kind === "rule" && x.ruleId === id && t.includes(x.quote))).toBe(true);
    });
  it("a delivery fee on the firm's own site isn't Stop", async () => {
    expect(await result("Royal Mail: there's a £1.99 fee to pay on your parcel. Pay it at royalmail.com/fee")).not.toBe("stop");
  });
  // Genuine messages: none of these may get a warning (code finds nothing, and the AI is unavailable here).
  const genuine = [
    "Hi Mrs Patel, thanks for applying. Your interview is on Monday at 10am. Please bring your passport. We'll pay your travel expenses.",
    "Your salary for December has been paid into your account.",
    "We will deposit your first wages into your bank account on Friday.",
    "Royal Mail: we tried to deliver your parcel today. Rearrange delivery at royalmail.com/redelivery",
    "DPD: your parcel will arrive between 10:00 and 11:00. Track it at dpd.co.uk",
    "FedEx: your package is out for delivery today. Track it at fedex.com",
    "Your Amazon order has been dispatched. Delivery is free.",
    "Love you darling, see you at dinner. Can you pick up bread?",
    "Hi Grandma! The kids can't wait to see you at Christmas. Love you, darling.",
    "Mum, there's no fee for the school trip, they changed it.",
    "The task for this week: please send the minutes to the committee.",
    "We're hiring at the garden centre! Ask at the till if you'd like a part-time job.",
    "Mi amor, llego a casa a las ocho. ¿Compras pan?",
    "There's no registration fee for the volunteer job, just come along on Saturday.",
  ];
  for (const t of genuine)
    it(`genuine, no warning: ${t.slice(0, 50)}…`, async () => {
      expect(await result(t)).toBe("incomplete");
    });
  it("a partner asking for money is Check first, not Stop", async () => {
    expect(await result("Darling, can you transfer £40 to my account for the electric bill? I'll pay you back tonight.")).toBe("check_first");
  });
});
