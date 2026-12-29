// The user's answers on cases (Improve > Cases) and the two kinds of lines on a card.
import Database from "better-sqlite3";
import { beforeEach, describe, expect, it } from "vitest";
import { caseParts, Improve } from "../src/improve";
import { VERDICT_WORDS } from "../src/verdict";
import { Store } from "../src/store";

const OLD = "The user says: \"x\"\n\nSecond paragraph. What do you do?\n\nThe fact that decides it: The user said so.\nWhere it went wrong: It guessed.\nThe other choice there: Ask them.\nFrom 30 Oct 2026.";
let store: Store, im: Improve, sent: [string, string][];
const send = async (to: string, t: string) => (sent.push([to, t]), to);
beforeEach(() => {
  store = new Store(new Database(":memory:"));
  im = new Improve(store);
  im.setSetting("chat", "thr_improve");
  sent = [];
});
const add = (o = {}) => im.addCase({ mark: "-", title: "T", situation: OLD, expected: "E", ...o }, "thr_a");

describe("a case's parts", () => {
  it("splits the labelled lines and leaves the stored text alone", () => {
    const c = add();
    expect(caseParts(c)).toEqual({ situation: 'The user says: "x"\n\nSecond paragraph. What do you do?', fact: "The user said so.", happened: "It guessed.", other: "Ask them.", moment: "30 Oct 2026" });
    expect(im.mustCase(c.id).situation).toBe(OLD);
  });
  it("a + case has no other choice: it stays empty", () => {
    expect(caseParts(add({ mark: "+", situation: "S\n\nThe fact that decides it: F\nWhat went right: R\nFrom 1 Dec 2026." })).other).toBeNull();
  });
  it("shows everything unsplit when a line can't be placed", () => {
    const s = `${OLD}\nSomething else.`;
    expect(caseParts(add({ situation: s })).situation).toBe(s);
  });
});

describe("the user's verdict", () => {
  it("right is stored without a message; undo opens it again", async () => {
    const c = add();
    expect((await im.judge(c.id, "right", null, null, send)).confirmed).toBe(1);
    expect((await im.judge(c.id, null, null, "right", send)).verdict).toBeNull();
    expect(im.caseList()[0]).toMatchObject({ verdict: "draft", confirmed: 0 });
    expect(sent).toEqual([]);
  });
  it("not right goes to the improvement chat with the user's words, and so does its undo", async () => {
    const c = add();
    await im.judge(c.id, "not right", "should ask", null, send);
    expect(im.caseList()[0]).toMatchObject({ verdict: "not like this", verdict_words: "should ask", confirmed: 0 });
    await im.judge(c.id, null, null, "not right", send);
    expect(sent.map((s) => s[0])).toEqual(["thr_improve", "thr_improve"]);
    expect(sent[0]![1]).toContain("Not like this: should ask\n\n---\n[Desk]");
    expect(sent[1]![1]).toContain("took back “Not like this”");
  });
  it("talk, then right: the waiting chat is told", async () => {
    const c = add();
    await im.judge(c.id, "talk", "hm", null, send);
    expect((await im.judge(c.id, "right", null, "talk", send)).verdict).toBe("right");
    expect(sent).toHaveLength(2);
  });
  it("nothing is stored when the chat can't be told or the page is old", async () => {
    const c = add();
    await expect(im.judge(c.id, "talk", "hm", null, async () => { throw new Error("gone"); })).rejects.toThrow("gone");
    expect(im.mustCase(c.id).verdict).toBeNull();
    await im.judge(c.id, "right", null, null, send);
    await expect(im.judge(c.id, "not right", null, null, send)).rejects.toThrow("changed in the meantime");
  });
  it("a new draft replaces a case that isn't right, once, and never an approved one", async () => {
    const c = add();
    await im.judge(c.id, "not right", null, null, send);
    const n = add({ replaces: c.id });
    expect(im.view().cases.find((x) => x.id === c.id)!.replacedBy).toBe(n.id);
    expect(() => add({ replaces: c.id })).toThrow("already replaced");
    await im.judge(n.id, "right", null, null, send);
    expect(() => add({ replaces: n.id })).toThrow("approved");
    // Decided afterwards: an approved case gives way only to one that is approved too.
    const later = add({});
    expect(() => im.setCase(later.id, { replaces: n.id }, "a")).toThrow("yes to the new one");
    expect(() => im.setCase(later.id, { replaces: c.id }, "a")).toThrow("already replaced");
    const yes = add({ confirmed: true });
    im.setCase(yes.id, { replaces: n.id }, "a");
    expect(im.view().cases.find((x) => x.id === n.id)).toMatchObject({ replacedBy: yes.id, verdict: "right" });
    expect(() => im.setCase(c.id, { replaces: yes.id }, "a")).toThrow("itself");
  });
  it("agents and messages get the words on screen; what is stored stays as it was", async () => {
    const c = add({ confirmed: true });
    expect(im.caseList()[0]).toMatchObject({ verdict: "approved", confirmed: 1 });
    expect(im.mustCase(c.id).verdict).toBe("right");
    expect(Object.values(VERDICT_WORDS).join()).toBe("Approved,Not like this,Talk about it");
  });
  it("an agent can't take back the user's not right", async () => {
    const c = add();
    await im.judge(c.id, "not right", null, null, send);
    expect(() => im.confirmCase(c.id, false, "thr_a")).toThrow("that stays");
  });
});

it("facts and rows to decide are kept apart on a card", () => {
  const t = store.createTask({ title: "t", priority: "soon" }, "user");
  const c = store.createCard({ task: t.id, title: "c", facts: ["With yes|it runs"], items: ["Find 1|20 €"] }, "thr_a");
  expect(c.facts).toEqual([{ label: "With yes", detail: "it runs" }]);
  expect(c.items).toEqual([{ label: "Find 1", detail: "20 €" }]);
  expect(store.createCard({ task: t.id, title: "d" }, "thr_a").facts).toEqual([]);
});

describe("ways of sorting, and how a case is described to the user", () => {
  const a = () => add({ confirmed: true });
  it("a case is described without its text or approval changing", () => {
    const c = a();
    im.setCase(c.id, { what: "Asked back", cause: "Asking when unsure", tests: "Does it ask?", short: "You asked." }, "a");
    expect(im.caseList()[0]).toMatchObject({ what: "Asked back", cause: "Asking when unsure", tests: "Does it ask?", short: "You asked.", text: OLD, verdict: "approved" });
    expect(() => im.setCase(c.id, {}, "a")).toThrow("Nothing to change");
  });
  it("a case taken out leaves the list and the counts, keeps everything, and comes back as it was", async () => {
    const old = add({}), c = add({ replaces: old.id, confirmed: true }), other = add({});
    expect(() => im.removeCase(c.id, " ", "a")).toThrow("Why");
    im.removeCase(c.id, "Not needed", "a");
    expect(im.view().cases.map((x) => x.id)).toEqual([other.id]);
    expect(im.caseList().find((x) => x.id === c.id)).toMatchObject({ verdict: "approved", out_why: "Not needed" });
    await expect(im.judge(c.id, null, null, "right", async () => "")).rejects.toThrow("taken out");
    expect(() => im.removeCase(c.id, "x", "a")).toThrow("already");
    im.restoreCase(c.id, "a");
    expect(im.view().cases.find((x) => x.id === c.id)).toMatchObject({ verdict: "right", replaces: old.id });
    im.setCase(c.id, { replaces: "none" }, "a");
    expect(im.view().cases.find((x) => x.id === old.id)!.replacedBy).toBeNull();
  });
  it("several ways at once; the same way again replaces it whole, and what is left out is named", () => {
    const [x, y] = [a(), a()];
    expect(im.sortCases({ way: "Way 1", areas: [{ name: "Area A", cases: [x.id] }, { name: "Area C" }] }, "a").missing).toEqual([y.id]);
    im.sortCases({ way: "Way 2", areas: [{ name: "Area X", cases: [x.id, y.id] }] }, "a");
    im.sortCases({ way: "Way 1", areas: [{ name: "Area B", cases: [y.id, x.id] }] }, "a");
    expect(im.ways()).toMatchObject([{ way: "Way 1", areas: [{ name: "Area B" }] }, { way: "Way 2", areas: [{ name: "Area X" }] }]);
    im.removeWay("Way 1", "a");
    expect(im.caseList()[0]!.areas).toEqual(["Area X"]);
    expect(im.cases()).toHaveLength(2);
  });
  it("a new case needs an area from every way; a wrong file writes nothing", () => {
    const c = a();
    im.sortCases({ way: "Way 1", areas: [{ name: "Area A", cases: [c.id] }] }, "a");
    im.sortCases({ way: "Way 2", areas: [{ name: "Area X" }] }, "a");
    expect(() => add({ areas: ["area a"] })).toThrow("Way 2: “Area X”");
    expect(() => add({ areas: ["Area Q"] })).toThrow("No area “Area Q”");
    expect(add({ areas: ["Area A", "Area X"] }).id).toBeTruthy();
    expect(() => im.sortCases({ way: "Way 1", areas: [{ name: "A", cases: [c.id] }, { name: "B", cases: [c.id] }] }, "a")).toThrow("two areas");
    expect(() => im.sortCases({ way: "Way 1", areas: [{ name: "Area X" }] }, "a")).toThrow("its own name");
    expect(im.ways()[0]!.areas[0]!.name).toBe("Area A");
  });
});
