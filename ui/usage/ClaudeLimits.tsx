// How full Claude's 5-hour and weekly limits are, at the top of every chat: a ring each that fills up and
// goes from green to amber to red, with the percentage inside, and when it resets. A tap opens Usage.
import type { SourceView } from "../../src/usage";
import { ago, cn } from "../bits.js";
import { useLive } from "../data.js";
import { clock, moment } from "./words.js";

const SHOWN = [["five_hour", "5h", "5 hours"], ["seven_day", "W", "Week"]] as const;

/** "15:00" within a day, else the weekday: "Sun". */
const resetTime = (ms: number) => (ms - Date.now() < 86_400_000 ? clock(ms) : new Date(ms).toLocaleDateString("en-GB", { weekday: "short" }));

export function ClaudeLimits({ onOpen }: { onOpen: () => void }) {
  const { data, error } = useLive((r) => r.call("claudeLimits", null) as Promise<SourceView | null>, [], 60_000);
  if (!data) return null;
  const failed = data.limitError ?? error;
  const rows = SHOWN.map(([kind, short, name]) => {
    const l = data.limits.find((x) => x.kind === kind);
    const percent = l && l.used !== null ? Math.round(l.used * 100) : null;
    const more = l && percent !== null ? `, ${l.resets ? `resets ${moment(l.resets, Date.now())}, ` : ""}read ${ago(l.at)}${ago(l.at) === "just now" ? "" : " ago"}` : "";
    return { short, percent, resets: l?.resets && percent !== null ? resetTime(l.resets) : null, says: `${name} ${percent === null ? "not known" : `${percent}%`}${more}` };
  });
  const label = `Claude's limits: ${rows.map((r) => r.says).join("; ")}${failed ? `. Couldn't be read again: ${failed}` : ""}`;
  return (
    <button type="button" onClick={onOpen} aria-label={label} title={label} className={cn("flex min-h-8 shrink-0 items-center gap-[7px] rounded-lg px-1 hover:bg-accent", failed && "opacity-50")}>
      {rows.map((r) => (
        <span key={r.short} className="flex items-center gap-[3px] text-left text-[10px] leading-[11px]">
          <Ring percent={r.percent} />
          <span>
            <span className="block font-semibold">{r.short}</span>
            {r.resets ? <span className="block text-muted-foreground">{r.resets}</span> : null}
          </span>
        </span>
      ))}
    </button>
  );
}

const color = (percent: number) => (percent >= 90 ? "text-red-600 dark:text-red-400" : percent >= 70 ? "text-amber-500" : "text-green-600 dark:text-green-500");

function Ring({ percent }: { percent: number | null }) {
  return (
    <svg viewBox="0 0 30 30" className="size-[30px]" aria-hidden>
      <circle cx="15" cy="15" r="13" fill="none" strokeWidth="3" className="stroke-muted" />
      {percent ? <circle cx="15" cy="15" r="13" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" pathLength="100" strokeDasharray={`${Math.min(100, percent)} 100`} transform="rotate(-90 15 15)" className={color(percent)} /> : null}
      <text x="15" y="15" textAnchor="middle" dominantBaseline="central" className="fill-foreground text-[10px] font-semibold tabular-nums">{percent ?? "–"}</text>
    </svg>
  );
}
