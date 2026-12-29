// Which chats start apart: in an empty folder of their own, without the chief's rules and the user's own words. Said per provider, with the models that are trusted like all others.
export type Apart = { provider: string; mode: string; trusted: string[] }[];

/** The setting: one per line, "provider id | permission mode | trusted models, separated by commas"; the last two may be missing. */
export const readApart = (setting: string): Apart =>
  setting
    .split("\n")
    .map((l) => l.split("|").map((x) => x.trim()))
    .filter(([provider]) => provider)
    .map(([provider, mode, trusted]) => ({ provider: provider!, mode: mode ?? "", trusted: (trusted ?? "").split(",").map((m) => m.trim()).filter(Boolean) }));

/** The rule for this chat, or undefined: it starts like all others. A model that isn't named in full is not trusted. */
export const apartFor = (apart: Apart, provider: string, model: string) => apart.find((a) => a.provider === provider && !a.trusted.includes(model));
