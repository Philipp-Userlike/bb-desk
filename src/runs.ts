// Eval runs: cases played by one or more sides (a model, a prompt, a rule before and after), with a verdict per try. The tool that
// plays them writes them here (bb desk run add), also when it starts and when it fails. Desk starts none and judges none.
import { Invalid, newId, text, type Actor, type Store } from "./store.js";
import { VERDICTS, type RunMarks, type VerdictWord } from "./runs-view.js";

export type Side = { key: string; name: string; about: string | null };
export type Moment = { key: string; title: string; case: string | null; situation: string | null; expected: string | null };
type Meta = { about: string | null; result: string | null; how: string | null; judge: string | null; limits: string[]; sides: Side[]; moments: Moment[] };
type RunRow = { id: string; ref: string | null; title: string; at: number; updated_at: number; status: RunStatus; error: string | null; meta: string; by: string | null };
export type RunStatus = "running" | "done" | "failed";
const STATUS: RunStatus[] = ["running", "done", "failed"];
type Obj = Record<string, unknown>;
const obj = (v: unknown, what: string): Obj => {
  if (!v || typeof v !== "object" || Array.isArray(v)) throw new Invalid(`${what} must be an object.`);
  return v as Obj;
};
const list = (v: unknown, what: string): unknown[] => {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v)) throw new Invalid(`${what} must be a list.`);
  return v;
};
const str = (v: unknown, what: string, max: number): string | null => {
  if (v === undefined || v === null) return null;
  if (typeof v !== "string") throw new Invalid(`${what} must be text.`);
  return text(v, what, max);
};
const need = (v: unknown, what: string, max: number): string => {
  const s = str(v, what, max);
  if (!s) throw new Invalid(`${what} is missing.`);
  return s;
};
const unique = (keys: string[], what: string) => {
  const twice = keys.find((k, i) => keys.indexOf(k) !== i);
  if (twice) throw new Invalid(`${what}: “${twice}” is there twice.`);
};

export class Runs {
  constructor(readonly store: Store, private now: () => number = Date.now) {}
  private get db() {
    return this.store.db;
  }
  private row(idOrRef: string): RunRow | undefined {
    return this.db.prepare(`SELECT * FROM eval_runs WHERE id = ? OR ref = ?`).get(idOrRef.trim(), idOrRef.trim()) as RunRow | undefined;
  }
  must(idOrRef: string): RunRow {
    const r = this.row(idOrRef);
    if (!r) throw new Invalid(`No eval run ${idOrRef}.`);
    return r;
  }

  /** Writes a run whole. A `ref` that is known replaces that run (its results too), so a tool can send it at the start, in between and at the end. */
  add(input: Obj, by: Actor): { id: string; title: string; status: RunStatus; results: number; replaced: boolean } {
    const title = need(input.title, "title", 200);
    const ref = str(input.ref, "ref", 200);
    const status = (str(input.status, "status", 20) ?? "done") as RunStatus;
    if (!STATUS.includes(status)) throw new Invalid(`status must be one of ${STATUS.join(", ")} (got "${status}").`);
    if (status === "running" && !ref) throw new Invalid("A run that is still going needs a ref, so that its end can replace it.");
    const error = str(input.error, "error", 4000);
    if (status === "failed" && !error) throw new Invalid("A failed run needs its error: what went wrong.");
    const atText = str(input.at, "at", 40);
    const at = atText ? Date.parse(atText) : null;
    if (at !== null && Number.isNaN(at)) throw new Invalid(`at must be an ISO time (got "${atText}").`);
    const sides = list(input.sides, "sides").map((v, i): Side => {
      const o = obj(v, `sides[${i}]`);
      return { key: need(o.key, `sides[${i}].key`, 80), name: need(o.name, `sides[${i}].name`, 80), about: str(o.about, `sides[${i}].about`, 4000) };
    });
    if (!sides.length) throw new Invalid('A run needs "sides": what was played, at least one ({ key, name, about }).');
    unique(sides.map((s) => s.key), "sides");
    const known = new Set((this.db.prepare(`SELECT id FROM cases`).all() as { id: string }[]).map((c) => c.id));
    const moments = list(input.cases, "cases").map((v, i): Moment => {
      const o = obj(v, `cases[${i}]`);
      const c = str(o.case, `cases[${i}].case`, 60);
      if (c && !known.has(c)) throw new Invalid(`cases[${i}]: Desk has no case ${c}.`);
      return { key: need(o.key, `cases[${i}].key`, 80), title: need(o.title, `cases[${i}].title`, 200), case: c, situation: str(o.situation, `cases[${i}].situation`, 20000), expected: str(o.expected, `cases[${i}].expected`, 4000) };
    });
    if (!moments.length) throw new Invalid('A run needs "cases": what was played, at least one ({ key, title, case, situation, expected }).');
    unique(moments.map((m) => m.key), "cases");
    const S = new Set(sides.map((s) => s.key)), M = new Set(moments.map((m) => m.key));
    const results = list(input.results, "results").map((v, i) => {
      const o = obj(v, `results[${i}]`);
      const side = need(o.side, `results[${i}].side`, 80), moment = need(o.case, `results[${i}].case`, 80), verdict = need(o.verdict, `results[${i}].verdict`, 20);
      if (!S.has(side)) throw new Invalid(`results[${i}]: no side “${side}”.`);
      if (!M.has(moment)) throw new Invalid(`results[${i}]: no case with the key “${moment}”.`);
      if (!Object.hasOwn(VERDICTS, verdict)) throw new Invalid(`results[${i}].verdict must be one of ${Object.keys(VERDICTS).join(", ")} (got "${verdict}").`);
      return { side, moment, verdict: verdict as VerdictWord, did: str(o.did, `results[${i}].did`, 20000), why: str(o.why, `results[${i}].why`, 4000) };
    });
    if (status === "done" && !results.length) throw new Invalid("A finished run needs results; one that brought none is failed, with its error.");
    const meta: Meta = { about: str(input.about, "about", 2000), result: str(input.result, "result", 2000), how: str(input.how, "how", 1000), judge: str(input.judge, "judge", 1000), limits: list(input.limits, "limits").map((l, i) => need(l, `limits[${i}]`, 600)), sides, moments };
    const old = ref ? (this.db.prepare(`SELECT * FROM eval_runs WHERE ref = ?`).get(ref) as RunRow | undefined) : undefined;
    const id = old?.id ?? newId("run");
    this.db.transaction(() => {
      this.db.prepare(`DELETE FROM eval_results WHERE run_id = ?`).run(id);
      this.db.prepare(`INSERT INTO eval_runs (id, ref, title, at, updated_at, status, error, meta, by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET title = excluded.title, at = excluded.at, updated_at = excluded.updated_at, status = excluded.status, error = excluded.error, meta = excluded.meta`)
        .run(id, ref, title, at ?? old?.at ?? this.now(), this.now(), status, error, JSON.stringify(meta), by);
      const put = this.db.prepare(`INSERT INTO eval_results (run_id, moment, side, n, verdict, did, why) VALUES (?, ?, ?, ?, ?, ?, ?)`);
      results.forEach((r, n) => put.run(id, r.moment, r.side, n, r.verdict, r.did, r.why));
      this.store.log("run", `Eval run ${status === "failed" ? "failed" : status === "running" ? "going" : "finished"}: “${title}” (${results.length} results)${error ? `: ${error.slice(0, 300)}` : ""}`, by);
    })();
    return { id, title, status, results: results.length, replaced: !!old };
  }
  /** The run ended without its results; what it had stays. */
  fail(idOrRef: string, error: string, by: Actor) {
    const r = this.must(idOrRef);
    const e = text(error, "--error", 4000);
    if (!e) throw new Invalid("What went wrong? (--error)");
    this.db.prepare(`UPDATE eval_runs SET status = 'failed', error = ?, updated_at = ? WHERE id = ?`).run(e, this.now(), r.id);
    this.store.log("run", `Eval run failed: “${r.title}”: ${e.slice(0, 300)}`, by);
    return { id: r.id, title: r.title, status: "failed" as const };
  }
  remove(idOrRef: string, by: Actor) {
    const r = this.must(idOrRef);
    this.db.transaction(() => {
      this.db.prepare(`DELETE FROM eval_results WHERE run_id = ?`).run(r.id);
      this.db.prepare(`DELETE FROM eval_runs WHERE id = ?`).run(r.id);
      this.store.log("run", `Eval run removed: “${r.title}”`, by);
    })();
    return { removed: r.id, title: r.title };
  }

  /** Every run with its marks (one letter per try), newest first; the texts of the tries come per case (`moment`). */
  view() {
    const marks = new Map<string, RunMarks>();
    for (const r of this.db.prepare(`SELECT run_id, moment, side, verdict FROM eval_results ORDER BY run_id, n`).all() as { run_id: string; moment: string; side: string; verdict: VerdictWord }[]) {
      const m = marks.get(r.run_id) ?? {};
      marks.set(r.run_id, m);
      const at = (m[r.moment] ??= {});
      at[r.side] = (at[r.side] ?? "") + VERDICTS[r.verdict];
    }
    return (this.db.prepare(`SELECT * FROM eval_runs ORDER BY at DESC`).all() as RunRow[]).map((r) => {
      const { moments, ...meta } = JSON.parse(r.meta) as Meta;
      return { id: r.id, title: r.title, at: r.at, updatedAt: r.updated_at, status: r.status, error: r.error, ...meta, moments: moments.map((m) => ({ key: m.key, title: m.title, case: m.case })), marks: marks.get(r.id) ?? {} };
    });
  }
  /** One case of a run: what should have come out, and every try with what it did and why it was judged so. */
  moment(id: string, key: string) {
    const r = this.must(id);
    const m = (JSON.parse(r.meta) as Meta).moments.find((x) => x.key === key);
    if (!m) throw new Invalid(`This run has no case “${key}”.`);
    return { ...m, tries: this.db.prepare(`SELECT side, verdict, did, why FROM eval_results WHERE run_id = ? AND moment = ? ORDER BY n`).all(r.id, key) as { side: string; verdict: VerdictWord; did: string | null; why: string | null }[] };
  }
  /** A run in the form `add` takes. */
  show(idOrRef: string) {
    const r = this.must(idOrRef);
    const { moments, ...meta } = JSON.parse(r.meta) as Meta;
    return { id: r.id, ref: r.ref, title: r.title, at: new Date(r.at).toISOString(), status: r.status, error: r.error, ...meta, cases: moments, results: this.db.prepare(`SELECT moment AS "case", side, verdict, did, why FROM eval_results WHERE run_id = ? ORDER BY n`).all(r.id) };
  }
}
export type RunView = ReturnType<Runs["view"]>[number];
export type MomentView = ReturnType<Runs["moment"]>;
