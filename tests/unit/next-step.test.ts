import { describe, expect, it } from "vitest";
import { nextStep, type NextStepInput } from "@/lib/next-step";

const calm: NextStepInput = {
  dangerToLife: false,
  moneyMovingNow: false,
  bankContacted: "yes",
  anyPaymentMadeOrPlanned: true,
  unansweredPeopleChecks: 0,
  peopleToAsk: 0,
  talkHad: false,
};
const id = (i: Partial<NextStepInput>) => nextStep({ ...calm, ...i }, "c1").id;

describe("next step priority", () => {
  it("danger beats everything", () => expect(id({ dangerToLife: true, moneyMovingNow: true, bankContacted: "no" })).toBe("danger"));
  it("money moving beats bank", () => expect(id({ moneyMovingNow: true, bankContacted: "no" })).toBe("money_moving"));
  it("bank not contacted when a payment exists", () => {
    expect(id({ bankContacted: "no" })).toBe("contact_bank");
    expect(id({ bankContacted: "unknown" })).toBe("contact_bank");
  });
  it("no bank step without any payment", () => expect(id({ bankContacted: "no", anyPaymentMadeOrPlanned: false })).toBe("have_talk"));
  it("unanswered people check before practice", () => expect(id({ unansweredPeopleChecks: 1 })).toBe("people_check"));
  it("a named person to ask before practice", () => expect(id({ peopleToAsk: 1 })).toBe("people_check"));
  it("talk, then follow up", () => {
    expect(id({})).toBe("have_talk");
    expect(id({ talkHad: true })).toBe("follow_up");
  });
  it("always gives a reason", () => expect(nextStep(calm, "c1").why.length).toBeGreaterThan(20));
});
