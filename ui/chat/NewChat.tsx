// "+": a chat of the user's own, a child of the chief if one is set. The first message is what the user wrote, and nothing else. One tap
// starts one chat. What the user typed is kept (ui/drafts.ts) until the chat is there or the user taps Cancel; a start that failed,
// or that nobody confirmed, is said here, also when the user had left the page meanwhile (a red dot on "+").
import { experimental_ProviderModelPicker as ModelPicker } from "@get-bb/plugin-sdk/app";
import { useEffect, useRef, useState } from "react";
import { apartFor } from "../../src/apart.js";
import type { ChatDefaults, Pick } from "../../src/chat-model.js";
import { MAX_TITLE, MAX_WRITTEN } from "../../src/limits.js";
import { cn, ErrorLine, isLong, PageTitle, TooLong } from "../bits.js";
import { errText, TapError, tapCall, useDeskRpc, useLive } from "../data.js";
import { dropDraft, dropSent, markSent, readSent, useDraft, useSent, writeDraft } from "../drafts.js";
import { SentBox } from "../SentBox.js";
import { BackBar } from "../tabs/Tasks.js";
import { inputCls } from "../tasks/NewTask.js";

/** `pick`: provider, model and effort, only when the user chose something else than the default. */
type Form = { title: string; prompt: string; pick?: Pick };
const samePick = (a: Pick, b: Pick) => a.providerId === b.providerId && a.model === b.model && a.reasoningLevel === b.reasoningLevel && (a.serviceTier ?? "default") === (b.serviceTier ?? "default");
const KEY = "newchat";
/** Why the last start didn't work, kept until the next one: the user may have left the page before it was known. */
const FAILED = "newchat:failed";
let sendingNow = false;
/** Is there something to see behind "+": a start that failed, or one cut off by a closed page? */
export const useNewChatFailed = () => !!useDraft<string>(FAILED)[0] || (!sendingNow && !!readSent(KEY));

export function NewChat({ hasChief, onOpen, onLeave, onScreen }: { hasChief: boolean | null; onOpen: (threadId: string) => void; onLeave: () => void; onScreen: boolean }) {
  const rpc = useDeskRpc();
  const empty: Form = { title: "", prompt: "" };
  const [draft, setDraft] = useDraft<Form>(KEY);
  const [failed, setFailed] = useDraft<string>(FAILED);
  /** The form as it is being sent: it stays on screen, but is no longer an unsent draft. */
  const [out, setOut] = useState<Form | null>(null);
  const form = out ?? draft ?? empty;
  const { title, prompt } = form;
  const set = (f: Partial<Form>) => {
    if (out) return;
    const n = { ...form, ...f };
    setDraft(JSON.stringify(n) === JSON.stringify(empty) ? undefined : n);
  };
  const defaults = useLive((r) => r.call("chatDefaults", null) as Promise<ChatDefaults>, [], 60_000);
  const usual = defaults.data?.pick;
  const pick = form.pick ?? usual;
  const apart = !!pick && !!apartFor(defaults.data?.apart ?? [], pick.providerId, pick.model);
  const sent = useSent<Form>(KEY, setDraft);
  const inFlight = useRef(false);
  const [busy, setBusy] = useState(false);
  // The new chat opens by itself only while the user is still looking at this page: never over something else the user went to.
  const here = useRef(false);
  here.current = onScreen;
  useEffect(
    () => () => {
      here.current = false;
    },
    [],
  );
  const tooLong = isLong(prompt, MAX_WRITTEN) || isLong(title, MAX_TITLE);

  const submit = async () => {
    if (inFlight.current || !prompt.trim() || tooLong) return;
    inFlight.current = sendingNow = true;
    setBusy(true);
    setFailed(undefined);
    sent.clear();
    setOut(form);
    const requestId = markSent(KEY, form);
    try {
      const r = await tapCall<{ thread: string }>(
        rpc,
        (requestId) => rpc.call("chatCreate", { ...(title.trim() ? { title: title.trim() } : {}), prompt: prompt.trim(), ...(form.pick ? { pick: form.pick } : {}), requestId }),
        { ms: 30_000, what: "starting the chat", status: () => {}, requestId, settleMs: 30_000 },
      );
      dropSent(KEY);
      if (here.current) onOpen(r.thread);
    } catch (e) {
      const why = errText(e);
      if ((e instanceof TapError && e.outcome === "maybe-sent") || /^Not sure whether/.test(why)) {
        const text = why.startsWith("Not sure") ? why : "Not sure whether the chat was started (no connection to Desk). Look in the list before starting it again.";
        setFailed(text);
        sent.unsure(form, text);
      } else {
        dropSent(KEY);
        writeDraft(KEY, form);
        setFailed(`The chat wasn't started: ${why}`);
      }
    } finally {
      inFlight.current = sendingNow = false;
      setOut(null);
      setBusy(false);
    }
  };

  const made = sent.st?.state === "arrived" ? (sent.st.result as { thread?: string } | null)?.thread : undefined;
  return (
    <div className="min-h-0 min-w-0 flex-1 overflow-y-auto">
      <BackBar label="Chat" onBack={onLeave} />
      <div className="mx-auto w-full max-w-2xl">
        <PageTitle>New chat</PageTitle>
        <form
          className="space-y-4 px-4 pb-8"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <label className="block">
            <span className="mb-1 block text-sm font-medium">Title (optional)</span>
            <input className={cn(inputCls, "h-11")} value={title} onChange={(e) => set({ title: e.target.value })} placeholder="Else the message's first line" />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-medium">First message</span>
            <textarea
              className={cn(inputCls, "min-h-40 py-2")}
              value={prompt}
              onChange={(e) => set({ prompt: e.target.value })}
              onKeyDown={(e) => {
                if (e.key !== "Enter" || !(e.metaKey || e.ctrlKey)) return;
                e.preventDefault();
                void submit();
              }}
              autoFocus
            />
          </label>
          {pick ? (
            <div>
              <span className="mb-1 block text-sm font-medium">Model</span>
              <div className="flex min-h-11 items-center gap-2">
                <ModelPicker
                  value={pick as never}
                  onChange={(v) => set({ pick: usual && samePick(v, usual) ? undefined : { providerId: v.providerId, model: v.model, reasoningLevel: v.reasoningLevel, ...(v.serviceTier ? { serviceTier: v.serviceTier } : {}) } })}
                  routing={defaults.data?.environmentId ? { kind: "environment", environmentId: defaults.data.environmentId } : undefined}
                  disabled={busy}
                />
                {form.pick ? (
                  <button type="button" disabled={busy} onClick={() => set({ pick: undefined })} className="ml-auto min-h-10 shrink-0 px-2 text-sm font-medium text-blue-600 dark:text-blue-400">
                    Use the default
                  </button>
                ) : null}
              </div>
            </div>
          ) : defaults.error ? (
            <ErrorLine>The models couldn't be read, so there is no choice right now: {defaults.error}. Start works, with the default model.</ErrorLine>
          ) : null}
          <TooLong text={title} max={MAX_TITLE} what="The title" />
          <TooLong text={prompt} max={MAX_WRITTEN} />
          <SentBox st={sent.st} text={(f) => [f.title, f.prompt].filter(Boolean).join("\n\n")} onPutBack={() => (setFailed(undefined), sent.putBack())} onClear={() => (setFailed(undefined), sent.clear())} />
          {made ? (
            <button type="button" onClick={() => onOpen(made)} className="min-h-10 text-sm font-medium text-blue-600 hover:underline dark:text-blue-400">
              Open that chat ›
            </button>
          ) : null}
          {failed && !sent.st ? <ErrorLine onClose={() => setFailed(undefined)}>{failed}</ErrorLine> : null}
          <div className="flex gap-2">
            <button type="submit" disabled={busy || !prompt.trim() || tooLong} className="h-11 flex-1 rounded-full bg-blue-600 px-4 text-sm font-semibold text-white disabled:opacity-40">
              {busy ? "Starting…" : "Start"}
            </button>
            <button type="button" onClick={() => (dropDraft(KEY), setFailed(undefined), onLeave())} disabled={busy} className="h-11 rounded-full border border-border px-4 text-sm disabled:opacity-60">
              Cancel
            </button>
          </div>
          <p className="text-xs text-muted-foreground">{hasChief === null ? "\u00a0" : hasChief ? "It sits under the chief." : "No chief is set yet, so it stands on its own."}
            {apart ? " It runs in an empty folder of its own and isn't given the chief's rules or your notes." : null}</p>
        </form>
      </div>
    </div>
  );
}
