/**
 * Requests real organisations say they never make, and pressure signs, found by code.
 * A rule fires only when the text *asks* for the thing: "Never share this code" is
 * a genuine bank's warning, not a request, so a negation just before (or, in Hindi
 * word order, just after) the verb cancels it.
 *
 * Every "stop" rule quotes an official page, read on the date given.
 */

export type Source = { publisher: string; title: string; url: string; quote: string; checkedOn: string };

export const RULE_IDS = ["share_code", "share_pin_password", "remote_access", "gift_cards", "crypto_or_wire", "safe_account", "arrest_and_pay"] as const;
export type RuleId = (typeof RULE_IDS)[number];

export const SIGNAL_KINDS = [
  "urgency",
  "secrecy",
  "threat",
  "reward",
  "new_bank_details",
  "family_emergency",
  "romance",
  "investment",
  "job_offer",
  "payment",
  "login_link",
  "private_details",
] as const;
export type SignalKind = (typeof SIGNAL_KINDS)[number];

export type Rule = {
  id: RuleId;
  /** Plain words shown as the reason. */
  reason: string;
  source: Source;
  /** Code detection: [verb-or-trigger, object] pairs tested within a sentence. */
  find: (text: string) => string | null;
  /** Loose words an AI-reported quote must contain to count for this rule. */
  keywords: RegExp;
};

const SANTANDER_OTP: Source = {
  publisher: "Santander UK",
  title: "One Time Passcodes (OTPs) | Santander UK",
  url: "https://www.santander.co.uk/personal/support/fraud-and-security/one-time-passcodes",
  quote: "Never share your OTP with anyone, not even Santander staff.",
  checkedOn: "2026-12-23",
};
const ULSTER: Source = {
  publisher: "Ulster Bank",
  title: "Impersonation scams | Ulster Bank",
  url: "https://www.ulsterbank.co.uk/fraud-and-security/fraud-guide/impersonation-scams.html",
  quote: "Your bank or the police will never ask you to transfer money to a safe account or ask for your full PIN, password or passcode.",
  checkedOn: "2026-12-23",
};
const ULSTER_REMOTE: Source = { ...ULSTER, quote: "Don't give anyone remote access to your computer following a cold call or unsolicited message or text." };
const FTC_GIFT: Source = {
  publisher: "US Federal Trade Commission",
  title: "Avoiding and Reporting Gift Card Scams | Consumer Advice",
  url: "https://consumer.ftc.gov/articles/avoiding-and-reporting-gift-card-scams",
  quote: "No real business or government agency will ever tell you to buy a gift card to pay them.",
  checkedOn: "2026-12-22",
};
const FTC_AVOID: Source = {
  publisher: "US Federal Trade Commission",
  title: "How To Avoid a Scam | Consumer Advice",
  url: "https://consumer.ftc.gov/articles/how-avoid-scam",
  quote: "Never pay someone who insists that you can only pay with cryptocurrency, a wire transfer service like Western Union or MoneyGram, a payment app, or a gift card.",
  checkedOn: "2026-12-23",
};
const FTC_GOV: Source = {
  publisher: "US Federal Trade Commission",
  title: "How To Spot, Avoid, and Report Tech Support Scams | Consumer Advice",
  url: "https://consumer.ftc.gov/articles/how-spot-avoid-and-report-tech-support-scams",
  quote: "Someone who works for the government will never demand payment.",
  checkedOn: "2026-12-23",
};
export const FTC_SECRET: Source = {
  publisher: "US Federal Trade Commission",
  title: "“Grandpa, I need your help!” How to spot and avoid grandkid scams",
  url: "https://consumer.ftc.gov/consumer-alerts/2026/11/grandpa-i-need-your-help-how-spot-and-avoid-grandkid-scams",
  quote: "Then, the caller will tell you to keep it a secret.",
  checkedOn: "2026-12-23",
};
export const TAKE_FIVE_BANK_DETAILS: Source = {
  publisher: "Take Five to Stop Fraud (UK Finance)",
  title: "Protect Your Business | Take Five",
  url: "https://www.takefive-stopfraud.org.uk/protect-your-business/",
  quote: "Companies rarely change their bank details.",
  checkedOn: "2026-12-23",
};

/** Split into sentences, keeping each as written so it can be quoted exactly. */
export function sentences(text: string): string[] {
  return text
    .split(/(?<=[.!?।])\s+|\n+/u)
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * A negation that governs the verb: a whole word, at most one word in between, and no comma or
 * full stop in between. So "Never share this code" and "do not share" cancel a request, but
 * "Don't worry, just tell me the code" and "It's Anna please send the code" don't.
 */
export const NEG_BEFORE =
  /(?<![\p{L}\p{N}])(never|don['’]t|do not|dont|won['’]t|will not|not|no one|nobody|nunca|jamás|no|nadie|ni|न|मत|कभी|कभी भी|kabhi|mat|na)\s+(?:[\p{L}\p{M}'’]+\s+)?$/iu;
const NEG_AFTER = /^\s*(?:\S+\s+){0,1}(na|mat|nahi|nahin|न|मत|नहीं)(\s|$|[.,!।])/iu;

/** True when the verb at `idx` in `s` is negated ("never share", "शेयर न करें", "share mat karo"). */
export function negated(s: string, idx: number, len: number): boolean {
  const before = s.slice(Math.max(0, idx - 40), idx);
  const after = s.slice(idx + len, idx + len + 16);
  return NEG_BEFORE.test(before) || NEG_AFTER.test(after);
}

/**
 * "Scammers may ask you to move your money": a sentence describing what criminals do is a warning,
 * not a request, in every supported language.
 */
export const WARNING_FRAME =
  /(?<![\p{L}\p{N}])(?:scammers?|fraudsters?|criminals?|crooks?|con ?artists?|impostors?|imposters?|estafadores?|delincuentes|criminales|timadores?|ठग|धोखेबाज़?|जालसाज़?|thag|dhokhebaaz)\s+(?:(?:may|might|will|can|could|often|sometimes|usually|also|pueden|podrían|suelen|también|भी)\s+){0,2}(?:ask|asks|tell|tells|try|tries|pretend|pretends|call|calls|text|texts|contact|say|says|claim|claims|request|pedir\S*|piden|decir\S*|dicen|intentan|hacerse|fingir|मांग\p{M}*\S*|कह\S*|बोल\S*|maang\S*|keh\S*)(?![\p{L}\p{N}])/iu;

/**
 * A sentence that tells the reader not to do something: a negation governing a request verb, with no
 * comma or full stop between. "Never share this code", "We will never ask you to move money", "No
 * comparta este código". "Don't worry, just tell me the code" is not one.
 */
const WARNS =
  /(?<![\p{L}\p{N}])(?:never|don['’]t|do not|dont|won['’]t|will not|will never|must not|should not|shouldn['’]t|nobody|no one|nunca|jamás|no|nadie|कभी|मत|न|kabhi|mat)\s+(?:[\p{L}\p{M}'’]+\s+){0,3}?(?:share|give|tell|send|move|transfer|pay|buy|install|enter|type|hand|ask|asks|reveal|disclose|read|call|click|reply|comparta|compartir|dé|dar|diga|decir|envíe|enviar|mueva|mover|transfiera|pague|pagar|compre|instale|pedir|pedirá|pide|बताएं|बताइए|शेयर|दें|भेजें|मांग\S*)(?![\p{L}\p{N}])/iu;
export function warnsAgainst(sentence: string): boolean {
  return WARNING_FRAME.test(sentence) || WARNS.test(sentence);
}

/** Finds a sentence where `verb` and `obj` appear within `gap` characters, either order, with the verb not negated. */
function request(verb: RegExp, obj: RegExp, gap = 60) {
  return (text: string): string | null => {
    const ss = sentences(text);
    for (let k = 0; k < ss.length; k++) {
      const s = ss[k];
      if (WARNING_FRAME.test(s)) continue;
      for (const v of s.matchAll(new RegExp(verb.source, "giu"))) {
        const i = v.index ?? 0;
        if (negated(s, i, v[0].length)) continue;
        if (obj.test(s.slice(Math.max(0, i - gap), i + v[0].length + gap))) return s;
        // "We sent you a code. Read it back to me.": the thing can be named in the sentence before.
        const prev = ss[k - 1];
        if (prev && /\b(it|them|that|this|lo|la|los|उसे|इसे|ise|use)\b/iu.test(s.slice(i, i + v[0].length + 20)) && obj.test(prev.slice(-gap)))
          return `${prev} ${s}`;
      }
    }
    return null;
  };
}

const B = "(?<![\\p{L}\\p{N}])"; // word start that works for Devanagari and accents
const E = "(?![\\p{L}\\p{N}])";
const w = (alts: string) => new RegExp(`${B}(?:${alts})${E}`, "iu");

const CODE = w("otp|one[- ]time (?:pass)?code|passcode|verification code|security code|code|codes|ओटीपी|कोड|código|codigo|clave");
const PIN_PW = w("pin|pin number|password|contraseña|पिन|पासवर्ड|card details");
const SHARE_EN = "share|send|tell|give|read(?: it| them| me)?(?: out| back)?|reply with|forward|confirm|provide|text (?:me|us)";
const SHARE_ES = "comparta|compártalo|compartir|envíe|envie|envíenos|envíame|mándenos|mándame|dígame|díganos|dime|facilite|proporcione|reenvíe|indíquenos|confírmenos|confirme";
const SHARE_HI = "बताएं|बताइए|बताओ|बता दें|भेजें|भेजिए|भेजो|शेयर करें|शेयर करो|दें|दीजिए|bata(?:o|iye|yein|en|do)?|bhej(?:o|iye|ein|en|do)?|share kar(?:o|ein|en|iye|do)?|de do|dijiye";
const SHARE = new RegExp(`${B}(?:${SHARE_EN}|${SHARE_ES}|${SHARE_HI})${E}`, "giu");

const REMOTE_APP = w(
  "anydesk|any desk|teamviewer|team viewer|quicksupport|quick support|rustdesk|ultraviewer|supremo|airdroid|logmein|screenconnect|splashtop|zoho assist|remote access|remote desktop|remote control|screen ?share|screen sharing|acceso remoto|control remoto|रिमोट एक्सेस|रिमोट कंट्रोल",
);
const INSTALL = new RegExp(
  `${B}(?:install|download|open|run|let (?:me|us)|give (?:me|us)|allow|grant|connect|instale|instalar|descargue|descargar|abra|permita|dar acceso|डाउनलोड|इंस्टॉल|install kar\\w*|download kar\\w*)${E}`,
  "giu",
);

const GIFT = w(
  "gift ?cards?|itunes(?: cards?)?|google ?play(?: cards?)?|steam (?:cards?|wallet)|apple gift|amazon (?:gift )?cards?|razer gold|tarjetas? de regalo|गिफ्ट कार्ड|gift card",
);
const BUY = new RegExp(`${B}(?:buy|purchase|get|pick up|pay(?: with| in| using| by)?|scratch|send (?:me |us )?(?:the )?(?:codes?|numbers|photos?|pictures?)|compre|comprar|pague con|खरीद\\w*|kharid\\w*)${E}`, "giu");

const CRYPTO = w(
  "bitcoin|btc|usdt|tether|ethereum|eth|crypto|cryptocurrency|bitcoin atm|crypto atm|western union|moneygram|criptomonedas?|bitcóin|बिटकॉइन|क्रिप्टो",
);
const PAY = new RegExp(`${B}(?:pay|send|deposit|transfer|wire|top up|pague|envíe|envie|deposite|transfiera|भेजें|भेजिए|जमा करें|bhej\\w*|jama kar\\w*)${E}`, "giu");

const SAFE_ACCT = w(
  "safe account|secure account|protected account|holding account|safety account|cuenta segura|cuenta protegida|cuenta de seguridad|सुरक्षित खाते|सुरक्षित खाता|safe khata|safe account",
);
const MOVE = new RegExp(`${B}(?:move|transfer|send|put|shift|mueva|transfiera|envíe|ट्रांसफर|भेज\\w*|transfer kar\\w*)${E}`, "giu");

const ARREST = w(
  "arrest|arrested|warrant|jail|prison|deport|deported|deportation|detained|custody|arresto|detenido|orden de detención|cárcel|गिरफ्तार|गिरफ्तारी|giraftar|jail",
);
const DEMAND_PAY = w("pay|payment|fine|fee|penalty|settle|amount due|pague|pago|multa|जुर्माना|भुगतान|pay kar\\w*|bharo|bhariye");

export const RULES: Rule[] = [
  {
    id: "share_code",
    reason: "It asks for a code sent to your phone. Real banks and companies never ask you to share these.",
    source: SANTANDER_OTP,
    find: request(SHARE, CODE),
    keywords: CODE,
  },
  {
    id: "share_pin_password",
    reason: "It asks for your PIN or password. Your bank or the police will never ask for these.",
    source: ULSTER,
    find: request(SHARE, PIN_PW),
    keywords: PIN_PW,
  },
  {
    id: "remote_access",
    reason: "It asks you to let someone into your computer or phone.",
    source: ULSTER_REMOTE,
    find: request(INSTALL, REMOTE_APP, 80),
    keywords: REMOTE_APP,
  },
  {
    id: "gift_cards",
    reason: "It asks for payment in gift cards. No real business or government agency is paid that way.",
    source: FTC_GIFT,
    find: request(BUY, GIFT, 80),
    keywords: GIFT,
  },
  {
    id: "crypto_or_wire",
    reason: "It asks you to pay with cryptocurrency or a wire transfer service. That's a common way scammers take money.",
    source: FTC_AVOID,
    find: request(PAY, CRYPTO, 80),
    keywords: CRYPTO,
  },
  {
    id: "safe_account",
    reason: "It asks you to move money to a “safe account”. Banks and the police never ask this.",
    source: ULSTER,
    find: request(MOVE, SAFE_ACCT, 80),
    keywords: SAFE_ACCT,
  },
  {
    id: "arrest_and_pay",
    reason: "It threatens arrest and asks for payment. Government workers never demand payment like this.",
    source: FTC_GOV,
    find: (text) => {
      if (!DEMAND_PAY.test(text)) return null;
      return sentences(text).find((s) => ARREST.test(s)) ?? null;
    },
    keywords: ARREST,
  },
];

/* ---------- Pressure signs found by code ---------- */

const SIGNAL_RES: { kind: SignalKind; re: RegExp; needsLink?: boolean }[] = [
  {
    kind: "urgency",
    re: w(
      "urgent|urgently|immediately|right away|right now|within \\d+ ?(?:hours?|hrs?|minutes?|mins?|days?)|today only|final (?:notice|warning)|last chance|act now|expires? (?:today|tonight|soon)|24 ?hours|48 ?hours|urgente|inmediatamente|hoy mismo|último aviso|ahora mismo|तुरंत|अभी|जल्दी|turant|jaldi",
    ),
  },
  {
    kind: "secrecy",
    re: /(?:don['’]?t|do not) (?:tell|mention|say anything to|inform) (?:anyone|anybody|(?:your|the|my) (?:bank|family|son|daughter|kids|children|husband|wife|parents)|mum|mom|dad|mom and dad|mum and dad)|keep (?:this|it) (?:a )?(?:secret|between us|confidential|private)|between (?:you and me|us)|no se lo (?:diga|digas|cuente)|no le diga a nadie|(?:किसी को|kisi ko) (?:भी )?(?:मत|mat|न|na) (?:बताना|बताएं|बताइए|batana|batao|bataye)|गुप्त रखें/iu,
  },
  {
    kind: "threat",
    re: /(?:account|card|cuenta|tarjeta|खाता|अकाउंट).{0,30}(?:suspended|blocked|locked|closed|frozen|deactivated|terminated|bloquead[ao]|suspendid[ao]|cancelad[ao]|ब्लॉक|बंद)|legal action|lawsuit|court|arrest|warrant|police case|disconnected|acción legal|demanda|arresto|गिरफ्तार|कानूनी कार्रवाई/iu,
  },
  {
    kind: "reward",
    re: /you(?:['’]ve| have)? won|winner|prize|lottery|jackpot|claim your (?:reward|prize|refund)|you are eligible for a refund|cashback|ha ganado|premio|lotería|इनाम|लॉटरी|जीत(?:े|ा)|jeet|inaam/iu,
  },
  {
    kind: "new_bank_details",
    re: /(?:new|updated|changed|different) (?:bank )?(?:account|bank|payment) (?:details|information|number)|bank details (?:have )?(?:changed|been updated)|changed (?:our|my) bank|nuevos datos bancarios|nueva cuenta bancaria|नया खाता|नए बैंक/iu,
  },
  {
    kind: "family_emergency",
    // A new or borrowed phone, said by someone who sounds like family. Any wording, in each supported language.
    re: /(?:new|different|temporary|temp|this is my) (?:number|phone|mobile)|(?:lost|broke|broken|dropped|smashed|cracked) (?:my )?(?:phone|mobile)|(?:phone|mobile)(?:['’]s| is| has| got)? (?:broken|broke|dead|lost|stolen|smashed|cracked|not working|in for repair)|(?:using|on|borrowed) (?:a |my )?(?:friend|mate|pal|colleague|flatmate|roommate|boyfriend|girlfriend)['’]?s? (?:phone|mobile)|it['’]?s me,? (?:your|ur) (?:son|daughter|grandson|granddaughter|boy|girl)|(?:nuevo|otro) (?:número|teléfono|móvil)|(?:se me )?(?:rompió|perdí|perdió|cayó) (?:el|mi) (?:teléfono|móvil|celular)|teléfono de un amigo|नया नंबर|नया फोन|फोन (?:टूट|खो)|naya (?:number|phone)|phone (?:toot|kho) gaya|dost ka phone/iu,
  },
  {
    kind: "payment",
    re: w(
      // Asking for money, not mentioning it: "we've blocked a payment" is not a request.
      "pay|make a payment|send (?:me |us )?(?:the )?(?:money|[£$€₹]?\\d[\\d,.]*)|transfer (?:the |me |us |it )?(?:money|funds|[£$€₹]|rs\\.?|\\d[\\d,.]*)|(?:lend|need|borrow) (?:me )?(?:some money|[£$€₹]?\\d[\\d,.]*)|(?:me puedes|puedes|podrías|me podrías) (?:enviar|mandar|transferir|prestar)|envíame \\d[\\d,.]*|mándame \\d[\\d,.]*|fee|fine|owe|owed|outstanding|balance due|amount due|invoice|bail|deposit|pague|abone|transfiera|multa|tarifa|factura|भुगतान करें|भुगतान करना|पैसे भेज\\w*|paise bhej\\w*|शुल्क",
    ),
  },
  {
    kind: "login_link",
    needsLink: true,
    re: w(
      "log ?in|sign ?in|verify|confirm your|update your (?:details|account|payment|information)|reactivate|unlock|inicie sesión|iniciar sesión|verifique|verificar|actualice|लॉग इन|वेरिफाई|verify kar\\w*|update kar\\w*",
    ),
  },
  {
    kind: "private_details",
    re: w(
      "date of birth|card number|cvv|cvc|expiry date|security number|social security number|ssn|national insurance|aadhaar|pan card|pan number|bank details|account number|sort code|dni|número de tarjeta|fecha de nacimiento|आधार|पैन|कार्ड नंबर",
    ),
  },
];

export type CodeSignal = { kind: SignalKind; quote: string };

/** "No payment is required", "भुगतान की आवश्यकता नहीं है": a negation within two words either side cancels a sign. */
const SIG_NEG_AFTER = /^\s*(?:\S+\s+){0,2}(na|mat|nahi|nahin|न|मत|नहीं|not)(\s|$|[.,!।])/iu;
function signalNegated(s: string, idx: number, len: number) {
  return NEG_BEFORE.test(s.slice(Math.max(0, idx - 40), idx)) || SIG_NEG_AFTER.test(s.slice(idx + len, idx + len + 30));
}

/** `unofficialLink`: there's a link that isn't on the official list. Login prompts only count then. */
/** Signals that are requests, so a sentence warning against them doesn't count. Secrecy is a "don't tell" by nature. */
const WARNABLE = new Set<string>(["private_details", "payment", "login_link"]);

export function codeSignals(text: string, unofficialLink: boolean): CodeSignal[] {
  const out: CodeSignal[] = [];
  const ss = sentences(text);
  for (const { kind, re, needsLink } of SIGNAL_RES) {
    if (needsLink && !unofficialLink) continue;
    const g = new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g");
    // A sentence warning against the request ("We will never ask for your bank details") isn't a sign.
    const s = ss.find((x) => !(WARNABLE.has(kind) && warnsAgainst(x)) && [...x.matchAll(g)].some((m) => !signalNegated(x, m.index ?? 0, m[0].length)));
    if (s) out.push({ kind, quote: s });
  }
  // A new phone on its own is news, not a warning sign: it counts when money is asked for too.
  if (!out.some((o) => o.kind === "payment")) return out.filter((o) => o.kind !== "family_emergency");
  return out;
}

export function brokenRules(text: string): { rule: Rule; quote: string }[] {
  const out: { rule: Rule; quote: string }[] = [];
  for (const r of RULES) {
    const q = r.find(text);
    if (q) out.push({ rule: r, quote: q });
  }
  return out;
}
