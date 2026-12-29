// How full Claude's 5-hour and weekly limits are, at the top of every chat: two short lines, and a tap opens Usage.
import type { SourceView } from "../../src/usage";
import { ago, cn } from "../bits.js";
import { useLive } from "../data.js";
import { moment } from "./words.js";

const SHOWN = [["five_hour", "5h"], ["seven_day", "Week"]] as const;

export function ClaudeLimits({ onOpen }: { onOpen: () => void }) {
  const { data, error } = useLive((r) => r.call("claudeLimits", null) as Promise<SourceView | null>, [], 60_000);
  if (!data) return null;
  const failed = data.limitError ?? error;
  const rows = SHOWN.map(([kind, short]) => {
    const l = data.limits.find((x) => x.kind === kind);
    const percent = l && l.used !== null ? Math.round(l.used * 100) : null;
    const text = percent === null ? "–" : `${percent}%`;
    const more = l && percent !== null ? `, ${l.resets ? `resets ${moment(l.resets, Date.now())}, ` : ""}read ${ago(l.at)}${ago(l.at) === "just now" ? "" : " ago"}` : "";
    return { short, text, full: percent !== null && percent >= 100, says: `${short} ${percent === null ? "not known" : text}${more}` };
  });
  const label = `Claude's limits: ${rows.map((r) => r.says).join("; ")}${failed ? `. Couldn't be read again: ${failed}` : ""}`;
  return (
    <button type="button" onClick={onOpen} aria-label={label} title={label} className={cn("grid min-h-8 shrink-0 grid-cols-[auto_auto] content-center gap-x-1 rounded-lg px-1.5 text-[11px] leading-[13px] tabular-nums hover:bg-accent", failed && "opacity-50")}>
      {rows.map((r) => (
        <span key={r.short} className="contents">
          <span className="text-left text-muted-foreground">{r.short}</span>
          <span className={cn("text-right font-semibold", r.full && "text-red-600 dark:text-red-400")}>{r.text}</span>
        </span>
      ))}
    </button>
  );
}
