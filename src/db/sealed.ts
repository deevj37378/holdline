import { customType } from "drizzle-orm/pg-core";
import { decrypt, encrypt } from "@/lib/crypto";

/**
 * A text column stored encrypted (AES-256-GCM, src/lib/crypto.ts), bound to its table and column,
 * so a value copied into another column won't decrypt. Reads also accept old plain values, so rows
 * written before encryption still read while `scripts/seal-cases.mts` converts them.
 * Never filter or sort on a sealed column: the stored value is different every time.
 */
export const SEALED_PREFIX = "v1.";

export function openSealed(v: string, aad: string): string {
  if (!v.startsWith(SEALED_PREFIX)) return v;
  try {
    return decrypt(v, aad);
  } catch {
    return v;
  }
}

export const sealed = (table: string, column: string) =>
  customType<{ data: string; driverData: string }>({
    dataType: () => "text",
    toDriver: (v) => encrypt(v, `sealed:${table}.${column}`),
    fromDriver: (v) => openSealed(v, `sealed:${table}.${column}`),
  })(column);
