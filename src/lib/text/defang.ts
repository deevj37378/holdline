// Browser-safe: no Node imports.
/** Defang every web address inside free text, for display only (quotes are matched against the original). */
export function defangText(text: string): string {
  return text.replace(
    /\b((?:https?|hxxps?):\/\/)?((?:[\p{L}\p{N}](?:[\p{L}\p{N}-]{0,61}[\p{L}\p{N}])?\.)+[\p{L}]{2,24})\b/giu,
    (_m, scheme: string | undefined, host: string) => `${scheme ? scheme.replace(/^http/i, "hxxp") : ""}${host.replace(/\./g, "[.]")}`,
  );
}

