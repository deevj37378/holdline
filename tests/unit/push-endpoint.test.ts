import { describe, expect, it } from "vitest";
import { validKeys, validPushEndpoint } from "@/lib/push/endpoint";

describe("push endpoints", () => {
  it("accepts the browsers' own push services over https", () => {
    for (const u of [
      "https://fcm.googleapis.com/fcm/send/abc:def",
      "https://updates.push.services.mozilla.com/wpush/v2/gAAA",
      "https://web.push.apple.com/QK2x",
      "https://wns2-par02p.notify.windows.com/w/?token=abc",
    ])
      expect(validPushEndpoint(u)).toBe(true);
  });
  it("refuses anything that could reach other addresses", () => {
    for (const u of [
      "http://fcm.googleapis.com/fcm/send/x",
      "https://169.254.169.254/latest/meta-data",
      "https://localhost/x",
      "https://fcm.googleapis.com.evil.example/x",
      "https://evil.example/fcm.googleapis.com",
      "https://user:pw@fcm.googleapis.com/x",
      "https://fcm.googleapis.com:8443/x",
      "javascript:alert(1)",
      "https://x".padEnd(1200, "a"),
      42,
    ])
      expect(validPushEndpoint(u)).toBe(false);
  });
  it("checks the browser's keys have the right shape", () => {
    expect(validKeys({ p256dh: "B".repeat(87), auth: "a".repeat(22) })).toBe(true);
    expect(validKeys({ p256dh: "short", auth: "a".repeat(22) })).toBe(false);
    expect(validKeys({ p256dh: "B".repeat(87), auth: "<b>" })).toBe(false);
    expect(validKeys(null)).toBe(false);
  });
});
