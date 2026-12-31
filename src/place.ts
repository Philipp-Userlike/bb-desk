// Why a card stands where it does in the inbox: the one line under its header and in the list of all cards.
import type { CardView } from "./views.js";

/** `chief`: whether one is set, who places new cards; null: not known yet. */
export function whyHere(c: Pick<CardView, "place" | "priority" | "due">, chief: boolean | null): string {
  if (c.place.by === "user") return c.place.why ? `You put it here: ${c.place.why}` : "You put it here";
  if (c.place.why) return c.place.why;
  const due = c.due ? `, due ${new Date(`${c.due.slice(0, 10)}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}` : "";
  const says = `riority “${c.priority}” ${c.place.ownPriority ? "set on this card" : "from its task"}${due}`;
  return chief ? `Not placed by the chief yet: p${says}` : `P${says}`;
}
