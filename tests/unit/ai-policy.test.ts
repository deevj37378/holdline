import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { policyBlock } from "@/lib/ai/policy";

let country: string | null = "IN";
vi.mock("next/headers", () => ({ headers: async () => new Headers(country ? { "x-vercel-ip-country": country } : {}) }));
vi.mock("@/lib/ai/guard", () => ({ capReached: async () => false, allowAiCall: async () => true, recordSpend: async () => {} }));

describe("policyBlock", () => {
  it("never lets private text go to the free tier, wherever the visitor is", () => {
    for (const c of ["US", "IN", "GB", null]) expect(policyBlock("gemini-free", "private", c, true)).toBe("private");
  });
  it("blocks the free tier in the UK, EEA and Switzerland, and when a live visitor's country is unknown", () => {
    for (const c of ["GB", "gb", "DE", "NO", "CH", null]) expect(policyBlock("gemini-free", "fictional", c, true)).toBe("region");
    for (const c of ["US", "IN", "AU", "SG"]) expect(policyBlock("gemini-free", "fictional", c, true)).toBeNull();
    expect(policyBlock("gemini-free", "fictional", null, false)).toBeNull();
  });
  it("doesn't restrict Claude", () => expect(policyBlock("claude", "private", "GB", true)).toBeNull());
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
  const run = async (content: "fictional" | "private") => {
    const { callStructured } = await import("@/lib/ai/call");
    return callStructured({ feature: "t", content, userId: "u", ip: null, effort: "low", system: "s", input: "hello", schema: z.object({ line: z.string() }), maxTokens: 100 });
  };

  it("sends nothing at all for private text", async () => {
    expect(await run("private")).toMatchObject({ ok: false, reason: "private" });
    expect(sent).not.toHaveBeenCalled();
  });
  it("sends nothing for a UK visitor", async () => {
    country = "GB";
    expect(await run("fictional")).toMatchObject({ ok: false, reason: "region" });
    expect(sent).not.toHaveBeenCalled();
  });
  it("moves to the second model when the first is out of allowance, and keeps the key out of the URL", async () => {
    sent.mockResolvedValueOnce(reply(429)).mockResolvedValueOnce(reply(200, '{"line":"Hi"}'));
    expect(await run("fictional")).toMatchObject({ ok: true, data: { line: "Hi" } });
    expect(sent).toHaveBeenCalledTimes(2);
    for (const [url] of sent.mock.calls) expect(String(url)).not.toContain("test-key");
  });
  it("says so plainly when every model is out of allowance", async () => {
    sent.mockImplementation(async () => reply(429));
    expect(await run("fictional")).toMatchObject({ ok: false, reason: "quota" });
  });
  it("rejects an answer that doesn't fit the schema", async () => {
    sent.mockImplementation(async () => reply(200, '{"other":1}'));
    expect(await run("fictional")).toMatchObject({ ok: false, reason: "invalid" });
  });
});
