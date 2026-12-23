import "server-only";
import { z } from "zod";
import type { ProviderRequest, ProviderReply } from "./call";

type ChatResponse = {
  choices?: { message?: { content?: string | null; refusal?: string | null }; finish_reason?: string }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number };
};

export type CompatTarget = {
  url: string;
  token: string;
  model: string;
  images: boolean;
  /** Extra body fields for this provider and model. */
  extra?: Record<string, unknown>;
  /** Turns token counts into what the provider meters (micro-dollars for paid, neurons for Workers AI). */
  meter: (inTok: number, outTok: number) => { microUsd: number; neurons: number };
};

/** Pulls one JSON object out of a reply, allowing a ```json fence or text around it. */
export function parseJsonReply(text: string): unknown {
  const t = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try {
    return JSON.parse(t);
  } catch {
    const a = t.indexOf("{");
    const b = t.lastIndexOf("}");
    if (a >= 0 && b > a) {
      try {
        return JSON.parse(t.slice(a, b + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

/**
 * An OpenAI-style chat completion asking for JSON (Workers AI and Groq).
 * Neither model is on a guaranteed structured-output list for every provider,
 * so the schema goes in both response_format and the instructions, and call.ts
 * validates the reply with zod and retries once.
 */
export async function callCompat(target: CompatTarget, req: ProviderRequest, opts: { schemaFormat: boolean }): Promise<ProviderReply> {
  const model = target.model;
  if (!target.images && req.parts.some((p) => p.type === "image")) return { kind: "failed", reason: "unavailable", retry: false, model, outcome: "no_vision" };

  const { $schema: _drop, ...schema } = z.toJSONSchema(req.schema) as Record<string, unknown>;
  void _drop;
  const system = `${req.system}\n\nReply with one JSON object only, no other text, matching this JSON Schema:\n${JSON.stringify(schema)}`;
  const content = req.parts.map((p) =>
    p.type === "text" ? { type: "text", text: p.text } : { type: "image_url", image_url: { url: `data:${p.mediaType};base64,${p.base64}` } },
  );
  const body: Record<string, unknown> = {
    model,
    messages: [
      { role: "system", content: system },
      { role: "user", content },
    ],
    max_completion_tokens: req.maxTokens,
    ...target.extra,
  };
  if (opts.schemaFormat) body.response_format = { type: "json_schema", json_schema: { name: "result", schema, strict: false } };

  let res: Response;
  try {
    res = await fetch(target.url, {
      method: "POST",
      headers: { authorization: `Bearer ${target.token}`, "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(req.effort === "low" ? 30_000 : 75_000),
      cache: "no-store",
    });
  } catch {
    return { kind: "failed", reason: "error", retry: true, model, outcome: "conn" };
  }
  if (!res.ok) {
    // The error body can echo the request, so only the status code is kept.
    const outcome = `api_${res.status}`;
    if (res.status === 429) return { kind: "failed", reason: "quota", retry: false, model, outcome };
    if (res.status === 401 || res.status === 403 || res.status === 404) return { kind: "failed", reason: "unavailable", retry: false, model, outcome };
    if (res.status === 400 && opts.schemaFormat) return { kind: "failed", reason: "error", retry: false, model, outcome: "format_rejected" };
    return { kind: "failed", reason: "error", retry: res.status >= 500, model, outcome };
  }
  let json: ChatResponse;
  try {
    json = (await res.json()) as ChatResponse;
  } catch {
    return { kind: "failed", reason: "error", retry: true, model, outcome: "bad_body" };
  }
  const c = json.choices?.[0];
  const text = c?.message?.content ?? "";
  // Without a usage block, estimate tokens from length so the allowance is still counted.
  const inTok = json.usage?.prompt_tokens ?? Math.ceil(JSON.stringify(body).length / 3);
  const outTok = json.usage?.completion_tokens ?? Math.ceil(text.length / 3);
  const { microUsd, neurons } = target.meter(inTok, outTok);
  const base = { model, inTok, outTok, microUsd, neurons, outcome: c?.finish_reason ?? "unknown" };
  if (c?.message?.refusal || c?.finish_reason === "content_filter") return { kind: "answered", stop: "refusal", output: null, ...base };
  if (c?.finish_reason === "length") return { kind: "answered", stop: "max_tokens", output: null, ...base };
  const output = parseJsonReply(text);
  return { kind: "answered", stop: output === null ? "invalid" : "end", output, ...base };
}
