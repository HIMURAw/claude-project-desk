/* Project Dashboard:
   Progress dashboards for your projects, built from a Kanban board, a work log,
   a status table and git history. Quick task add, plus every project on one screen.

   Project discovery: every note named "Desk.md" (alias "Masa.md") that contains a
   ```desk block (aliases ```pano, ```project-dashboard) is a project. Kanban.md and
   Worklog.md (alias "İş Defteri.md") are looked up in the same folder.

   Block keys (Turkish aliases in parentheses):
     title (baslik), subtitle (alt), tag (etiket), repo, start (baslangic, YYYY-MM-DD),
     end (bitis), measure (olcu), note (not), days (gun)

   Kanban conventions (Turkish aliases in parentheses):
     "## Doing" (Yapılıyor)        lane for work in progress
     "## Done" (Bitti)             lane for finished work
     lanes containing "later" or "parked" (sonrası, park) are not counted in progress
     "## 1. Name"                  numbered lanes are categories
     "- [ ] **Done when:** ..." (**Bitti ölçüsü:**) first item of a lane: the definition
                                   of done for that category, not a task
     urgent tasks: #urgent, ⚠️ (#acil, the word "acil")

   Nothing existing is ever rewritten: adding a task only appends one new item under
   the chosen Kanban lane. */

const { Plugin, ItemView, PluginSettingTab, Setting, TFile, debounce, Notice } = require("obsidian");
const os = require("os");
const path = require("path");

const VIEW_TYPE = "project-dashboard";
const VIEW_TYPE_LEGACY = "kayit-pano"; // view id used by older versions, kept so saved layouts still open
const VIEW_LIST = "project-list";
const VIEW_LIST_LEGACY = "proje-listesi"; // same, for the projects list

const DESK_FILES = ["Desk.md", "Masa.md"];
const WORKLOG_FILES = ["Worklog.md", "İş Defteri.md"]; // first one is preferred
const DESK_FENCES = ["desk", "pano", "project-dashboard"];
const LIST_FENCES = ["projects", "projeler", "project-dashboard"];

const DEFAULTS = {
  subtitle: "",
  tag: "PROJECT",
  measure: "Status",
  note: "",
  days: "14",
};
// Older vaults used this heading for the status table; tried when `measure` is left at its default.
const LEGACY_MEASURE_HEADING = "Durum tablosu";

// Block key aliases: Turkish keys are accepted and mapped to the English ones.
const KEY_ALIASES = {
  baslik: "title",
  alt: "subtitle",
  etiket: "tag",
  baslangic: "start",
  bitis: "end",
  olcu: "measure",
  not: "note",
  gun: "days",
};

const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
// Month name (lowercase) -> month index 0..11. English names and abbreviations, plus Turkish names.
const MONTH_LOOKUP = (() => {
  const m = {};
  MONTH_NAMES.forEach((n, i) => { m[n.toLowerCase()] = i; m[n.slice(0, 3).toLowerCase()] = i; });
  m.sept = 8;
  ["ocak", "şubat", "mart", "nisan", "mayıs", "haziran", "temmuz", "ağustos", "eylül", "ekim", "kasım", "aralık"]
    .forEach((n, i) => { m[n] = i; });
  return m;
})();

/* ---------------- Parsing ---------------- */

function plain(s) {
  return (s || "")
    .replace(/\[\[([^\]|]+)(?:\|([^\]]*))?\]\]/g, (_, a, b) => b || a)
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*\*/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Short label from a task line: the bold lead-in if there is one, else the text up to the first parenthesis/dash. */
function taskLabel(raw) {
  const bold = raw.match(/^\*\*(.+?)\*\*/);
  if (bold) return plain(bold[1]).replace(/[:.]$/, "");
  const s = plain(raw).split(/ \(| — |; |(?<!\d)\. /)[0];
  return s.length > 90 ? s.slice(0, 88).trimEnd() + "…" : s;
}

function isUrgent(text) {
  return /#urgent|#acil|⚠️|\burgent\b|\bacil\b/i.test(text || "");
}

const DONE_WHEN_RE = /^\*\*(?:Done when|Bitti ölçüsü):?\*\*:?/i;

function parseKanban(text) {
  const lanes = [];
  let lane = null, group = null;
  for (const line of (text || "").split("\n")) {
    if (line.startsWith("%% kanban:settings")) break;
    const h = line.match(/^##\s+(.+)/);
    if (h) {
      lane = { name: h[1].trim(), doneWhen: null, groups: [], tasks: [] };
      group = null;
      lanes.push(lane);
      continue;
    }
    if (!lane) continue;
    const sep = line.match(/^\*\*([^*]+)\*\*\s*$/);
    if (sep) { group = { name: sep[1].trim(), done: null }; lane.groups.push(group); continue; }
    const m = line.match(/^- \[( |x|X)\]\s+(.*)$/);
    if (!m) continue;
    const done = m[1] !== " ", raw = m[2];
    if (DONE_WHEN_RE.test(raw)) { lane.doneWhen = plain(raw.replace(DONE_WHEN_RE, "")); continue; }
    const letterGroup = raw.match(/^\*\*(\p{Lu}) · ([^*]+)\*\*/u);
    if (letterGroup) { group = { name: `${letterGroup[1]} · ${letterGroup[2].trim()}`, done }; lane.groups.push(group); continue; }
    lane.tasks.push({ done, label: taskLabel(raw), detail: plain(raw), group: group ? group.name : null, urgent: isUrgent(raw), raw });
  }
  return lanes.map((l) => {
    const name = l.name;
    let kind = "list";
    if (/^(doing|yapılıyor)/i.test(name)) kind = "doing";
    else if (/^(done|bitti)$/i.test(name)) kind = "done";
    else if (/later|parked|sonrası|park/i.test(name)) kind = "parked";
    else if (/^\d+\./.test(name)) kind = "category";
    const no = (name.match(/^(\d+)\./) || [])[1] || null;
    const done = l.tasks.filter((t) => t.done).length;
    const urgentCount = l.tasks.filter((t) => !t.done && t.urgent).length;
    return { ...l, kind, no, cleanName: name.replace(/^\d+\.\s*/, "").split(" (")[0], done, total: l.tasks.length, urgentCount };
  });
}

/** Heading date to YYYY-MM-DD. Accepts "2026-11-07", "7 November 2026", "7 Nov 2026" and "7 Kasım 2026". */
function parseHeadingDate(s) {
  s = (s || "").toLowerCase();
  const iso = s.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (iso) return `${iso[1]}-${iso[2].padStart(2, "0")}-${iso[3].padStart(2, "0")}`;
  const m = s.match(/(\d{1,2})\s+([\p{L}]+)\.?\s+(\d{4})/u);
  if (!m) return null;
  const month = MONTH_LOOKUP[m[2]];
  if (month === undefined) return null;
  return `${m[3]}-${String(month + 1).padStart(2, "0")}-${m[1].padStart(2, "0")}`;
}

function parseWorklog(text) {
  const days = [];
  let day = null, sub = null;
  for (const line of (text || "").split("\n")) {
    const h = line.match(/^##\s+(.+)/);
    if (h) { day = { heading: h[1].trim(), date: parseHeadingDate(h[1]), entries: [] }; days.push(day); sub = null; continue; }
    if (!day) continue;
    const a = line.match(/^\*\*([^*]+)\*\*\s*$/);
    if (a) { sub = a[1].trim(); continue; }
    const m = line.match(/^- (.+)/);
    if (m) {
      const commits = (m[1].match(/`[0-9a-f]{7,40}`/g) || []).length;
      day.entries.push({ text: plain(m[1]).replace(/\s*\([0-9a-f]{7}(?:[,…\s]+[0-9a-f]{7})*\)\s*\.?$/, ""), sub, commits });
    }
  }
  return days;
}

/** Rows of the table under the heading that contains `headings` (a string or a list of candidates). */
function parseMeasures(text, headings) {
  const candidates = Array.isArray(headings) ? headings : [headings];
  const lines = (text || "").split("\n");
  let i = -1;
  for (const c of candidates) {
    i = lines.findIndex((s) => /^#+\s/.test(s) && s.includes(c));
    if (i >= 0) break;
  }
  if (i < 0) return [];
  const rows = [];
  let headerRow = null;
  for (let j = i + 1; j < lines.length; j++) {
    const s = lines[j].trim();
    if (/^#+\s/.test(s)) break;
    if (!s.startsWith("|")) continue;
    if (/^\|[\s:|-]+\|$/.test(s)) continue;
    const cells = s.replace(/^\||\|$/g, "").split("|").map((c) => plain(c));
    if (!headerRow) { headerRow = cells; continue; }
    if (cells.join() === headerRow.join()) continue;
    rows.push(cells);
  }
  return rows;
}

/** Category status from the desk rows like "| 1 | UI / UX | 🟢 open |". */
function parseStatus(text) {
  const d = {};
  for (const s of (text || "").split("\n")) {
    const m = s.match(/^\|\s*(\d+)\s*\|[^|]*\|\s*([^|]+?)\s*\|\s*$/);
    if (m) d[m[1]] = plain(m[2]);
  }
  return d;
}

function runGit(repo, args) {
  return new Promise((resolve) => {
    try {
      const { execFile } = require("child_process");
      execFile("git", ["-C", repo, ...args], { maxBuffer: 8 * 1024 * 1024 }, (err, out) => resolve(err ? null : out));
    } catch (_) { resolve(null); }
  });
}

async function readGit(repo, start, dayCount) {
  if (!repo) return null;
  const window = new Date(Date.now() - dayCount * 864e5).toISOString().slice(0, 10);
  const [daily, stat, total, first] = await Promise.all([
    runGit(repo, ["log", `--since=${window} 00:00`, "--pretty=%ad", "--date=short"]),
    runGit(repo, ["log", `--since=${start} 00:00`, "--shortstat", "--pretty=tformat:@"]),
    runGit(repo, ["rev-list", "--count", "HEAD"]),
    runGit(repo, ["log", "--reverse", "--pretty=%ad", "--date=short"]),
  ]);
  if (daily === null) return null;
  const perDay = {};
  for (const t of (daily || "").split("\n").filter(Boolean)) perDay[t] = (perDay[t] || 0) + 1;
  let added = 0, removed = 0, commits = 0;
  for (const s of (stat || "").split("\n")) {
    if (s === "@") commits++;
    const e = s.match(/(\d+) insertion/), d = s.match(/(\d+) deletion/);
    if (e) added += +e[1];
    if (d) removed += +d[1];
  }
  return { day: perDay, added, removed, commits, total: +(total || 0), first: (first || "").split("\n")[0] || null };
}

/* ---------------- Helpers ---------------- */

const fmt = (n) => (n || 0).toLocaleString("en-US");
const percent = (a, b) => (b ? Math.round((a / b) * 100) : 0);
const dayDiff = (a, b) => Math.round((new Date(b + "T00:00") - new Date(a + "T00:00")) / 864e5);
const plural = (n, word, many) => `${n} ${n === 1 ? word : many || word + "s"}`;
const isoOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const todayISO = () => isoOf(new Date());
const shortDate = (iso) => {
  if (!iso) return "";
  const [, m, d] = iso.split("-");
  return `${+d} ${MONTH_SHORT[+m - 1]}`;
};

/* ---------------- Project discovery and summary ---------------- */

/** Reads the ```desk (or alias) block of a note into a { key: value } object with English keys. */
function parseDeskBlock(text) {
  const re = new RegExp("```(?:" + DESK_FENCES.join("|") + ")\\s*\\n([\\s\\S]*?)```");
  const m = (text || "").match(re);
  if (!m) return null;
  const out = {};
  for (const line of m[1].split("\n")) {
    const k = line.match(/^\s*([a-zçğıöşü]+)\s*:\s*(.*?)\s*$/i);
    if (!k) continue;
    const key = k[1].toLowerCase();
    out[KEY_ALIASES[key] || key] = k[2];
  }
  return out;
}

function expandHome(p) {
  if (p === "~") return os.homedir();
  if (p.startsWith("~/") || p.startsWith("~\\")) return path.join(os.homedir(), p.slice(2));
  return p;
}

/** Pure config builder. `worklogPath` lets the plugin pass whichever work log file really exists. */
function buildConfig(deskPath, block, worklogPath) {
  const folder = deskPath.includes("/") ? deskPath.slice(0, deskPath.lastIndexOf("/")) : "";
  const name = folder.split("/").pop() || "Project";
  const b = Object.assign({}, DEFAULTS, block);
  const measureIsDefault = !block || !block.measure;
  return {
    desk: deskPath,
    folder,
    kanban: `${folder}/Kanban.md`,
    worklog: worklogPath || `${folder}/${WORKLOG_FILES[0]}`,
    title: b.title || name,
    subtitle: b.subtitle,
    tag: (b.tag || name).toLocaleUpperCase("en"),
    repo: b.repo ? expandHome(b.repo) : "",
    start: b.start || todayISO(),
    end: b.end || "",
    measureHeading: b.measure,
    measureHeadings: measureIsDefault ? [b.measure, LEGACY_MEASURE_HEADING] : [b.measure],
    note: b.note,
    dayCount: Math.max(3, parseInt(b.days) || 14),
  };
}

function summarize(kanbanText, worklogText) {
  const lanes = kanbanText ? parseKanban(kanbanText) : [];
  const worklog = worklogText ? parseWorklog(worklogText) : [];
  const counted = lanes.filter((l) => l.kind !== "parked");
  const total = counted.reduce((a, l) => a + l.total, 0);
  const done = counted.reduce((a, l) => a + l.done, 0);
  const urgentCount = counted.reduce((a, l) => a + (l.urgentCount || 0), 0);
  const doing = lanes.filter((l) => l.kind === "doing").flatMap((l) => l.tasks.filter((t) => !t.done));
  const lastDay = worklog.filter((g) => g.entries.length).slice(-1)[0] || null;
  return {
    total, done, doing, urgentCount, lanes, worklog,
    worklogEntries: worklog.reduce((a, g) => a + g.entries.length, 0),
    lastEntry: lastDay ? { heading: lastDay.heading, date: lastDay.date, text: lastDay.entries.slice(-1)[0].text } : null,
  };
}

async function lastCommit(repo) {
  if (!repo) return null;
  const out = await runGit(repo, ["log", "-1", "--pretty=%ad", "--date=short"]);
  return out ? out.trim() || null : null;
}

const STALLED_DAYS = 3;

function daysSince(iso) {
  if (!iso) return null;
  return Math.max(0, dayDiff(iso, todayISO()));
}

function agoText(n) {
  if (n === 0) return "today";
  if (n === 1) return "yesterday";
  return `${n} days ago`;
}

/** Display data of a project: work/time percentages, pace, days-left badge, last activity. */
function computePace(cfg, sum, git) {
  const workPct = percent(sum.done, sum.total);
  const today = todayISO();
  let timePct = null, diff = null, left = null, leftBadge = null;
  if (cfg.end) {
    const span = Math.max(1, dayDiff(cfg.start, cfg.end));
    const elapsed = Math.min(span, Math.max(0, dayDiff(cfg.start, today)));
    timePct = percent(elapsed, span);
    diff = Math.round(((workPct - timePct) / 100) * span);
    left = dayDiff(today, cfg.end);
    if (left < 0) leftBadge = { text: `🚨 ${plural(-left, "day")} late`, cls: "pl-left-late" };
    else if (left <= 5) leftBadge = { text: `⏳ ${plural(left, "day")} left`, cls: "pl-left-soon" };
    else leftBadge = { text: `📅 ${plural(left, "day")} left`, cls: "pl-left-normal" };
  }
  const lastCommitDate = git && git.last ? git.last : null;
  const lastLog = sum.lastEntry && sum.lastEntry.date ? sum.lastEntry.date : null;
  const lastActivity = [lastCommitDate, lastLog].filter(Boolean).sort().pop() || null;
  const idle = daysSince(lastActivity);
  let state, stateText;
  if (idle !== null && idle >= STALLED_DAYS) { state = "stalled"; stateText = `no activity for ${plural(idle, "day")}`; }
  else if (diff !== null && diff < -1) { state = "behind"; stateText = `${plural(-diff, "day")} behind`; }
  else if (diff !== null && diff > 1) { state = "ahead"; stateText = `${plural(diff, "day")} ahead`; }
  else { state = "ontrack"; stateText = cfg.end ? "on track" : "no target date"; }
  return { workPct, timePct, diff, left, leftBadge, lastActivity, idle, state, stateText };
}

/* ---------------- Safe task add ---------------- */

async function addTaskToKanban(app, kanbanPath, laneName, taskText) {
  if (!taskText || !taskText.trim()) throw new Error("Task text cannot be empty.");
  const file = app.vault.getAbstractFileByPath(kanbanPath);
  if (!(file instanceof TFile)) throw new Error(`Kanban file not found: ${kanbanPath}`);

  const text = await app.vault.read(file);
  const lines = text.split("\n");

  const targetName = (laneName || "").trim().toLowerCase();
  const laneIndex = lines.findIndex((s) => {
    const m = s.match(/^##\s+(.+)$/);
    if (!m) return false;
    const name = m[1].trim().toLowerCase();
    if (targetName === "doing") return /^(doing|yapılıyor)/i.test(name);
    return name === targetName;
  });

  const newLine = `- [ ] ${taskText.trim()}`;

  if (laneIndex === -1) {
    // Lane not found: create it just before the kanban settings (or at the end)
    const settingsIdx = lines.findIndex((s) => s.startsWith("%% kanban:settings"));
    const heading = targetName === "doing" ? "Doing" : (laneName || "To do");
    const block = ["", `## ${heading}`, "", newLine, ""];
    if (settingsIdx !== -1) lines.splice(settingsIdx, 0, ...block);
    else lines.push(...block);
  } else {
    // Insert right after the last task item of that lane
    let insertIndex = laneIndex + 1;
    for (let i = laneIndex + 1; i < lines.length; i++) {
      const s = lines[i];
      if (/^##\s+/.test(s) || s.startsWith("%% kanban:settings")) {
        insertIndex = i;
        break;
      }
      if (/^- \[[ xX]\]\s+/.test(s)) {
        insertIndex = i + 1;
      } else if (i === lines.length - 1) {
        insertIndex = lines.length;
      }
    }
    lines.splice(insertIndex, 0, newLine);
  }

  await app.vault.modify(file, lines.join("\n"));
}

/* ---------------- Project row ---------------- */

function projectRow(parent, cfg, sum, git, pace, order, onClick) {
  const row = parent.createDiv({
    cls: `pl-row pl-${pace.state}`,
    attr: { role: "button", tabindex: "0", style: `--order:${order}`, "aria-label": `${cfg.title}: ${pace.stateText}. Open dashboard` },
  });
  row.onclick = onClick;
  row.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onClick(); } };

  const name = row.createDiv({ cls: "pl-name" });
  const titleRow = name.createDiv({ cls: "pl-title-row" });
  titleRow.createEl("h3", { cls: "pl-title", text: cfg.title });
  if (sum.urgentCount > 0) {
    titleRow.createSpan({ cls: "pl-badge-urgent", text: `⚠️ ${sum.urgentCount} urgent` });
  }
  if (pace.leftBadge) {
    titleRow.createSpan({ cls: `pl-badge-left ${pace.leftBadge.cls}`, text: pace.leftBadge.text });
  }
  if (cfg.subtitle) name.createDiv({ cls: "pl-goal", text: cfg.subtitle });

  const paceEl = row.createDiv({ cls: "pl-pace" });
  const paceTop = paceEl.createDiv({ cls: "pl-pace-top" });
  paceTop.createSpan({ cls: "pl-status", text: pace.stateText });
  paceTop.createSpan({ cls: "pl-count", text: `${pace.workPct}% of the work done (${sum.done}/${sum.total})` });
  const track = paceEl.createDiv({ cls: "pl-track", attr: { title: `${sum.done} / ${sum.total} tasks done${pace.timePct !== null ? `, ${pace.timePct}% of the time elapsed` : ""}` } });
  track.createDiv({ cls: "pl-filled", attr: { style: `--value:${pace.workPct}%` } });
  if (pace.timePct !== null && pace.timePct > pace.workPct) track.createDiv({ cls: "pl-gap", attr: { style: `left:${pace.workPct}%;width:${pace.timePct - pace.workPct}%` } });
  if (pace.timePct !== null) {
    const todayLine = track.createDiv({ cls: "pl-today", attr: { style: `left:${pace.timePct}%` } });
    todayLine.createSpan({ cls: "pl-today-label", text: "today" });
  }
  const paceBottom = paceEl.createDiv({ cls: "pl-pace-bottom" });
  paceBottom.createSpan({ text: shortDate(cfg.start) });
  if (cfg.end) paceBottom.createSpan({ text: pace.left >= 0 ? `${shortDate(cfg.end)}, ${plural(pace.left, "day")} left` : `${shortDate(cfg.end)}, ${plural(-pace.left, "day")} past` });

  const side = row.createDiv({ cls: "pl-side" });
  if (sum.doing.length) {
    const now = side.createDiv({ cls: "pl-now" });
    now.createSpan({ cls: "pl-side-label", text: "Now" });
    const first = sum.doing[0];
    const taskText = first.label.length < 20 ? first.detail : first.label;
    now.createSpan({ cls: `pl-now-task ${first.urgent ? "pl-task-accent" : ""}`, text: first.urgent ? `⚠️ ${taskText}` : taskText, attr: { title: first.detail } });
    if (sum.doing.length > 1) now.createSpan({ cls: "pl-now-more", text: `and ${sum.doing.length - 1} more` });
  }
  const activity = side.createDiv({ cls: "pl-activity" });
  activity.createSpan({ cls: "pl-dot" });
  activity.createSpan({ text: pace.idle === null ? "No activity yet" : `Last activity ${agoText(pace.idle)}` });

  // 14-day activity chart (git commits + work log combined)
  const logPerDay = {};
  for (const g of (sum.worklog || [])) if (g.date) logPerDay[g.date] = (logPerDay[g.date] || 0) + g.entries.length;

  const chart = side.createDiv({ cls: "pl-chart", attr: { "aria-hidden": "true" } });
  const dates = [];
  for (let i = 13; i >= 0; i--) dates.push(isoOf(new Date(Date.now() - i * 864e5)));
  const peak = Math.max(1, ...dates.map((g) => ((git && git.day && git.day[g]) || 0) + (logPerDay[g] || 0)));
  for (const g of dates) {
    const commitCount = (git && git.day && git.day[g]) || 0;
    const logCount = logPerDay[g] || 0;
    const sum2 = commitCount + logCount;
    const bar = chart.createDiv({
      cls: sum2 ? "pl-bar" : "pl-bar pl-bar-empty",
      attr: {
        style: `height:${sum2 ? Math.max(14, (sum2 / peak) * 100) : 6}%`,
        title: `${shortDate(g)}: ${plural(commitCount, "commit")}, ${plural(logCount, "work log entry", "work log entries")}`,
      },
    });
    if (logCount > 0 && commitCount === 0) bar.addClass("pl-bar-log-only");
  }
  return row;
}

function summarySentence(items) {
  const withState = (s) => items.filter((x) => x.pace.state === s);
  const names = (list) => list.map((x) => x.cfg.title).join(", ");
  const parts = [];
  const onTrack = items.filter((x) => x.pace.state === "ontrack" || x.pace.state === "ahead");
  if (onTrack.length) parts.push(`${names(onTrack)} on track`);
  if (withState("behind").length) parts.push(`${names(withState("behind"))} behind`);
  if (withState("stalled").length) parts.push(`${names(withState("stalled"))} stalled`);
  return `${plural(items.length, "project")}. ${parts.join("; ") || "All ready"}.`;
}

/* ---------------- Projects (list view) ---------------- */

class ProjectListView extends ItemView {
  constructor(leaf, plugin) { super(leaf); this.plugin = plugin; }
  getViewType() { return VIEW_LIST; }
  getDisplayText() { return "Projects"; }
  getIcon() { return "layout-grid"; }
  async onOpen() { await this.draw(); }

  async draw() {
    const root = this.contentEl;
    const scroll = root.scrollTop;
    root.empty();
    root.addClass("pl-root");
    await this.plugin.renderProjectRows(root, true);
    root.scrollTop = scroll;
  }
}

/* ---------------- Project detail dashboard ---------------- */

class ProjectView extends ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
    this.desk = null;
    this.cfg = null;
    this.filterText = "";
    this.filterMode = "all"; // "all", "open", "urgent", "done"
  }
  getViewType() { return VIEW_TYPE; }
  getDisplayText() { return this.cfg ? `${this.cfg.title} · Dashboard` : "Project Dashboard"; }
  getIcon() { return "layout-dashboard"; }
  getState() { return { desk: this.desk }; }
  async setState(state, result) {
    this.desk = (state && (state.desk || state.masa)) || this.desk;
    await this.draw();
    return super.setState(state, result);
  }
  async onOpen() { await this.draw(); }

  async readFile(p) {
    const f = this.app.vault.getAbstractFileByPath(p);
    return f instanceof TFile ? this.app.vault.cachedRead(f) : null;
  }

  openNote(p) { this.app.workspace.openLinkText(p, "", "tab"); }

  async draw() {
    const cfg = this.desk ? await this.plugin.projectConfig(this.desk) : null;
    this.cfg = cfg;
    const root = this.contentEl;
    const scroll = root.scrollTop;
    root.empty();
    root.addClass("pd-root");

    if (!cfg) {
      const stage = root.createDiv({ cls: "pd-stage" });
      stage.createDiv({ cls: "pd-empty", text: "Project not found. The project's Desk.md file needs a ```desk block." });
      const b = stage.createEl("button", { cls: "pd-button", text: "Projects" });
      b.onclick = () => this.plugin.openList();
      return;
    }

    const [kanbanText, worklogText, deskText, git] = await Promise.all([
      this.readFile(cfg.kanban), this.readFile(cfg.worklog), this.readFile(cfg.desk),
      readGit(cfg.repo, cfg.start, cfg.dayCount),
    ]);

    const stage = root.createDiv({ cls: "pd-stage" });

    if (!kanbanText) {
      stage.createDiv({ cls: "pd-empty", text: `Kanban file not found: ${cfg.kanban}. Create a Kanban.md next to Desk.md.` });
      return;
    }

    const lanes = parseKanban(kanbanText);
    const worklog = worklogText ? parseWorklog(worklogText) : [];
    const measures = deskText ? parseMeasures(deskText, cfg.measureHeadings) : [];
    const statuses = deskText ? parseStatus(deskText) : {};

    const counted = lanes.filter((l) => l.kind !== "parked");
    const total = counted.reduce((a, l) => a + l.total, 0);
    const done = counted.reduce((a, l) => a + l.done, 0);
    const urgentTotal = counted.reduce((a, l) => a + (l.urgentCount || 0), 0);
    const doing = lanes.filter((l) => l.kind === "doing").flatMap((l) => l.tasks.filter((t) => !t.done));
    const parked = lanes.filter((l) => l.kind === "parked").reduce((a, l) => a + l.total, 0);
    const categories = lanes.filter((l) => l.kind === "category");
    const lists = lanes.filter((l) => l.kind === "list");
    const worklogEntries = worklog.reduce((a, g) => a + g.entries.length, 0);

    const today = todayISO();
    const span = Math.max(1, dayDiff(cfg.start, cfg.end));
    const elapsed = Math.min(span, Math.max(0, dayDiff(cfg.start, today)));
    const left = dayDiff(today, cfg.end);

    /* Header & tools */
    const top = stage.createDiv({ cls: "pd-top" });
    const leftCol = top.createDiv();
    leftCol.createSpan({ cls: "pd-band", text: `${cfg.tag} · ${shortDate(today)} ${today.slice(0, 4)}` });
    leftCol.createEl("h1", { cls: "pd-title", text: cfg.title });
    if (cfg.subtitle) leftCol.createDiv({ cls: "pd-sub", text: cfg.subtitle });

    const tools = top.createDiv({ cls: "pd-tools" });
    const toolButton = (text, fn, hint) => {
      const b = tools.createEl("button", { cls: "pd-button", text, attr: { title: hint } });
      b.onclick = fn;
    };
    toolButton("+ Add task", () => {
      const inp = stage.querySelector(".pd-add-input");
      if (inp) {
        inp.scrollIntoView({ behavior: "smooth", block: "center" });
        inp.focus();
      }
    }, "Jump to the quick add field and focus it");
    toolButton("← Projects", () => this.plugin.openList(), "Dashboard of all projects");
    toolButton("Desk", () => this.openNote(cfg.desk), "Opens the project's status note in a new tab");
    toolButton("Open Kanban", () => this.openNote(cfg.kanban), "Opens the full task list in a new tab");
    toolButton("Worklog", () => this.openNote(cfg.worklog), "Opens the dated record of everything done in a new tab");
    toolButton("Fullscreen", () => (document.fullscreenElement ? document.exitFullscreen() : root.requestFullscreen()), "The dashboard fills the screen, press Esc to leave");

    /* Urgent alert */
    if (urgentTotal > 0) {
      const alertBox = stage.createDiv({ cls: "pd-alert-box" });
      alertBox.createSpan({ cls: "pd-alert-icon", text: "⚠️" });
      alertBox.createSpan({ text: `This project has ${plural(urgentTotal, "urgent / high-priority open task")}. They are marked with a red badge below.` });
    }

    /* Overall status bars */
    const progress = stage.createDiv({ cls: "pd-sheet pd-progress", attr: { style: "--tilt:-0.4deg" } });
    progress.createSpan({ cls: "pd-band pd-sheet-band", text: "OVERALL STATUS" });
    const barRow = (label, value, text, cls) => {
      const r = progress.createDiv({ cls: "pd-row" });
      r.createDiv({ cls: "pd-row-label", text: label });
      const c = r.createDiv({ cls: `pd-bar ${cls || ""}` });
      c.createDiv({ cls: "pd-bar-fill", attr: { style: `width:${value}%` } });
      r.createDiv({ cls: "pd-row-value", text });
    };
    barRow("Work", percent(done, total), `${percent(done, total)}% · ${done} / ${total} tasks done`);
    if (cfg.end) {
      const leftText = left >= 0 ? `day ${elapsed + 1} / ${span} · ${plural(left, "day")} to target` : `target passed ${plural(-left, "day")} ago`;
      barRow("Schedule", percent(elapsed, span), leftText, "pd-bar-dim");
    }
    progress.createDiv({ cls: "pd-note", text: `${cfg.end ? `${shortDate(cfg.start)} → ${shortDate(cfg.end)}.` : `Started ${shortDate(cfg.start)}.`}${cfg.note ? ` ${cfg.note}` : ""}` });

    /* Stat cards */
    const cards = stage.createDiv({ cls: "pd-cards" });
    const card = (value, label, note, tilt, urgent) => {
      const k = cards.createDiv({ cls: `pd-card ${urgent ? "pd-card-urgent" : ""}`, attr: { style: `--tilt:${tilt}deg` } });
      k.createDiv({ cls: "pd-card-value", text: value });
      k.createDiv({ cls: "pd-card-label", text: label });
      if (note) k.createDiv({ cls: "pd-card-note", text: note });
    };
    card(fmt(total - done), "open tasks", `${plural(categories.length, "category", "categories")} + ${plural(lists.length, "list")}`, -0.8);
    card(fmt(done), "done tasks", `${plural(worklogEntries, "entry", "entries")} in the Worklog`, 0.6);
    card(fmt(doing.length), "in progress", null, -0.3);
    if (urgentTotal > 0) card(fmt(urgentTotal), "urgent tasks", "tagged #urgent or ⚠️", 0.7, true);
    else if (git) card(fmt(git.commits), "commits", `+${fmt(git.added)} / −${fmt(git.removed)} lines`, 0.9);
    else card(fmt(parked), "parked", "saved for later", 0.9);

    /* QUICK TASK ADD */
    const addArea = stage.createDiv({ cls: "pd-sheet pd-add-area", attr: { style: "--tilt:0.2deg" } });
    addArea.createSpan({ cls: "pd-band pd-sheet-band", text: "+ QUICK ADD TASK" });
    const form = addArea.createDiv({ cls: "pd-add-form" });

    // Row 1: full-width task text
    const taskInput = form.createEl("input", {
      cls: "pd-add-input",
      attr: { type: "text", placeholder: "Write a new task... (e.g. Fix the redirect after login)" },
    });

    // Row 2: target lane and buttons
    const addRow = form.createDiv({ cls: "pd-add-row" });
    const pickerGroup = addRow.createDiv({ cls: "pd-add-picker" });
    pickerGroup.createSpan({ cls: "pd-add-label", text: "Target lane:" });
    const laneSelect = pickerGroup.createEl("select", { cls: "pd-add-select" });
    laneSelect.createEl("option", { text: "Doing", value: "doing" });
    for (const lane of [...categories, ...lists]) {
      laneSelect.createEl("option", { text: lane.name, value: lane.name });
    }

    const buttonGroup = addRow.createDiv({ cls: "pd-add-buttons" });
    const urgentButton = buttonGroup.createEl("button", {
      cls: "pd-add-badge-btn",
      text: "+ #urgent",
      attr: { type: "button", title: "Appends #urgent to the end of the task text" },
    });
    urgentButton.onclick = () => {
      if (!/#urgent|#acil/.test(taskInput.value)) {
        taskInput.value = (taskInput.value.trim() + " #urgent").trim();
      }
      taskInput.focus();
    };

    const saveButton = buttonGroup.createEl("button", { cls: "pd-button pd-button-accent", text: "Save task" });

    const saveTask = async () => {
      const taskText = taskInput.value.trim();
      if (!taskText) { new Notice("Please enter a task text."); return; }
      saveButton.disabled = true;
      try {
        await addTaskToKanban(this.app, cfg.kanban, laneSelect.value, taskText);
        new Notice(`✓ Task added: "${taskText}"`);
        taskInput.value = "";
        await this.draw();
      } catch (err) {
        new Notice("Error: " + (err.message || err));
      } finally {
        saveButton.disabled = false;
      }
    };
    saveButton.onclick = saveTask;
    taskInput.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); saveTask(); } };

    /* LIVE SEARCH & FILTER BAR FOR TASKS */
    const filterArea = stage.createDiv({ cls: "pd-filter-bar" });
    const searchWrap = filterArea.createDiv({ cls: "pd-search-wrap" });
    searchWrap.createSpan({ cls: "pd-search-icon", text: "🔍" });
    const searchBox = searchWrap.createEl("input", {
      cls: "pd-search-input",
      attr: { type: "text", placeholder: "Search tasks...", value: this.filterText },
    });
    searchBox.oninput = (e) => {
      this.filterText = e.target.value.toLowerCase();
      this.applyFilter(stage);
    };

    const filterButtons = filterArea.createDiv({ cls: "pd-filter-buttons" });
    const filterButton = (label, mode) => {
      const b = filterButtons.createEl("button", {
        cls: `pd-filter-btn ${this.filterMode === mode ? "pd-filter-active" : ""}`,
        text: label,
      });
      b.onclick = () => {
        this.filterMode = mode;
        filterButtons.querySelectorAll(".pd-filter-btn").forEach((el) => el.removeClass("pd-filter-active"));
        b.addClass("pd-filter-active");
        this.applyFilter(stage);
      };
    };
    filterButton("All", "all");
    filterButton("Open only", "open");
    filterButton("⚠️ Urgent", "urgent");
    filterButton("Done", "done");

    /* In progress */
    if (doing.length) {
      const b = this.section(stage, "In progress");
      const ul = b.createEl("ul", { cls: "pd-now" });
      for (const t of doing) {
        const li = ul.createEl("li", {
          cls: t.urgent ? "pd-task-urgent" : "",
          attr: { title: `${t.detail} (click to open in Kanban)` },
        });
        if (t.urgent) li.createSpan({ cls: "pd-urgent-badge-small", text: "⚠️ URGENT" });
        li.createSpan({ text: t.label });
        li.onclick = () => this.openNote(cfg.kanban);
      }
    }

    /* Categories */
    if (categories.length) {
      const cb = this.section(stage, `${plural(categories.length, "category", "categories")}, each with a measurable “done” definition`);
      for (const l of categories) this.categoryRow(cb, l, statuses[l.no]);
    }

    if (lists.length) {
      const lb = this.section(stage, "Lists (feedback, things to try, rounds)");
      lists.forEach((l, i) => this.categoryRow(lb, l, null, String.fromCharCode(65 + i)));
    }

    /* Measures table */
    if (measures.length) {
      const mb = this.section(stage, "Measures: today → target");
      const table = mb.createEl("table", { cls: "pd-table" });
      const thead = table.createEl("thead").createEl("tr");
      for (const t of ["Area", "Measure", "Today", "Target"]) thead.createEl("th", { text: t });
      const tbody = table.createEl("tbody");
      for (const r of measures) {
        const tr = tbody.createEl("tr");
        r.slice(0, 4).forEach((c, i) => tr.createEl("td", { text: c, cls: i === 2 ? "pd-today" : "" }));
      }
    }

    /* Activity chart (commits + work log) */
    const logPerDay = {};
    for (const g of worklog) if (g.date) logPerDay[g.date] = g.entries.length;
    const dates = [];
    for (let i = cfg.dayCount - 1; i >= 0; i--) dates.push(isoOf(new Date(Date.now() - i * 864e5)));
    const peak = Math.max(1, ...dates.map((g) => ((git && git.day && git.day[g]) || 0) + (logPerDay[g] || 0)));
    const hb = this.section(stage, `Last ${cfg.dayCount} days of activity (commits + work log)`);
    const chart = hb.createDiv({ cls: "pd-chart" });
    for (const g of dates) {
      const commitCount = (git && git.day && git.day[g]) || 0;
      const logCount = logPerDay[g] || 0;
      const sum2 = commitCount + logCount;
      const col = chart.createDiv({
        cls: "pd-col",
        attr: { title: `${shortDate(g)}: ${plural(commitCount, "commit")}, ${plural(logCount, "work log entry", "work log entries")} (total: ${sum2})` },
      });
      col.createDiv({ cls: "pd-col-count", text: sum2 ? String(sum2) : "" });
      const barEl = col.createDiv({
        cls: `pd-col-bar ${g === today ? "pd-today-col" : ""}`,
        attr: { style: `height:${sum2 ? (sum2 / peak) * 100 : 0}%` },
      });
      if (logCount > 0 && commitCount === 0) barEl.addClass("pd-col-log-only");
      col.createDiv({ cls: "pd-col-day", text: shortDate(g) });
    }
    if (git && git.first) {
      hb.createDiv({ cls: "pd-note pd-note-loose", text: `The repo has ${plural(git.total, "commit")} in total since ${shortDate(git.first)} ${git.first.slice(0, 4)}.` });
    }

    /* Recently done */
    const lastDays = worklog.filter((g) => g.entries.length).slice(-2).reverse();
    if (lastDays.length) {
      const rb = this.section(stage, "Recently done (from the Worklog)");
      for (const g of lastDays) {
        const y = rb.createDiv({ cls: "pd-sheet pd-log" });
        y.createSpan({ cls: "pd-band pd-sheet-band", text: g.heading.toUpperCase() });
        const ul = y.createEl("ul");
        for (const m of g.entries.slice(-10)) {
          const li = ul.createEl("li");
          li.createSpan({ text: m.text });
          if (m.commits) li.createSpan({ cls: "pd-commit", text: ` ${plural(m.commits, "commit")}` });
        }
        if (g.entries.length > 10) {
          const a = y.createEl("a", { cls: "pd-link", text: `+ ${g.entries.length - 10} more ${g.entries.length - 10 === 1 ? "entry" : "entries"} in the Worklog →` });
          a.onclick = (e) => { e.preventDefault(); this.openNote(cfg.worklog); };
        }
      }
    }

    if (parked) stage.createDiv({ cls: "pd-note pd-note-loose pd-last", text: `${plural(parked, "idea")} parked for a later release: none of them go into code before this goal is done.` });

    this.applyFilter(stage);
    root.scrollTop = scroll;
  }

  applyFilter(stage) {
    const rows = stage.querySelectorAll(".pd-tasks li:not(.pd-group)");
    rows.forEach((li) => {
      const text = (li.textContent || "").toLowerCase();
      const done = li.hasClass("pd-task-done");
      const urgent = li.hasClass("pd-task-urgent") || isUrgent(text);

      let visible = true;
      if (this.filterText && !text.includes(this.filterText)) visible = false;

      if (this.filterMode === "open" && done) visible = false;
      if (this.filterMode === "done" && !done) visible = false;
      if (this.filterMode === "urgent" && !urgent) visible = false;

      li.style.display = visible ? "" : "none";
    });
  }

  section(parent, title) {
    const b = parent.createDiv({ cls: "pd-section" });
    b.createEl("h2", { cls: "pd-section-title", text: title });
    return b;
  }

  categoryRow(parent, lane, statusText, letter) {
    const d = parent.createEl("details", { cls: "pd-category" });
    const summary = d.createEl("summary");
    summary.createSpan({ cls: "pd-no", text: lane.no || letter || "•" });
    const name = summary.createDiv({ cls: "pd-cat-name" });
    name.createSpan({ text: lane.cleanName });
    if (lane.urgentCount > 0) {
      name.createSpan({ cls: "pd-urgent-badge-small", text: `⚠️ ${lane.urgentCount}` });
    }
    const complete = lane.total && lane.done === lane.total;
    const active = lane.done > 0 || /open|active|in progress|açı[kl]/i.test(statusText || "");
    const [cls, label] = complete ? ["done", "done"] : active ? ["active", "in progress"] : ["queued", "queued"];
    name.createSpan({ cls: `pd-status pd-status-${cls}`, text: label });
    const c = summary.createDiv({ cls: "pd-bar pd-bar-thin" });
    c.createDiv({ cls: "pd-bar-fill", attr: { style: `width:${percent(lane.done, lane.total)}%` } });
    summary.createDiv({ cls: "pd-cat-count", text: `${lane.done} / ${lane.total}` });

    const body = d.createDiv({ cls: "pd-cat-body" });
    if (lane.doneWhen) {
      const o = body.createDiv({ cls: "pd-done-when" });
      o.createEl("strong", { text: "Done when: " });
      o.createSpan({ text: lane.doneWhen });
    }
    let lastGroup;
    const ul = body.createEl("ul", { cls: "pd-tasks" });
    for (const t of lane.tasks) {
      if (t.group && t.group !== lastGroup) {
        lastGroup = t.group;
        ul.createEl("li", { cls: "pd-group", text: t.group });
      }
      const li = ul.createEl("li", {
        cls: `${t.done ? "pd-task-done" : ""} ${t.urgent ? "pd-task-urgent" : ""}`,
        attr: { title: `${t.detail} (click to open in Kanban)` },
      });
      if (t.urgent && !t.done) li.createSpan({ cls: "pd-urgent-badge-small", text: "⚠️" });
      li.createSpan({ text: t.label });
      li.onclick = () => this.openNote(this.cfg.kanban);
    }
    const open = body.createEl("a", { cls: "pd-link", text: "Open in Kanban →" });
    open.onclick = (e) => { e.preventDefault(); this.openNote(this.cfg.kanban); };
  }
}

/* ---------------- Plugin ---------------- */

module.exports = class ProjectDashboardPlugin extends Plugin {
  async onload() {
    this.registerView(VIEW_TYPE, (leaf) => new ProjectView(leaf, this));
    this.registerView(VIEW_TYPE_LEGACY, (leaf) => new ProjectView(leaf, this));
    this.registerView(VIEW_LIST, (leaf) => new ProjectListView(leaf, this));
    this.registerView(VIEW_LIST_LEGACY, (leaf) => new ProjectListView(leaf, this));

    this.addRibbonIcon("layout-dashboard", "Project Dashboard (Projects)", () => this.openList());
    this.addCommand({ id: "open-projects", name: "Project Dashboard: Open the projects dashboard", callback: () => this.openList() });
    this.addCommand({
      id: "open-current-project",
      name: "Project Dashboard: Open the dashboard of this note's project",
      callback: async () => {
        const f = this.app.workspace.getActiveFile();
        const project = f ? (await this.projects()).find((p) => f.path.startsWith(`${p.folder}/`)) : null;
        if (project) this.openProject(project.desk);
        else this.openList();
      },
    });
    this.addCommand({ id: "open", name: "Open dashboard", callback: () => this.openList() });
    this.addSettingTab(new ProjectDashboardSettings(this.app, this));

    // Single project card: ```desk (alias ```pano)
    for (const fence of ["desk", "pano"]) {
      this.registerMarkdownCodeBlockProcessor(fence, async (source, el, ctx) => {
        const cfg = this.buildConfig(ctx.sourcePath, parseDeskBlock("```desk\n" + source + "```") || {});
        const sum = summarize(await this.readFile(cfg.kanban), await this.readFile(cfg.worklog));
        const [history, last] = await Promise.all([readGit(cfg.repo, cfg.start, 14), lastCommit(cfg.repo)]);
        const git = history || last ? { day: history ? history.day : null, last } : null;
        const stage = el.createDiv({ cls: "pl-stage pl-embedded" });
        projectRow(stage.createDiv({ cls: "pl-list" }), cfg, sum, git, computePace(cfg, sum, git), 0, () => this.openProject(cfg.desk));
      });
    }

    // All projects: ```projects (alias ```projeler, ```project-dashboard)
    for (const fence of LIST_FENCES) {
      this.registerMarkdownCodeBlockProcessor(fence, async (_src, el) => {
        await this.renderProjectRows(el, false);
      });
    }

    const refresh = debounce(() => this.refresh(), 600, true);
    this.registerEvent(this.app.vault.on("modify", (f) => {
      if (/(^|\/)(Kanban|Worklog|İş Defteri|Desk|Masa)\.md$/.test(f.path)) refresh();
    }));
    this.registerInterval(window.setInterval(() => this.refresh(), 5 * 60 * 1000));
  }

  async readFile(p) {
    const f = this.app.vault.getAbstractFileByPath(p);
    return f instanceof TFile ? this.app.vault.cachedRead(f) : null;
  }

  /** Builds a project config, using whichever work log file exists in the project folder. */
  buildConfig(deskPath, block) {
    const folder = deskPath.includes("/") ? deskPath.slice(0, deskPath.lastIndexOf("/")) : "";
    const found = WORKLOG_FILES.map((n) => `${folder}/${n}`).find((p) => this.app.vault.getAbstractFileByPath(p) instanceof TFile);
    return buildConfig(deskPath, block, found);
  }

  async projects() {
    const result = [];
    for (const f of this.app.vault.getMarkdownFiles()) {
      if (!DESK_FILES.includes(f.name)) continue;
      const block = parseDeskBlock(await this.app.vault.cachedRead(f));
      if (block) result.push(this.buildConfig(f.path, block));
    }
    return result.sort((a, b) => a.title.localeCompare(b.title, "en"));
  }

  async projectConfig(deskPath) {
    const text = await this.readFile(deskPath);
    const block = text ? parseDeskBlock(text) : null;
    return block ? this.buildConfig(deskPath, block) : null;
  }

  async renderProjectRows(parent, large) {
    const stage = parent.createDiv({ cls: large ? "pl-stage" : "pl-stage pl-embedded" });
    const projects = await this.projects();
    const items = await Promise.all(projects.map(async (cfg) => {
      const sum = summarize(await this.readFile(cfg.kanban), await this.readFile(cfg.worklog));
      const [history, last] = await Promise.all([readGit(cfg.repo, cfg.start, 14), lastCommit(cfg.repo)]);
      const git = history || last ? { day: history ? history.day : null, last } : null;
      return { cfg, sum, git, pace: computePace(cfg, sum, git) };
    }));

    const head = stage.createDiv({ cls: "pl-head" });
    if (large) {
      head.createEl("h1", { cls: "pl-h1", text: "Project Dashboard" });
      const today = todayISO();
      head.createDiv({ cls: "pl-date", text: `${+today.slice(8)} ${MONTH_NAMES[+today.slice(5, 7) - 1]} ${today.slice(0, 4)}` });
    }
    if (!items.length) {
      head.createDiv({ cls: "pl-summary", text: "No projects yet. Add a ```desk block to a project's Desk.md and it will show up here." });
      return;
    }

    /* GLOBAL KPI BAR (above all projects) */
    const totalTasks = items.reduce((a, x) => a + x.sum.total, 0);
    const doneTasks = items.reduce((a, x) => a + x.sum.done, 0);
    const totalUrgent = items.reduce((a, x) => a + x.sum.urgentCount, 0);
    const onTrackCount = items.filter((x) => x.pace.state === "ontrack" || x.pace.state === "ahead").length;
    const behindCount = items.filter((x) => x.pace.state === "behind").length;
    const stalledCount = items.filter((x) => x.pace.state === "stalled").length;

    const kpiBar = stage.createDiv({ cls: "pl-kpi-bar" });
    const kpiCard = (value, title, sub, accent) => {
      const k = kpiBar.createDiv({ cls: `pl-kpi-card ${accent || ""}` });
      k.createDiv({ cls: "pl-kpi-value", text: value });
      k.createDiv({ cls: "pl-kpi-title", text: title });
      if (sub) k.createDiv({ cls: "pl-kpi-sub", text: sub });
    };
    kpiCard(String(items.length), "Projects", `${onTrackCount} on track, ${behindCount} behind`);
    kpiCard(`${percent(doneTasks, totalTasks)}%`, "Completion", `${doneTasks} / ${totalTasks} tasks in total`);
    if (totalUrgent > 0) kpiCard(String(totalUrgent), "Urgent tasks", "All projects combined", "pl-kpi-card-urgent");
    else kpiCard(String(stalledCount), "Stalled", stalledCount > 0 ? `${plural(stalledCount, "project")} inactive` : "All projects active");

    head.createDiv({ cls: "pl-summary", text: summarySentence(items) });

    /* LIVE SEARCH & FILTER FOR THE PROJECT LIST */
    let activeFilter = "all";
    let filterText = "";

    const filterRow = stage.createDiv({ cls: "pl-filter-row" });
    const searchInput = filterRow.createEl("input", {
      cls: "pl-search-input",
      attr: { type: "text", placeholder: "Search projects or tasks..." },
    });
    const buttonGroup = filterRow.createDiv({ cls: "pl-filter-group" });
    const filterBtn = (label, val) => {
      const b = buttonGroup.createEl("button", {
        cls: `pl-filter-btn ${activeFilter === val ? "pl-filter-active" : ""}`,
        text: label,
      });
      b.onclick = () => {
        activeFilter = val;
        buttonGroup.querySelectorAll(".pl-filter-btn").forEach((el) => el.removeClass("pl-filter-active"));
        b.addClass("pl-filter-active");
        applyListFilter();
      };
    };
    filterBtn("All", "all");
    filterBtn("⚠️ Urgent", "urgent");
    filterBtn("Behind / Stalled", "attention");
    filterBtn("On track", "ontrack");

    const body = stage.createDiv({ cls: "pl-list" });
    const rank = { stalled: 0, behind: 1, ontrack: 2, ahead: 3 };
    items.sort((a, b) => rank[a.pace.state] - rank[b.pace.state] || a.cfg.title.localeCompare(b.cfg.title, "en"));

    const rowElements = [];
    items.forEach((x, i) => {
      const el = projectRow(body, x.cfg, x.sum, x.git, x.pace, i, () => this.openProject(x.cfg.desk));
      rowElements.push({ el, x });
    });

    const applyListFilter = () => {
      rowElements.forEach(({ el, x }) => {
        const text = `${x.cfg.title} ${x.cfg.subtitle} ${x.sum.doing.map((s) => s.detail).join(" ")}`.toLowerCase();
        let visible = true;
        if (filterText && !text.includes(filterText)) visible = false;
        if (activeFilter === "urgent" && x.sum.urgentCount === 0) visible = false;
        if (activeFilter === "attention" && x.pace.state !== "behind" && x.pace.state !== "stalled") visible = false;
        if (activeFilter === "ontrack" && x.pace.state !== "ontrack" && x.pace.state !== "ahead") visible = false;
        el.style.display = visible ? "" : "none";
      });
    };
    searchInput.oninput = (e) => {
      filterText = e.target.value.toLowerCase();
      applyListFilter();
    };

    if (large) {
      stage.createDiv({ cls: "pl-legend", text: "Green fill is finished work, the amber line is today. Click a row to open the project's detail dashboard." });
    }
  }

  refresh() {
    for (const type of [VIEW_TYPE, VIEW_TYPE_LEGACY, VIEW_LIST, VIEW_LIST_LEGACY]) {
      for (const leaf of this.app.workspace.getLeavesOfType(type)) leaf.view.draw?.();
    }
  }

  async openList() {
    const existing = this.app.workspace.getLeavesOfType(VIEW_LIST)[0];
    if (existing) { this.app.workspace.revealLeaf(existing); await existing.view.draw(); return; }
    const leaf = this.app.workspace.getLeaf("tab");
    await leaf.setViewState({ type: VIEW_LIST, active: true });
    this.app.workspace.revealLeaf(leaf);
  }

  async openProject(desk) {
    const existing = this.app.workspace.getLeavesOfType(VIEW_TYPE).find((l) => l.view.desk === desk)
      || this.app.workspace.getLeavesOfType(VIEW_TYPE_LEGACY).find((l) => l.view.desk === desk);
    if (existing) { this.app.workspace.revealLeaf(existing); return; }
    const leaf = this.app.workspace.getLeaf("tab");
    await leaf.setViewState({ type: VIEW_TYPE, active: true, state: { desk } });
    this.app.workspace.revealLeaf(leaf);
  }
};

class ProjectDashboardSettings extends PluginSettingTab {
  constructor(app, plugin) { super(app, plugin); this.plugin = plugin; }
  async display() {
    const { containerEl: el } = this;
    el.empty();
    el.createEl("h2", { text: "Project Dashboard settings" });
    el.createEl("p", { text: "Projects are discovered automatically: every note named Desk.md that contains a ```desk block is a project. Kanban.md and Worklog.md are read from the same folder." });
    const pre = el.createEl("pre");
    pre.setText("```desk\ntitle: Project name\nsubtitle: What done looks like\ntag: TAG\nrepo: ~/code/my-app\nstart: 2026-11-04\nend: 2026-12-09\n```");
    const projects = await this.plugin.projects();
    for (const p of projects) {
      new Setting(el)
        .setName(p.title)
        .setDesc(p.desk)
        .addButton((b) => b.setButtonText("Open dashboard").onClick(() => this.plugin.openProject(p.desk)));
    }
  }
}
