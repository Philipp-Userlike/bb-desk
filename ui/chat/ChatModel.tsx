// The model the open chat runs on, small under its title. Read again when the chat starts or ends a turn: the user can change it for the next message.
import { useEffect, useState } from "react";
import type { ChatModelName } from "../../src/chat-model.js";
import { errText, useDeskRpc, withTimeout } from "../data.js";

export function ChatModel({ threadId, status }: { threadId: string; status: string | undefined }) {
  const rpc = useDeskRpc();
  const [is, setIs] = useState<{ id: string; m: ChatModelName | null } | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    withTimeout(rpc.call("chatModel", { threadId }) as Promise<ChatModelName | null>, 20_000, "reading the chat's model").then(
      (m) => alive && (setIs({ id: threadId, m }), setError(null)),
      (e) => alive && setError(errText(e)),
    );
    return () => {
      alive = false;
    };
  }, [threadId, status, rpc]);
  const m = is?.id === threadId ? is.m : undefined;
  // The line keeps its height while it is read, so the title doesn't jump.
  return (
    <span className="block truncate text-[11px] leading-[13px] text-muted-foreground" title={error ?? undefined}>
      {m ? [m.model, m.reasoning].filter(Boolean).join(" · ") : error ? "model couldn't be read" : "\u00a0"}
    </span>
  );
}
