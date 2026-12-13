// desk.py and the dashboard have to read a board the same way.  DESKS=<folder> compares every Kanban.md under it.
const test = require("node:test"), assert = require("node:assert"), fs = require("fs"), path = require("path"), Module = require("module");
const { execFileSync } = require("child_process");
const load = Module._load, C = class {};
Module._load = function (n, ...r) { return n === "obsidian" ? { Plugin: C, ItemView: C, PluginSettingTab: C, Modal: C, FuzzySuggestModal: C, TFile: C, Menu: C } : load.call(this, n, ...r); };
const { core } = require("../obsidian-plugin/project-dashboard/main.js");
const tool = path.join(__dirname, "../skills/project-desk/desk.py");
const py = `import json,sys; sys.path.insert(0, ${JSON.stringify(path.dirname(tool))}); import desk
def walk(ts): return [[t.label, t.line, t.end, t.done, walk(t.children)] for t in ts]
print(json.dumps([[l.name, l.kind, walk(l.roots)] for l in desk.parse_board(desk.read(sys.argv[1]))]))`;
const find = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() && !e.name.startsWith(".") ? find(path.join(d, e.name)) : e.name === "Kanban.md" ? [path.join(d, e.name)] : []));
const odd = ["## Yapılıyor", "", "- [x] **İŞ #1:** a", "    - [ ] four spaces", "      a note", "\t- [X] done (aside) — tail", "* [ ] star. Second sentence", "- [ ] **Done when:** never", "- [ ] **A · Group**",
  "- [ ] [[Page|shown]] `code` **b**", "plain line", "\t- [ ] orphan", "## 1. Two; three", "- [ ] " + "long ".repeat(30), "## Later", "- [-] dropped", "%% kanban:settings", "- [ ] not a task"].join("\n");
test("the same tree from the same file", () => {
  const tmp = path.join(fs.mkdtempSync(path.join(require("os").tmpdir(), "board-")), "Kanban.md");
  fs.writeFileSync(tmp, odd);
  for (const f of [tmp, ...find(process.env.DESKS || path.join(__dirname, "../examples"))]) {
    const tree = (ts) => ts.map((n) => [n.label, n.line, n.end, n.done, tree(n.children)]);
    const js = core.parseBoard(fs.readFileSync(f, "utf8")).map((l) => [l.name, l.kind, tree(l.roots)]);
    assert.deepEqual(JSON.parse(execFileSync("python3", ["-c", py, f], { encoding: "utf8", maxBuffer: 1 << 26 })), js, f);
  }
  fs.rmSync(path.dirname(tmp), { recursive: true });
});
