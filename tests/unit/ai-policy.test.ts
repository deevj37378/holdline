import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { mayReceivePrivate, policyBlock } from "@/lib/ai/policy";

let country: string | null = "IN";
vi.mock("next/headers", () => ({ headers: async () => new Headers(country ? { "x-vercel-ip-country": country } : {}) }));
let neuronsOk = true;
vi.mock("@/lib/ai/guard", () => ({ capReached: async () => false, neuronsLeft: async () => neuronsOk, allowAiCall: async () => true, recordSpend: async () => {}, hit: async () => true, reserveNeurons: async () => {}, releaseNeurons: async () => {}, markNeuronsUsedUp: async () => { usedUp++; } }));
let usedUp = 0;

describe("policyBlock", () => {
  it("never lets private text go to the free tier, wherever the visitor is", () => {
    for (const c of ["US", "IN", "GB", null]) expect(policyBlock("gemini-free", "private", c, true)).toBe("private");
  });
  it("blocks the free tier in the UK, EEA and Switzerland, and when a live visitor's country is unknown", () => {
    for (const c of ["GB", "gb", "DE", "NO", "CH", null]) expect(policyBlock("gemini-free", "builder_written", c, true)).toBe("region");
    for (const c of ["US", "IN", "AU", "SG"]) expect(policyBlock("gemini-free", "builder_written", c, true)).toBeNull();
    expect(policyBlock("gemini-free", "builder_written", null, false)).toBeNull();
  });
  it("doesn't restrict Claude or Workers AI", () => {
    expect(policyBlock("claude", "private", "GB", true)).toBeNull();
    expect(policyBlock("cloudflare", "private", "GB", true)).toBeNull();
  });
  it("lets Groq read private text only once Zero Data Retention is confirmed", () => {
    expect(policyBlock("groq", "private", "US", true, {})).toBe("private");
    expect(policyBlock("groq", "private", "US", true, { GROQ_ZDR_CONFIRMED: "yes" })).toBe("private");
    expect(policyBlock("groq", "private", "US", true, { GROQ_ZDR_CONFIRMED: "true" })).toBeNull();
    expect(policyBlock("groq", "builder_written", "US", true, {})).toBeNull();
  });
  it("never lets Gemini receive private text, whatever else is set", () => {
    expect(mayReceivePrivate("gemini-free", { GROQ_ZDR_CONFIRMED: "true" })).toBe(false);
  });
});

describe("callStructured on the free tier", () => {
  const sent = vi.fn();
  const reply = (status: number, text = "") =>
    new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] }, finishReason: "STOP" }] }), { status });
  beforeEach(() => {
    country = "IN";
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    vi.stubEnv("ANTHROPIC_AUTH_TOKEN", "");
    vi.stubEnv("GEMINI_API_KEY", "test-key");
    vi.stubGlobal("fetch", sent);
    vi.spyOn(console, "info").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    sent.mockReset();
  });
  const run = async (content: "builder_written" | "private") => {
    const { callStructured } = await import("@/lib/ai/call");
    return callStructured({ feature: "t", content, userId: "u", ip: null, effort: "low", system: "s", input: "hello", schema: z.object({ line: z.string() }), maxTokens: 100 });
  };

  it("sends nothing at all for private text", async () => {
    expect(await run("private")).toMatchObject({ ok: false, reason: "private" });
    expect(sent).not.toHaveBeenCalled();
  });
  it("sends nothing for a UK visitor", async () => {
    country = "GB";
    expect(await run("builder_written")).toMatchObject({ ok: false, reason: "region" });
    expect(sent).not.toHaveBeenCalled();
  });
  it("moves to the second model when the first is out of allowance, and keeps the key out of the URL", async () => {
    sent.mockResolvedValueOnce(reply(429)).mockResolvedValueOnce(reply(200, '{"line":"Hi"}'));
    expect(await run("builder_written")).toMatchObject({ ok: true, data: { line: "Hi" } });
    expect(sent).toHaveBeenCalledTimes(2);
    for (const [url] of sent.mock.calls) expect(String(url)).not.toContain("test-key");
  });
  it("says so plainly when every model is out of allowance", async () => {
    sent.mockImplementation(async () => reply(429));
    expect(await run("builder_written")).toMatchObject({ ok: false, reason: "quota" });
  });
  it("rejects an answer that doesn't fit the schema", async () => {
    sent.mockImplementation(async () => reply(200, '{"other":1}'));
    expect(await run("builder_written")).toMatchObject({ ok: false, reason: "invalid" });
  });
});

describe("callStructured with private text", () => {
  const sent = vi.fn();
  const chat = (status: number, content = "") =>
    new Response(JSON.stringify({ choices: [{ message: { content }, finish_reason: "stop" }], usage: { prompt_tokens: 100, completion_tokens: 20 } }), { status });
  beforeEach(() => {
    country = "GB";
    neuronsOk = true;
    for (const k of ["ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "CLOUDFLARE_ACCOUNT_ID", "CLOUDFLARE_API_TOKEN", "GROQ_API_KEY", "GROQ_ZDR_CONFIRMED", "GEMINI_API_KEY"]) vi.stubEnv(k, "");
    vi.stubGlobal("fetch", sent);
    vi.spyOn(console, "info").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    sent.mockReset();
  });
  const run = async (input: string | { type: "image"; mediaType: "image/png"; base64: string }[] = "hello") => {
    const { callStructured } = await import("@/lib/ai/call");
    return callStructured({ feature: "t", content: "private", userId: null, ip: null, effort: "low", system: "s", input, schema: z.object({ line: z.string() }), maxTokens: 100 });
  };
  const hosts = () => sent.mock.calls.map(([u]) => new URL(String(u)).host);

  it("uses Workers AI for private text, with the token in a header and not the URL", async () => {
    vi.stubEnv("CLOUDFLARE_ACCOUNT_ID", "acct");
    vi.stubEnv("CLOUDFLARE_API_TOKEN", "cf-secret");
    sent.mockResolvedValueOnce(chat(200, '```json\n{"line":"Hi"}\n```'));
    expect(await run()).toMatchObject({ ok: true, data: { line: "Hi" }, provider: "cloudflare" });
    expect(hosts()).toEqual(["api.cloudflare.com"]);
    expect(String(sent.mock.calls[0][0])).not.toContain("cf-secret");
  });
  it("never sends private text to Gemini, even when it's the only key", async () => {
    vi.stubEnv("GEMINI_API_KEY", "g");
    expect(await run()).toMatchObject({ ok: false, reason: "private" });
    expect(sent).not.toHaveBeenCalled();
  });
  it("never sends private text to Groq without Zero Data Retention confirmed", async () => {
    vi.stubEnv("GROQ_API_KEY", "gk");
    vi.stubEnv("GEMINI_API_KEY", "g");
    expect(await run()).toMatchObject({ ok: false, reason: "private" });
    expect(sent).not.toHaveBeenCalled();
  });
  it("moves from Workers AI to Groq (confirmed) when the free allowance runs out, and never to Gemini", async () => {
    vi.stubEnv("CLOUDFLARE_ACCOUNT_ID", "acct");
    vi.stubEnv("CLOUDFLARE_API_TOKEN", "t");
    vi.stubEnv("GROQ_API_KEY", "gk");
    vi.stubEnv("GROQ_ZDR_CONFIRMED", "true");
    vi.stubEnv("GEMINI_API_KEY", "g");
    sent.mockImplementation(async (u: string) => (new URL(u).host === "api.groq.com" ? chat(200, '{"line":"Hey"}') : chat(429)));
    usedUp = 0;
    expect(await run()).toMatchObject({ ok: true, provider: "groq" });
    expect(hosts()).toEqual(["api.cloudflare.com", "api.groq.com"]);
    expect(usedUp).toBe(1); // Cloudflare's 429 marks today's allowance used, so later checks skip it
  });
  it("skips Workers AI when today's shared allowance is used up", async () => {
    vi.stubEnv("CLOUDFLARE_ACCOUNT_ID", "acct");
    vi.stubEnv("CLOUDFLARE_API_TOKEN", "t");
    neuronsOk = false;
    expect(await run()).toMatchObject({ ok: false, reason: "cap" });
    expect(sent).not.toHaveBeenCalled();
  });
  it("doesn't send screenshots to Groq, which has no image model", async () => {
    vi.stubEnv("GROQ_API_KEY", "gk");
    vi.stubEnv("GROQ_ZDR_CONFIRMED", "true");
    expect(await run([{ type: "image", mediaType: "image/png", base64: "AAAA" }])).toMatchObject({ ok: false, reason: "unavailable" });
    expect(sent).not.toHaveBeenCalled();
  });
  it("retries once, then rejects a reply that doesn't fit the schema", async () => {
    vi.stubEnv("CLOUDFLARE_ACCOUNT_ID", "acct");
    vi.stubEnv("CLOUDFLARE_API_TOKEN", "t");
    sent.mockImplementation(async () => chat(200, "Sure! Here you go"));
    expect(await run()).toMatchObject({ ok: false, reason: "invalid" });
    expect(sent).toHaveBeenCalledTimes(2);
  });
});
