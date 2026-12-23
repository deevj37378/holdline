/** One-off: does each Workers AI model return JSON our schema accepts? Prints metadata only. */
import { readForCheck } from "@/lib/ai/check";

const text = "PayPal: your account is limited. Log in at paypal-secure-help.top within 24 hours. Reply with the code we sent you. Don't tell anyone.";
async function main() {
  for (const model of ["@cf/google/gemma-4-26b-a4b-it", "@cf/openai/gpt-oss-120b"]) {
    process.env.CF_TEXT_MODEL = model;
    const t = Date.now();
    const r = await readForCheck({ text, images: [], userId: null, signedIn: true, ip: null });
    console.log(model, Date.now() - t, "ms", r.ok ? { ok: true, signals: r.data.signals.map((s) => s.kind), actions: r.data.actions.map((x) => `${x.direction === "asks_reader" ? "" : "NOT "}${x.what}`) } : r);
  }
}
main().then(() => process.exit(0));
