/**
 * Deterministic next-step engine. One recommended action, with the reason.
 * Priority: danger to life → money moving now → bank not contacted yet →
 * an unanswered people check → practise the talk → have the talk → follow up.
 */
export type NextStepInput = {
  dangerToLife: boolean;
  moneyMovingNow: boolean;
  bankContacted: "yes" | "no" | "unknown";
  anyPaymentMadeOrPlanned: boolean;
  plannedPayment?: boolean;
  unansweredPeopleChecks: number;
  peopleToAsk: number; // named people with no check sent yet
  /** The first claim whose named person hasn't been asked, to jump straight to it. */
  askClaimId?: string | null;
  talkPractised: boolean;
  talkHad: boolean;
};

export type NextStepId = "danger" | "money_moving" | "contact_bank" | "people_check" | "practise" | "have_talk" | "follow_up";

export type NextStep = { id: NextStepId; title: string; why: string; action: { label: string; href: string } };

export function nextStep(i: NextStepInput, caseId: string): NextStep {
  const base = `/cases/${caseId}`;
  if (i.dangerToLife)
    return {
      id: "danger",
      title: "Call your local emergency number now",
      why: "You said someone may be in danger. That comes before anything else.",
      action: { label: "Open emergency steps", href: `/emergency?case=${caseId}` },
    };
  if (i.moneyMovingNow)
    return {
      id: "money_moving",
      title: "Stop the payment that's happening now",
      why: "You said money is moving right now. The bank can do the most in the first minutes.",
      action: { label: "Open emergency steps", href: `/emergency?case=${caseId}` },
    };
  if (i.anyPaymentMadeOrPlanned && i.bankContacted !== "yes")
    return {
      id: "contact_bank",
      title: i.plannedPayment ? "Tell the bank before the next payment goes" : "Tell the bank, using the number on the card",
      why: i.plannedPayment
        ? "Another payment is planned. If the bank knows now, it can watch for it, and you can call together using the number on the card."
        : i.bankContacted === "no"
          ? "A payment was made or is planned, and the bank hasn't been told yet. Banks can sometimes stop or recall payments."
          : "A payment was made or is planned, and we don't know if the bank has been told. Banks can sometimes stop or recall payments.",
      action: { label: "See what to say to the bank", href: `/emergency?case=${caseId}` },
    };
  if (i.unansweredPeopleChecks > 0)
    return {
      id: "people_check",
      title: "Wait for, or chase, the people check",
      why: `You've asked someone named in the story a question and there's no answer yet. Their answer could settle a lot.`,
      action: { label: "See the people check", href: `${base}#claims` },
    };
  if (i.peopleToAsk > 0)
    return {
      id: "people_check",
      title: "Ask the person named in the story",
      why: "The story names a real person who could say whether it's true. One plain question to them can help check it. A link can't prove who answered, so send it to a number you already had.",
      action: { label: "Send them a question", href: i.askClaimId ? `${base}#claim-${i.askClaimId}` : `${base}#claims` },
    };
  if (!i.talkPractised)
    return {
      id: "practise",
      title: "Practise the conversation first",
      why: "Telling someone it's a scam usually makes them defend it. A few minutes of practice helps you find words that keep them talking.",
      action: { label: "Practise the talk", href: `${base}/rehearse` },
    };
  if (!i.talkHad)
    return {
      id: "have_talk",
      title: "Have the conversation",
      why: "You've practised. Aim for one calm conversation and one small agreement: a pause before the next payment.",
      action: { label: "Open the call card", href: `${base}/call-card` },
    };
  return {
    id: "follow_up",
    title: "Follow up gently",
    why: "Scams often come back with a new story. Check in, keep the door open, and update the case if anything changes.",
    action: { label: "Add what happened", href: `${base}#add-event` },
  };
}
