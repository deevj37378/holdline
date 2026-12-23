import { describe, expect, it } from "vitest";
import { emlForCheck, parseEml } from "@/lib/eml";

const multipart = [
  "From: =?UTF-8?B?UGF5UGFsIFNlcnZpY2U=?= <service@paypa1-help.example>",
  "Subject: =?UTF-8?Q?Your_account_is_limited?=",
  'Content-Type: multipart/alternative; boundary="b1"',
  "",
  "--b1",
  "Content-Type: text/plain; charset=utf-8",
  "Content-Transfer-Encoding: quoted-printable",
  "",
  "Log in within 24 hours at https://paypa1-help.example/login or your acc=",
  "ount will be closed. Caf=C3=A9 test.",
  "--b1",
  "Content-Type: text/html; charset=utf-8",
  "",
  "<p>HTML version</p>",
  "--b1--",
].join("\r\n");

describe(".eml files", () => {
  it("reads the sender, subject and plain text, decoding encoded words and quoted-printable", () => {
    const e = parseEml(multipart);
    expect(e.from).toBe("PayPal Service <service@paypa1-help.example>");
    expect(e.subject).toBe("Your account is limited");
    expect(e.body).toContain("your account will be closed. Café test.");
    expect(emlForCheck(e)).toMatch(/^From: PayPal Service .*\nSubject: Your account is limited\nLog in within 24 hours at https:\/\/paypa1-help\.example\/login/);
  });

  it("uses HTML when there's no plain text, keeping link addresses visible and dropping scripts", () => {
    const raw = 'Subject: Hi\nContent-Type: text/html\nContent-Transfer-Encoding: base64\n\n' + btoa('<script>alert(1)</script><p>Click <a href="https://evil.example/x">here</a></p>');
    const e = parseEml(raw);
    expect(e.body).toBe("Click here (https://evil.example/x)");
  });

  it("skips attachments and copes with junk", () => {
    const raw = 'Content-Type: multipart/mixed; boundary=x\n\n--x\nContent-Type: text/plain\n\nBody text\n--x\nContent-Type: text/plain\nContent-Disposition: attachment; filename=a.txt\n\nATTACHED\n--x--';
    expect(parseEml(raw).body).toBe("Body text");
    expect(parseEml("not an email at all").body).toBe("");
  });
});
