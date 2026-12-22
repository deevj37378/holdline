/** Screenshot intake: PNG, JPEG or WebP only, checked by file signature, max 3 files and 4 MB total. In memory only. */
export const MAX_SCREENSHOTS = 3;
export const MAX_TOTAL_BYTES = 4 * 1024 * 1024;

export type ImageType = "image/png" | "image/jpeg" | "image/webp";

export function sniffImageType(bytes: Uint8Array): ImageType | null {
  if (bytes.length >= 8 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((b, i) => bytes[i] === b)) return "image/png";
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (
    bytes.length >= 12 &&
    String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.slice(8, 12)) === "WEBP"
  )
    return "image/webp";
  return null;
}

export type CheckedImage = { mediaType: ImageType; base64: string; bytes: number };

export async function checkScreenshots(files: File[]): Promise<{ ok: true; images: CheckedImage[] } | { ok: false; error: string }> {
  const real = files.filter((f) => f.size > 0);
  if (real.length > MAX_SCREENSHOTS) return { ok: false, error: `Up to ${MAX_SCREENSHOTS} screenshots, please.` };
  const total = real.reduce((n, f) => n + f.size, 0);
  if (total > MAX_TOTAL_BYTES) return { ok: false, error: "The screenshots are over 4 MB together. Try fewer, or crop them." };
  const images: CheckedImage[] = [];
  for (const f of real) {
    const buf = new Uint8Array(await f.arrayBuffer());
    const type = sniffImageType(buf);
    if (!type) return { ok: false, error: `"${f.name.slice(0, 60)}" isn't a PNG, JPEG or WebP image.` };
    images.push({ mediaType: type, base64: Buffer.from(buf).toString("base64"), bytes: buf.byteLength });
  }
  return { ok: true, images };
}
