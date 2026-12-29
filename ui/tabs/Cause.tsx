/** A case's second title, the general cause, set apart from what happened. */
export function Cause({ children }: { children: string }) {
  return (
    <span className="mt-1 flex items-baseline gap-1.5 text-[14px] leading-snug">
      <span className="shrink-0 rounded bg-muted px-1.5 text-[11px] font-medium leading-5 text-muted-foreground">Cause</span>
      <span className="min-w-0 text-foreground">{children}</span>
    </span>
  );
}
