// The user's own text for their agents (setting agentNotes): added after Desk's own, so what is personal stays in a
// file of theirs and Desk stays the same for everyone.
import { readFileSync, statSync } from "node:fs";
import type { Store } from "./store.js";

export class OwnWords {
  private kept: { file: string; mtime: number; text: string } | null = null;
  constructor(private store: Store, private file: () => string) {}
  /** What to add, "" for nothing. Read again when the file changed. Unreadable: the last good text stays, and the user sees why. */
  text(): string {
    const file = this.file().trim();
    if (!file) return this.store.resolve("agent-notes"), "";
    try {
      const mtime = statSync(file).mtimeMs;
      if (this.kept?.file !== file || this.kept.mtime !== mtime) this.kept = { file, mtime, text: readFileSync(file, "utf8").trim() };
      this.store.resolve("agent-notes");
    } catch (e) {
      const had = this.kept?.file === file;
      this.store.problem("agent-notes", "Your own words for your agents couldn't be read", `${file}: ${(e as Error).message}\n${had ? "Agents still get the last text that could be read." : "Agents are told only Desk's own text."} The file is named in Desk's settings.`);
      if (!had) return "";
    }
    return this.kept?.text ? `\n\n### From the user\n${this.kept.text}` : "";
  }
}
