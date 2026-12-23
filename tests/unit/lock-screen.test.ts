import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

/** Lock screens show alert text to anyone holding the phone: never Stop, scam, an amount or message text. */
function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(f) ? [p] : [];
  });
}

describe("lock-screen alerts", () => {
  it("every push body is fixed wording with at most a person's name, and never says Stop, scam or an amount", () => {
    const bodies: string[] = [];
    for (const f of files("src")) {
      const src = readFileSync(f, "utf8");
      if (!src.includes("pushToUser(") && !src.includes("notify(")) continue;
      for (const m of src.matchAll(/body:\s*(`[^`]*`|"[^"]*"|kind === [^,]+)/g)) bodies.push(m[1]);
    }
    expect(bodies.length).toBeGreaterThanOrEqual(6);
    for (const b of bodies) {
      expect(b, b).not.toMatch(/stop|scam|fraud|£|\$\{.*(amount|text|payload|message|result)/i);
      // Only names may be filled in.
      for (const v of b.matchAll(/\$\{([^}]+)\}/g)) expect(v[1], b).toMatch(/Name$|holderName|contactName/);
    }
  });
});
