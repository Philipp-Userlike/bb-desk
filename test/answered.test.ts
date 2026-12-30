// The cards the user answered: a list that leads to the chat each answer went to.
import Database from "better-sqlite3";
import { expect, it } from "vitest";
import { Store } from "../src/store";
import { answeredView } from "../src/views";

it("lists answered cards newest first, page by page, each with the chat its answer went to", () => {
  let now = Date.parse("2026-01-01T10:00:00Z");
  const s = new Store(new Database(":memory:"), undefined, () => now);
  const t = s.createTask({ title: "T", priority: "now", responsible: "thr_task" }, "thr_task");
  const answer = (title: string, text: string, to: string | null) => {
    const c = s.createCard({ task: t.id, title, responsible: "thr_card" }, "thr_card");
    const { attempt } = s.beginAnswer(c.id, text, "text");
    s.finishAnswer(c.id, attempt, text, "text", to, "sent", "user");
    return c.id;
  };
  const a = answer("a", "Why is it cheap?", "thr_other"); // rerouted: the chat it really went to
  const b = answer("b", "Seen", null); // handled by Desk itself: the card's own chat
  now += 60_000;
  const c = answer("c", `Here: sk-${"a1B2".repeat(10)}\nthanks ${"x ".repeat(200)}`, "thr_card");
  s.createCard({ task: t.id, title: "open" }, "thr_card");
  s.closeCard(s.createCard({ task: t.id, title: "taken back" }, "thr_card").id, null, "thr_card");

  const all = s.answeredCards().map((c) => answeredView(c));
  expect(all[0]!.id).toBe(c);
  expect(new Set(all.map((x) => x.id))).toEqual(new Set([a, b, c]));
  expect(all.find((x) => x.id === a)).toMatchObject({ answer: "Why is it cheap?", chat: "thr_other" });
  expect(all.find((x) => x.id === b)!.chat).toBe("thr_card");
  expect(all[0]!.answer).toMatch(/^Here: \[hidden\] thanks/);
  expect(all[0]!.answer.length).toBeLessThanOrEqual(160);

  // One by one: nothing twice and nothing left out, also with two answered in the same moment.
  const paged: string[] = [];
  for (let before: { at: number; id: string } | undefined; ; ) {
    const [x] = s.answeredCards(before, 1);
    if (!x) break;
    paged.push(x.id);
    before = { at: x.answered_at!, id: x.id };
  }
  expect(paged).toEqual(all.map((x) => x.id));
});
