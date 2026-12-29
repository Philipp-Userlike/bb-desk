// Eval runs (Improve > Runs): what is stored, and what the comparison may and may not say.
import Database from "better-sqlite3";
import { beforeEach, describe, expect, it } from "vitest";
import { Improve } from "../src/improve";
import { Runs } from "../src/runs";
import { compare, sameCases, shared, sideTally } from "../src/runs-view";
import { Store } from "../src/store";

let store: Store, runs: Runs, now = 1000;
beforeEach(() => {
  store = new Store(new Database(":memory:"));
  runs = new Runs(store, () => now);
});
const run = (o = {}) => ({ ref: "r1", title: "T", sides: [{ key: "a", name: "A" }, { key: "b", name: "B" }], cases: [{ key: "x", title: "X" }, { key: "y", title: "Y" }], results: [{ case: "x", side: "a", verdict: "right", did: "D", why: "W" }, { case: "x", side: "b", verdict: "wrong" }, { case: "y", side: "a", verdict: "failed" }], ...o });

describe("writing a run", () => {
  it("the end replaces the start under the same ref", () => {
    const first = runs.add(run({ status: "running", results: [] }), "t");
    now = 5000;
    const last = runs.add(run(), "t");
    expect(last).toMatchObject({ id: first.id, replaced: true, results: 3 });
    expect(runs.view()).toMatchObject([{ at: 1000, updatedAt: 5000, status: "done", marks: { x: { a: "r", b: "w" }, y: { a: "f" } } }]);
    expect(runs.moment(last.id, "x").tries[0]).toEqual({ side: "a", verdict: "right", did: "D", why: "W" });
    expect(new Improve(store).view().runs).toBe(1);
  });
  it("a run that breaks off keeps its results and says why", () => {
    runs.add(run({ status: "running" }), "t");
    runs.fail("r1", "the limit was reached", "t");
    expect(runs.view()[0]).toMatchObject({ status: "failed", error: "the limit was reached", marks: { x: { a: "r" } } });
  });
  it("what doesn't fit together is refused and changes nothing", () => {
    runs.add(run(), "t");
    for (const [o, why] of [
      [{ results: [{ case: "z", side: "a", verdict: "right" }] }, "no case"],
      [{ results: [{ case: "x", side: "c", verdict: "right" }] }, "no side"],
      [{ results: [{ case: "x", side: "a", verdict: "pass" }] }, "must be one of"],
      [{ results: [] }, "needs results"],
      [{ status: "failed" }, "needs its error"],
      [{ cases: [{ key: "x", title: "X", case: "case_none" }] }, "Desk has no case"],
      [{ sides: [{ key: "a", name: "A" }, { key: "a", name: "B" }] }, "twice"],
    ] as const) expect(() => runs.add(run(o), "t")).toThrow(why);
    expect(runs.view()[0]!.marks.x).toEqual({ a: "r", b: "w" });
  });
  it("show gives back what add takes", () => {
    runs.add(run(), "t");
    const again = runs.show("r1");
    runs.add({ ...again, ref: "r2" }, "t");
    expect(runs.view()[0]!.marks).toEqual(runs.view()[1]!.marks);
  });
});

describe("comparing", () => {
  const m = { x: { a: "rrw", b: "rww" }, y: { a: "ww", b: "wu" }, z: { a: "rrr" }, q: { a: "r", b: "ff" } };
  it("counts only the cases both have a judged try on; one that didn't finish isn't wrong", () => {
    expect(shared(m, ["a", "b"])).toEqual(["x", "y"]);
    expect(compare(m, "a", "b")).toMatchObject({ cases: 2, aBetter: 1, bBetter: 1, same: 0, a: { right: 2, judged: 5 }, b: { right: 1, judged: 5 } });
    expect(sideTally(m, "b")).toMatchObject({ failed: 2, judged: 5 });
  });
  it("different numbers of tries are compared by share, not by count", () => {
    expect(compare({ x: { a: "rw", b: "rrww" } }, "a", "b")).toMatchObject({ same: 1 });
  });
  it("says when the sides didn't play the same cases", () => {
    expect(sameCases(m, ["a", "b"])).toBe(false);
    expect(sameCases({ x: { a: "r", b: "w" } }, ["a", "b"])).toBe(true);
  });
});
