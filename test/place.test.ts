// The order of the inbox: the rule for new cards, the chief's placing, the user's moves, and what the chief is told.
import Database from "better-sqlite3";
import { beforeEach, expect, it } from "vitest";
import { agentText } from "../src/agent-text";
import { type Bb, Desk, Unsure } from "../src/desk";
import { whyHere } from "../src/place";
import { MIGRATIONS, sqliteMigrate, Store } from "../src/store";
import { cardView } from "../src/views";

const CHIEF = "thr_chief";
let clock: number;
let s: Store;
let sent: { to: string; text: string }[];
let fail: Error | null;
let chief: string;
let desk: Desk;
beforeEach(() => {
  clock = Date.parse("2026-05-04T10:00:00Z");
  s = new Store(new Database(":memory:"), sqliteMigrate, () => (clock += 1000));
  sent = [];
  fail = null;
  chief = CHIEF;
  const bb = {
    thread: async (id: string) => ({ id, archivedAt: null }),
    send: async (to: string, text: string) => {
      if (fail) throw fail;
      sent.push({ to, text });
      return "sent";
    },
    changed() {},
  } as unknown as Bb;
  desk = new Desk(s, bb, () => ({ chief }) as never);
});
const task = (priority = "soon", due?: string) => s.createTask({ title: `t-${priority}${due ?? ""}`, priority, due }, "a").id;
const card = (title: string, t: string, more = {}) => s.createCard({ task: t, title, ...more }, "thr_a").id;
const order = () => s.inbox().map((c) => c.title).join(" ");
const view = (id: string) => cardView(s, s.card(id)!);

it("a new card goes by priority, due and age, also between cards that were moved", () => {
  const [now, soon, later] = [task("now"), task("soon"), task("later")];
  card("s1", soon);
  card("n1", now);
  const l1 = card("l1", later);
  card("d1", task("soon", "2026-05-09"));
  expect(order()).toBe("n1 d1 s1 l1");
  s.placeCard(l1, "first", "why", CHIEF);
  card("s2", soon);
  card("n2", now);
  expect(order()).toBe("l1 n1 n2 d1 s1 s2");
});

it("places before, after, first and last, only with a reason, and only beside open cards", () => {
  const t = task();
  const [a, b, c] = ["a", "b", "c"].map((x) => card(x, t)) as [string, string, string];
  s.placeCard(c, { before: a }, "the shop closes at six", CHIEF);
  expect(order()).toBe("c a b");
  s.placeCard(c, { after: a }, "x", CHIEF);
  expect(order()).toBe("a c b");
  s.placeCard(a, "last", "x", CHIEF);
  expect(order()).toBe("c b a");
  expect(() => s.placeCard(a, "first", " ", CHIEF)).toThrow(/why/);
  expect(() => s.placeCard(a, "first", "x".repeat(81), CHIEF)).toThrow();
  expect(() => s.placeCard(a, { before: a }, "x", CHIEF)).toThrow(/itself/);
  s.closeCard(b, null, "a");
  expect(() => s.placeCard(a, { before: b }, "x", CHIEF)).toThrow(/no longer open/);
  expect(order()).toBe("c a");
});

it("what the user moved stays: not moved, not passed by cards of that time, but by later ones", () => {
  const t = task();
  const [a, b, c] = ["a", "b", "c"].map((x) => card(x, t)) as [string, string, string];
  s.placeCard(c, "first", null, "user");
  expect(order()).toBe("c a b");
  expect(() => s.placeCard(c, "last", "x", CHIEF)).toThrow(/stays there/);
  expect(() => s.placeCard(b, "first", "x", CHIEF)).toThrow(/has to stay after/);
  s.updateTask(t, { priority: "later" }, "a");
  expect(order()).toBe("c a b");
  const d = card("d", task("now"));
  s.setCard(a, { priority: "now" }, "a");
  expect(order()).toBe("d c a b");
  s.placeCard(d, { after: b }, "x", CHIEF);
  s.placeCard(a, "first", null, "user");
  expect(order()).toBe("a c b d");
});

it("a changed priority or due date places a card anew, and the chief hears of it again", async () => {
  const t = task();
  const u = task();
  card("a", t);
  const b = card("b", u);
  s.placeCard(b, "last", "small", CHIEF);
  await desk.tellPlaces();
  sent = [];
  s.updateTask(u, { stands: "same" }, "a");
  await desk.tellPlaces();
  expect([order(), sent.length]).toEqual(["a b", 0]);
  s.updateTask(u, { priority: "now" }, "a");
  expect([order(), view(b).place.why]).toEqual(["b a", null]);
  await desk.tellPlaces();
  expect(sent[0]!.text).toContain("TO PLACE “b”");
});

it("keeps its place through For later", () => {
  const t = task();
  const a = card("a", t);
  card("b", t);
  s.setLater(a, true, "user");
  expect(order()).toBe("b");
  s.setLater(a, false, "user");
  expect(order()).toBe("a b");
});

it("tells the chief once about new cards, in one message with the order, and about each move of the user", async () => {
  const t = task();
  const a = card("a", t);
  const b = card("b", t);
  await desk.tellPlaces();
  await desk.tellPlaces();
  expect(sent.length).toBe(1);
  expect(sent[0]).toMatchObject({ to: CHIEF });
  expect(sent[0]!.text).toMatch(/^\[Desk\] To be placed in the user's inbox: “a”, “b” \(/);
  expect(sent[0]!.text).toContain(`2. TO PLACE “b” (${b})`);
  s.placeCard(a, "first", "x", CHIEF);
  await desk.tellPlaces();
  expect(sent.length).toBe(1);
  s.closeCard(card("c", t), null, "a");
  s.setCard(a, { priority: "soon" }, "a");
  await desk.tellPlaces();
  expect(sent.pop()!.text).toMatch(/1\. TO PLACE “a”.*\n2\. TO PLACE “b” /);

  desk.userPlaces(b, a, "the money first");
  await desk.idle();
  expect(sent[1]!.text).toMatch(/^the money first\n\n---\n\[Desk\] The user moved the card “b” .* from place 2 to 1 of 2, now before “a”\./);
  desk.userPlaces(b, null, null);
  await desk.idle();
  expect(sent[2]!.text).toMatch(/^\[Desk\] The user moved .* from place 1 to 2 of 2, now after “a”\. They gave no reason\./);
});

it("no longer says the chief couldn't be told once there is nothing left to tell", async () => {
  const c = card("a", task());
  fail = new Error("bb is starting");
  await desk.tellPlaces();
  fail = null;
  expect(s.problems().length).toBe(1);
  s.closeCard(c, null, "a");
  await desk.tellPlaces();
  expect(s.problems()).toEqual([]);
});

it("a message that fails is a problem and tried again; one that may have arrived isn't sent twice", async () => {
  card("a", task());
  fail = new Error("bb is starting");
  await desk.tellPlaces();
  expect(s.problems()[0]!.what).toContain("couldn't be told");
  fail = null;
  await desk.tellPlaces();
  expect([sent.length, s.problems().length]).toEqual([1, 0]);
  card("b", task());
  fail = new Unsure("no answer");
  await desk.tellPlaces();
  fail = null;
  await desk.tellPlaces();
  expect([sent.length, s.problems().length]).toEqual([1, 1]);
});

it("without a chief nobody is told, and one set later hears of all that wait", async () => {
  const a = card("a", task());
  chief = "";
  await desk.tellPlaces();
  expect(sent).toEqual([]);
  expect(whyHere(view(a), false)).toBe("Priority “soon” from its task");
  chief = CHIEF;
  await desk.tellPlaces();
  expect(sent.length).toBe(1);
});

it("every card says why it stands there", () => {
  const a = card("a", task("soon", "2026-05-09"), { priority: "now" });
  expect(whyHere(view(a), true)).toBe("Not placed by the chief yet: priority “now” set on this card, due 9 May");
  s.placeCard(a, "first", "The shop closes at six", CHIEF);
  expect(whyHere(view(a), true)).toBe("The shop closes at six");
  s.placeCard(a, "last", null, "user");
  expect(whyHere(view(a), true)).toBe("You put it here");
  s.placeCard(a, "last", "boring", "user");
  expect(whyHere(view(a), true)).toBe("You put it here: boring");
});

it("cards from before the order was stored get the order they had", () => {
  const db = new Database(":memory:");
  sqliteMigrate(db, MIGRATIONS.slice(0, MIGRATIONS.findIndex((m) => m.includes("ADD COLUMN place INTEGER"))));
  db.exec(`INSERT INTO tasks (id, title, priority, created_at, updated_at) VALUES ('t1','x','soon',1,1), ('t2','y','now',1,1)`);
  db.exec(`INSERT INTO cards (id, task_id, title, options, items, source, created_at, state) VALUES ('c1','t1','old','[]','[]','agent',1,'open'), ('c3','t1','new','[]','[]','agent',3,'open'), ('c2','t2','now','[]','[]','agent',2,'open')`);
  const old = new Store(db);
  expect(old.inbox().map((c) => c.title)).toEqual(["now", "old", "new"]);
  expect(old.inbox().map((c) => [c.place, c.place_at, c.place_told])).toEqual([[1, 2, null], [2, 1, null], [3, 3, null]]);
});

it("agents are told who puts the cards in order", () => {
  const t = (chief: string, thread: string) => agentText({ chief, thread, task: null, topic: null, responsible: false, responsibleFor: [] });
  expect(t(CHIEF, CHIEF)).toContain("You are the chief, so you put the cards in order");
  expect(t(CHIEF, "thr_a")).not.toContain("bb desk card place");
  expect(t("", "thr_a")).toContain("`bb desk card place card_…");
});
