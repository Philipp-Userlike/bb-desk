// Which provider and model a chat runs on: what "+" starts with when the user chooses nothing, and the name shown over an open chat.
import type { BbPluginApi } from "@get-bb/plugin-sdk";
import type { Apart } from "./apart.js";
import type { Settings } from "./desk.js";

/** What the user picks in bb's own picker, sent on to bb as it is. */
export type Pick = { providerId: string; model: string; reasoningLevel: string; serviceTier?: string };
/** `environmentId`: the chief's folder, some providers list their models by folder. `apart`: see Settings.apart. */
export type ChatDefaults = { pick: Pick; environmentId: string | null; apart: Apart };
export type ChatModelName = { model: string; reasoning: string | null };

type Sdk = BbPluginApi["sdk"];
const read = async (sdk: Sdk, providerId: string, environmentId: string | null, selectedModel?: string) => {
  const q = { providerId, preferCached: true, ...(selectedModel ? { selectedModel } : {}) };
  const r = await sdk.providers.models(environmentId ? { ...q, environmentId } : q);
  return { ...r, all: [...r.models, ...r.selectedOnlyModels] };
};

/** The same choice bb makes for a chat started without one: Desk's settings first, then what the project used last, then the provider's own default. */
export async function chatDefault(sdk: Sdk, s: Settings, at: { projectId: string; environmentId: string | null }): Promise<Pick> {
  const last = s.childProvider && s.childModel && s.childReasoning ? null : await sdk.projects.defaultExecutionOptions({ projectId: at.projectId });
  const providerId = s.childProvider || last?.providerId || (await sdk.providers.list()).find((p) => p.available)?.id;
  if (!providerId) throw new Error("bb has no provider that is set up");
  const same = last?.providerId === providerId ? last : null;
  let model = s.childModel || same?.model;
  let reasoningLevel = s.childReasoning || same?.reasoningLevel;
  if (!model || !reasoningLevel) {
    const c = await read(sdk, providerId, at.environmentId, model);
    const m = model ? c.all.find((x) => x.model === model || x.id === model) : (c.models.find((x) => x.isDefault) ?? c.models[0]);
    if (!m && !model) throw new Error(c.modelLoadError?.detail ?? `${providerId} lists no models`);
    model ??= m!.model;
    reasoningLevel ??= m?.defaultReasoningEffort ?? "medium";
  }
  const serviceTier = s.childTier || same?.serviceTier;
  return { providerId, model, reasoningLevel, ...(serviceTier ? { serviceTier } : {}) };
}

/** The model a chat runs on, by the name bb's picker shows for it (its id, if the provider doesn't list it any more); null: nothing was sent in it yet. */
export async function chatModelName(sdk: Sdk, threadId: string): Promise<ChatModelName | null> {
  const [t, o] = await Promise.all([sdk.threads.get({ threadId }), sdk.threads.defaultExecutionOptions({ threadId })]);
  if (!o) return null;
  const { providerId } = ("thread" in t ? t.thread : t) as { providerId: string };
  const c = await read(sdk, providerId, null, o.model).catch(() => null);
  const m = c?.all.find((x) => x.model === o.model || x.id === o.model);
  const level = c?.providers.find((p) => p.id === providerId)?.reasoningLevels?.find((l) => l.id === o.reasoningLevel)?.label ?? o.reasoningLevel;
  return { model: m?.displayName ?? o.model, reasoning: m && m.supportedReasoningEfforts.length === 0 ? null : level };
}
