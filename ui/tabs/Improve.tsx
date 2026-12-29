// Improve: what a
// regular job found (Findings), the cases made from findings with the user (Cases), how models or versions did on them (Runs), and what was changed (Changes).
// Rows are short; a tap opens a row in place. The round chat
// button on every view opens the one improvement chat, where cases and changes are made. The user's answer on a case (ui/tabs/CaseBody.tsx) is the only thing
// that changes anything here.
import { ChevronDown, MessageCircle } from "lucide-react";
import { useState } from "react";
import type { ImproveView } from "../../src/improve";
import { cn, ErrorLine, when } from "../bits.js";
import { useLive, useNav } from "../data.js";
import { Runs } from "./Runs.js";
import { Cause } from "./Cause.js";
import { CaseBody, CaseSign, type Case } from "./CaseBody.js";
import { draftIds } from "../drafts.js";
import { openWeb } from "../filelink.js";
import { loc } from "../route.js";

type View = "findings" | "cases" | "runs" | "changes";
const VIEWS: { id: View; label: string }[] = [
  { id: "findings", label: "Findings" },
  { id: "cases", label: "Cases" },
  { id: "runs", label: "Runs" },
  { id: "changes", label: "Changes" },
];
/** The filters over Cases, by the user's answer. A replaced case isn't one of them: its new version is the one that counts. */
const FILTERS = [
  { id: "all", label: "All", has: (c: Case) => !c.replacedBy },
  { id: "approved", label: "Approved", has: (c: Case) => c.verdict === "right" && !c.replacedBy },
  { id: "drafts", label: "Drafts", has: (c: Case) => !c.verdict && !c.replacedBy },
  { id: "talk", label: "To talk about", has: (c: Case) => c.verdict === "talk" && !c.replacedBy },
  { id: "not", label: "Not like this", has: (c: Case) => c.verdict === "not right" && !c.replacedBy },
  { id: "old", label: "Old versions", has: (c: Case) => !!c.replacedBy },
];
const LEVEL: Record<string, string> = { you: "you", setup: "setup", tooling: "tooling", harness: "harness", model: "model" };

function Mark({ m }: { m: string }) {
  return (
    <span className={cn("w-4 shrink-0 text-center text-[17px] font-extrabold leading-snug", m === "+" ? "text-emerald-500" : "text-red-500")} aria-label={m === "+" ? "went well" : "went wrong"}>
      {m === "+" ? "+" : "−"}
    </span>
  );
}

function Level({ l }: { l: string | null }) {
  return l ? <span className="ml-1.5 font-semibold text-amber-600 dark:text-amber-400">{LEVEL[l] ?? l}</span> : null;
}

const day = (ms: number) => new Date(ms).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

export function Improve() {
  const live = useLive((r) => r.call("improve", null) as Promise<ImproveView>, [], 30_000);
  const nav = useNav();
  const here = nav.locOf("improve");
  const view: View = (VIEWS.some((v) => v.id === here.params.v) ? here.params.v : "findings") as View;
  const setView = (v: View) => nav.go(loc("improve", [], v === "findings" ? {} : { v }), { replace: true });
  // A case the user had begun to answer is open again after a reload, with the user's words.
  const [open, setOpen] = useState<string | null>(() => draftIds("case")[0] ?? null);
  const d = live.data;
  const filter = FILTERS.find((f) => f.id === here.params.f) ?? FILTERS[0]!;
  const setFilter = (id: string) => nav.go(loc("improve", [], { v: "cases", ...(here.params.s ? { s: here.params.s } : {}), ...(id === "all" ? {} : { f: id }) }), { replace: true });
  // The open case stays in the list whatever the filter, so an answer doesn't take it away under the thumb.
  const toggle = (id: string) => setOpen((o) => (o === id ? null : id));
  const openLink = (l: string) => {
    const m = /^(thr_[A-Za-z0-9]+)/.exec(l);
    if (m) return nav.openChat(m[1]!);
    if (l.startsWith("card_")) return nav.openCard(l);
    openWeb(l);
  };

  return (
    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
      <div className="mx-auto w-full max-w-2xl pb-8">
        {d && !d.chat ? <ErrorLine className="mx-4 mt-2">No improvement chat is set up, so its button can't open one.</ErrorLine> : null}
        {here.rest[0] !== "run" ? <div className="flex items-center gap-1 px-3 pt-3" role="tablist">
          {VIEWS.map((v) => (
            <button key={v.id} type="button" role="tab" aria-selected={view === v.id} onClick={() => setView(v.id)} className={cn("h-10 flex-auto whitespace-nowrap rounded-full border px-1.5 text-[13px] font-semibold", view === v.id ? "border-foreground bg-foreground text-background" : "text-muted-foreground hover:bg-accent")}>
              {v.label}
              {d ? <span className="ml-1 text-xs font-normal opacity-70">{v.id === "findings" ? d.findings.length : v.id === "cases" ? d.cases.filter((c) => !c.replacedBy).length : v.id === "runs" ? d.runs : d.changes.length}</span> : null}
            </button>
          ))}
          <button type="button" aria-label="Talk about improving" disabled={!d?.chat} onClick={() => d?.chat && nav.openChat(d.chat)} className="flex size-10 shrink-0 items-center justify-center rounded-full bg-blue-600 text-white disabled:opacity-50">
            <MessageCircle className="size-[18px]" />
          </button>
        </div> : null}
        {live.error ? (
          <ErrorLine className="mx-4 mt-3">
            Improve couldn't be read: {live.error}{" "}
            <button type="button" className="underline" onClick={() => void live.reload()}>
              Try again
            </button>
          </ErrorLine>
        ) : null}
        {d && view === "cases" && d.cases.length ? (
          <div className="flex gap-1.5 overflow-x-auto px-3 pt-2.5 [scrollbar-width:none]" role="group" aria-label="Which cases">
            {FILTERS.map((f) => ({ ...f, n: d.cases.filter(f.has).length }))
              .filter((f) => f.n || f.id === "all" || f.id === "approved" || f.id === filter.id)
              .map((f) => (
                <button key={f.id} type="button" aria-pressed={filter.id === f.id} onClick={() => setFilter(f.id)} className={cn("h-9 shrink-0 rounded-full px-3 text-[13px] font-medium", filter.id === f.id ? "bg-accent text-foreground" : "text-muted-foreground hover:bg-accent/60")}>
                  {f.label} <span className="font-normal opacity-70">{f.n}</span>
                </button>
              ))}
          </div>
        ) : null}
        {!d ? (
          !live.error ? <div className="px-4 py-8 text-sm text-muted-foreground">Reading…</div> : null
        ) : view === "runs" ? (
          <Runs d={d} onCase={(id) => { setOpen(id); nav.push(loc("improve", [], { v: "cases" })); }} />
        ) : (
          <ul className="mt-2 divide-y">
            {view === "findings"
              ? d.findings.map((f) => (
                  <Row key={f.id} open={open === f.id} onTap={() => toggle(f.id)} mark={f.mark} title={f.title} meta={null}>
                    <p className="text-xs text-muted-foreground">{[f.place, day(f.happenedAt ?? f.foundAt)].filter(Boolean).join(", ")}<Level l={f.level} /></p>
                    {f.what ? <p className="whitespace-pre-wrap">{f.what}</p> : null}
                    {([["How it happened", f.how], ["Responsible, and why", f.whyResponsible], ["Proposed classification", f.proposed], ["Not known", f.unknown]] as const).map(([k, v]) =>
                      v ? (
                        <p key={k} className="whitespace-pre-wrap">
                          <span className="font-semibold">{k}:</span> {v}
                        </p>
                      ) : null,
                    )}
                    <p className="text-xs text-muted-foreground">
                      {f.happenedAt ? `Happened ${when(f.happenedAt)} · ` : ""}found {when(f.foundAt)}
                    </p>
                    {f.link ? <LinkBtn onClick={() => openLink(f.link!)}>Open where it happened</LinkBtn> : null}
                  </Row>
                ))
              : view === "cases"
                ? <Cases d={d} has={filter.has} all={filter.id === "all"} way={here.params.s} onWay={(s) => nav.go(loc("improve", [], { ...here.params, s }), { replace: true })} key={`${filter.id} ${here.params.s ?? ""}`} open={open} onTap={toggle} onOpen={setOpen} onFinding={(id) => { setView("findings"); setOpen(id); }} />
                : d.changes.map((c) => (
                    <Row key={c.id} open={open === c.id} onTap={() => toggle(c.id)} title={c.title} meta={<>{c.part} · {day(c.at)}</>}>
                      {c.why ? <Field k="Why">{c.why}</Field> : null}
                      {c.before ? <Field k="Before">{c.before}</Field> : null}
                      {c.after ? <Field k="After">{c.after}</Field> : null}
                      {c.chat ? <LinkBtn onClick={() => nav.openChat(c.chat!)}>Open the chat where it was decided</LinkBtn> : null}
                    </Row>
                  ))}
            {(view === "findings" ? d.findings : view === "cases" ? d.cases : d.changes).length === 0 ? (
              <li className="px-4 py-6 text-sm text-muted-foreground">
                {view === "findings" ? "No findings yet. The daily review adds them." : view === "cases" ? "No cases yet. They are made with you in the improvement chat." : "Nothing changed yet. Changes decided in the improvement chat show here."}
              </li>
            ) : null}
          </ul>
        )}
      </div>
    </div>
  );
}

/** The cases under their areas. All: the areas closed, as the overview of what is covered and what isn't; with a filter: its cases, areas open. */
function Cases({ d, has, all, way, onWay, open, onTap, onOpen, onFinding }: { d: ImproveView; has: (c: Case) => boolean; all: boolean; way?: string; onWay: (way: string) => void; open: string | null; onTap: (id: string) => void; onOpen: (id: string) => void; onFinding: (id: string) => void }) {
  const [flipped, setFlipped] = useState<string[]>([]);
  // The open case stays in the list whatever the filter, so an answer doesn't take it away under the thumb.
  const shown = d.cases.filter((c) => has(c) || c.id === open);
  const ways = [...new Set(d.areas.map((a) => a.way))];
  const now = ways.find((w) => w === way) ?? ways[0];
  const mine = d.areas.filter((a) => a.way === now);
  const areaOf = (c: Case): string => mine.find((a) => c.areas.includes(a.id))?.id ?? (c.replacedBy ? areaOf(d.cases.find((x) => x.id === c.replacedBy)!) : "");
  const areas = [...mine, { id: "", name: "No area yet", about: null }].map((a) => ({ ...a, cases: shown.filter((c) => areaOf(c) === a.id) }));
  const most = Math.max(1, ...areas.map((a) => a.cases.length));
  const row = (c: Case) => (
    <Row key={c.id} open={open === c.id} onTap={() => onTap(c.id)} mark={c.mark} title={c.what ?? c.tests ?? c.title} meta={c.cause ? <Cause>{c.cause}</Cause> : null} sign={<CaseSign c={c} />} dim={!!c.replacedBy}>
      <CaseBody c={c} all={d.cases} findings={d.findings} onOpen={onOpen} onFinding={onFinding} />
    </Row>
  );
  if (!d.cases.length) return null;
  const flip = (a: { id: string; cases: Case[] }, isOpen: boolean) => {
    if (isOpen && a.cases.some((c) => c.id === open)) onTap(open!); // closing the area closes its open case too
    setFlipped((f) => (isOpen === all ? f.filter((x) => x !== a.id) : [...f, a.id]));
  };
  if (!shown.length) return <li className="px-4 py-6 text-sm text-muted-foreground">No case here.</li>;
  if (!d.areas.length) return <>{shown.map(row)}</>;
  const none = areas.filter((a) => a.id && !d.cases.some((c) => areaOf(c) === a.id));
  return (
    <>
      {ways.length > 1 ? (
        <li className="px-4 py-2">
          <label className="flex items-center gap-2 text-[13px] text-muted-foreground">
            Sorted by
            <select value={now} onChange={(e) => onWay(e.target.value)} className="h-9 min-w-0 flex-1 rounded-lg border bg-background px-2 text-[14px] font-medium text-foreground">
              {ways.map((w) => <option key={w}>{w}</option>)}
            </select>
          </label>
        </li>
      ) : null}
      {areas.filter((a) => a.cases.length).map((a) => {
        const isOpen = (all ? flipped.includes(a.id) : !flipped.includes(a.id)) || a.cases.some((c) => c.id === open);
        const ok = a.cases.filter((c) => c.verdict === "right").length;
        return (
          <li key={a.id || "none"}>
            <button type="button" aria-expanded={isOpen} onClick={() => flip(a, isOpen)} className="flex w-full items-start gap-3 bg-muted/40 px-4 py-3 text-left hover:bg-accent/50">
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline gap-2">
                  <span className="min-w-0 flex-1 text-[16px] font-semibold leading-snug">{a.name}</span>
                  <span className="shrink-0 text-[13px] text-muted-foreground">{all ? <><b className="text-[15px] font-semibold text-foreground">{a.cases.length}</b>{ok ? ` · ${ok} approved` : ""}</> : a.cases.length}</span>
                </span>
                {a.about && (all || isOpen) ? <span className="block text-[13px] leading-snug text-muted-foreground">{a.about}</span> : null}
                {all ? (
                  <span className="mt-1.5 flex h-1.5 gap-0.5" aria-hidden>
                    {ok ? <span className="rounded-full bg-emerald-600" style={{ width: `${(ok / most) * 100}%` }} /> : null}
                    {a.cases.length > ok ? <span className="rounded-full bg-muted-foreground/35" style={{ width: `${((a.cases.length - ok) / most) * 100}%` }} /> : null}
                  </span>
                ) : null}
              </span>
              <ChevronDown className={cn("mt-1 size-4 shrink-0 text-muted-foreground transition-transform", isOpen && "rotate-180")} />
            </button>
            {isOpen ? <ul className="divide-y border-t">{a.cases.map(row)}</ul> : null}
          </li>
        );
      })}
      {all && none.length ? (
        <li className="px-4 py-3">
          <div className="text-[13px] font-semibold text-muted-foreground">No case yet about</div>
          <ul className="mt-1 space-y-1 text-[14px] leading-snug">{none.map((a) => <li key={a.id}>{a.name}{a.about ? <span className="text-muted-foreground">: {a.about}</span> : null}</li>)}</ul>
        </li>
      ) : null}
    </>
  );
}

function Row({ mark, title, meta, sign, dim, open, onTap, children }: { mark?: string; title: string; meta: React.ReactNode; sign?: React.ReactNode; dim?: boolean; open: boolean; onTap: () => void; children: React.ReactNode }) {
  return (
    <li>
      <button type="button" onClick={onTap} aria-expanded={open} className={cn("flex w-full items-start gap-2 px-4 py-2.5 text-left hover:bg-accent/50", dim && "opacity-60")}>
        {mark ? <Mark m={mark} /> : null}
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-semibold leading-snug">{title}</span>
          {meta ? <span className="block text-[13px] text-muted-foreground">{meta}</span> : null}
        </span>
        {sign}
        <ChevronDown className={cn("mt-1 size-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} />
      </button>
      {open ? <div className={cn("space-y-2 px-4 pb-3 text-[14px] leading-snug", mark && "pl-10")}>{children}</div> : null}
    </li>
  );
}

function Field({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="text-xs text-muted-foreground">{k}</div>
      <div className="whitespace-pre-wrap">{children}</div>
    </div>
  );
}

function LinkBtn({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="min-h-9 text-sm text-blue-600 hover:underline dark:text-blue-400">
      {children} ›
    </button>
  );
}
