/**
 * What the user says about a case, as it is stored and as a page sends it. Only "right" makes it a case; "talk" is still open.
 * Everybody reads VERDICT_WORDS instead: the stored values are older than those words and stay, so that every answer given
 * so far, an open page and a begun answer go on counting.
 */
export const VERDICTS = ["right", "not right", "talk"] as const;
export type Verdict = (typeof VERDICTS)[number];
/** The words for it, on screen, in messages and for agents. Without an answer a case is a draft. */
export const VERDICT_WORDS = { right: "Approved", "not right": "Not like this", talk: "Talk about it" } as const satisfies Record<Verdict, string>;
/** The buttons on a card that asks about a case. */
export const CASE_BUTTONS = ["Approve", VERDICT_WORDS["not right"]] as const;
/** A case's verdict as agents get it: draft, approved, not like this, talk. */
export const verdictForAgents = (v: Verdict | null) => (v === null ? "draft" : v === "talk" ? "talk" : VERDICT_WORDS[v].toLowerCase());
