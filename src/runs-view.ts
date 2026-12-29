// What the results of an eval run say, and what they don't. Pure functions: the screen and the tests use the same ones.
// A mark per try: r right, u unclear, w wrong, f didn't finish, o not judged. Only r, u and w count as judged.
export const VERDICTS = { right: "r", unclear: "u", wrong: "w", failed: "f", open: "o" } as const;
export type VerdictWord = keyof typeof VERDICTS;
export type Tally = { right: number; unclear: number; wrong: number; judged: number; failed: number; open: number };
export type RunMarks = Record<string, Record<string, string>>; // case played -> side -> marks

export function tally(marks: string[]): Tally {
  const t: Tally = { right: 0, unclear: 0, wrong: 0, judged: 0, failed: 0, open: 0 };
  for (const m of marks.join("")) {
    if (m === "r") t.right++;
    else if (m === "u") t.unclear++;
    else if (m === "w") t.wrong++;
    else if (m === "f") t.failed++;
    else t.open++;
  }
  t.judged = t.right + t.unclear + t.wrong;
  return t;
}
const judged = (m: string | undefined) => !!m && /[ruw]/.test(m);

/** One side's results over the cases given (default: all it was played on). */
export const sideTally = (marks: RunMarks, side: string, moments = Object.keys(marks)) => tally(moments.map((k) => marks[k]?.[side] ?? ""));
/** The cases every one of these sides has a judged result on: only over these can their totals be compared. */
export const shared = (marks: RunMarks, sides: string[]) => Object.keys(marks).filter((k) => sides.every((s) => judged(marks[k]![s])));
/** Did every side play the same cases? */
export const sameCases = (marks: RunMarks, sides: string[]) => Object.keys(marks).every((k) => { const n = sides.filter((s) => judged(marks[k]![s])).length; return n === 0 || n === sides.length; });

/** Case by case on the shared ones: where each did better. More right per try wins; if equal, fewer wrong. */
export function compare(marks: RunMarks, a: string, b: string) {
  const keys = shared(marks, [a, b]);
  let aBetter = 0, bBetter = 0;
  for (const k of keys) {
    const [x, y] = [tally([marks[k]![a]!]), tally([marks[k]![b]!])];
    const d = x.right / x.judged - y.right / y.judged || y.wrong / y.judged - x.wrong / x.judged;
    if (d > 1e-9) aBetter++;
    else if (d < -1e-9) bBetter++;
  }
  return { cases: keys.length, aBetter, bBetter, same: keys.length - aBetter - bBetter, a: sideTally(marks, a, keys), b: sideTally(marks, b, keys) };
}
/** The most tries one side has on one case. */
export const mostTries = (marks: RunMarks) => Math.max(0, ...Object.values(marks).flatMap((m) => Object.values(m).map((x) => tally([x]).judged)));
/** A run says it is still going, but nothing was heard for this long: it may have stopped without a word. */
export const SILENT_MS = 6 * 3_600_000;
