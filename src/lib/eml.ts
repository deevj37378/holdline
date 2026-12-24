/**
 * Reads a saved email (.eml) on the device, so it can be checked like a pasted message.
 * Pure and small: headers From and Subject, and the plain-text body (or the HTML body as text).
 * Links are kept as text; nothing in the email is opened or loaded.
 */

export type EmlText = { from: string; subject: string; body: string };

const MAX = 10_000;

function unfold(h: string) {
  return h.replace(/\r?\n[ \t]+/g, " ");
}

function headers(block: string): Map<string, string> {
  const m = new Map<string, string>();
  for (const line of unfold(block).split(/\r?\n/)) {
    const i = line.indexOf(":");
    if (i > 0) {
      const k = line.slice(0, i).trim().toLowerCase();
      if (!m.has(k)) m.set(k, line.slice(i + 1).trim());
    }
  }
  return m;
}

function bytesToText(bytes: Uint8Array, charset: string) {
  try {
    return new TextDecoder(charset || "utf-8", { fatal: false }).decode(bytes);
  } catch {
    return new TextDecoder("utf-8").decode(bytes);
  }
}

function decodeQP(s: string, charset: string) {
  const soft = s.replace(/=\r?\n/g, "");
  const bytes: number[] = [];
  for (let i = 0; i < soft.length; i++) {
    const c = soft[i];
    if (c === "=" && /^[0-9A-Fa-f]{2}$/.test(soft.slice(i + 1, i + 3))) {
      bytes.push(parseInt(soft.slice(i + 1, i + 3), 16));
      i += 2;
    } else bytes.push(...new TextEncoder().encode(c));
  }
  return bytesToText(Uint8Array.from(bytes), charset);
}

function decodeB64(s: string, charset: string) {
  try {
    const bin = atob(s.replace(/\s+/g, ""));
    return bytesToText(Uint8Array.from(bin, (c) => c.charCodeAt(0)), charset);
  } catch {
    return "";
  }
}

/** "=?UTF-8?B?...?=" and "=?UTF-8?Q?...?=" in headers. */
export function decodeWords(s: string) {
  return s.replace(/=\?([^?]+)\?([BbQq])\?([^?]*)\?=/g, (_, cs: string, enc: string, txt: string) =>
    enc.toUpperCase() === "B" ? decodeB64(txt, cs) : decodeQP(txt.replace(/_/g, " "), cs),
  );
}

function param(h: string | undefined, name: string) {
  const m = new RegExp(`${name}\\s*=\\s*"?([^";]+)"?`, "i").exec(h ?? "");
  return m ? m[1].trim() : "";
}

function decodePart(h: Map<string, string>, body: string) {
  const enc = (h.get("content-transfer-encoding") ?? "").toLowerCase();
  const cs = param(h.get("content-type"), "charset") || "utf-8";
  if (enc === "base64") return decodeB64(body, cs);
  if (enc === "quoted-printable") return decodeQP(body, cs);
  return body;
}

/** HTML to readable text, keeping link addresses visible (they're checked, never opened). */
export function htmlToText(html: string) {
  return html
    .replace(/<(script|style|head)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<a\s[^>]*href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, (_, href: string, inner: string) => `${inner} (${href})`)
    .replace(/<br\s*\/?>|<\/(p|div|tr|li|h\d)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n")
    .trim();
}

function split(raw: string): [string, string] {
  const i = raw.search(/\r?\n\r?\n/);
  if (i < 0) return [raw, ""];
  return [raw.slice(0, i), raw.slice(i).replace(/^\r?\n\r?\n/, "")];
}

function findBody(h: Map<string, string>, body: string, depth = 0): { plain: string; html: string } {
  const type = (h.get("content-type") ?? "text/plain").toLowerCase();
  if (type.startsWith("multipart/") && depth < 5) {
    const boundary = param(h.get("content-type"), "boundary");
    if (!boundary) return { plain: "", html: "" };
    const parts = body.split(`--${boundary}`).slice(1);
    const out = { plain: "", html: "" };
    for (const p of parts) {
      if (p.startsWith("--")) break;
      const [ph, pb] = split(p.replace(/^\r?\n/, ""));
      const ph2 = headers(ph);
      if (/attachment/i.test(ph2.get("content-disposition") ?? "")) continue;
      const r = findBody(ph2, pb, depth + 1);
      out.plain ||= r.plain;
      out.html ||= r.html;
    }
    return out;
  }
  if (type.startsWith("text/html")) return { plain: "", html: decodePart(h, body) };
  if (type.startsWith("text/")) return { plain: decodePart(h, body), html: "" };
  return { plain: "", html: "" };
}

export function parseEml(raw: string): EmlText {
  const [hb, body] = split(raw.slice(0, 2_000_000));
  const h = headers(hb);
  const b = findBody(h, body);
  const text = (b.plain.trim() ? b.plain : htmlToText(b.html)).trim();
  return { from: decodeWords(h.get("from") ?? "").slice(0, 300), subject: decodeWords(h.get("subject") ?? "").slice(0, 300), body: text.slice(0, MAX) };
}

/** The text that goes in the box: who it says it's from, the subject, then the message. */
export function emlForCheck(e: EmlText) {
  return [e.from && `From: ${e.from}`, e.subject && `Subject: ${e.subject}`, e.body].filter(Boolean).join("\n").slice(0, MAX);
}
