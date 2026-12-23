import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/**
 * AES-256-GCM for message text kept because the person asked someone about it.
 * Key: HOLDLINE_DATA_KEY (32 bytes, base64) from the environment. Format: v1.<iv>.<tag>.<ciphertext>, base64url.
 * `aad` binds a value to its row, so a ciphertext copied into another row won't decrypt.
 */
function key(): Buffer {
  const k = process.env.HOLDLINE_DATA_KEY;
  if (!k) throw new Error("HOLDLINE_DATA_KEY is not set");
  const b = Buffer.from(k, "base64");
  if (b.length !== 32) throw new Error("HOLDLINE_DATA_KEY must be 32 bytes, base64");
  return b;
}

export function encrypt(plain: string, aad: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  c.setAAD(Buffer.from(aad, "utf8"));
  const body = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return ["v1", iv.toString("base64url"), c.getAuthTag().toString("base64url"), body.toString("base64url")].join(".");
}

export function decrypt(box: string, aad: string): string {
  const [v, iv, tag, body] = box.split(".");
  if (v !== "v1" || !iv || !tag || body === undefined) throw new Error("Not an encrypted value");
  const d = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64url"));
  d.setAAD(Buffer.from(aad, "utf8"));
  d.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([d.update(Buffer.from(body, "base64url")), d.final()]).toString("utf8");
}

export const encryptJson = (v: unknown, aad: string) => encrypt(JSON.stringify(v), aad);
export const decryptJson = <T>(box: string, aad: string) => JSON.parse(decrypt(box, aad)) as T;
