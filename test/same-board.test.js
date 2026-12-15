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

test("the same lanes and dates in every language", () => {
  const lanes = ["In Arbeit", "Erledigt", "Später", "En curso", "Hecho", "Más tarde", "En cours", "Terminé", "Plus tard", "Em andamento", "Concluído", "Mais tarde", "进行中", "已完成", "以后", "作業中", "完了", "後で"];
  const dates = ["16. November 2026", "16 de noviembre de 2026", "16 novembre 2026", "16 de novembro de 2026", "2026年11月16日", "16 Kasım 2026", "16 November 2026", "2026-11-16", "1er août 2026", "3. März 2026"];
  const js = [lanes.map(core.laneKind), dates.map(core.headingDate)];
  assert.deepEqual(js[0], lanes.map((_, i) => ["doing", "done", "parked"][i % 3]));
  assert.deepEqual(js[1], [...Array(8).fill("2026-11-16"), "2026-08-01", "2026-03-03"]);
  const ask = `import json,sys; sys.path.insert(0, ${JSON.stringify(path.dirname(tool))}); import desk
lanes, dates = json.loads(sys.argv[1]); print(json.dumps([[desk.Lane(x, 0).kind for x in lanes], [desk.heading_day(x) for x in dates]]))`;
  assert.deepEqual(JSON.parse(execFileSync("python3", ["-c", ask, JSON.stringify([lanes, dates])], { encoding: "utf8" })), js);
});
