// node --test  (no dependencies)
const test = require("node:test");
const assert = require("node:assert");
const Module = require("node:module");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

globalThis.window ??= globalThis; // Obsidian runs in a browser window
const load = Module._load;
Module._load = function (name, ...rest) {
  if (name !== "obsidian") return load.call(this, name, ...rest);
  const C = class {};
  return { Plugin: C, ItemView: C, PluginSettingTab: C, Modal: C, FuzzySuggestModal: C, TFile: C, Menu: C };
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

const { moveTask, nudgeTask, removeTask, setUrgent, setTargetDate, promptFor, estimateOlder, guessSpans, feedLine } = core;
const labels = (text) => parseBoard(text).map((l) => { const f = (ns) => ns.map((n) => (n.children.length ? [n.label, f(n.children)] : n.label)); return f(l.roots); });

test("moving a task takes everything under it along", () => {
  const b = moveTask(BOARD, find(BOARD, "Read-only page"), find(BOARD, "Meal plans"), "inside");
  assert.deepEqual(labels(b), [[["Share link", ["Token in the URL", "Expiry"]]], ["Audit"], [["Meal plans", [["Read-only page", ["Hide the edit button"]]]]]]);
  assert.equal(notesText(find(b, "Read-only page")), "Why: guests must not edit.");
  assert.equal(moveTask(b, find(b, "Read-only page"), find(b, "Token in the URL"), "after"), BOARD);
});

test("moving before, first and to the top of a lane", () => {
  let b = moveTask(BOARD, find(BOARD, "Expiry"), find(BOARD, "Token in the URL"), "before");
  assert.deepEqual(find(b, "Share link").children.map((c) => c.label), ["Expiry", "Token in the URL", "Read-only page"]);
  b = moveTask(BOARD, find(BOARD, "Meal plans"), find(BOARD, "Share link"), "first");
  assert.equal(find(b, "Share link").children[0].label, "Meal plans");
  b = moveTask(BOARD, find(BOARD, "Expiry"), { lane: "1. Security" });
  assert.deepEqual(labels(b)[1], ["Expiry", "Audit"]);
  assert.equal(parseBoard(b)[1].doneWhen, "0 known holes");
  const empty = BOARD.replace("- [ ] Meal plans\n", "");
  assert.deepEqual(labels(moveTask(empty, find(empty, "Expiry"), { lane: "Later" }))[2], ["Expiry"]);
});

test("a task cannot move under itself, and open work reopens its new parent", () => {
  assert.throws(() => moveTask(BOARD, find(BOARD, "Share link"), find(BOARD, "Expiry"), "inside"));
  const b = moveTask(BOARD, find(BOARD, "Expiry"), find(BOARD, "Audit"), "inside");
  assert.equal(find(b, "Audit").checked, false);
});

test("no task is lost or changed whatever is moved wherever", () => {
  const nodes = allNodes(parseBoard(BOARD)), words = (s) => s.split("\n").map((l) => l.trim().replace(/^- \[.\]/, "").replace(/ → ✅ \d{4}.*/, "")).filter(Boolean).sort().join("\n");
  for (const a of nodes) for (const to of nodes) for (const pos of ["before", "after", "inside", "first"]) {
    let b; try { b = moveTask(BOARD, a, to, pos); } catch (_) { continue; }
    assert.equal(words(b), words(BOARD), `${a.label} ${pos} ${to.label}`);
    assert.equal(allNodes(parseBoard(b)).length, nodes.length);
  }
});

test("nudge, delete, urgent", () => {
  const up = nudgeTask(BOARD, find(BOARD, "Expiry"), -1);
  assert.deepEqual(find(up, "Share link").children.map((c) => c.label), ["Token in the URL", "Expiry", "Read-only page"]);
  assert.equal(nudgeTask(up, find(up, "Expiry"), 1), BOARD);
  assert.equal(nudgeTask(BOARD, find(BOARD, "Expiry"), 1), BOARD);
  assert.equal(allNodes(parseBoard(removeTask(BOARD, find(BOARD, "Read-only page")))).length, 5);
  const u = setUrgent(BOARD, find(BOARD, "Expiry"), true);
  assert.ok(find(u, "Expiry").urgent);
  assert.equal(setUrgent(u, find(u, "Expiry"), false), BOARD);
});

test("target date in both languages", () => {
  const en = "# A\n\n```desk\ntitle: A\nend: 2026-01-01\n```\ntext\n", tr = "```pano\nbaslik: A\n```\n";
  assert.equal(setTargetDate(en, "2026-02-03"), en.replace("2026-01-01", "2026-02-03"));
  assert.equal(setTargetDate(en, ""), en.replace("end: 2026-01-01\n", ""));
  assert.equal(setTargetDate(tr, "2026-02-03"), "```pano\nbaslik: A\nbitis: 2026-02-03\n```\n");
});

test("a task as a message for Claude", () => {
  const p = promptFor({ title: "Box", repo: "/c/box", kanban: "P/Kanban.md", worklog: "P/Worklog.md" }, find(BOARD, "Read-only page"), "/v");
  assert.match(p, /"Box".*Read-only page/); assert.match(p, /guests must not edit/); assert.match(p, /- Hide the edit button/); assert.match(p, /\/v\/P\/Kanban\.md/);
});

test("waiting for its own background job counts, waiting for the person does not", () => {
  const at = (s) => new Date(1.8e12 + s * 1000).toISOString();
  const run = (text) => { const st = { sp: {} }; for (const [s, type, content] of [[0, "user", "go"], [60, "assistant", []], [660, "user", text], [700, "assistant", []]]) feedLine(st, JSON.stringify({ type, timestamp: at(s), message: { content } }), () => null); return st.sp["?"].reduce((a, [x, y]) => a + y - x, 0); };
  assert.equal(run("<task-notification>done"), 700);
  assert.equal(run("thanks, next"), 100);
});

test("older days are estimated from messages and commits, scaled by the measured days", () => {
  const day = (d, h) => Date.parse(`2026-03-0${d}T${String(h).padStart(2, "0")}:00`) / 1000;
  const P = [{ key: "A", names: ["Alpha"], since: 0 }, { key: "B", names: ["Beta"], since: 0 }];
  const prompts = [], commits = [], sp = [];
  for (const d of [1, 2, 3, 4, 5, 6, 7, 8, 9]) for (let h = 9; h < 17; h++) { prompts.push({ at: day(d, h), session: `s${d}`, text: h === 9 ? "alpha: go" : "go on", cwd: "" }); if (d > 1) sp.push([day(d, h), day(d, h) + 450]); }
  prompts.push({ at: day(1, 20), session: "x", text: "weather?", cwd: "" });
  const est = estimateOlder(prompts, commits, P, { files: { f: { sp: { A: sp } } } });
  assert.equal(est.before, "2026-03-02");
  assert.deepEqual(Object.keys(est.keys.A), ["2026-03-01"]);
  assert.deepEqual(est.keys.B, {});
  // 7 stretches of 15 min and a last one of 5 min were guessed, the measured ones are half as long
  assert.ok(Math.abs(est.keys.A["2026-03-01"] - 3600) < 120, String(est.keys.A["2026-03-01"]));
  assert.deepEqual(guessSpans([{ at: 0, session: "q", text: "go", cwd: "" }], [{ at: 3000, key: "B" }], P), { B: [[0, 3000]] });
});

test("an entry with its own date belongs to that day", () => {
  const d = core.entriesByDay(parseWorklog("## 7 November 2026\n- a\n- 2026-11-09 · **b** done\n## 9 November 2026\n- c"));
  assert.deepEqual(d.map(([day, e]) => [day, e.map((x) => x.text)]), [["2026-11-09", ["b done", "c"]], ["2026-11-07", ["a"]]]);
});

test("a new project has every note", () => {
  assert.deepEqual(Object.keys(core.deskFiles({ name: "A", goal: "g" })), ["Desk.md", "Kanban.md", "Worklog.md", "Decisions.md", "Later.md", "Notes.md"]);
});

test("work: close traces join, another project in between keeps them apart, a lone commit brings an hour", () => {
  const { workSpans } = core, h = 3600;
  const total = (w, k) => w[k].reduce((a, [x, y]) => a + y - x, 0) / h;
  assert.equal(total(workSpans({}, [{ at: 100 * h, key: "A" }]), "A"), 1);
  assert.equal(total(workSpans({ A: [[100 * h, 101 * h]] }, [{ at: 102 * h, key: "A" }]), "A"), 2); // coding went on for an hour after Claude
  const two = workSpans({ A: [[100 * h, 101 * h], [102 * h, 103 * h]], B: [[101.2 * h, 101.8 * h]] }, []);
  assert.equal(total(two, "A"), 2); // the hour in between belonged to B
  assert.equal(total(workSpans({ A: [[100 * h, 101 * h]] }, [{ at: 110 * h, key: "A" }]), "A"), 2);
  assert.equal(total(workSpans({ B: [[100 * h, 101 * h]] }, [{ at: 101.5 * h, key: "A" }]), "A"), 0.5); // its hour cannot reach into work on B
});

test("hours added by hand, and the size of the grid", () => {
  const tr = "```pano\nbaslik: A\n```\n";
  assert.equal(core.setDeskKey(tr, ["extra", "ekstra"], "40"), "```pano\nbaslik: A\nekstra: 40\n```\n");
  for (const [w, h] of [[300, 100], [700, 130], [1400, 300]]) { const g = core.gridSize(w, h, "2026-05-18"); assert.ok(40 + g.weeks * (g.cell + 3) <= w + 3 && g.weeks >= 8 && g.weeks <= 53, JSON.stringify([w, h, g])); }
});

test("today: a tag on the line, gone from the label and the details, first in line", () => {
  const b = "## Doing\n\n- [ ] **A:** one\n- [ ] **B:** two #urgent\n\t- [ ] C\n";
  const at = (s, l) => allNodes(parseBoard(s)).find((n) => n.label === l);
  const on = core.setToday(b, at(b, "C"), true);
  assert.match(on, /\t- \[ \] C #today\n/);
  assert.equal(at(on, "C").today, true);
  assert.equal(core.setToday(on, at(on, "C"), true), on); // twice is the same
  assert.equal(core.setToday(on, at(on, "C"), false), b);
  const a = core.setToday(b, at(b, "A"), true);
  assert.equal(summarize(parseBoard(a)).ready[0].label, "A");
  assert.equal(core.bodyText(at(a, "A")), "one");
  assert.equal(at("## Doing\n- [ ] x #bugünkü\n", "x #bugünkü").today, false);
});

test("several tasks at once: subtasks before parents, all or nothing", () => {
  const b = "## Doing\n\n- [ ] A\n\t- [ ] A1\n\t- [ ] A2\n- [ ] B\n\tnote\n- [ ] C\n";
  const n = (s, ...l) => allNodes(parseBoard(s)).filter((x) => l.includes(x.label));
  const all = core.editMany(b, n(b, "A", "A1", "A2"), (s, x) => setChecked(s, x, true));
  assert.equal((all.match(/\[x\]/g) || []).length, 3);
  assert.throws(() => core.editMany(b, n(b, "A", "A1"), (s, x) => setChecked(s, x, true)));
  const gone = core.editMany(b, core.topOf(n(b, "A", "A1", "C")), core.removeTask);
  assert.equal(gone, "## Doing\n\n- [ ] B\n\tnote\n");
});

test("decisions: found in lists and tables, not in quotes, and approving changes only those words", () => {
  const tr = `# Kararlar
| Tarih | Karar | Neden | Kim |
|---|---|---|---|
| 2026-12-13 | K1-K7: ağaç Kanban'da | Planda | Claude kararı, Ayşe onaylayacak |
- Yolda çıkanlar "Claude kararı, Ayşe onaylayacak" diye yazılır.
- **Claude kararı, Ayşe onaylayacak — teslim raporu:** ayrı belge açılmadı.
- **2026-12-13 · Claude kararı, Ayşe onaylayacak** (kod yazılırken):
	- Birinci madde.
	- İkinci madde.
- **K5 · Claude önerisi, Can Abi onaylayacak:** başkasının.
- **2026-12-12 · Claude kararı, ✅ Ayşe onayladı:** bitti.
`;
  const d = core.parseDecisions(tr);
  assert.deepEqual(d.map((x) => x.text), ["K1-K7: ağaç Kanban'da · Planda", "**teslim raporu:** ayrı belge açılmadı.", "Birinci madde."]);
  assert.equal(d[2].more.length, 1);
  assert.equal(d[0].date, "2026-12-13");
  const after = core.approveDecision(tr, d[0]).split("\n"), before = tr.split("\n");
  assert.deepEqual(after.filter((l, i) => l !== before[i]).map((l) => l.replace(/\d{4}-\d{2}-\d{2} \|$/, "D |")), ["| 2026-12-13 | K1-K7: ağaç Kanban'da | Planda | Claude kararı, Ayşe onayladı ✅ D |"]);
  assert.equal(core.parseDecisions(after.join("\n")).length, 2);
  const en = core.parseDecisions("- Links live 30 days. Claude's call, for the user to confirm\n- Say \"Claude's call, for the user to confirm\" there.\n");
  assert.equal(en.length, 1);
  assert.match(en[0].text, /^Links live 30 days/);
  assert.match(core.approveDecision(en[0].raw, { ...en[0], line: 0 }), /confirmed by the user ✅ \d{4}/);
});

test("decisions: a reply stays with its decision, is not waiting any more and never asks again", () => {
  const tr = "| Tarih | Karar | Kim |\n|---|---|---|\n| 2026-12-13 | Süre 30 gün | Claude kararı, Ayşe onaylayacak |\n- **Claude kararı, Ayşe onaylayacak — rapor:** açılmadı.\n\t- Neden: kısa.\n";
  const [row, item] = core.parseDecisions(tr);
  const a = core.replyDecision(tr, row, "Olmaz,\n7 gün | $& Ayşe onaylayacak ");
  assert.match(a.split("\n")[2], /^\| 2026-12-13 \| Süre 30 gün \| Claude kararı, Ayşe cevap yazdı 💬 \d{4}-\d\d-\d\d: Olmaz, 7 gün \\\| \$& Ayşe onaylayacak \|$/);
  assert.equal(core.parseDecisions(a).length, 1);
  const b = core.replyDecision(tr, item, "Ayşe onaylayacak deme");
  assert.match(b.split("\n")[3], /^- \*\*Claude kararı, Ayşe cevap yazdı 💬 \d{4}-\d\d-\d\d — rapor:\*\* açılmadı\.$/);
  assert.deepEqual(b.split("\n").slice(4), ["\t- 💬 Ayşe onaylayacak deme", "\t- Neden: kısa.", ""]);
  assert.equal(core.parseDecisions(b).length, 1);
  assert.equal(core.replyDecision(tr, row, "  "), tr);
  assert.throws(() => core.replyDecision(a, row, "x"));
  const en = "- Links live 30 days. Claude's call, for the user to confirm\n";
  assert.match(core.replyDecision(en, core.parseDecisions(en)[0], "7 days"), /Claude's call, answered by the user 💬 \d{4}-\d\d-\d\d\n\t- 💬 7 days\n$/);
});

test("pace: a date only when open work shrinks and there is enough to go on", () => {
  const ago = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  const p = core.pace({ [ago(20)]: [0, 30], [ago(14)]: [10, 40] }, 30, 46);
  assert.deepEqual([p.days, p.finished, p.added], [14, 20, 6]);
  assert.equal(p.date, ago(-16)); // 16 open, one less a day
  assert.equal(core.pace({ [ago(14)]: [10, 20] }, 12, 30).date, null);
  assert.equal(core.pace({ [ago(3)]: [10, 20] }, 12, 20), null);
  assert.equal(core.pace({ [ago(14)]: [10, 20] }, 20, 20), null);
});

test("report and the message for several tasks", () => {
  const lanes = parseBoard("## Doing\n\n- [x] A\n- [ ] **B:** second thing\n\tSee the plan.\n- [ ] 🔵 C\n"), nodes = allNodes(lanes);
  const log = [{ entries: parseWorklog("## 2026-12-12\n- **Login works:** tested `abc1234`\n- Old style entry `abc1234`\n\n## 2026-11-01\n- Too old\n").flatMap((g) => g.entries) }];
  const row = { title: "Box", sum: summarize(lanes), work: { "2026-12-12": 7200, "2026-11-01": 9999 }, commits: { "2026-12-12": 3 }, log, yours: nodes.filter((n) => n.label.includes("C")) };
  const text = core.reportText([row], "2026-12-07", "2026-12-13");
  assert.match(text, /^# Box, 7 Dec – 13 December 2026/);
  assert.match(text, /about 2 h of work · 3 commits · 1 of 3 tasks done/);
  assert.match(text, /- 12 Dec: Login works\n/);
  assert.ok(text.includes("12 Dec: Old style entry\n") && !text.includes("abc1234") && !text.includes("Too old"));
  assert.match(text, /## Next\n\n- B\n/);
  const cfg = { title: "Box", repo: "/code/box", kanban: "Box/Kanban.md", worklog: "Box/Worklog.md", decisions: "Box/Decisions.md" };
  const m = core.promptForMany(cfg, nodes.filter((n) => !n.done), "/vault", true);
  assert.match(m, /do these 2 tasks in order/);
  assert.match(m, /1\. B \(Doing\)\n   second thing\n   See the plan\./);
  assert.ok(m.includes("/vault/Box/Decisions.md") && m.includes("I am away"));
  assert.ok(!core.promptForMany(cfg, nodes, "", false).includes("away"));
});

test("a commit under a worklog entry belongs to it", () => {
  const [d] = core.parseWorklog("## 2026-12-13\n\n- **A:** x `1111111`\n\t- Files (1): `a.js`\n\t- Commit: `2222222` later\n- B\n");
  assert.deepEqual(d.entries.map((e) => e.hashes), [["1111111", "2222222"], []]);
});

test("hours by hand for one day", () => {
  const days = core.parseLogged("2026-11-18 3, 2026-11-19 1.5, nonsense, 2026-11-20 0, 2026-11-21 99");
  assert.deepEqual(days, { "2026-11-18": 10800, "2026-11-19": 5400, "2026-11-21": 86400 });
  assert.equal(core.loggedText(days), "2026-11-18 3, 2026-11-19 1.5, 2026-11-21 24");
  assert.deepEqual(core.withLogged({ "2026-11-18": 80000, x: 1 }, days), { "2026-11-18": 86400, x: 1, "2026-11-19": 5400, "2026-11-21": 86400 });
  const tr = "```pano\nbaslik: A\nsaatler: 2026-11-18 3\n```\n";
  assert.equal(core.parseDeskBlock(tr).logged, "2026-11-18 3");
  assert.equal(core.setDeskKey(tr, ["logged", "saatler"], ""), "```pano\nbaslik: A\n```\n");
});

test("a saved plan is a small trace and takes nothing from other projects", () => {
  const { workSpans } = core, h = 3600;
  assert.deepEqual(workSpans({}, [{ at: 100 * h, key: "A", plan: true }]).A, [[100 * h - 900, 100 * h]]);
  const both = workSpans({ B: [[100 * h, 101 * h], [102 * h, 103 * h]] }, [{ at: 101.5 * h, key: "A", plan: true }]);
  assert.deepEqual(both.B, [[100 * h, 103 * h]]);
});

test("a row shows a few words", () => {
  assert.equal(core.brief("Password reset (asked by Ada)"), "Password reset");
  assert.equal(core.brief("Closed the last open hole: the token was never checked"), "Closed the last open hole");
  assert.equal(core.brief("Today: try it on the phone"), "Today: try it on the phone"); // one word says too little
  const long = core.brief("word ".repeat(40));
  assert.ok(long.length <= 59 && long.endsWith("word…"));
  assert.equal(core.entryTitle({ raw: "**Reset works:** by e-mail, tried twice `abc1234`" }), "Reset works");
});

test("work from before the worklog is counted once", () => {
  const old = parseWorklog("## 2026-05-18\n\n- **A** `abc1234`\n- **B**\n\n## 2026-05-20\n\n- **C**\n");
  const log = parseWorklog("## 2026-05-20\n\n- same day\n\n## 2026-05-21\n\n- new\n");
  assert.deepEqual(core.workDone(log, old, { done: 9 }), { n: 4, old: 3, now: 1 });
  assert.deepEqual(core.workDone(log, [], { done: 9 }), { n: 9 });
  assert.deepEqual(core.counted({ done: 9, total: 12 }, { n: 4, old: 3 }), { done: 4, total: 7 });
  assert.deepEqual(core.counted({ done: 9, total: 12 }, { n: 9 }), { done: 9, total: 12 });
});

test("the manifest in the root is the one of the dashboard, and every version is the same", () => {
  const read = (...p) => fs.readFileSync(path.join(__dirname, "..", ...p), "utf8");
  const manifest = read("obsidian-plugin", "project-dashboard", "manifest.json"), { version } = JSON.parse(manifest);
  assert.equal(read("manifest.json"), manifest);
  assert.equal(JSON.parse(read(".claude-plugin", "plugin.json")).version, version);
  assert.equal(read("CHANGELOG.md").match(/^## (\S+)/m)[1], version);
});

test("every language has every text, with the same blanks", () => {
  const { TEXT, LANGUAGES } = core, blanks = (s) => (s.match(/\{\w+\}/g) || []).sort().join();
  assert.deepEqual(Object.keys(TEXT).sort(), Object.keys(LANGUAGES).sort());
  for (const l in TEXT) {
    assert.deepEqual(Object.keys(TEXT[l]), Object.keys(TEXT.en), l);
    for (const k in TEXT.en) assert.equal(blanks(TEXT[l][k]), blanks(TEXT.en[k]), `${l}.${k}`);
    const keys = (x) => x.keys.split("~").map((line) => line.split("|").length);
    assert.deepEqual(keys(TEXT[l]), keys(TEXT.en), `${l}.keys`);
  }
});

test("a month name means the same month in every language", () => {
  const { MONTHS, MONTHS_LONG, LANGUAGES } = core, seen = new Map();
  for (const l in LANGUAGES) for (const names of [MONTHS[l], MONTHS_LONG[l]]) names.forEach((n, i) => { const k = n.toLowerCase(); assert.equal(seen.get(k) ?? i, i, `${l} ${n}`); seen.set(k, i); });
});

test("a project made in another language gets the English notes the skill reads", () => {
  const Plugin = require("../obsidian-plugin/project-dashboard/main.js"), speak = (l) => Plugin.prototype.setLanguage.call({ settings: { language: l } });
  const had = globalThis.localStorage;
  globalThis.localStorage = { getItem: () => null };
  try {
    speak("ja");
    const files = core.deskFiles({ name: "A", goal: "b" });
    assert.ok(files["Desk.md"] && /## Doing/.test(files["Kanban.md"]));
    assert.match(files["Worklog.md"], /^## \d{1,2} [A-Z][a-z]+ \d{4}$/m);
  } finally { speak("en"); globalThis.localStorage = had; }
});
