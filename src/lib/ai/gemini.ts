import "server-only";
import { z } from "zod";
import { GEMINI_MODELS } from "./config";
import type { ProviderRequest, ProviderReply } from "./call";

type GeminiResponse = {
  candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] }; finishReason?: string }[];
  promptFeedback?: { blockReason?: string };
  usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; thoughtsTokenCount?: number };
};

const BLOCKED = new Set(["SAFETY", "PROHIBITED_CONTENT", "BLOCKLIST", "SPII", "RECITATION", "IMAGE_SAFETY"]);

/** Gemini's free tier over its REST API. Tries the next model when one is out of allowance or overloaded. */
export async function callGemini(req: ProviderRequest): Promise<ProviderReply> {
  const { $schema: _drop, ...schema } = z.toJSONSchema(req.schema) as Record<string, unknown>;
  void _drop;
  const body = JSON.stringify({
    systemInstruction: { parts: [{ text: req.system }] },
    contents: [
      {
        role: "user",
        parts: req.parts.map((p) => (p.type === "text" ? { text: p.text } : { inlineData: { mimeType: p.mediaType, data: p.base64 } })),
      },
    ],
    generationConfig: {
      maxOutputTokens: req.maxTokens,
      responseMimeType: "application/json",
      responseJsonSchema: schema,
      thinkingConfig: { thinkingLevel: req.effort },
    },
  });

  const models = process.env.AI_NO_FALLBACK ? GEMINI_MODELS.slice(0, 1) : GEMINI_MODELS;
  let last: ProviderReply = { kind: "failed", reason: "error", model: models[0], retry: false, outcome: "no_model" };
  for (const model of models) {
    let res: Response;
    try {
      res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: "POST",
        headers: { "x-goog-api-key": process.env.GEMINI_API_KEY ?? "", "content-type": "application/json" },
        body,
        signal: AbortSignal.timeout(req.effort === "low" ? 25_000 : 60_000),
        cache: "no-store",
      });
    } catch {
      last = { kind: "failed", reason: "error", model, retry: false, outcome: "conn" };
      continue;
    }
    if (!res.ok) {
      // The error body can echo the request, so only the status code is kept.
      const outcome = `api_${res.status}`;
      if (res.status === 429) last = { kind: "failed", reason: "quota", model, retry: false, outcome };
      else if (res.status >= 500) last = { kind: "failed", reason: "error", model, retry: false, outcome };
      else if (res.status === 404) last = { kind: "failed", reason: "unavailable", model, retry: false, outcome };
      else return { kind: "failed", reason: res.status === 401 || res.status === 403 ? "unavailable" : "error", model, retry: false, outcome };
      continue;
    }
    const json = (await res.json()) as GeminiResponse;
    const c = json.candidates?.[0];
    const usage = {
      inTok: json.usageMetadata?.promptTokenCount ?? 0,
      outTok: (json.usageMetadata?.candidatesTokenCount ?? 0) + (json.usageMetadata?.thoughtsTokenCount ?? 0),
    };
    const outcome = json.promptFeedback?.blockReason ? "blocked" : (c?.finishReason ?? "unknown");
    const base = { model, ...usage, microUsd: 0, outcome };
    if (json.promptFeedback?.blockReason || BLOCKED.has(outcome)) return { kind: "answered", stop: "refusal", output: null, ...base };
    if (outcome === "MAX_TOKENS") return { kind: "answered", stop: "max_tokens", output: null, ...base };
    const text = (c?.content?.parts ?? []).filter((p) => !p.thought).map((p) => p.text ?? "").join("");
    let output: unknown = null;
    try {
      output = JSON.parse(text);
    } catch {
      // Left as null: the schema check in call.ts rejects it.
    }
    return { kind: "answered", stop: "end", output, ...base };
  }
  return last;
}
