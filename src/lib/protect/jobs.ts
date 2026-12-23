/**
 * "Protect me": a guided check-up, one small job at a time. No AI.
 * Every job's steps were read on the official page named in its source on `checkedOn`.
 * A job (or a phone's version of it) we couldn't confirm on an official page is left out.
 */

export type Phone = "iphone" | "android" | "not_sure";
export type Email = "gmail" | "outlook" | "icloud" | "other" | "not_sure";
export type Yns = "yes" | "no" | "not_sure";
export type ProtectAnswers = { phone: Phone; email: Email; screen: Yns };

export type Source = { url: string; title: string; checkedOn: string };
export type JobId =
  | "remove_remote_apps"
  | "email_2sv"
  | "change_password"
  | "bank_2sv"
  | "who_signed_in"
  | "updates"
  | "screen_lock"
  | "unknown_callers"
  | "sim_pin"
  | "trusted_contact"
  | "code_word";

export type Job = { id: JobId; title: string; why: string; steps: string[]; note?: string; source: Source[] };

const D = "2026-12-23";
const s = (url: string, title: string): Source => ({ url, title, checkedOn: D });
const GOOGLE_2SV = s("https://support.google.com/accounts/answer/185839", "Google Account Help: Turn on 2-Step Verification");
const MS_2SV = s(
  "https://support.microsoft.com/en-us/account-billing/how-to-use-two-step-verification-with-your-microsoft-account-c7910146-672f-01e9-50a0-93b4585e7eb4",
  "Microsoft Support: How to use two-step verification with your Microsoft account",
);
const APPLE_2FA = s("https://support.apple.com/en-us/102660", "Apple Support: Two-factor authentication for Apple Account");
const FTC_2FA = s("https://consumer.ftc.gov/articles/use-two-factor-authentication-protect-your-accounts", "FTC: Use Two-Factor Authentication To Protect Your Accounts");
const APPLE_UPDATE = s("https://support.apple.com/en-us/118575", "Apple Support: Update your iPhone or iPad");
const ANDROID_UPDATE = s("https://support.google.com/android/answer/7680439", "Android Help: Check & update your Android version");
const APPLE_DELETE = s("https://support.apple.com/en-us/101550", "Apple Support: Delete apps on your iPhone or iPad");
const PLAY_DELETE = s("https://support.google.com/googleplay/answer/13627402", "Google Play Help: Delete apps on your Android device");
const APPLE_CALLERS = s("https://support.apple.com/en-us/111106", "Apple Support: Manage unknown callers on iPhone");
const GOOGLE_PHONE = s("https://support.google.com/phoneapp/answer/3459196?hl=en", "Phone app Help: Use caller ID & spam protection");
const GOOGLE_MESSAGES = s("https://support.google.com/messages/answer/9327903", "Google Messages: spam and scam protection");
const APPLE_PASSCODE = s("https://support.apple.com/en-us/119586", "Apple Support: Use a passcode with your iPhone");
const ANDROID_LOCK = s("https://support.google.com/android/answer/9079129", "Android Help: Set screen lock on an Android device");
const APPLE_SIM = s("https://support.apple.com/en-us/118228", "Apple Support: Turn on a SIM PIN for your iPhone or iPad");
const GOOGLE_DEVICES = s("https://support.google.com/accounts/answer/3067630", "Google Account Help: See devices with account access");
const CFPB_TRUSTED = s(
  "https://www.consumerfinance.gov/ask-cfpb/i-would-like-to-be-able-to-have-my-friend-or-family-member-help-with-my-bill-paying-and-banking-what-are-my-options-en-1145/",
  "CFPB: Can a family member or friend help me with bill paying and banking?",
);
const FBI_CODE_WORD = s("https://www.ic3.gov/PSA/2024/PSA241203", "FBI IC3: Criminals Use Generative Artificial Intelligence to Facilitate Financial Fraud");
const FTC_HACKED = s("https://consumer.ftc.gov/articles/how-recover-your-hacked-email-or-social-media-account", "FTC: How To Recover Your Hacked Email or Social Media Account");

const iphone = (p: Phone) => p === "iphone";
const android = (p: Phone) => p === "android";

/** The jobs that apply to these answers, with the steps for their phone and email. */
export function jobsFor(a: ProtectAnswers): Job[] {
  const jobs: Job[] = [];
  const both = a.phone === "not_sure";

  jobs.push({
    id: "remove_remote_apps",
    title: "Remove apps that let someone else see or control your screen",
    why: "Apps like these are how people get into a phone or computer. Remove any you don't use, or that someone asked you to install.",
    steps: [
      ...(iphone(a.phone) || both ? ["iPhone: Touch and hold the app. Tap Remove App. Tap Delete App, then tap Delete to confirm."] : []),
      ...(android(a.phone) || both
        ? ["Android: Open the Google Play Store app. Tap your Profile icon at the top right. Tap Manage apps & devices, then Manage. Choose the app, then tap Uninstall."]
        : []),
    ],
    source: [...(iphone(a.phone) || both ? [APPLE_DELETE] : []), ...(android(a.phone) || both ? [PLAY_DELETE] : [])],
  });

  const email2sv: Record<Email, { steps: string[]; source: Source[] }> = {
    gmail: {
      steps: ["Open your Google Account.", "Tap Security & sign-in.", "Under “How you sign in to Google”, select Turn on 2-Step Verification.", "Follow the on-screen steps."],
      source: [GOOGLE_2SV],
    },
    outlook: {
      steps: ["Sign in at account.microsoft.com/security.", "Select Manage how I sign in.", "Under Two-step verification, choose Turn on.", "Follow the instructions on the screen."],
      source: [MS_2SV],
    },
    icloud: {
      steps: ["On your iPhone, go to Settings.", "Choose your name, then Sign-In & Security.", "Turn on two-factor authentication and follow the instructions."],
      source: [APPLE_2FA],
    },
    other: {
      steps: ["Sign in to your email on its own website.", "Go to your account settings and look for two-factor authentication, two-step verification or multi-factor authentication.", "Turn it on and follow the steps."],
      source: [FTC_2FA],
    },
    not_sure: {
      steps: ["Sign in to your email on its own website.", "Go to your account settings and look for two-factor authentication, two-step verification or multi-factor authentication.", "Turn it on and follow the steps."],
      source: [FTC_2FA],
    },
  };
  jobs.push({
    id: "email_2sv",
    title: "Turn on two-step sign-in for your main email",
    why: "Your email can reset every other password. With two-step sign-in, a stolen password isn't enough on its own.",
    ...email2sv[a.email],
  });

  jobs.push({
    id: "change_password",
    title: "Check whether a password has leaked",
    why: "Criminals try leaked passwords first. You can check one below. Your password never leaves this phone.",
    steps: [
      "Type a password you use in the box below and press the button.",
      "If it has leaked, change it everywhere you use it, starting with your email. Make it hard to guess.",
      "Use a different password for each important account.",
    ],
    source: [FTC_HACKED],
  });

  jobs.push({
    id: "bank_2sv",
    title: "Turn on two-step sign-in for your bank",
    why: "Then someone with your password still can't get into your bank account.",
    steps: ["Open your bank's own app or website.", "Go to your account settings and look for two-factor authentication, two-step verification or multi-factor authentication.", "If you can't find it, call the number on the back of your card and ask."],
    source: [FTC_2FA],
  });

  if (a.email === "gmail")
    jobs.push({
      id: "who_signed_in",
      title: "Check who else is signed in to your email",
      why: "If a phone or computer you don't recognise is signed in, sign it out.",
      steps: ["Go to your Google Account.", "Tap Security & sign-in.", "On the Your devices panel, select Manage all devices.", "Tap any device you don't recognise, then Sign out."],
      source: [GOOGLE_DEVICES],
    });

  jobs.push({
    id: "updates",
    title: "Turn on updates",
    why: "Updates fix weaknesses that criminals use.",
    steps: [
      ...(iphone(a.phone) || both ? ["iPhone: Plug it in and connect to Wi-Fi. Open Settings, tap General, then Software Update. If an update is there, tap Download and Install."] : []),
      ...(android(a.phone) || both ? ["Android: Open Settings. Tap System, then Software updates. Follow the instructions on the screen."] : []),
    ],
    source: [...(iphone(a.phone) || both ? [APPLE_UPDATE] : []), ...(android(a.phone) || both ? [ANDROID_UPDATE] : [])],
  });

  jobs.push({
    id: "screen_lock",
    title: "Lock your phone's screen",
    why: "So nobody who picks up your phone can open your bank or email.",
    steps: [
      ...(iphone(a.phone) || both ? ["iPhone: Go to Settings, then Face ID & Passcode. Tap Turn Passcode On. Enter a six-digit passcode, then enter it again."] : []),
      ...(android(a.phone) || both ? ["Android: Open Settings. Tap Security, then Screen lock. Choose the kind of lock and follow the instructions."] : []),
    ],
    source: [...(iphone(a.phone) || both ? [APPLE_PASSCODE] : []), ...(android(a.phone) || both ? [ANDROID_LOCK] : [])],
  });

  jobs.push({
    id: "unknown_callers",
    title: "Quieten unknown callers and spam",
    why: "Fewer calls and texts from strangers means fewer chances to be tricked.",
    steps: [
      ...(iphone(a.phone) || both
        ? ["iPhone: Go to Settings, then Apps, then Phone. Under Screen Unknown Callers, choose Silence or Ask Reason for Calling. Under Call Filtering, turn on your spam filter."]
        : []),
      ...(android(a.phone) || both
        ? [
            "Android calls: In the Phone app, tap More options, then Settings, then Caller ID and spam. Turn on See caller ID & spam, and Filter spam calls if you see it.",
            "Android texts: In Google Messages, tap your profile picture, then Messages settings, then Protection & Safety, then Spam and scam protection.",
          ]
        : []),
    ],
    source: [...(iphone(a.phone) || both ? [APPLE_CALLERS] : []), ...(android(a.phone) || both ? [GOOGLE_PHONE, GOOGLE_MESSAGES] : [])],
  });

  // Only confirmed for iPhone.
  if (iphone(a.phone))
    jobs.push({
      id: "sim_pin",
      title: "Add a SIM PIN",
      why: "It stops someone using your SIM in another phone.",
      steps: ["Open Settings and tap Cellular (or Mobile Data).", "Tap SIM PIN and turn it on.", "If asked for a PIN you don't know, don't guess: wrong guesses can lock the SIM. Ask your phone company for it."],
      source: [APPLE_SIM],
    });

  jobs.push({
    id: "trusted_contact",
    title: "Ask your bank about a trusted contact person",
    why: "Some banks let you name someone they can contact if they see signs that someone is trying to take your money. That person can't get at your money.",
    steps: ["Call the number on the back of your card, or ask in your branch.", "Ask: “Can I add a trusted contact person to my accounts?”"],
    note: "Not every bank offers this.",
    source: [CFPB_TRUSTED],
  });

  jobs.push({
    id: "code_word",
    title: "Agree a family code word",
    why: "A voice on the phone can be copied. A secret word only your family knows proves it's really them.",
    steps: ["Agree a word or short phrase with your family, face to face.", "If someone calls saying they're family and in trouble, ask for the word.", "Don't write it down here. HoldLine never asks for it."],
    source: [FBI_CODE_WORD],
  });

  // Code chooses the order: if someone has controlled their screen, that comes first; otherwise email first.
  const order: JobId[] =
    a.screen === "yes"
      ? ["remove_remote_apps", "email_2sv", "bank_2sv", "who_signed_in", "change_password", "screen_lock", "updates", "unknown_callers", "sim_pin", "trusted_contact", "code_word"]
      : ["email_2sv", "bank_2sv", "who_signed_in", "change_password", "unknown_callers", "code_word", "screen_lock", "updates", "remove_remote_apps", "sim_pin", "trusted_contact"];
  return order.flatMap((id) => jobs.filter((j) => j.id === id));
}

/* ---------- Progress ---------- */

export type JobState = "done" | "not_for_me";
export type ProtectProgress = { v: 1; answers?: ProtectAnswers; jobs: Partial<Record<JobId, JobState>>; updatedAt?: string };
const JOB_IDS: JobId[] = ["remove_remote_apps", "email_2sv", "change_password", "bank_2sv", "who_signed_in", "updates", "screen_lock", "unknown_callers", "sim_pin", "trusted_contact", "code_word"];

export function parseProtect(raw: unknown): ProtectProgress | null {
  try {
    const j = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (!j || j.v !== 1) return null;
    const jobs: ProtectProgress["jobs"] = {};
    for (const id of JOB_IDS) if (j.jobs?.[id] === "done" || j.jobs?.[id] === "not_for_me") jobs[id] = j.jobs[id];
    const a = j.answers;
    const answers =
      a && ["iphone", "android", "not_sure"].includes(a.phone) && ["gmail", "outlook", "icloud", "other", "not_sure"].includes(a.email) && ["yes", "no", "not_sure"].includes(a.screen)
        ? { phone: a.phone, email: a.email, screen: a.screen }
        : undefined;
    return { v: 1, answers, jobs, updatedAt: typeof j.updatedAt === "string" ? j.updatedAt.slice(0, 40) : undefined };
  } catch {
    return null;
  }
}

/** "3 of 8 done": jobs marked "not for me" don't count against them. Never a score. */
export function doneCount(jobs: Job[], p: ProtectProgress) {
  const counted = jobs.filter((j) => p.jobs[j.id] !== "not_for_me");
  return { done: counted.filter((j) => p.jobs[j.id] === "done").length, of: counted.length };
}
