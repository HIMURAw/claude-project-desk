// node --test  (no dependencies)
const test = require("node:test");
const assert = require("node:assert");
const Module = require("node:module");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const load = Module._load;
Module._load = function (name, ...rest) {
  if (name !== "obsidian") return load.call(this, name, ...rest);
  const C = class {};
  return { Plugin: C, ItemView: C, PluginSettingTab: C, Modal: C, TFile: C };
};
const { core } = require("../obsidian-plugin/project-dashboard/main.js");
const { parseBoard, summarize, allNodes, setChecked, addChild, addRoot, editTask, notesText, parseWorklog, scanTranscripts, hoursPerDay } = core;

const BOARD = `---

kanban-plugin: board

---

## Doing

- [ ] **Share link:** opens without an account
	- [x] Token in the URL → ✅ \`abc1234\`
	- [ ] Read-only page
		- [ ] Hide the edit button
		Why: guests must not edit.
	- [ ] Expiry

## 1. Security

- [ ] **Done when:** 0 known holes
- [x] **Audit:** clean

## Later

- [ ] Meal plans

%% kanban:settings
\`\`\`
{"kanban-plugin":"board"}
\`\`\`
%%
`;
const find = (text, label) => allNodes(parseBoard(text)).find((n) => n.label === label);

test("reads nested tasks, notes and lanes", () => {
  const lanes = parseBoard(BOARD);
  assert.deepEqual(lanes.map((l) => l.kind), ["doing", "category", "parked"]);
  assert.equal(lanes[1].doneWhen, "0 known holes");
  const share = find(BOARD, "Share link");
  assert.equal(share.children.length, 3);
  assert.deepEqual(share.openChildren.map((c) => c.label), ["Read-only page", "Expiry"]);
  assert.equal(notesText(find(BOARD, "Read-only page")), "Why: guests must not edit.");
  const s = summarize(lanes);
  assert.deepEqual([s.done, s.total, s.parked], [2, 6, 1]);
  assert.deepEqual(s.ready.map((n) => n.label), ["Hide the edit button", "Expiry"]);
});

test("a task with open work under it cannot be ticked", () => {
  assert.throws(() => setChecked(BOARD, find(BOARD, "Share link"), true), /Read-only page, Expiry/);
  let b = setChecked(BOARD, find(BOARD, "Hide the edit button"), true);
  b = setChecked(b, find(b, "Read-only page"), true);
  b = setChecked(b, find(b, "Expiry"), true);
  b = setChecked(b, find(b, "Share link"), true);
  assert.ok(find(b, "Share link").done);
});

test("ticked by hand over open work does not count as done", () => {
  const b = BOARD.replace("- [ ] **Share link", "- [x] **Share link");
  assert.equal(find(b, "Share link").done, false);
});

test("reopening or adding work under a finished task reopens it", () => {
  let b = BOARD;
  for (const l of ["Hide the edit button", "Read-only page", "Expiry", "Share link"]) b = setChecked(b, find(b, l), true);
  assert.equal(find(addChild(b, find(b, "Read-only page"), "Print view"), "Share link").checked, false);
  const again = setChecked(b, find(b, "Expiry"), false);
  assert.equal(find(again, "Share link").checked, false);
  assert.ok(!/Expiry → ✅/.test(again));
});

test("tick and untick gives the file back byte for byte", () => {
  const on = setChecked(BOARD, find(BOARD, "Expiry"), true);
  assert.equal(setChecked(on, find(on, "Expiry"), false), BOARD);
});

test("a subtask goes to the end of its parent, a new task to the end of its lane", () => {
  const lines = addChild(BOARD, find(BOARD, "Read-only page"), "Second").split("\n");
  assert.equal(lines[lines.indexOf("\t\tWhy: guests must not edit.") + 1], "\t\t- [ ] Second");
  const b = addRoot(BOARD, "1. Security", "Rate limit");
  assert.ok(b.includes("- [x] **Audit:** clean\n- [ ] Rate limit\n"));
  const empty = addRoot("## Doing\n\n## Done\n", "Doing", "First");
  assert.equal(parseBoard(empty)[0].roots[0].label, "First");
});

test("editing keeps subtasks and never turns notes into subtasks", () => {
  const b = editTask(BOARD, find(BOARD, "Read-only page"), "Guest page", "Line one\n- [ ] sneaky");
  const n = find(b, "Guest page");
  assert.equal(n.children.length, 1);
  assert.equal(notesText(n), "Line one\n- sneaky");
});

test("refuses to write when the task is no longer there", () => {
  const ref = find(BOARD, "Expiry");
  assert.throws(() => setChecked(BOARD.replace("Expiry", "Expires"), ref, true), /changed/);
  assert.equal(find(setChecked("\n\n" + BOARD, ref, true), "Expiry").done, true); // moved, still found
});

test("worklog dates in both languages", () => {
  const d = parseWorklog("## 7 November 2026\n- a `abc1234`\n## 8 Kasım 2026\n- b\n## 2026-11-09\n- c");
  assert.deepEqual(d.map((x) => x.date), ["2026-11-07", "2026-11-08", "2026-11-09"]);
  assert.deepEqual(d[0].entries[0].hashes, ["abc1234"]);
});

test("hours: answers count, waiting for the person does not, side by side counts once", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pd-"));
  const at = (min) => new Date(new Date(2026, 10, 7, 12, 0).getTime() + min * 60e3).toISOString();
  const user = (min) => JSON.stringify({ type: "user", timestamp: at(min), cwd: "/v", message: { content: "go" } });
  const tool = (min, p) => JSON.stringify({ type: "assistant", timestamp: at(min), cwd: "/v", message: { content: [{ type: "tool_use", input: { file_path: p } }] } });
  const result = (min) => JSON.stringify({ type: "user", timestamp: at(min), cwd: "/v", message: { content: [{ type: "tool_result" }] } });
  const projects = [{ key: "D/A", folder: "D/A", repo: "/code/a" }, { key: "D/B", folder: "D/B", repo: "/code/b" }];
  const one = path.join(dir, "one.jsonl");
  // 2 min on A, 60 min of waiting for the person, 5 min on B, 3 min in a repo that is no project
  fs.writeFileSync(one, [user(0), tool(1, "/code/a/x.js"), result(2), user(62), tool(64, "/v/D/B/Kanban.md"), result(67), tool(70, "/code/ab/x.js")].join("\n") + "\n");
  fs.writeFileSync(path.join(dir, "two.jsonl"), [user(0), tool(2, "/code/a/y.js")].join("\n") + "\n");
  const store = { v: 1, files: {} };
  const sum = (k) => Object.values(hoursPerDay(store, k)).reduce((a, b) => a + b, 0) / 60;
  assert.equal(await scanTranscripts(dir, projects, "/v", store), true);
  assert.deepEqual([sum("D/A"), sum("D/B"), sum(null)], [2, 5, 7]);
  assert.equal(await scanTranscripts(dir, projects, "/v", store), false);
  // a half-written line waits for its end; a deleted transcript keeps its hours
  const last = tool(74, "/code/a/z.js");
  fs.appendFileSync(one, user(72) + "\n" + last.slice(0, 20));
  await scanTranscripts(dir, projects, "/v", store);
  assert.equal(sum("D/A"), 2);
  fs.appendFileSync(one, last.slice(20) + "\n");
  await scanTranscripts(dir, projects, "/v", store);
  assert.equal(sum("D/A"), 4);
  fs.rmSync(dir, { recursive: true });
  await scanTranscripts(dir, projects, "/v", store);
  assert.equal(sum("D/A"), 4);
});
