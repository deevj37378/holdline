// Browser-safe: no Node imports.
/** Defang every web address inside free text, for display only (quotes are matched against the original). */
export function defangText(text: string): string {
  return text
    // Raw IPv4 addresses, so phones don't turn them into links.
    .replace(/\b((?:https?|hxxps?):\/\/)?(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\b/gi, (_m, scheme: string | undefined, a, b, c, d) => `${scheme ? scheme.replace(/^http/i, "hxxp") : ""}${a}[.]${b}[.]${c}[.]${d}`)
    .replace(
    /\b((?:https?|hxxps?):\/\/)?((?:[\p{L}\p{N}](?:[\p{L}\p{N}-]{0,61}[\p{L}\p{N}])?\.)+[\p{L}]{2,24})\b/giu,
      (_m, scheme: string | undefined, host: string) => `${scheme ? scheme.replace(/^http/i, "hxxp") : ""}${host.replace(/\./g, "[.]")}`,
    );
}

