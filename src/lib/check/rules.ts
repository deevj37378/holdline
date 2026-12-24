/**
 * Requests real organisations say they never make, and pressure signs, found by code.
 * A rule fires only when the text *asks* for the thing: "Never share this code" is
 * a genuine bank's warning, not a request, so a negation just before (or, in Hindi
 * word order, just after) the verb cancels it.
 *
 * Every "stop" rule quotes an official page, read on the date given.
 */

export type Source = { publisher: string; title: string; url: string; quote: string; checkedOn: string };

export const RULE_IDS = ["share_code", "share_pin_password", "remote_access", "gift_cards", "crypto_or_wire", "safe_account", "arrest_and_pay", "pay_for_job", "parcel_fee_link", "romance_money", "lie_to_bank"] as const;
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
  /** Only counts when the message has a link that isn't on the official list. */
  needsUnofficialLink?: boolean;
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
export const FTC_JOB_PAY: Source = {
  publisher: "US Federal Trade Commission",
  title: "Job Scams | Consumer Advice",
  url: "https://consumer.ftc.gov/articles/job-scams",
  quote: "If someone asks you to pay to get a job, that’s a scam.",
  checkedOn: "2026-12-24",
};
const USPIS_LINK: Source = {
  publisher: "US Postal Inspection Service",
  title: "Smishing: Package Tracking Text Scams – United States Postal Inspection Service",
  url: "https://www.uspis.gov/news/scam-article/smishing",
  quote: "So, if you did not initiate the tracking request for a specific package directly from USPS and it contains a link: don’t click the link!",
  checkedOn: "2026-12-24",
};
const FTC_ROMANCE_MONEY: Source = {
  publisher: "US Federal Trade Commission",
  title: "What To Know About Romance Scams | Consumer Advice",
  url: "https://consumer.ftc.gov/articles/what-know-about-romance-scams",
  quote: "Never send money or gifts to a sweetheart you haven’t met in person.",
  checkedOn: "2026-12-24",
};
export const FTC_LIE_TO_BANK: Source = {
  publisher: "US Federal Trade Commission",
  title: "Did someone tell you to move or transfer your money? It could be a scam | Consumer Advice",
  url: "https://consumer.ftc.gov/consumer-alerts/2024/01/did-someone-tell-you-move-or-transfer-your-money-it-could-be-scam",
  quote: "And if the caller tells you to lie to anyone who asks why you're transferring or withdrawing so much money, that's also a clear sign of a scam.",
  checkedOn: "2026-12-24",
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

const CODE = w("otp|one[- ]time (?:pass)?code|passcode|verification code|security code|code|codes|(?:\\d|six|four)[- ]?digits? (?:number|code|pin)|ओटीपी|कोड|código|codigo|clave");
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

/* Job and task scams: a job, and the reader asked to pay or top up to get it or carry on with it. */
const JOB = w(
  "job|jobs|task|tasks|work from home|part[- ]time|commission|recruiter|recruiting|recruitment|hiring|employment|vacancy|position|salary|trabajo|empleo|tareas?|comisión|comision|नौकरी|टास्क|कमीशन|naukri|task complete",
);
const JOB_PAY = new RegExp(
  `${B}(?:pay(?!\\s+(?:you|u|into|out|weekly|daily|monthly|per)${E})|make a deposit|deposit(?!\\s+(?:it|them|your (?:salary|wages?|pay|earnings))${E})|top ?up|recharge|send|transfer|pague|pagar|deposite|depositar|recargue|recargar|transfiera|जमा कर\\p{M}*\\S*|भुगतान कर\\p{M}*\\S*|jama kar\\w*|recharge kar\\w*|fees? bhar\\w*)${E}`,
  "giu",
);
const MONEY_OBJ = w(
  "fee|fees|charge|deposit|money|payment|funds|balance|usdt|crypto|bitcoin|registration|training|starter kit|equipment|uniform|unlock|activate|activation|upgrade|vip|[£$€₹]\\s?\\d[\\d,.]*|\\d[\\d,.]*\\s?(?:usdt|usd|dollars|pounds|euros|rupees|rs)|tarifa|cuota|inscripción|saldo|desbloquear|dinero|शुल्क|फीस|पैसे|रुपये|paise|fees",
);
/** Income, not a request: "we'll pay you", "into your account", "you'll be paid". */
const INCOME = /(?<![\p{L}\p{N}])(?:we|they|the company)(?:['’]ll| will| shall)? (?:pay|deposit|send|transfer|credit)(?: you| your| it)?(?![\p{L}\p{N}])|(?:into|to) your (?:bank )?account|you(?:['’]ll| will) be paid/iu;
const JOB_FEE_PHRASE = w(
  "(?:registration|training|joining|activation|onboarding|admin|processing|security|application|placement) (?:fee|deposit|charge|cost)|starter kit|fee of [£$€₹]?\\d|cuota de inscripción|tarifa de registro|रजिस्ट्रेशन (?:फीस|शुल्क)|registration fees?",
);
function payForJob(text: string): string | null {
  if (!JOB.test(text)) return null;
  for (const s of sentences(text)) {
    if (warnsAgainst(s)) continue;
    const fee = JOB_FEE_PHRASE.exec(s);
    if (fee && !negated(s, fee.index, fee[0].length) && !/(?<![\p{L}\p{N}])(?:no|free|without|sin|बिना|मुफ़्त)\s+(?:\S+\s+)?$/iu.test(s.slice(0, fee.index))) return s;
    for (const v of s.matchAll(JOB_PAY)) {
      const i = v.index ?? 0;
      if (negated(s, i, v[0].length)) continue;
      const win = s.slice(Math.max(0, i - 50), i + v[0].length + 50);
      if (MONEY_OBJ.test(win) && !INCOME.test(win)) return s;
    }
  }
  return null;
}

/* A delivery fee asked for through a link that isn't the delivery firm's own site (the link is checked separately). */
const DELIVERY = w(
  "parcel|parcels|package|packages|delivery|redelivery|re-delivery|deliver|shipment|shipping|courier|postage|customs|tracking|royal mail|parcelforce|usps|dhl|fedex|ups|dpd|evri|hermes|yodel|india post|australia post|auspost|singpost|canada post|correos|paquete|envío|envio|entrega|aduana|पार्सल|डिलीवरी|कूरियर|पैकेज|parcel",
);
const FEE_ASK = new RegExp(
  `${B}(?:pay|settle|cover|confirm (?:the |a )?payment|make (?:a |the )?payment|pague|abone|pagar|भुगतान कर\\p{M}*\\S*|bhugtan kar\\w*)${E}|${B}(?:redelivery|re-delivery|delivery|shipping|customs|postage|handling|import|unpaid|outstanding|small|reprogramming|address) (?:fee|charge|duty|cost|tax)${E}|${B}(?:fee|charge|duty|postage)s? (?:of|is|due|outstanding|unpaid|required|owed)${E}|${B}(?:tasa|tarifa|gastos) de (?:envío|envio|aduana|entrega)${E}|शुल्क|फीस`,
  "giu",
);
function parcelFee(text: string): string | null {
  if (!DELIVERY.test(text)) return null;
  for (const s of sentences(text)) {
    if (warnsAgainst(s)) continue;
    for (const m of s.matchAll(FEE_ASK)) {
      if (negated(s, m.index ?? 0, m[0].length)) continue;
      if (/(?<![\p{L}\p{N}])(?:no|free|without|sin|बिना)\s+(?:\S+\s+)?$/iu.test(s.slice(0, m.index))) continue;
      return s;
    }
  }
  return null;
}

/* Being told what to say to the bank: "If the bank asks, say it's for a new kitchen." */
const LIE_BANK =
  /(?<![\p{L}\p{N}])(?:(?:if|when) (?:the |your )?(?:bank|branch|cashier|teller|staff|they)[^.!?]{0,30}?(?:asks?|questions?|calls?|wants? to know)[^.!?]{0,40}?(?:say|tell (?:them|her|him)|it['’]?s for|it is for|don['’]?t mention)|tell (?:the |your )?(?:bank|branch|cashier|teller|staff) (?:that )?(?:it['’]?s|it is|you['’]re|you are) (?:for|buying|paying|a gift|a holiday)|(?:don['’]?t|do not) tell (?:the |your )?(?:bank|branch|cashier|teller) (?:the real reason|why|what it['’]?s for)|lie to (?:the |your )?(?:bank|branch|cashier|teller)|si (?:el banco|la sucursal|el cajero) (?:le |te )?pregunta[^.!?]{0,40}?(?:diga|di|dile|dígale)|बैंक (?:को|से) (?:कहें|बताएं|बोलें|बोलना|कहना))/iu;
function lieToBank(text: string): string | null {
  for (const s of sentences(text)) {
    if (WARNING_FRAME.test(s)) continue;
    const m = LIE_BANK.exec(s);
    if (m && !NEG_BEFORE.test(s.slice(Math.max(0, m.index - 40), m.index))) return s;
  }
  return null;
}

/* Romance: affectionate words, a request for money, and a sign they haven't met yet. */
const DEAR = w(
  "my love|my darling|my dear|my dearest|my sweetheart|my angel|my queen|my king|my baby|my heart|my sweet|darling|sweetheart|dearest|babe|my honey|honey|mi amor|amor mío|cariño|mi vida|querida|querido|mi cielo|जान|जानू|प्रिय|मेरी जान|jaan|jaanu|meri jaan",
);
const NOT_MET = w(
  "(?:finally|first time|actually) meet(?:ing)?|meet (?:you )?(?:in person|at last|for the first time|face to face)|(?:haven['’]?t|have not|never|not yet) met|can['’]?t wait to (?:meet|see|hold|hug) you|(?:come|fly|travel) (?:and |to )?(?:see|visit|meet|be with) you|ticket to (?:come|visit|see|meet)|(?:por fin|al fin) (?:conocerte|vernos|verte)|conocernos en persona|pasaje para verte|पहली बार मिल\\p{M}*\\S*|आपसे मिलने|tumse milne|aapse milne",
);
const LOVE_ASK = new RegExp(
  `${B}(?:send|transfer|wire|lend|loan|need|borrow|help (?:me )?(?:with|pay)|pay for|envíame|enviarme|mándame|manda|presta|préstame|transfiere|necesito|भेज\\p{M}*\\S*|bhej\\w*|chahiye|चाहिए)${E}`,
  "giu",
);
function romanceMoney(text: string): string | null {
  if (!DEAR.test(text) || !NOT_MET.test(text)) return null;
  for (const s of sentences(text)) {
    if (warnsAgainst(s)) continue;
    for (const v of s.matchAll(LOVE_ASK)) {
      const i = v.index ?? 0;
      if (negated(s, i, v[0].length)) continue;
      if (MONEY_OBJ.test(s.slice(Math.max(0, i - 50), i + v[0].length + 60)) || /ticket|visa|customs|flight|fare|billete|pasaje|visado|aduana|टिकट|वीज़ा|वीजा/iu.test(s)) return s;
    }
  }
  return null;
}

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
  {
    id: "pay_for_job",
    reason: "It's about a job or paid tasks, and asks you to pay or top up money first. Real employers don't charge you to work for them.",
    source: FTC_JOB_PAY,
    find: payForJob,
    keywords: MONEY_OBJ,
  },
  {
    id: "parcel_fee_link",
    reason: "It asks you to pay a delivery fee, and its link isn't the delivery firm's own website.",
    source: USPIS_LINK,
    find: parcelFee,
    keywords: FEE_ASK,
    needsUnofficialLink: true,
  },
  {
    id: "lie_to_bank",
    reason: "It tells you what to say to your bank, or to keep the real reason from them. Your bank asks to protect you, and nobody genuine tells you what to answer.",
    source: FTC_LIE_TO_BANK,
    find: lieToBank,
    keywords: /bank|branch|cashier|teller|banco|बैंक/iu,
  },
  {
    id: "romance_money",
    reason: "Someone affectionate who hasn't met you in person asks for money.",
    source: FTC_ROMANCE_MONEY,
    find: romanceMoney,
    keywords: LOVE_ASK,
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
      "pay|make a payment|send (?:me |us )?(?:the )?(?:money|[£$€₹]?\\d[\\d,.]*)|transfer (?:the |me |us |it )?(?:money|funds|[£$€₹]?\\s?\\d[\\d,.]*|rs\\.? ?\\d[\\d,.]*)|(?:lend|need|borrow) (?:me )?(?:some money|[£$€₹]?\\d[\\d,.]*)|(?:me puedes|puedes|podrías|me podrías) (?:enviar|mandar|transferir|prestar)|envíame \\d[\\d,.]*|mándame \\d[\\d,.]*|necesito (?:\\d[\\d,.]*|dinero)|préstame|fee|fine|owe|owed|outstanding|balance due|amount due|invoice|bail|deposit|pague|abone|transfiera|multa|tarifa|factura|भुगतान करें|भुगतान करना|पैसे भेज\\w*|paise bhej\\w*|शुल्क",
    ),
  },
  {
    kind: "job_offer",
    // A job or paid tasks. Only kept when money or private details are asked for too (see codeSignals).
    re: w(
      "work from home|part[- ]time (?:job|work|role|position)|remote (?:job|work|role|position)|job offer|offer you a job|we are hiring|we['’]re hiring|recruiter|earn [£$€₹]?\\d[\\d,.]* (?:a|per|each) (?:day|hour|week)|daily (?:income|commission|salary|pay|earnings)|commission (?:per|for each|on each)|(?:like|rate|review|rating|optimi[sz]e|boost) (?:videos|products|apps|hotels|items|orders)|tasks? (?:online|from home|on your phone)|trabajo desde casa|oferta de (?:trabajo|empleo)|ganar \\d|घर बैठे|नौकरी का ऑफर|पार्ट टाइम|ghar baithe|part time job",
    ),
  },
  {
    kind: "romance",
    // Affectionate words. Only kept when money is asked for too (see codeSignals).
    re: DEAR,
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
    // Money coming to the reader ("we'll pay your travel", "into your account") isn't a request for payment.
    const income = (x: string, i: number) => kind === "payment" && INCOME.test(x.slice(Math.max(0, i - 30), i + 40));
    const s = ss.find(
      (x) => !(WARNABLE.has(kind) && warnsAgainst(x)) && [...x.matchAll(g)].some((m) => !signalNegated(x, m.index ?? 0, m[0].length) && !income(x, m.index ?? 0)),
    );
    if (s) out.push({ kind, quote: s });
  }
  // A new phone, a job or affectionate words on their own aren't warning signs: they count when money is asked for too
  // (or, for a job, private details).
  const money = out.some((o) => o.kind === "payment");
  const details = out.some((o) => o.kind === "private_details");
  return out.filter((o) => (o.kind === "family_emergency" || o.kind === "romance" ? money : o.kind === "job_offer" ? money || details : true));
}

export function brokenRules(text: string, unofficialLink = false): { rule: Rule; quote: string }[] {
  const out: { rule: Rule; quote: string }[] = [];
  for (const r of RULES) {
    if (r.needsUnofficialLink && !unofficialLink) continue;
    const q = r.find(text);
    if (q) out.push({ rule: r, quote: q });
  }
  return out;
}
