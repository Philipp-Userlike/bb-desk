// The user's own text for their agents: added when it is there, never lost silently when it can't be read.
import { mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { afterAll, expect, it } from "vitest";
import { OwnWords } from "../src/own-words";
import { Store } from "../src/store";

const d = mkdtempSync(join(tmpdir(), "desk-words-"));
afterAll(() => rmSync(d, { recursive: true, force: true }));
it("adds the file's text, follows changes, and says when it can't be read", () => {
  const store = new Store(new Database(":memory:")), f = join(d, "me.md");
  let file = "";
  const w = new OwnWords(store, () => file), open = () => store.problems().map((p) => p.detail).join("\n");
  expect(w.text()).toBe("");
  file = f;
  expect(w.text()).toBe("");
  expect(open()).toMatch(/me\.md.*ENOENT[\s\S]*only Desk's own text/);
  writeFileSync(f, "Call me Kim.\n");
  expect(w.text()).toBe("\n\n### From the user\nCall me Kim.");
  expect(open()).toBe("");
  writeFileSync(f, "Call me Jo.");
  utimesSync(f, 5, 5);
  expect(w.text()).toContain("Jo");
  rmSync(f);
  expect(w.text()).toContain("Jo");
  expect(open()).toMatch(/last text that could be read/);
  file = "";
  expect(w.text()).toBe("");
  expect(open()).toBe("");
});
