// Improve > Runs: the eval runs, newest first, and every case with what it did in all of them. A run's own screen compares its sides,
// but only over the cases both played, and says in plain words what the run can't tell (src/runs-view.ts does the counting).
import { ChevronDown, ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import type { ImproveView } from "../../src/improve";
import type { MomentView, RunView } from "../../src/runs";
import { compare, mostTries, sameCases, SILENT_MS, sideTally, tally, type Tally, type VerdictWord } from "../../src/runs-view.js";
import { Cause } from "./Cause.js";
import { ago, cn, ErrorLine } from "../bits.js";
import { useLive, useNav } from "../data.js";
import { loc } from "../route.js";

const day = (ms: number) => new Date(ms).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
const n = (k: number, one: string, many = one + "s") => `${k} ${k === 1 ? one : many}`;

const SIGN: Record<string, { s: string; c: string; w: string }> = {
  r: { s: "✓", c: "text-emerald-500", w: "right" },
  u: { s: "?", c: "text-amber-500", w: "unclear" },
  w: { s: "✕", c: "text-red-500", w: "wrong" },
  f: { s: "–", c: "text-muted-foreground", w: "didn't finish" },
  o: { s: "·", c: "text-muted-foreground", w: "not judged" },
};
const LETTER: Record<VerdictWord, string> = { right: "r", unclear: "u", wrong: "w", failed: "f", open: "o" };

/** One sign per try. */
function Marks({ m }: { m: string }) {
  return (
    <span className="inline-flex flex-wrap gap-x-1 text-[15px] font-bold leading-5" role="img" aria-label={[...m].map((x) => SIGN[x]?.w).join(", ")}>
      {[...m].map((x, i) => <span key={i} className={cn("w-3 text-center", SIGN[x]?.c)}>{SIGN[x]?.s}</span>)}
    </span>
  );
}

/** How a side did: the bar, and the numbers in words. */
function Bar({ name, t, sub }: { name: string; t: Tally; sub?: string }) {
  const part = (k: number, c: string) => (k ? <span className={cn("rounded-full", c)} style={{ width: `${(k / t.judged) * 100}%` }} /> : null);
  return (
    <div>
      <div className="flex items-baseline gap-2">
        <span className="min-w-0 flex-1 text-[14px] font-medium leading-snug">{name}</span>
        <span className="shrink-0 text-[13px] text-muted-foreground"><b className="text-[15px] text-foreground">{t.right}</b> of {t.judged} right</span>
      </div>
      <div className="mt-1 flex h-2 gap-0.5 overflow-hidden rounded-full bg-muted" aria-hidden>{part(t.right, "bg-emerald-600")}{part(t.unclear, "bg-amber-500")}{part(t.wrong, "bg-red-500")}</div>
      <div className="mt-0.5 text-[12px] text-muted-foreground">
        {[t.wrong ? `${t.wrong} wrong` : null, t.unclear ? `${t.unclear} unclear` : null, t.failed ? `${t.failed} didn't finish` : null, t.open ? `${t.open} not judged` : null, sub].filter(Boolean).join(" · ")}
      </div>
    </div>
  );
}

function Status({ r }: { r: RunView }) {
  if (r.status === "failed") return <span className="shrink-0 rounded-full border border-red-500/60 px-2 py-0.5 text-xs text-red-700 dark:text-red-300">Failed</span>;
  if (r.status !== "running") return null;
  const quiet = Date.now() - r.updatedAt > SILENT_MS;
  return quiet ? (
    <span className="shrink-0 rounded-full border border-amber-500/60 px-2 py-0.5 text-xs text-amber-700 dark:text-amber-300">Silent for {ago(r.updatedAt)}</span>
  ) : (
    <span className="flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-xs text-muted-foreground"><Loader2 className="size-3 animate-spin" />Running</span>
  );
}

type Shared = { d: ImproveView; onCase: (id: string) => void };

export function Runs({ d, onCase }: Shared) {
  const live = useLive((r) => r.call("evalRuns", null) as Promise<RunView[]>, [], 30_000);
  const nav = useNav();
  const here = nav.locOf("improve");
  const id = here.rest[0] === "run" ? here.rest[1] : undefined;
  const byCase = here.params.b === "case";
  const runs = live.data;
  const error = live.error ? (
    <ErrorLine className="mx-4 mt-3">
      The runs couldn't be read: {live.error}{" "}
      <button type="button" className="underline" onClick={() => void live.reload()}>Try again</button>
    </ErrorLine>
  ) : null;
  if (!runs) return error ?? <div className="px-4 py-8 text-sm text-muted-foreground">Reading…</div>;
  if (id) {
    const r = runs.find((x) => x.id === id);
    return <>{error}{r ? <Run key={r.id} r={r} d={d} onCase={onCase} /> : <div className="px-4 py-8 text-sm text-muted-foreground">This run isn't there any more.</div>}</>;
  }
  if (!runs.length) return <>{error}<div className="px-4 py-6 text-sm text-muted-foreground">No eval runs yet. A run plays your cases with one or more models or versions of the rules; what came out shows here.</div></>;
  const approved = d.cases.filter((c) => c.verdict === "right" && !c.replacedBy);
  const played = new Set(runs.flatMap((r) => r.moments.filter((m) => m.case && Object.values(r.marks[m.key] ?? {}).some((x) => tally([x]).judged)).map((m) => m.case)));
  const done = approved.filter((c) => played.has(c.id)).length;
  return (
    <>
      {error}
      {approved.length ? (
        <p className="mx-4 mt-3 rounded-xl bg-muted/60 px-3 py-2 text-[13px] leading-snug">
          {done === approved.length ? `All ${approved.length} cases you approved have been played.` : `${done ? `Only ${done}` : "None"} of the ${n(approved.length, "case")} you approved ${done === 1 ? "has" : "have"} been played so far. The rest here ran on drafts and on moments that aren't among your cases.`}
        </p>
      ) : null}
      <div className="flex gap-1.5 px-3 pt-2.5" role="group" aria-label="How to list them">
        {([["run", "Run by run"], ["case", "Case by case"]] as const).map(([k, label]) => (
          <button key={k} type="button" aria-pressed={byCase === (k === "case")} onClick={() => nav.go(loc("improve", [], { v: "runs", ...(k === "case" ? { b: "case" } : {}) }), { replace: true })} className={cn("h-9 rounded-full px-3 text-[13px] font-medium", byCase === (k === "case") ? "bg-accent text-foreground" : "text-muted-foreground hover:bg-accent/60")}>{label}</button>
        ))}
      </div>
      {byCase ? <ByCase runs={runs} d={d} onCase={onCase} /> : (
        <ul className="mt-2 divide-y">
          {runs.map((r) => {
            const same = sameCases(r.marks, r.sides.map((s) => s.key));
            const sides = r.sides.filter((s) => sideTally(r.marks, s.key).judged);
            return (
              <li key={r.id}>
                <button type="button" onClick={() => nav.push(loc("improve", ["run", r.id], { v: "runs" }))} className="block w-full px-4 py-3 text-left hover:bg-accent/50">
                  <span className="flex items-start gap-2">
                    <span className="min-w-0 flex-1 text-[16px] font-semibold leading-snug">{r.title}</span>
                    <Status r={r} />
                    <ChevronRight className="mt-1 size-4 shrink-0 text-muted-foreground" />
                  </span>
                  <span className="mt-0.5 block text-[13px] text-muted-foreground">{day(r.at)} · {n(r.moments.length, "case")}</span>
                  {r.result ? <span className="mt-1 block text-[14px] leading-snug">{r.result}</span> : null}
                  {r.status === "failed" && r.error ? <span className="mt-1 line-clamp-2 block text-[13px] text-red-700 dark:text-red-300">{r.error}</span> : null}
                  {same && sides.length && sides.length <= 3 ? <span className="mt-2 block space-y-2">{sides.map((s) => <Bar key={s.key} name={s.name} t={sideTally(r.marks, s.key)} />)}</span> : sides.length ? <span className="mt-1 block text-[13px] text-muted-foreground">{n(sides.length, "version")} tried{same ? "" : ", not all on the same cases"}</span> : null}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

/** Every case with its results in all runs: a history, since day, rules and way of playing differ. */
function ByCase({ runs, d, onCase }: { runs: RunView[] } & Shared) {
  const [open, setOpen] = useState<string | null>(null);
  const all = new Map<string, { id: string | null; title: string; sub: string | null; rows: { r: RunView; key: string }[] }>();
  for (const r of runs)
    for (const m of r.moments) {
      if (!r.marks[m.key]) continue;
      const k = m.case ?? m.title;
      const c = m.case ? d.cases.find((x) => x.id === m.case) : undefined;
      const e = all.get(k) ?? { id: c ? c.id : null, title: c?.what ?? c?.tests ?? c?.title ?? m.title, sub: c?.cause ?? null, rows: [] };
      e.rows.push({ r, key: m.key });
      all.set(k, e);
    }
  const rank = (e: { id: string | null }) => (!e.id ? 2 : d.cases.find((c) => c.id === e.id)?.verdict === "right" ? 0 : 1);
  const list = [...all.entries()].sort(([, a], [, b]) => rank(a) - rank(b) || b.rows.length - a.rows.length);
  return (
    <>
      <p className="px-4 pt-2.5 text-[13px] leading-snug text-muted-foreground">The approved ones first. Read this as a history, not as a ranking: the runs were on different days, with different rules and ways of playing.</p>
      <ul className="mt-2 divide-y">
        {list.map(([k, e]) => (
          <li key={k}>
            <button type="button" aria-expanded={open === k} onClick={() => setOpen((o) => (o === k ? null : k))} className="flex w-full items-start gap-2 px-4 py-2.5 text-left hover:bg-accent/50">
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-semibold leading-snug">{e.title}</span>
                {e.sub ? <Cause>{e.sub}</Cause> : null}
                <span className="block text-[13px] text-muted-foreground">{["Approved", "Draft", "Not among your cases"][rank(e)]} · in {n(e.rows.length, "run")}</span>
              </span>
              <ChevronDown className={cn("mt-1 size-4 shrink-0 text-muted-foreground transition-transform", open === k && "rotate-180")} />
            </button>
            {open === k ? (
              <div className="space-y-3 px-4 pb-3">
                {e.rows.map(({ r, key }) => (
                  <div key={r.id + key}>
                    <div className="text-[13px] font-medium leading-snug">{r.title} <span className="font-normal text-muted-foreground">{day(r.at)}</span></div>
                    <Sides r={r} k={key} sides={r.sides.map((s) => s.key)} />
                  </div>
                ))}
                {e.id ? <Link onClick={() => onCase(e.id!)}>Open the case</Link> : null}
              </div>
            ) : null}
          </li>
        ))}
      </ul>
    </>
  );
}

/** What each of these sides got on one case. */
function Sides({ r, k, sides }: { r: RunView; k: string; sides: string[] }) {
  return (
    <span className="mt-1 block space-y-0.5">
      {sides.filter((s) => r.marks[k]?.[s]).map((s) => (
        <span key={s} className="flex items-start gap-2 text-[13px] text-muted-foreground">
          <span className="min-w-0 flex-1 leading-5">{r.sides.find((x) => x.key === s)?.name}</span>
          <Marks m={r.marks[k]![s]!} />
        </span>
      ))}
    </span>
  );
}

function Run({ r, d, onCase }: { r: RunView } & Shared) {
  const nav = useNav();
  const here = nav.locOf("improve");
  const has = r.sides.filter((s) => Object.values(r.marks).some((m) => m[s.key]));
  const pick = (v: string | undefined, not?: string) => has.find((s) => s.key === v && s.key !== not) ?? has.find((s) => s.key !== not);
  const a = pick(here.params.x), b = has.length > 1 ? pick(here.params.y, a?.key) : undefined;
  const set = (p: Record<string, string>) => nav.go(loc("improve", here.rest, { ...here.params, ...p }), { replace: true });
  const [open, setOpen] = useState<string | null>(null);
  // A run opens at its top; going back, the list stands where it was left.
  const top = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    let box = top.current?.parentElement ?? null;
    while (box && !/auto|scroll/.test(getComputedStyle(box).overflowY)) box = box.parentElement;
    if (!box) return;
    const el = box, was = el.scrollTop;
    el.scrollTop = 0;
    return () => void requestAnimationFrame(() => { if (new URLSearchParams(location.search).get("v") === "runs") el.scrollTop = was; });
  }, []);
  const same = sameCases(r.marks, has.map((s) => s.key));
  const c = a && b ? compare(r.marks, a.key, b.key) : null;
  const ways = [...new Set(d.areas.map((x) => x.way))];
  const way = ways.find((w) => w === here.params.s) ?? ways[0];
  const areaOf = (m: RunView["moments"][number]) => d.areas.find((x) => x.way === way && d.cases.find((k) => k.id === m.case)?.areas.includes(x.id))?.id ?? "";
  const two = [a, b].filter((s): s is NonNullable<typeof s> => !!s);
  const shown = r.moments.filter((m) => two.some((s) => r.marks[m.key]?.[s.key]));
  const groups = [...d.areas.filter((x) => x.way === way), { id: "", name: "Not among your cases", about: null }].map((x) => ({ ...x, ms: shown.filter((m) => areaOf(m) === x.id) })).filter((x) => x.ms.length);
  const grouped = groups.some((g) => g.id);
  const tries = mostTries(r.marks);
  const approved = r.moments.filter((m) => d.cases.some((k) => k.id === m.case && k.verdict === "right")).length;
  const limits = [
    tries && tries < 10 ? `Each case was tried at most ${tries === 1 ? "once" : `${tries} times`} per version, so one more or one less right can be chance.` : null,
    approved === r.moments.length ? null : `You approved ${approved ? `only ${approved}` : "none"} of these ${n(r.moments.length, "case")}. What counts as right ${approved ? "in the others" : "here"} is what an agent wrote down.`,
    same || has.length < 2 ? null : "Not every version played the same cases, so their totals side by side say nothing. The comparison uses only the cases both played.",
    ...r.limits,
  ].filter((x): x is string => !!x);
  const select = (label: string, s: { key: string } | undefined, other: string | undefined, p: "x" | "y") => (
    <select aria-label={label} value={s?.key} onChange={(e) => set({ x: a!.key, y: b!.key, [p]: e.target.value })} className="h-10 w-full min-w-0 rounded-lg border bg-background px-2 text-[14px] font-medium">
      {has.filter((x) => x.key !== other).map((x) => <option key={x.key} value={x.key}>{x.name}</option>)}
    </select>
  );
  const head = "px-4 pt-5 text-[13px] font-semibold text-muted-foreground";
  return (
    <div ref={top}>
      <button type="button" onClick={() => nav.up(loc("improve", [], { v: "runs" }))} className="flex min-h-11 items-center gap-1 px-3 text-sm text-muted-foreground hover:text-foreground"><ChevronLeft className="size-5" />All runs</button>
      <div className="space-y-2 px-4">
        <div className="flex items-start gap-2"><h2 className="min-w-0 flex-1 text-[20px] font-semibold leading-snug">{r.title}</h2><Status r={r} /></div>
        <div className="text-[13px] text-muted-foreground">{day(r.at)}</div>
        {r.about ? <p className="whitespace-pre-wrap text-[14px] leading-snug">{r.about}</p> : null}
        {r.error ? <div className="whitespace-pre-wrap rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">It broke off: {r.error}</div> : null}
        {r.result ? <div className="rounded-xl bg-muted/60 px-3 py-2"><div className="text-xs font-semibold text-muted-foreground">What came out</div><p className="whitespace-pre-wrap text-[15px] leading-snug">{r.result}</p></div> : null}
      </div>
      {a && b && c ? (
        <>
          <div className={head}>{has.length > 2 ? "Compare two versions" : "Side by side"}</div>
          {has.length > 2 ? <div className="space-y-2 px-4 pt-2">{select("First version", a, b.key, "x")}{select("Second version", b, a.key, "y")}</div> : null}
          <div className="space-y-3 px-4 pt-3">
            {c.cases ? (
              <>
                <Bar name={a.name} t={c.a} /><Bar name={b.name} t={c.b} />
                <p className="text-[14px] leading-snug">On the {n(c.cases, "case")} both played: “{b.name}” did better on {c.bBetter}, “{a.name}” on {c.aBetter}, no difference on {c.same}.</p>
              </>
            ) : <p className="text-[14px]">These two didn't play a single case in common, so they can't be compared.</p>}
          </div>
        </>
      ) : a ? <div className="px-4 pt-4"><Bar name={a.name} t={sideTally(r.marks, a.key)} /></div> : null}
      {two.some((s) => s.about) ? (
        <details className="mx-4 mt-3 rounded-xl border px-3 py-2">
          <summary className="cursor-pointer text-[13px] font-semibold text-muted-foreground">What {two.length > 1 ? "the two versions are" : "was tried"}</summary>
          {two.map((s) => s.about ? <div key={s.key} className="mt-2 text-[13px]"><div className="font-semibold">{s.name}</div><div className="whitespace-pre-wrap">{s.about}</div></div> : null)}
        </details>
      ) : null}
      <div className={head}>What this can't tell</div>
      <ul className="list-disc space-y-1 px-4 pl-8 pt-1 text-[14px] leading-snug">{limits.map((l) => <li key={l}>{l}</li>)}</ul>
      {r.how || r.judge ? <p className="px-4 pt-2 text-[13px] leading-snug text-muted-foreground">{[r.how, r.judge].filter(Boolean).join(" ")}</p> : null}
      <div className={head}>Case by case</div>
      <p className="px-4 text-[12px] text-muted-foreground">One sign per try: <b className="text-emerald-500">✓</b> right, <b className="text-amber-500">?</b> unclear, <b className="text-red-500">✕</b> wrong, – didn't finish. A tap shows what it did.</p>
      {grouped && ways.length > 1 ? (
        <label className="flex items-center gap-2 px-4 pt-2 text-[13px] text-muted-foreground">Sorted by
          <select value={way} onChange={(e) => set({ s: e.target.value })} className="h-9 min-w-0 flex-1 rounded-lg border bg-background px-2 text-[14px] font-medium text-foreground">{ways.map((w) => <option key={w}>{w}</option>)}</select>
        </label>
      ) : null}
      {(grouped ? groups : [{ id: "", name: "", ms: shown }]).map((g) => (
        <section key={g.id || "none"} className="mt-2">
          {g.name ? (
            <div className="bg-muted/40 px-4 py-2">
              <div className="text-[15px] font-semibold">{g.name}</div>
              {two.map((s) => { const t = sideTally(r.marks, s.key, g.ms.map((m) => m.key)); return t.judged ? <div key={s.key} className="flex text-[13px] text-muted-foreground"><span className="min-w-0 flex-1">{s.name}</span><span className="shrink-0">{t.right} of {t.judged} right</span></div> : null; })}
            </div>
          ) : null}
          <ul className="divide-y">
            {g.ms.map((m) => {
              const k = d.cases.find((x) => x.id === m.case);
              return (
                <li key={m.key}>
                  <button type="button" aria-expanded={open === m.key} onClick={() => setOpen((o) => (o === m.key ? null : m.key))} className="flex w-full items-start gap-2 px-4 py-2.5 text-left hover:bg-accent/50">
                    <span className="min-w-0 flex-1"><span className="block text-[14px] font-medium leading-snug">{k?.what ?? k?.tests ?? m.title}</span>{k?.cause ? <Cause>{k.cause}</Cause> : null}<Sides r={r} k={m.key} sides={two.map((s) => s.key)} /></span>
                    <ChevronDown className={cn("mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform", open === m.key && "rotate-180")} />
                  </button>
                  {open === m.key ? <Tries r={r} k={m.key} sides={two} onCase={k ? () => onCase(k.id) : undefined} /> : null}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** One case of a run, opened: what should have come out, then each try with why it was judged so and what it did. */
function Tries({ r, k, sides, onCase }: { r: RunView; k: string; sides: { key: string; name: string }[]; onCase?: () => void }) {
  const live = useLive((x) => x.call("evalMoment", { run: r.id, key: k }) as Promise<MomentView>, [r.id, k, r.updatedAt], 300_000);
  const m = live.data;
  if (!m) return live.error ? <ErrorLine className="mx-4 mb-3">This couldn't be read: {live.error} <button type="button" className="underline" onClick={() => void live.reload()}>Try again</button></ErrorLine> : <div className="px-4 pb-3 text-sm text-muted-foreground">Reading…</div>;
  const fold = "rounded-lg border px-3 py-1.5";
  return (
    <div className="space-y-3 px-4 pb-4 text-[14px] leading-snug">
      {m.expected ? <div><div className="text-xs font-semibold text-muted-foreground">What should come out</div><div className="whitespace-pre-wrap">{m.expected}</div></div> : null}
      {m.situation ? <details className={fold}><summary className="cursor-pointer text-[13px] text-muted-foreground">The situation it was given</summary><div className="mt-1 whitespace-pre-wrap text-[13px]">{m.situation}</div></details> : null}
      {sides.map((s) => {
        const ts = m.tries.filter((t) => t.side === s.key);
        return ts.length ? (
          <div key={s.key} className="space-y-2">
            <div className="text-[13px] font-semibold">{s.name}</div>
            {ts.map((t, i) => (
              <div key={i} className="flex gap-2">
                <Marks m={LETTER[t.verdict]} />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div>{t.why ?? (t.verdict === "failed" ? "It didn't finish." : "No reason was written down.")}</div>
                  {t.did ? <details className={fold}><summary className="cursor-pointer text-[13px] text-muted-foreground">What it did</summary><div className="mt-1 whitespace-pre-wrap break-words text-[13px]">{t.did}</div></details> : null}
                </div>
              </div>
            ))}
          </div>
        ) : null;
      })}
      {onCase ? <Link onClick={onCase}>Open the case</Link> : null}
    </div>
  );
}

function Link({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return <button type="button" onClick={onClick} className="block min-h-9 text-left text-sm text-blue-600 hover:underline dark:text-blue-400">{children} ›</button>;
}
