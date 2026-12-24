import { describe, expect, it } from "vitest";
import jsQR from "jsqr";
import { qrMatrix, qrSvgPath } from "@/lib/qr";

/** Draws the code as pixels (with the quiet zone) and reads it back with an independent decoder. */
function decode(m: boolean[][]): string | null {
  const scale = 6;
  const q = 4;
  const n = (m.length + q * 2) * scale;
  const px = new Uint8ClampedArray(n * n * 4).fill(255);
  m.forEach((row, y) =>
    row.forEach((dark, x) => {
      if (!dark) return;
      for (let dy = 0; dy < scale; dy++)
        for (let dx = 0; dx < scale; dx++) {
          const i = (((y + q) * scale + dy) * n + (x + q) * scale + dx) * 4;
          px[i] = px[i + 1] = px[i + 2] = 0;
        }
    }),
  );
  return jsQR(px, n, n)?.data ?? null;
}

describe("QR code, made by our own code", () => {
  for (const url of ["https://holdline-pi.vercel.app/install", "http://localhost:3100/install", "https://example.com/", "https://holdline-pi.vercel.app/install?from=computer-and-a-somewhat-longer-address-to-reach-version-five", `https://holdline-pi.vercel.app/${"x".repeat(110)}`, `https://holdline-pi.vercel.app/${"y".repeat(180)}`])
    it(`decodes back to ${url}`, () => {
      const m = qrMatrix(url);
      expect(m.length % 4).toBe(1);
      expect(decode(m)).toBe(url);
    });
  it("makes an SVG path with a quiet zone", () => {
    const { path, size } = qrSvgPath(qrMatrix("https://example.com/"));
    expect(size).toBe(25 + 8);
    expect(path).toMatch(/^M\d+ \d+h1v1h-1z/);
  });
});
