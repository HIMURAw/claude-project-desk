/* Project Dashboard 2
   Your projects as a tree of tasks, with the hours Claude Code spent on each of them.

   Everything is read from plain Markdown. A project is a folder with:
     Desk.md (Masa.md)            has a ```desk (```pano) block: title, subtitle, repo, start, end, ...
     Kanban.md                    "## lanes" with "- [ ] tasks"; indented tasks are subtasks
     Worklog.md (İş Defteri.md)   "## 7 November 2026" headings with "- entries"

   Tree rule: a task is done only when it is ticked AND everything under it is done.

   Hours come from Claude Code's own transcripts (~/.claude/projects/**.jsonl), read on this computer only.
   No build step: this file is the source. */

const obsidian = require("obsidian");
const { Plugin, ItemView, PluginSettingTab, Setting, TFile, Notice, Modal, MarkdownRenderer, setIcon, debounce } = obsidian;
const os = require("os");
const path = require("path");
const fs = require("fs");

const VIEW_PROJECT = "project-dashboard";
const VIEW_LIST = "project-list";
const LEGACY_PROJECT = "kayit-pano"; // view ids of older versions, so saved layouts still open
const LEGACY_LIST = "proje-listesi";

const DESK_FILES = ["Desk.md", "Masa.md"];
const WORKLOG_FILES = ["Worklog.md", "İş Defteri.md"];
const DESK_FENCES = ["desk", "pano"];
const LIST_FENCES = ["projects", "projeler", "project-dashboard"];
const KEY_ALIASES = { baslik: "title", alt: "subtitle", etiket: "tag", baslangic: "start", bitis: "end", olcu: "measure", not: "note", gun: "days" };

/* ---------------- Language ---------------- */

const MONTHS = {
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  tr: ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"],
};
const MONTHS_LONG = {
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
  tr: ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"],
};
const WEEKDAYS = { en: ["Mon", "", "Wed", "", "Fri", "", ""], tr: ["Pzt", "", "Çar", "", "Cum", "", ""] };

const TEXT = {
  en: {
    projects: "Projects", project: "Project", newProject: "New project", newProjectHint: "Creates the project's folder and notes",
    noProjects: "No projects yet", noProjectsHint: "A project is a folder of plain notes: a desk, a task tree and a worklog. Create the first one here, or ask Claude to set up a desk.",
    notFound: "This project's desk note was not found.", noKanban: "There is no Kanban.md next to the desk note yet.", createKanban: "Create it",
    allProjects: "All projects", desk: "Desk", kanban: "Board", worklog: "Worklog", openDesk: "Open the desk note", openKanban: "Open the board note", openWorklog: "Open the worklog",
    tasksDone: "{a} of {b} tasks done", daysLeft: "{n} days left", dayLeft: "1 day left", dueToday: "due today", daysLate: "{n} days late", dayLate: "1 day late",
    quiet: "quiet for {n} days", next: "Next", nothingReady: "Nothing is ready to start.", allDone: "Every task is done.", more: "{n} more ready",
    hours: "Claude hours", commits: "Commits", today: "Today", last7: "Last 7 days", total: "Total", busiest: "Busiest day", since: "since {d}",
    none: "none", noHours: "No Claude Code sessions found for this project yet.", measuring: "Reading Claude Code sessions…",
    noHoursAll: "No Claude Code sessions found yet. Hours appear here after Claude works in a project's repo.", dayEmpty: "Nothing recorded on this day.",
    commitsN: "{n} commits", commit1: "1 commit", entriesN: "{n} worklog entries", entry1: "1 worklog entry",
    tasks: "Tasks", open: "Open", yours: "Yours", urgent: "Urgent", done: "Done", all: "All", search: "Search tasks",
    noMatch: "No task matches.", addTask: "Add a task", addSub: "Add a subtask", addPlaceholder: "What needs to be done? Enter adds it, Esc closes",
    doneWhen: "Done when", locked: "Locked: {n} tasks under it are still open", locked1: "Locked: 1 task under it is still open",
    lockedNotice: "Finish what is under it first: {list}", waitingFor: "Finish these first", subtasks: "Subtasks", partOf: "Part of",
    brokenTick: "Ticked in the file, but there is open work under it, so it does not count as done.",
    markDone: "Mark as done", reopen: "Reopen", edit: "Edit", save: "Save", cancel: "Cancel", taskText: "Task", notes: "Notes", notesPlaceholder: "Details, links, what done looks like. Plain Markdown.",
    showInBoard: "Show in the board note", commitsFor: "Commits", fromWorklog: "From the worklog", noDetail: "No details written yet.", addDetail: "Write some",
    ready: "ready", question: "question", you: "yours", blocked: "blocked", pick: "Pick a task to see what it is.",
    measures: "Measures", lately: "Lately", allEntries: "All entries in the worklog", parked: "{n} ideas parked for later",
    changed: "The board changed in the meantime. Try again.", empty: "Write the task first.",
    name: "Name", goal: "Goal", goalHint: "One sentence: what does done look like?", repo: "Code folder", repoHint: "Optional. Commits and Claude hours come from here.",
    target: "Target date", targetHint: "Optional.", where: "Folder", create: "Create project", exists: "{f} already has a desk.", needName: "Give the project a name.", noRepo: "That code folder does not exist.",
    language: "Language", auto: "Same as Obsidian", projectFolder: "Folder for new projects", measureHours: "Measure Claude hours",
    measureHint: "Reads Claude Code's session files on this computer. Nothing is sent anywhere; only start and end times are kept, in hours.json in the plugin folder.",
    sessions: "Claude Code sessions", sessionsHint: "Leave empty for ~/.claude/projects", openDash: "Open", howHours: "Counts from your message to the end of Claude's answer. Long breaks and the time Claude waits for you are left out.",
    h: "h", min: "min", hoursThisWeek: "{h} this week", first: "Start here",
  },
  tr: {
    projects: "Projeler", project: "Proje", newProject: "Yeni proje", newProjectHint: "Projenin klasörünü ve notlarını kurar",
    noProjects: "Henüz proje yok", noProjectsHint: "Proje, düz notlardan oluşan bir klasördür: masa, iş ağacı ve iş defteri. İlkini buradan kur ya da Claude'a \"masa kur\" de.",
    notFound: "Bu projenin masa notu bulunamadı.", noKanban: "Masanın yanında henüz Kanban.md yok.", createKanban: "Oluştur",
    allProjects: "Bütün projeler", desk: "Masa", kanban: "Kanban", worklog: "İş Defteri", openDesk: "Masa notunu açar", openKanban: "Kanban notunu açar", openWorklog: "İş Defteri'ni açar",
    tasksDone: "{b} işin {a} tanesi bitti", daysLeft: "{n} gün kaldı", dayLeft: "1 gün kaldı", dueToday: "bugün bitiyor", daysLate: "{n} gün geçti", dayLate: "1 gün geçti",
    quiet: "{n} gündür hareket yok", next: "Sırada", nothingReady: "Başlanabilecek iş yok.", allDone: "Bütün işler bitti.", more: "{n} iş daha hazır",
    hours: "Claude saati", commits: "Commit", today: "Bugün", last7: "Son 7 gün", total: "Toplam", busiest: "En yoğun gün", since: "{d} tarihinden beri",
    none: "yok", noHours: "Bu proje için henüz Claude Code oturumu bulunamadı.", measuring: "Claude Code oturumları okunuyor…",
    noHoursAll: "Henüz Claude Code oturumu bulunamadı. Claude bir projenin deposunda çalışınca saatler burada görünür.", dayEmpty: "Bu güne ait kayıt yok.",
    commitsN: "{n} commit", commit1: "1 commit", entriesN: "{n} defter kaydı", entry1: "1 defter kaydı",
    tasks: "İşler", open: "Açık", yours: "Sende", urgent: "Acil", done: "Biten", all: "Hepsi", search: "İşlerde ara",
    noMatch: "Eşleşen iş yok.", addTask: "İş ekle", addSub: "Altına iş ekle", addPlaceholder: "Ne yapılacak? Enter ekler, Esc kapatır",
    doneWhen: "Bitti ölçüsü", locked: "Kilitli: altında {n} açık iş var", locked1: "Kilitli: altında 1 açık iş var",
    lockedNotice: "Önce altındakiler bitmeli: {list}", waitingFor: "Önce bunlar bitmeli", subtasks: "Alt işler", partOf: "Üst iş",
    brokenTick: "Dosyada bitti işaretli ama altında açık iş var; bu yüzden bitmiş sayılmıyor.",
    markDone: "Bitti işaretle", reopen: "Yeniden aç", edit: "Düzenle", save: "Kaydet", cancel: "Vazgeç", taskText: "İş", notes: "Ayrıntı", notesPlaceholder: "Ayrıntı, bağlantı, ne olunca bitmiş sayılır. Düz Markdown.",
    showInBoard: "Kanban notunda göster", commitsFor: "Commit'ler", fromWorklog: "İş Defteri'nden", noDetail: "Henüz ayrıntı yazılmamış.", addDetail: "Yaz",
    ready: "hazır", question: "soru", you: "sende", blocked: "bekliyor", pick: "Ne olduğunu görmek için bir iş seç.",
    measures: "Ölçüler", lately: "Son yapılanlar", allEntries: "İş Defteri'nin tamamı", parked: "{n} fikir sonrası için park edildi",
    changed: "Kanban bu arada değişti. Yeniden dene.", empty: "Önce işi yaz.",
    name: "Ad", goal: "Hedef", goalHint: "Tek cümle: bitince ne olmuş olacak?", repo: "Kod klasörü", repoHint: "İsteğe bağlı. Commit'ler ve Claude saati buradan okunur.",
    target: "Hedef tarih", targetHint: "İsteğe bağlı.", where: "Klasör", create: "Projeyi kur", exists: "{f} içinde zaten masa var.", needName: "Projeye bir ad ver.", noRepo: "Bu kod klasörü yok.",
    language: "Dil", auto: "Obsidian ile aynı", projectFolder: "Yeni projelerin klasörü", measureHours: "Claude saatini ölç",
    measureHint: "Claude Code'un bu bilgisayardaki oturum dosyalarını okur. Hiçbir yere bir şey gönderilmez; yalnız başlangıç ve bitiş saatleri eklenti klasöründeki hours.json'da tutulur.",
    sessions: "Claude Code oturumları", sessionsHint: "Boş bırakılırsa ~/.claude/projects", openDash: "Aç", howHours: "Mesajından Claude'un cevabının sonuna kadar geçen süre sayılır. Uzun boşluklar ve Claude'un seni beklediği zaman sayılmaz.",
    h: "sa", min: "dk", hoursThisWeek: "bu hafta {h}", first: "Buradan başla",
  },
};

let LANG = "en";
const t = (key, vars) => {
  let s = (TEXT[LANG] && TEXT[LANG][key]) || TEXT.en[key] || key;
  for (const k in vars || {}) s = s.split(`{${k}}`).join(vars[k]);
  return s;
};

/* ---------------- Dates and numbers ---------------- */

const pad = (n) => String(n).padStart(2, "0");
const isoOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const todayISO = () => isoOf(new Date());
const fromISO = (iso) => new Date(iso + "T00:00");
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const dayDiff = (a, b) => Math.round((fromISO(b) - fromISO(a)) / 864e5);
const shortDate = (iso) => (iso ? `${+iso.slice(8)} ${MONTHS[LANG][+iso.slice(5, 7) - 1]}` : "");
const longDate = (iso) => `${+iso.slice(8)} ${MONTHS_LONG[LANG][+iso.slice(5, 7) - 1]} ${iso.slice(0, 4)}`;
const percent = (a, b) => (b ? Math.round((a / b) * 100) : 0);
const num = (n, digits) => n.toLocaleString(LANG === "tr" ? "tr-TR" : "en-US", { maximumFractionDigits: digits || 0 });
/** Seconds as "45 min" or "3.2 h". */
function duration(sec) {
  if (!sec) return `0 ${t("h")}`;
  if (sec < 3570) return `${Math.max(1, Math.round(sec / 60))} ${t("min")}`;
  const h = sec / 3600;
  return `${num(h, h < 100 ? 1 : 0)} ${t("h")}`;
}

/* ---------------- The board: parsing ---------------- */

function plain(s) {
  return (s || "")
    .replace(/\[\[([^\]|]+)(?:\|([^\]]*))?\]\]/g, (_, a, b) => b || a)
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*\*|~~/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Short label of a task: its bold lead-in, else the text up to the first parenthesis or dash. */
function taskLabel(raw) {
  const bold = raw.match(/^\*\*(.+?)\*\*/);
  if (bold) return plain(bold[1]).replace(/[:.]$/, "");
  const s = plain(raw).split(/ \(| — | → |; |(?<!\d)\. /)[0];
  return s.length > 90 ? s.slice(0, 88).trimEnd() + "…" : s;
}

/** What a row shows: the label without a long aside in parentheses; the full text is in the task's details. */
const rowLabel = (label) => { const cut = label.replace(/\s*\([^)]*\)?\s*$/, ""); return cut.length >= 6 ? cut : label; };
const calm = (s) => plain(s).replace(/[🟢🟡🔵⛔✅]\s*/gu, "");

const isUrgent = (s) => /#urgent|#acil|⚠️|\burgent\b|\bacil\b/i.test(s || "");
const DONE_WHEN = /^\*\*(?:Done when|Bitti ölçüsü):?\*\*:?/i;
const TASK = /^([ \t]*)[-*+] \[(.)\]\s+(.*)$/;
const width = (ws) => [...ws].reduce((a, c) => a + (c === "\t" ? 4 : 1), 0);
const HASH = /`([0-9a-f]{7,40})`/g;
const hashesOf = (s) => [...(s || "").matchAll(HASH)].map((m) => m[1]);

function laneKind(name) {
  if (/^(doing|in progress|yapılıyor)/i.test(name)) return "doing";
  if (/^(done|bitti)$/i.test(name)) return "done";
  if (/later|parked|archive|sonrası|park|arşiv/i.test(name)) return "parked";
  if (/^\d+\./.test(name)) return "category";
  return "list";
}

const OWNER_TAG = /\s*[🟢🟡🔵]\s*(ready|question|yours|hazır|soru|sende)(?![\p{L}])/giu; // shown as a word on the row instead

/** Who the next move belongs to, from the tags "while you are away" runs put on tasks. */
function ownerOf(raw) {
  if (/🔵/.test(raw)) return "you";
  if (/🟡/.test(raw)) return "question";
  if (/⛔/.test(raw)) return "blocked";
  if (/🟢/.test(raw)) return "ready";
  return null;
}

function parseBoard(text) {
  const lines = (text || "").split("\n");
  const lanes = [];
  let lane = null, group = null, stack = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.startsWith("%% kanban:settings")) break;
    const h = line.match(/^##\s+(.+)/);
    if (h) {
      const name = h[1].trim();
      lane = {
        name, line: i, kind: laneKind(name), no: (name.match(/^(\d+)\./) || [])[1] || null,
        title: name.replace(/^\d+\.\s*/, "").split(/ \(|; /)[0].replace(/\[\[([^\]|]+\|)?([^\]]+)\]\]/g, "$2"),
        doneWhen: null, doneWhenLine: null, roots: [],
      };
      lanes.push(lane); group = null; stack = [];
      continue;
    }
    if (!lane) continue;
    const m = line.match(TASK);
    if (m) {
      const indent = width(m[1]), raw = m[3].trim(), checked = m[2] !== " ";
      if (!indent && DONE_WHEN.test(raw)) { lane.doneWhen = raw.replace(DONE_WHEN, "").trim(); lane.doneWhenLine = i; stack = []; continue; }
      const letter = !indent && raw.match(/^\*\*(\p{Lu}) · ([^*]+)\*\*/u);
      if (letter) { group = `${letter[1]} · ${letter[2].trim()}`; stack = []; continue; }
      while (stack.length && stack[stack.length - 1].indent >= indent) stack.pop();
      const parent = stack[stack.length - 1] || null;
      const node = {
        line: i, end: i + 1, ws: m[1], indent, raw, checked, parent, lane, group, children: [], notes: [], noteLines: [],
        label: taskLabel(raw), urgent: isUrgent(raw), owner: ownerOf(raw),
      };
      (parent ? parent.children : lane.roots).push(node);
      stack.push(node);
      for (let p = parent; p; p = p.parent) p.end = i + 1;
      continue;
    }
    if (!line.trim()) continue;
    const ws = line.match(/^[ \t]*/)[0];
    if (ws && stack.length) {
      while (stack.length > 1 && stack[stack.length - 1].indent >= width(ws)) stack.pop();
      const node = stack[stack.length - 1];
      node.notes.push(line); node.noteLines.push(i);
      for (let p = node; p; p = p.parent) p.end = i + 1;
      continue;
    }
    stack = [];
    const sep = line.match(/^\*\*([^*]+)\*\*\s*$/);
    if (sep && !/^complete$/i.test(sep[1].trim())) group = sep[1].trim();
  }
  const seen = {};
  const settle = (n, prefix) => {
    const base = `${prefix}/${n.label}`;
    seen[base] = (seen[base] || 0) + 1;
    n.key = seen[base] > 1 ? `${base}#${seen[base]}` : base;
    n.children.forEach((c) => settle(c, n.key));
    n.openChildren = n.children.filter((c) => !c.done);
    n.done = n.checked && !n.openChildren.length;
    n.total = 1 + n.children.reduce((a, c) => a + c.total, 0);
    n.doneCount = (n.done ? 1 : 0) + n.children.reduce((a, c) => a + c.doneCount, 0);
  };
  for (const l of lanes) {
    l.roots.forEach((n) => settle(n, l.name));
    l.total = l.roots.reduce((a, n) => a + n.total, 0);
    l.done = l.roots.reduce((a, n) => a + n.doneCount, 0);
  }
  return lanes;
}

const walk = (nodes, fn) => nodes.forEach((n) => { fn(n); walk(n.children, fn); });
function allNodes(lanes) { const out = []; lanes.forEach((l) => walk(l.roots, (n) => out.push(n))); return out; }
const isReady = (n) => !n.done && !n.openChildren.length;

/** Everything the screens need to know about a board. Parked lanes do not count. */
function summarize(lanes) {
  const counted = lanes.filter((l) => l.kind !== "parked");
  const nodes = allNodes(counted);
  const rank = (n) => (ownTree(n, (x) => x.urgent) ? 0 : n.lane.kind === "doing" ? 1 : n.lane.kind === "category" ? 2 : 3);
  const free = nodes.filter((n) => isReady(n) && !ownTree(n, (x) => x.owner === "you" || x.owner === "blocked" || x.owner === "question"));
  const ready = free.map((n, i) => [rank(n), i, n]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((x) => x[2]);
  return { total: nodes.length, done: nodes.filter((n) => n.done).length, ready, parked: lanes.filter((l) => l.kind === "parked").reduce((a, l) => a + l.total, 0) };
}
function ownTree(n, test) { for (let p = n; p; p = p.parent) if (test(p)) return true; return false; }

/* ---------------- The board: editing ----------------
   Every edit is text in, text out. It finds the task by its line and its exact words, and refuses when they do not match. */

class BoardChanged extends Error {}

function locate(text, ref) {
  const lanes = parseBoard(text);
  const nodes = allNodes(lanes);
  const exact = nodes.find((n) => n.line === ref.line && n.raw === ref.raw);
  if (exact) return exact;
  const same = nodes.filter((n) => n.raw === ref.raw && n.lane.name === ref.lane.name);
  if (same.length === 1) return same[0];
  throw new BoardChanged(t("changed"));
}

const setBox = (line, on) => line.replace(/^([ \t]*[-*+] \[).(\])/, `$1${on ? "x" : " "}$2`);
const DATE_MARK = / → ✅ \d{4}-\d{2}-\d{2}$/;

function reopenUp(lines, node) {
  for (let p = node; p; p = p.parent) if (p.checked) lines[p.line] = setBox(lines[p.line], false).replace(DATE_MARK, "");
}

function setChecked(text, ref, on) {
  const node = locate(text, ref);
  const lines = text.split("\n");
  if (on) {
    if (node.openChildren.length) throw new Error(t("lockedNotice", { list: node.openChildren.map((c) => c.label).join(", ") }));
    lines[node.line] = setBox(lines[node.line], true) + (/✅/.test(node.raw) ? "" : ` → ✅ ${todayISO()}`);
  } else reopenUp(lines, node);
  return lines.join("\n");
}

const oneLine = (s) => (s || "").replace(/\s+/g, " ").trim();

function addChild(text, ref, title) {
  title = oneLine(title);
  if (!title) throw new Error(t("empty"));
  const node = locate(text, ref);
  const lines = text.split("\n");
  const ws = node.children.length ? node.children[0].ws : node.ws + "\t";
  reopenUp(lines, node);
  lines.splice(node.end, 0, `${ws}- [ ] ${title}`);
  return lines.join("\n");
}

function addRoot(text, laneName, title) {
  title = oneLine(title);
  if (!title) throw new Error(t("empty"));
  const lines = text.split("\n");
  const lanes = parseBoard(text);
  const lane = lanes.find((l) => l.name === laneName);
  if (!lane) throw new BoardChanged(t("changed"));
  const last = lane.roots[lane.roots.length - 1];
  const at = last ? last.end : (lane.doneWhenLine ?? lane.line) + 1;
  lines.splice(at, 0, ...(at === lane.line + 1 ? ["", `- [ ] ${title}`] : [`- [ ] ${title}`]));
  return lines.join("\n");
}

/** Replaces a task's own line and its notes; its subtasks stay where they are. */
function editTask(text, ref, title, notes) {
  title = oneLine(title);
  if (!title) throw new Error(t("empty"));
  const node = locate(text, ref);
  const lines = text.split("\n");
  const ws = node.children.length ? node.children[0].ws : node.ws + "\t";
  const fresh = (notes || "").replace(/\s+$/, "").split("\n").filter((l) => l.trim())
    .map((l) => ws + l.replace(/^([ \t]*[-*+]) \[(.)\] /, "$1 ")); // a checkbox in the notes would turn into a subtask
  for (const i of [...node.noteLines].reverse()) lines.splice(i, 1);
  lines[node.line] = lines[node.line].replace(TASK, (_, a, b) => `${a}- [${b}] ${title}`);
  lines.splice(node.line + 1, 0, ...fresh);
  return lines.join("\n");
}

/** Notes without the indentation that ties them to their task. */
function notesText(node) {
  if (!node.notes.length) return "";
  const cut = Math.min(...node.notes.map((l) => l.match(/^[ \t]*/)[0].length));
  return node.notes.map((l) => l.slice(cut)).join("\n");
}

/** The part of a task line after its label; long " · " chains become a list. */
function bodyText(node) {
  let s = node.raw.replace(/^\*\*(.+?)\*\*:?\s*/, "");
  if (s === node.raw) s = plain(node.raw) === node.label ? "" : node.raw;
  const parts = s.split(/\s+·\s+/);
  s = parts.length >= 3 ? parts.map((p) => `- ${p}`).join("\n") : s;
  return s.replace(OWNER_TAG, "").trim();
}

/* ---------------- Worklog, desk, git ---------------- */

const MONTH_LOOKUP = {};
for (const l of ["en", "tr"]) {
  MONTHS_LONG[l].forEach((n, i) => { MONTH_LOOKUP[n.toLocaleLowerCase(l)] = i; });
  MONTHS[l].forEach((n, i) => { MONTH_LOOKUP[n.toLocaleLowerCase(l)] = i; });
}

function headingDate(s) {
  const iso = (s || "").match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (iso) return `${iso[1]}-${pad(iso[2])}-${pad(iso[3])}`;
  const m = (s || "").match(/(\d{1,2})\s+(\p{L}+)\.?\s+(\d{4})/u);
  if (!m) return null;
  const month = MONTH_LOOKUP[m[2].toLocaleLowerCase("tr")] ?? MONTH_LOOKUP[m[2].toLowerCase()];
  return month === undefined ? null : `${m[3]}-${pad(month + 1)}-${pad(m[1])}`;
}

function parseWorklog(text) {
  const days = [];
  let day = null;
  for (const line of (text || "").split("\n")) {
    const h = line.match(/^##\s+(.+)/);
    if (h) { day = { heading: h[1].trim(), date: headingDate(h[1]), entries: [] }; days.push(day); continue; }
    const m = day && line.match(/^- (.+)/);
    if (m) day.entries.push({ raw: m[1], text: plain(m[1]), hashes: hashesOf(m[1]), date: day.date });
  }
  return days;
}

function parseMeasures(text, headings) {
  const lines = (text || "").split("\n");
  let i = -1;
  for (const h of headings) { i = lines.findIndex((s) => /^#+\s/.test(s) && s.includes(h)); if (i >= 0) break; }
  const rows = [];
  if (i < 0) return rows;
  for (let j = i + 1; j < lines.length && !/^#+\s/.test(lines[j]); j++) {
    const s = lines[j].trim();
    if (s.startsWith("|") && !/^\|[\s:|-]+\|$/.test(s)) rows.push(s.replace(/^\||\|$/g, "").split("|").map(plain));
  }
  return rows;
}

function parseDeskBlock(text) {
  const m = (text || "").match(new RegExp("```(?:" + DESK_FENCES.join("|") + ")\\s*\\n([\\s\\S]*?)```"));
  if (!m) return null;
  const out = {};
  for (const line of m[1].split("\n")) {
    const k = line.match(/^\s*(\p{L}+)\s*:\s*(.*?)\s*$/u);
    if (k) out[KEY_ALIASES[k[1].toLowerCase()] || k[1].toLowerCase()] = k[2];
  }
  return out;
}

function expandHome(p) {
  if (!p) return "";
  return p === "~" || /^~[\\/]/.test(p) ? path.join(os.homedir(), p.slice(1)) : p;
}

function runGit(repo, args) {
  return new Promise((resolve) => {
    try {
      require("child_process").execFile("git", ["-C", repo, ...args], { maxBuffer: 16 * 1024 * 1024 }, (err, out) => resolve(err ? null : out));
    } catch (_) { resolve(null); }
  });
}

const gitCache = new Map();
/** Commits per day over the whole history. */
async function commitDays(repo) {
  if (!repo) return null;
  const hit = gitCache.get(repo);
  if (hit && Date.now() - hit.at < 60e3) return hit.value;
  const out = await runGit(repo, ["log", "--pretty=%ad", "--date=short"]);
  let value = null;
  if (out !== null) { value = {}; for (const d of out.split("\n")) if (d) value[d] = (value[d] || 0) + 1; }
  gitCache.set(repo, { at: Date.now(), value });
  return value;
}

async function commitDetails(repo, hashes) {
  if (!repo || !hashes.length) return [];
  const out = await runGit(repo, ["log", "--no-walk", "--ignore-missing", "--shortstat", "--date=short", "--pretty=tformat:%x1e%h%x1f%ad%x1f%s", ...hashes.slice(0, 40)]);
  return (out || "").split("\x1e").slice(1).map((block) => {
    const [head, ...rest] = block.split("\n");
    const [hash, date, subject] = head.split("\x1f");
    const stat = rest.join(" ");
    return { hash, date, subject, files: +(stat.match(/(\d+) files? changed/) || [0, 0])[1], added: +(stat.match(/(\d+) insertion/) || [0, 0])[1], removed: +(stat.match(/(\d+) deletion/) || [0, 0])[1] };
  });
}

/* ---------------- Claude hours ----------------
   A session file is a list of timestamped events. Time counts from a prompt to the end of the answer: the gap before a
   new prompt is the person, not Claude, and a very long gap is a pause. Which project a stretch belongs to
   follows the files Claude touches, because one session often works on several projects.
   hours.json keeps the stretches, so a day survives after Claude Code deletes its old transcripts. */

const TOOL_BREAK = 615; // a tool runs for 10 minutes at most; longer means it waited for a permission
const MODEL_BREAK = 2700; // one long answer can take this long to write; longer means the computer slept
const NOWHERE = "-"; // time in a repo that is not a project here

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** projects: [{ key, repo, folder }], folder relative to the vault. Returns text -> project key | NOWHERE | null. */
function projectMatcher(projects, vault) {
  const home = os.homedir();
  const forms = (p) => (p.startsWith(home + path.sep) ? [p, "~" + p.slice(home.length), "$HOME" + p.slice(home.length)] : [p]);
  const end = "(?![\\p{L}\\p{N}_-])";
  const rules = projects.map((p) => {
    const needles = [...(p.repo ? forms(p.repo) : []), ...(vault && p.folder ? forms(path.join(vault, p.folder)) : []), ...(p.folder.includes("/") ? [p.folder] : [])];
    return { key: p.key, re: needles.length ? new RegExp(`(?:${needles.map((n) => escapeRe(n.normalize("NFC"))).join("|")})${end}`, "gu") : null };
  }).filter((r) => r.re);
  const parents = [...new Set(projects.filter((p) => p.repo).map((p) => path.dirname(p.repo)).filter((d) => d !== home && d !== path.dirname(home) && d !== path.sep))];
  const names = projects.filter((p) => p.repo).map((p) => escapeRe(path.basename(p.repo).normalize("NFC")));
  const other = parents.length
    ? new RegExp(`(?:${parents.flatMap(forms).map((d) => escapeRe(d.normalize("NFC"))).join("|")})/(?!(?:${names.join("|")})${end})[\\p{L}\\p{N}_.-]+`, "gu") : null;
  return (text, current) => {
    const s = text.normalize("NFC");
    let best = null, most = 0;
    const consider = (key, n) => { if (n > most || (n && n === most && key === current)) { best = key; most = n; } };
    for (const r of rules) consider(r.key, (s.match(r.re) || []).length);
    if (other) consider(NOWHERE, (s.match(other) || []).length);
    return best;
  };
}

function pushSpan(spans, key, a, b) {
  const list = spans[key] || (spans[key] = []);
  const last = list[list.length - 1];
  if (last && a <= last[1] + 1) last[1] = Math.max(last[1], b);
  else list.push([a, b]);
}

/** Feeds one transcript line into the state of its file: { last, cur, cwd, sp }. */
function feedLine(st, line, match) {
  if (line.charCodeAt(0) !== 123 || !line.includes('"timestamp"')) return;
  let e;
  try { e = JSON.parse(line); } catch (_) { return; }
  if (e.type !== "user" && e.type !== "assistant") return;
  const at = Math.floor(Date.parse(e.timestamp) / 1000);
  if (!at) return;
  const blocks = Array.isArray(e.message && e.message.content) ? e.message.content : [];
  const isResult = blocks.some((b) => b && b.type === "tool_result");
  let key = null;
  if (e.type === "assistant") {
    const used = blocks.filter((b) => b && b.type === "tool_use").map((b) => JSON.stringify(b.input || {}));
    if (used.length) key = match(used.join("\n").replace(/\\"/g, '"'), st.cur);
  }
  if (!key && e.cwd && e.cwd !== st.cwd) key = match(e.cwd, st.cur);
  if (e.cwd) st.cwd = e.cwd;
  if (key) {
    if (!st.cur && st.sp["?"]) { for (const [a, b] of st.sp["?"]) pushSpan(st.sp, key, a, b); delete st.sp["?"]; }
    st.cur = key;
  }
  const isPrompt = e.type === "user" && !isResult;
  if (st.last && !isPrompt && at > st.last && at - st.last <= (isResult ? TOOL_BREAK : MODEL_BREAK)) pushSpan(st.sp, st.cur || "?", st.last, at);
  if (!st.last || at > st.last) st.last = at;
}

async function readTranscript(file, st, match) {
  const fh = await fs.promises.open(file, "r");
  try {
    const buf = Buffer.allocUnsafe(4 * 1024 * 1024);
    let rest = Buffer.alloc(0);
    for (;;) {
      const { bytesRead } = await fh.read(buf, 0, buf.length, st.o + rest.length);
      if (!bytesRead) break;
      const data = Buffer.concat([rest, buf.subarray(0, bytesRead)]);
      let from = 0, nl;
      while ((nl = data.indexOf(10, from)) >= 0) {
        const head = data.latin1Slice(from, Math.min(nl, from + 24));
        // bookkeeping lines (request logs, snapshots) start with their type and can be megabytes long
        if (!head.startsWith('{"type":"') || /^\{"type":"(user|assistant)"/.test(head)) feedLine(st, data.toString("utf8", from, nl), match);
        from = nl + 1;
      }
      st.o += from;
      rest = Buffer.from(data.subarray(from));
      await new Promise((r) => setTimeout(r, 0)); // keep Obsidian responsive
    }
  } finally { await fh.close(); }
}

async function listTranscripts(dir) {
  const out = [];
  const visit = async (d, depth) => {
    let items;
    try { items = await fs.promises.readdir(d, { withFileTypes: true }); } catch (_) { return; }
    for (const it of items) {
      const p = path.join(d, it.name);
      if (it.isDirectory()) { if (depth < 5) await visit(p, depth + 1); } else if (it.name.endsWith(".jsonl")) out.push(p);
    }
  };
  await visit(dir, 0);
  return out;
}

/** Reads what is new in the transcripts into `store` ({ v, roots, files }). Returns true when something changed. */
async function scanTranscripts(dir, projects, vault, store) {
  const roots = JSON.stringify(projects.map((p) => [p.key, p.repo || ""]).sort());
  const match = projectMatcher(projects, vault);
  const again = store.roots !== roots;
  let changed = again;
  for (const file of await listTranscripts(dir)) {
    const name = path.basename(file, ".jsonl");
    let stat;
    try { stat = await fs.promises.stat(file); } catch (_) { continue; }
    let st = store.files[name];
    if (st && !again && st.o <= stat.size && st.m === stat.mtimeMs) continue;
    if (!st || again || st.o > stat.size) st = { o: 0, sp: {} };
    const before = st.o;
    try { await readTranscript(file, st, match); } catch (_) { continue; }
    st.m = stat.mtimeMs;
    store.files[name] = st;
    if (st.o !== before) changed = true;
  }
  store.roots = roots;
  return changed;
}

/** Seconds per day for a project key, or for all projects with key null. Sessions running side by side count once. */
function hoursPerDay(store, key) {
  const spans = [];
  for (const f of Object.values(store.files)) {
    for (const k in f.sp) if (key === null ? k !== "?" && k !== NOWHERE : k === key) spans.push(...f.sp[k]);
  }
  spans.sort((a, b) => a[0] - b[0]);
  const days = {};
  let from = null, to = null;
  const flush = () => {
    while (from < to) {
      const d = new Date(from * 1000);
      const cut = Math.min(to, Math.floor(addDays(d, 1).getTime() / 1000));
      const iso = isoOf(d);
      days[iso] = (days[iso] || 0) + (cut - from);
      from = cut;
    }
  };
  for (const [a, b] of spans) {
    if (from === null) { from = a; to = b; } else if (a <= to) to = Math.max(to, b);
    else { flush(); from = a; to = b; }
  }
  if (from !== null) flush();
  return days;
}

/* ---------------- Projects ---------------- */

const FILES = {
  en: { desk: "Desk.md", worklog: "Worklog.md", decisions: "Decisions.md", later: "Later.md", notes: "Notes.md", fence: "desk" },
  tr: { desk: "Masa.md", worklog: "İş Defteri.md", decisions: "Kararlar.md", later: "Sonrası.md", notes: "Notlarım.md", fence: "pano" },
};

/** The notes of a new project, as { file name: text }. Same shape as the desk the Claude skill sets up. */
function deskFiles({ name, goal, repo, end }) {
  const f = FILES[LANG], today = todayISO(), tr = LANG === "tr";
  const keys = tr ? ["baslik", "alt", "repo", "baslangic", "bitis"] : ["title", "subtitle", "repo", "start", "end"];
  const block = [name, goal, repo, today, end].map((v, i) => (v ? `${keys[i]}: ${v}` : null)).filter(Boolean).join("\n");
  const L = tr
    ? ["Yapılıyor", "Denenecek", "1. İlk sürüm", "Bitti", "Sonrası", "**Bitti ölçüsü:**"]
    : ["Doing", "To test", "1. First version", "Done", "Later", "**Done when:**"];
  const lanes = L.slice(0, 5).map((l, i) => `## ${l}\n\n${i === 2 ? `- [ ] ${L[5]} ${goal || "…"}\n` : ""}`).join("\n\n");
  return {
    [f.desk]: `# ${name}\n\n\`\`\`${f.fence}\n${block}\n\`\`\`\n\n## ${tr ? "Hedef" : "Goal"}\n\n${goal || "…"}\n\n## ${tr ? "Senden bekleyen kararlar" : "Decisions waiting on you"}\n\n\n## ${tr ? "Durum tablosu" : "Status"}\n\n| ${tr ? "Alan | Ölçü | Bugün | Hedef" : "Area | Measure | Today | Target"} |\n|---|---|---|---|\n`,
    "Kanban.md": `---\n\nkanban-plugin: board\n\n---\n\n${lanes}\n\n%% kanban:settings\n\`\`\`\n{"kanban-plugin":"board"}\n\`\`\`\n%%\n`,
    [f.worklog]: `# ${f.worklog.slice(0, -3)}: ${name}\n\n${tr ? "Yapılan her işin kaydı. Satır silinmez, yalnız eklenir." : "Every piece of work. Nothing is deleted, only added."}\n\n## ${longDate(today)}\n\n- ${tr ? "Proje kuruldu." : "Project set up."}\n`,
    [f.decisions]: `# ${f.decisions.slice(0, -3)}: ${name}\n\n| ${tr ? "Tarih | Karar | Neden | Kim" : "Date | Decision | Why | Who"} |\n|---|---|---|---|\n`,
    [f.later]: `# ${f.later.slice(0, -3)}: ${name}\n\n${tr ? "Şimdiki hedef bitene kadar bekleyen fikirler." : "Ideas that wait until the current goal is done."}\n`,
    [f.notes]: `# ${f.notes.slice(0, -3)}: ${name}\n`,
  };
}

const QUIET_DAYS = 3;

/** What the schedule says: { text, late } or null without a target date. */
function deadline(cfg) {
  if (!cfg.end || !/^\d{4}-\d{2}-\d{2}$/.test(cfg.end)) return null;
  const left = dayDiff(todayISO(), cfg.end);
  const text = left === 0 ? t("dueToday") : left === 1 ? t("dayLeft") : left > 1 ? t("daysLeft", { n: left }) : left === -1 ? t("dayLate") : t("daysLate", { n: -left });
  return { text, late: left < 0, soon: left >= 0 && left <= 5 };
}

const sumSince = (days, from) => Object.keys(days).reduce((a, d) => (d >= from ? a + days[d] : a), 0);

/* ---------------- Pieces of the screen ---------------- */

function iconButton(parent, icon, label, onClick, cls) {
  const b = parent.createEl("button", { cls: `clickable-icon pdx-icon ${cls || ""}`, attr: { "aria-label": label, type: "button" } });
  setIcon(b, icon);
  b.onclick = (e) => { e.stopPropagation(); onClick(e); };
  return b;
}

function progressBar(parent, pct, label) {
  const bar = parent.createDiv({ cls: "pdx-bar", attr: { role: "progressbar", "aria-valuenow": pct, "aria-valuemin": 0, "aria-valuemax": 100, "aria-label": label } });
  bar.createDiv({ cls: "pdx-bar-fill" }).style.width = `${pct}%`;
  return bar;
}

const HEAT = {
  hours: { steps: [1, 3600, 3 * 3600, 6 * 3600], names: ["0", "<1", "1-3", "3-6", "6+"], text: duration },
  commits: { steps: [1, 3, 7, 15], names: ["0", "1-2", "3-6", "7-14", "15+"], text: (n) => (n === 1 ? t("commit1") : t("commitsN", { n })) },
};
const levelOf = (kind, v) => HEAT[kind].steps.filter((s) => v >= s).length;

/** The year grid: one column per week, Monday first. `onPick(iso)` runs when a day is clicked. */
function heatmap(parent, days, kind, { weeks, picked, onPick, px }) {
  const today = new Date();
  const monday = addDays(today, -((today.getDay() + 6) % 7));
  const first = addDays(monday, -7 * (weeks - 1));
  const wrap = parent.createDiv({ cls: "pdx-heat" });
  wrap.style.setProperty("--weeks", weeks);
  {
    wrap.style.setProperty("--cell", `${Math.max(11, Math.min(17, Math.floor((px - 40) / weeks) - 3))}px`);
    const months = wrap.createDiv({ cls: "pdx-heat-months", attr: { "aria-hidden": "true" } });
    let last = null, lastCol = -9;
    for (let w = 0; w < weeks; w++) {
      const d = addDays(first, w * 7 + 6);
      if (d.getMonth() !== last && w - lastCol >= 3 && (w > 0 || addDays(first, 7 * 2).getMonth() === first.getMonth()) && w < weeks - 1) {
        months.createSpan({ text: MONTHS[LANG][d.getMonth()] }).style.gridColumn = `${w + 1} / span 3`;
        lastCol = w;
      }
      last = d.getMonth();
    }
    const names = wrap.createDiv({ cls: "pdx-heat-days", attr: { "aria-hidden": "true" } });
    for (const n of WEEKDAYS[LANG]) names.createSpan({ text: n });
  }
  const grid = wrap.createDiv({ cls: "pdx-heat-grid" });
  for (let i = 0; i < weeks * 7; i++) {
    const d = addDays(first, i);
    if (d > today) break;
    const iso = isoOf(d), v = days[iso] || 0;
    const cell = grid.createDiv({ cls: `pdx-cell is-l${levelOf(kind, v)}${iso === picked ? " is-picked" : ""}` });
    cell.dataset.day = iso;
    cell.setAttribute("aria-label", `${longDate(iso)}: ${v ? HEAT[kind].text(v) : t("none")}`);
  }
  if (onPick) grid.onclick = (e) => { const day = e.target.dataset && e.target.dataset.day; if (day) onPick(day); };
  return wrap;
}

function heatLegend(parent, kind) {
  const l = parent.createDiv({ cls: "pdx-legend" });
  HEAT[kind].names.forEach((n, i) => l.createDiv({ cls: `pdx-cell is-l${i}`, attr: { "aria-label": kind === "hours" ? `${n} ${t("h")}` : n } }));
}

function stat(parent, label, value, hint) {
  const s = parent.createDiv({ cls: "pdx-stat", attr: hint ? { "aria-label": hint } : {} });
  s.createDiv({ cls: "pdx-stat-value", text: value });
  s.createDiv({ cls: "pdx-stat-label", text: label });
}

/** Week columns that fit in `px`, at most a year. */
const weeksFor = (px) => Math.max(12, Math.min(53, Math.floor((px - 40) / 14)));
/** Half a year, or back to the first day with something on it. */
function weeksOf(px, ...sets) {
  const first = sets.flatMap((d) => Object.keys(d || {})).sort()[0] || todayISO();
  return Math.min(weeksFor(px), Math.max(26, Math.ceil(dayDiff(first, todayISO()) / 7) + 2));
}
const PAGE = 920;
const innerWidth = (el) => Math.min(el.clientWidth, PAGE) - 96;

/** Heatmap with its numbers. `state` is { kind, day } and lives in the view. */
function activityPanel(parent, { hours, commits, state, redraw, dayDetails, busy, noHoursText, px }) {
  const box = parent.createDiv({ cls: "pdx-activity" });
  const kind = state.kind === "commits" && commits ? "commits" : "hours";
  const days = (kind === "commits" ? commits : hours) || {};
  const head = box.createDiv({ cls: "pdx-activity-head" });
  if (commits) {
    const seg = head.createDiv({ cls: "pdx-seg" });
    for (const k of ["hours", "commits"]) {
      const b = seg.createEl("button", { text: t(k), cls: k === kind ? "is-active" : "", attr: { type: "button", "aria-pressed": String(k === kind) } });
      b.onclick = () => { state.kind = k; redraw(); };
    }
  } else head.createDiv({ cls: "pdx-h", text: t("hours") });
  heatLegend(head, kind);
  if (kind === "hours") setIcon(head.createSpan({ cls: "pdx-info", attr: { "aria-label": t("howHours") } }), "info");
  const keys = Object.keys(days).sort();
  const body = box.createDiv({ cls: "pdx-activity-body" });
  const weeks = weeksOf(px, hours, commits);
  heatmap(body, days, kind, { weeks, px: weeks > 34 ? px : px - 225, picked: state.day, onPick: (d) => { state.day = state.day === d ? null : d; redraw(); } });
  const text = HEAT[kind].text;
  if (keys.length) {
    const top = keys.reduce((a, d) => (days[d] > days[a] ? d : a), keys[0]);
    const stats = body.createDiv({ cls: `pdx-stats ${weeks > 34 ? "is-row" : ""}` });
    stat(stats, t("today"), text(days[todayISO()] || 0));
    stat(stats, t("last7"), text(sumSince(days, isoOf(addDays(new Date(), -6)))));
    stat(stats, t("total"), text(sumSince(days, "")), t("since", { d: shortDate(keys[0]) }));
    stat(stats, t("busiest"), text(days[top]), longDate(top));
  } else box.createDiv({ cls: "pdx-muted", text: busy ? t("measuring") : kind === "hours" ? noHoursText : t("dayEmpty") });
  if (state.day && dayDetails) {
    const d = box.createDiv({ cls: "pdx-day" });
    const h = d.createDiv({ cls: "pdx-day-head" });
    h.createEl("strong", { text: longDate(state.day) });
    dayDetails(d, h, state.day);
  }
}

function dueChip(parent, due) { if (due) parent.createSpan({ cls: `pdx-chip ${due.late ? "is-late" : due.soon ? "is-soon" : ""}`, text: due.text }); }

function projectCard(parent, x, onOpen) {
  const { cfg, sum, hours } = x;
  const card = parent.createDiv({ cls: "pdx-card", attr: { role: "link", tabindex: "0" } });
  card.onclick = onOpen;
  card.onkeydown = (e) => { if (e.key === "Enter") onOpen(); };
  const open = sum.done < sum.total;
  const main = card.createDiv({ cls: "pdx-card-main" });
  const head = main.createDiv({ cls: "pdx-card-head" });
  head.createDiv({ cls: "pdx-card-title", text: cfg.title });
  if (open) dueChip(head, deadline(cfg));
  const next = main.createDiv({ cls: "pdx-card-next", attr: cfg.subtitle ? { "aria-label": cfg.subtitle } : {} });
  if (sum.ready.length) next.setText(`${t("next")}: ${rowLabel(sum.ready[0].label)}`);
  else next.setText(sum.total && !open ? t("allDone") : t("nothingReady"));
  const side = card.createDiv({ cls: "pdx-card-side" });
  const row = side.createDiv({ cls: "pdx-card-progress" });
  progressBar(row, percent(sum.done, sum.total), t("tasksDone", { a: sum.done, b: sum.total }));
  row.createSpan({ cls: "pdx-num", text: `${sum.done}/${sum.total}` });
  const week = hours ? sumSince(hours, isoOf(addDays(new Date(), -6))) : 0;
  side.createDiv({ cls: "pdx-card-week", text: week ? t("hoursThisWeek", { h: duration(week) }) : x.idle >= QUIET_DAYS && open ? t("quiet", { n: x.idle }) : "\u00a0" });
  setIcon(card.createSpan({ cls: "pdx-go" }), "chevron-right");
  return card;
}

/* ---------------- All projects ---------------- */

class ProjectListView extends ItemView {
  constructor(leaf, plugin) { super(leaf); this.plugin = plugin; this.heat = { kind: "hours", day: null }; }
  getViewType() { return VIEW_LIST; }
  getDisplayText() { return t("projects"); }
  getIcon() { return "layout-dashboard"; }
  async onOpen() { await this.draw(); this.plugin.measure(); }
  onResize() { const w = weeksFor(innerWidth(this.contentEl)); if (w !== this.weeks) this.draw(); }

  async draw() {
    const turn = (this.turn = (this.turn || 0) + 1);
    const items = await this.plugin.overview();
    if (turn !== this.turn) return;
    const root = this.contentEl, scroll = root.scrollTop;
    root.empty();
    root.addClass("pdx");
    const page = root.createDiv({ cls: "pdx-page" });
    const top = page.createDiv({ cls: "pdx-top" });
    top.createEl("h1", { text: t("projects") });
    const add = top.createDiv({ cls: "pdx-actions" }).createEl("button", { text: t("newProject"), attr: { "aria-label": t("newProjectHint"), type: "button" } });
    add.onclick = () => new NewProjectModal(this.plugin).open();
    if (!items.length) {
      add.addClass("mod-cta");
      page.createDiv({ cls: "pdx-empty", text: t("noProjectsHint") });
      return;
    }
    const px = innerWidth(root);
    this.weeks = weeksFor(px);
    if (this.plugin.settings.hours) {
      activityPanel(page, {
        hours: this.plugin.hours(null), commits: null, state: this.heat, redraw: () => this.draw(), busy: this.plugin.measuring, noHoursText: t("noHoursAll"), px,
        dayDetails: (box, head, day) => {
          const rows = items.map((x) => [x.cfg.title, (x.hours || {})[day] || 0, x]).filter((r) => r[1]).sort((a, b) => b[1] - a[1]);
          if (!rows.length) { box.createDiv({ cls: "pdx-muted", text: t("dayEmpty") }); return; }
          const ul = box.createEl("ul", { cls: "pdx-plainlist" });
          for (const [name, sec, x] of rows) {
            const li = ul.createEl("li");
            const a = li.createEl("a", { text: name });
            a.onclick = () => this.plugin.openProject(x.cfg.desk);
            li.createSpan({ cls: "pdx-num", text: duration(sec) });
          }
        },
      });
    }
    const list = page.createDiv({ cls: "pdx-cards" });
    for (const x of items) projectCard(list, x, () => this.plugin.openProject(x.cfg.desk));
    root.scrollTop = scroll;
  }
}

/* ---------------- One project ---------------- */

const WIDE = 780;

class ProjectView extends ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
    this.desk = null; this.cfg = null;
    this.heat = { kind: "hours", day: null };
    this.filter = "open"; this.query = "";
    this.folded = new Map(); // lane name or task key -> true (folded) / false (unfolded)
    this.selected = null; // task key
    this.adding = null; // { key | lane, value }
    this.editing = false;
  }
  getViewType() { return VIEW_PROJECT; }
  getDisplayText() { return this.cfg ? this.cfg.title : t("project"); }
  getIcon() { return "list-tree"; }
  getState() { return { desk: this.desk }; }
  async setState(state, result) {
    this.desk = (state && (state.desk || state.masa)) || this.desk;
    await super.setState(state, result);
    await this.draw();
    if (this.leaf.updateHeader) this.leaf.updateHeader(); // the tab; the bar above the view is separate
    if (this.titleEl) this.titleEl.setText(this.getDisplayText());
    this.plugin.measure();
  }
  onResize() {
    const w = this.contentEl.clientWidth;
    if (this.drawnWidth && ((w >= WIDE) !== (this.drawnWidth >= WIDE) || weeksFor(Math.min(w, PAGE) - 96) !== weeksFor(Math.min(this.drawnWidth, PAGE) - 96)) && !this.editing) this.draw();
  }

  openNote(p) { this.app.workspace.openLinkText(p, this.desk || "", "tab"); }

  async draw() {
    if (this.editing) return;
    const turn = (this.turn = (this.turn || 0) + 1);
    const cfg = this.desk ? await this.plugin.projectConfig(this.desk) : null;
    const [board, worklog, deskText, commits] = cfg
      ? await Promise.all([this.plugin.read(cfg.kanban), this.plugin.read(cfg.worklog), this.plugin.read(cfg.desk), commitDays(cfg.repo)]) : [];
    if (turn !== this.turn || this.editing) return;
    this.cfg = cfg;
    const root = this.contentEl, scroll = root.scrollTop;
    root.empty();
    root.addClass("pdx");
    this.drawnWidth = root.clientWidth;
    const page = root.createDiv({ cls: "pdx-page" });
    if (!cfg) {
      page.createDiv({ cls: "pdx-empty", text: t("notFound") });
      page.createEl("button", { text: t("allProjects") }).onclick = () => this.plugin.openList();
      return;
    }
    this.lanes = parseBoard(board || "");
    this.nodes = allNodes(this.lanes);
    this.sum = summarize(this.lanes);
    this.log = parseWorklog(worklog);
    this.commits = commits;

    this.drawTop(page);
    if (board === null) {
      page.createDiv({ cls: "pdx-empty", text: t("noKanban") });
      page.createEl("button", { text: t("createKanban"), cls: "mod-cta" }).onclick = async () => {
        await this.app.vault.create(cfg.kanban, deskFiles({ name: cfg.title, goal: cfg.subtitle })["Kanban.md"]);
        this.draw();
      };
      return;
    }
    if (this.plugin.settings.hours || commits) {
      activityPanel(page, {
        hours: this.plugin.settings.hours ? this.plugin.hours(cfg.folder) : {}, commits, state: this.heat, redraw: () => this.draw(),
        busy: this.plugin.measuring, noHoursText: t("noHours"), px: innerWidth(root), dayDetails: (b, h, d) => this.dayDetails(b, h, d),
      });
    }
    this.drawTasks(page);
    this.drawMeasures(page, parseMeasures(deskText, cfg.measures));
    this.drawLately(page);
    if (this.sum.parked) page.createDiv({ cls: "pdx-muted pdx-foot", text: t("parked", { n: this.sum.parked }) });
    root.scrollTop = scroll;
  }

  drawTop(page) {
    const { cfg, sum } = this;
    const top = page.createDiv({ cls: "pdx-top" });
    const name = top.createDiv({ cls: "pdx-name" });
    name.createEl("h1", { text: cfg.title });
    if (cfg.subtitle) name.createDiv({ cls: "pdx-goal", text: cfg.subtitle });
    const links = top.createDiv({ cls: "pdx-links" });
    iconButton(links, "layout-dashboard", t("allProjects"), () => this.plugin.openList());
    iconButton(links, "file-text", t("openDesk"), () => this.openNote(cfg.desk));
    iconButton(links, "square-kanban", t("openKanban"), () => this.openNote(cfg.kanban));
    iconButton(links, "book-open", t("openWorklog"), () => this.openNote(cfg.worklog));

    const due = deadline(cfg), open = sum.done < sum.total;
    const box = page.createDiv({ cls: "pdx-group-box" });
    const row = box.createDiv({ cls: "pdx-progress" });
    const line = row.createDiv({ cls: "pdx-progress-text" });
    line.createSpan({ text: t("tasksDone", { a: sum.done, b: sum.total }) });
    if (open) dueChip(line, due);
    progressBar(row, percent(sum.done, sum.total), t("tasksDone", { a: sum.done, b: sum.total }));
    const n = sum.ready[0];
    const next = box.createDiv({ cls: `pdx-next ${n ? "is-link" : ""}`, attr: n ? { role: "button", tabindex: "0" } : {} });
    next.createSpan({ cls: "pdx-next-word", text: t("next") });
    next.createSpan({ cls: "pdx-next-label", text: n ? rowLabel(n.label) : sum.total && !open ? t("allDone") : t("nothingReady") });
    if (n) {
      if (sum.ready.length > 1) next.createSpan({ cls: "pdx-num", text: t("more", { n: sum.ready.length - 1 }) });
      setIcon(next.createSpan({ cls: "pdx-go" }), "chevron-right");
      next.onclick = () => this.select(n.key, true);
      next.onkeydown = (e) => { if (e.key === "Enter") this.select(n.key, true); };
    }
  }

  dayDetails(box, head, day) {
    const sec = this.plugin.hours(this.cfg.folder)[day] || 0, n = (this.commits || {})[day] || 0;
    const entries = this.log.filter((g) => g.date === day).flatMap((g) => g.entries);
    head.createSpan({ cls: "pdx-muted", text: [sec && duration(sec), n && HEAT.commits.text(n), entries.length && (entries.length === 1 ? t("entry1") : t("entriesN", { n: entries.length }))].filter(Boolean).join(" · ") || t("dayEmpty") });
    this.entryList(box, entries);
  }

  entryList(box, entries) {
    if (!entries.length) return;
    const ul = box.createEl("ul", { cls: "pdx-entries" });
    for (const e of entries) this.markdown(e.raw, ul.createEl("li"));
  }

  markdown(md, el) {
    el.addClass("pdx-md");
    // "✅ step" list items become quiet checked lines
    Promise.resolve(MarkdownRenderer.render(this.app, md, el, this.cfg.kanban, this)).then(() => {
      for (const li of el.querySelectorAll("li")) {
        const first = li.firstChild;
        if (first && first.nodeType === 3 && /^\s*✅\s*/u.test(first.data)) { first.data = first.data.replace(/^\s*✅\s*/u, ""); li.addClass("is-checked"); }
      }
    });
    if (el.dataset.links) return;
    el.dataset.links = "1";
    el.addEventListener("click", (e) => {
      const a = e.target.closest && e.target.closest("a.internal-link");
      if (a) { e.preventDefault(); e.stopPropagation(); this.app.workspace.openLinkText(a.dataset.href || a.getAttribute("href"), this.cfg.kanban, "tab"); }
    });
  }

  /* ---- The tree ---- */

  matches(n) {
    if (this.query && !plain(n.raw + " " + n.notes.join(" ")).toLocaleLowerCase(LANG).includes(this.query.toLocaleLowerCase(LANG))) return false;
    if (this.filter === "open") return !n.done;
    if (this.filter === "done") return n.done;
    if (this.filter === "urgent") return !n.done && n.urgent;
    if (this.filter === "yours") return !n.done && (n.owner === "you" || n.owner === "question");
    return true;
  }

  drawTasks(page) {
    const box = page.createDiv({ cls: "pdx-work" });
    const left = box.createDiv({ cls: "pdx-treewrap" });
    const bar = left.createDiv({ cls: "pdx-filters" });
    const count = (f) => { const was = [this.filter, this.query]; this.filter = f; this.query = ""; const n = this.nodes.filter((x) => x.lane.kind !== "parked" && this.matches(x)).length; [this.filter, this.query] = was; return n; };
    for (const f of ["open", "yours", "urgent", "done", "all"]) {
      const n = count(f);
      if (!n && (f === "yours" || f === "urgent") && this.filter !== f) continue;
      const b = bar.createEl("button", { cls: "pdx-filter", attr: { type: "button" } });
      b.dataset.filter = f;
      b.createSpan({ text: t(f) });
      b.createSpan({ cls: "pdx-num", text: String(n) });
      b.onclick = () => { this.filter = f; this.draw(); };
    }
    const search = bar.createEl("input", { cls: "pdx-search", attr: { type: "search", placeholder: t("search"), "aria-label": t("search") } });
    search.value = this.query;
    search.oninput = () => { this.query = search.value; this.drawTree(); };

    this.treeEl = left.createDiv({ cls: "pdx-tree", attr: { role: "tree", "aria-label": t("tasks") } });
    this.treeEl.onkeydown = (e) => this.treeKeys(e);
    this.side = box.createDiv({ cls: "pdx-side" });
    if (!this.nodes.some((n) => n.key === this.selected)) this.selected = null;
    if (!this.selected && this.drawnWidth >= WIDE && this.sum.ready.length) this.selected = this.sum.ready[0].key;
    this.drawTree();
  }

  drawTree() {
    const tree = this.treeEl;
    tree.empty();
    for (const b of this.contentEl.querySelectorAll(".pdx-filter")) {
      b.toggleClass("is-active", b.dataset.filter === this.filter);
      b.setAttribute("aria-pressed", String(b.dataset.filter === this.filter));
    }
    let any = false, opened = false;
    for (const lane of this.lanes) {
      const keep = new Set();
      walk(lane.roots, (n) => { if (this.matches(n)) for (let p = n; p; p = p.parent) keep.add(p); });
      const addingHere = this.adding && this.adding.lane === lane.name;
      if (!keep.size && !addingHere && (this.query || this.filter !== "all") && !(this.filter === "open" && !lane.roots.length && lane.kind !== "done" && lane.kind !== "parked")) continue;
      any = any || keep.size > 0 || addingHere;
      // first visit: the lanes with something to start are open, up to the first category
      let folded = this.folded.get(lane.name);
      if (folded === undefined) {
        folded = lane.kind === "parked" || !keep.size || opened;
        if (!folded && lane.kind === "category") opened = true;
      }
      if (this.query || (this.filter !== "open" && this.filter !== "all" && this.filter !== "done")) folded = false;
      const sec = tree.createDiv({ cls: `pdx-lane ${folded ? "is-folded" : ""}` });
      const head = sec.createDiv({ cls: "pdx-lane-head", attr: { role: "treeitem", tabindex: "0", "aria-expanded": String(!folded) } });
      setIcon(head.createSpan({ cls: "pdx-fold" }), "chevron-down");
      head.createSpan({ cls: "pdx-lane-name", text: calm(lane.title) });
      if (lane.total) head.createSpan({ cls: "pdx-num", text: `${lane.done}/${lane.total}` });
      const fold = () => { this.folded.set(lane.name, !folded); this.drawTree(); };
      head.onclick = fold;
      head.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); fold(); } };
      iconButton(head, "plus", t("addTask"), () => { this.folded.set(lane.name, false); this.adding = { lane: lane.name, value: "" }; this.drawTree(); }, "pdx-add");
      if (folded) continue;
      if (lane.doneWhen) {
        const full = `${t("doneWhen")}: ${calm(lane.doneWhen)}`;
        sec.createDiv({ cls: "pdx-donewhen", text: full, attr: { "aria-label": full } });
      }
      const body = sec.createDiv({ cls: "pdx-branch is-root", attr: { role: "group" } });
      let group = null;
      for (const n of lane.roots) {
        if (!keep.has(n)) continue;
        if (n.group && n.group !== group) body.createDiv({ cls: "pdx-group", text: n.group });
        group = n.group;
        this.drawNode(body, n, keep);
      }
      if (addingHere) this.addInput(body);
    }
    if (!any && (this.query || !this.nodes.length || this.filter !== "open")) tree.createDiv({ cls: "pdx-muted pdx-nomatch", text: this.nodes.length ? t("noMatch") : t("first") });
    this.drawDetail();
  }

  drawNode(parent, n, keep) {
    const kids = n.children.filter((c) => keep.has(c));
    const adding = this.adding && this.adding.key === n.key;
    const folded = !this.query && !adding && (this.folded.get(n.key) ?? n.done);
    const lockedBy = n.openChildren.length;
    const item = parent.createDiv({ cls: `pdx-node ${n.done ? "is-done" : lockedBy ? "is-locked" : ""}` });
    const row = item.createDiv({
      cls: `pdx-row ${this.selected === n.key ? "is-selected" : ""}`,
      attr: { role: "treeitem", tabindex: "0", "aria-selected": String(this.selected === n.key), ...(n.children.length ? { "aria-expanded": String(!folded) } : {}) },
    });
    row.dataset.key = n.key;
    row.onclick = () => this.select(this.selected === n.key && this.drawnWidth < WIDE ? null : n.key);
    const fold = row.createSpan({ cls: `pdx-fold ${folded ? "is-folded" : ""}` });
    if (n.children.length) { setIcon(fold, "chevron-down"); fold.onclick = (e) => { e.stopPropagation(); this.folded.set(n.key, !folded); this.drawTree(); }; }
    if (lockedBy) iconButton(row, "lock", lockedBy === 1 ? t("locked1") : t("locked", { n: lockedBy }), () => this.toggle(n), "pdx-lock");
    else {
      const cb = row.createEl("input", { cls: "task-list-item-checkbox", attr: { type: "checkbox", "aria-label": n.done ? t("reopen") : t("markDone") } });
      cb.checked = n.done;
      cb.onclick = (e) => { e.stopPropagation(); e.preventDefault(); this.toggle(n); };
    }
    row.createSpan({ cls: "pdx-label", text: rowLabel(n.label) });
    if (n.urgent && !n.done) row.createSpan({ cls: "pdx-chip is-late", text: t("urgent") });
    if (!n.done && n.owner && n.owner !== "ready") row.createSpan({ cls: "pdx-chip", text: t(n.owner) });
    if (n.children.length) row.createSpan({ cls: "pdx-num", text: `${n.children.length - n.openChildren.length}/${n.children.length}` });
    iconButton(row, "plus", t("addSub"), () => { this.folded.set(n.key, false); this.adding = { key: n.key, value: "" }; this.drawTree(); }, "pdx-add");
    if (this.selected === n.key && this.drawnWidth < WIDE) this.inlineDetail = item.createDiv({ cls: "pdx-detail is-inline" });
    if (folded || (!kids.length && !adding)) return;
    const branch = item.createDiv({ cls: "pdx-branch", attr: { role: "group" } });
    // the branch line fills from the bottom as the work under it finishes
    branch.style.setProperty("--grown", `${percent(n.doneCount - (n.done ? 1 : 0), n.total - 1)}%`);
    for (const c of kids) this.drawNode(branch, c, keep);
    if (adding) this.addInput(branch);
  }

  addInput(parent) {
    const input = parent.createEl("input", { cls: "pdx-addinput", attr: { type: "text", placeholder: t("addPlaceholder"), "aria-label": t("addTask") } });
    input.value = this.adding.value;
    input.oninput = () => { this.adding.value = input.value; };
    input.onkeydown = async (e) => {
      e.stopPropagation();
      if (e.key === "Escape") { this.adding = null; this.drawTree(); }
      if (e.key !== "Enter" || !input.value.trim()) return;
      const a = this.adding, text = input.value;
      a.value = "";
      const node = a.key && this.nodes.find((n) => n.key === a.key);
      await this.change((s) => (a.key ? addChild(s, node, text) : addRoot(s, a.lane, text)));
    };
    setTimeout(() => input.focus({ preventScroll: false }), 0);
  }

  treeKeys(e) {
    const row = e.target.closest && e.target.closest("[role=treeitem]");
    if (!row || e.target !== row) return;
    const rows = [...this.treeEl.querySelectorAll("[role=treeitem]")];
    const at = rows.indexOf(row), key = row.dataset.key, n = key && this.nodes.find((x) => x.key === key);
    const go = (i) => { if (rows[i]) { e.preventDefault(); rows[i].focus(); } };
    if (e.key === "ArrowDown") go(at + 1);
    else if (e.key === "ArrowUp") go(at - 1);
    else if (n && e.key === "Enter") { e.preventDefault(); this.select(n.key); }
    else if (n && e.key === " ") { e.preventDefault(); this.toggle(n); }
    else if (n && n.children.length && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
      e.preventDefault(); this.folded.set(n.key, e.key === "ArrowLeft"); this.drawTree(); this.focusRow(n.key);
    }
  }
  focusRow(key) { const r = [...this.treeEl.querySelectorAll(".pdx-row")].find((x) => x.dataset.key === key); if (r) r.focus(); return r; }

  select(key, reveal) {
    if (this.editing) return;
    this.selected = key;
    if (reveal) {
      const n = this.nodes.find((x) => x.key === key);
      this.query = "";
      const search = this.contentEl.querySelector(".pdx-search");
      if (search) search.value = "";
      if (n) { if (!this.matches(n)) this.filter = "all"; this.folded.set(n.lane.name, false); for (let p = n.parent; p; p = p.parent) this.folded.set(p.key, false); }
    }
    this.drawTree();
    const row = key && this.focusRow(key);
    if (row && reveal) row.scrollIntoView({ block: "center", behavior: "smooth" });
  }

  toggle(n) { return this.change((s) => setChecked(s, n, !n.done)); }

  /** Applies a text edit to the board file and redraws. */
  async change(fn) {
    const file = this.app.vault.getAbstractFileByPath(this.cfg.kanban);
    try {
      await this.app.vault.process(file, fn);
    } catch (err) { new Notice(err.message || String(err)); }
    await this.draw();
  }

  /* ---- What a task is ---- */

  drawDetail() {
    const wide = this.drawnWidth >= WIDE;
    this.side.toggle(wide);
    this.side.empty();
    const n = this.selected && this.nodes.find((x) => x.key === this.selected);
    const el = wide ? this.side.createDiv({ cls: "pdx-detail" }) : this.inlineDetail;
    this.inlineDetail = null;
    if (!n) { if (wide) el.createDiv({ cls: "pdx-muted", text: t("pick") }); return; }
    if (!el) return;
    const path = [];
    for (let p = n.parent; p; p = p.parent) path.unshift(p);
    const crumb = el.createDiv({ cls: "pdx-path" });
    crumb.createSpan({ text: calm(n.lane.title) });
    for (const p of path) { crumb.createSpan({ text: " › " }); const a = crumb.createEl("a", { text: p.label }); a.onclick = () => this.select(p.key, true); }
    if (wide) el.createDiv({ cls: "pdx-detail-title", text: n.label });

    if (n.checked && !n.done) el.createDiv({ cls: "pdx-warn", text: t("brokenTick") });

    const body = bodyText(n), notes = notesText(n);
    const text = el.createDiv({ cls: "pdx-detail-body" });
    if (body) this.markdown(body, text.createDiv());
    if (notes) this.markdown(notes, text.createDiv());
    if (!body && !notes) {
      const p = text.createDiv({ cls: "pdx-muted", text: `${t("noDetail")} ` });
      p.createEl("a", { text: t("addDetail") }).onclick = () => this.editDetail(el, n);
    }

    if (n.children.length) {
      el.createDiv({ cls: "pdx-h", text: n.openChildren.length ? t("waitingFor") : t("subtasks") });
      const ul = el.createEl("ul", { cls: "pdx-plainlist" });
      for (const c of n.openChildren.length ? n.openChildren : n.children) {
        const li = ul.createEl("li");
        li.createEl("a", { text: rowLabel(c.label) }).onclick = () => this.select(c.key, true);
        if (c.children.length) li.createSpan({ cls: "pdx-num", text: `${c.children.length - c.openChildren.length}/${c.children.length}` });
      }
    }

    const actions = el.createDiv({ cls: "pdx-actions" });
    const act = (label, fn, cls) => { const b = actions.createEl("button", { text: label, cls: cls || "", attr: { type: "button" } }); b.onclick = fn; return b; };
    if (n.done) act(t("reopen"), () => this.toggle(n));
    else if (!n.openChildren.length) act(t("markDone"), () => this.toggle(n), "mod-cta");
    act(t("addSub"), () => { this.folded.set(n.key, false); this.folded.set(n.lane.name, false); this.adding = { key: n.key, value: "" }; this.drawTree(); });
    act(t("edit"), () => this.editDetail(el, n));
    iconButton(actions, "square-kanban", t("showInBoard"), () => this.app.workspace.getLeaf("tab").openFile(this.app.vault.getAbstractFileByPath(this.cfg.kanban), { state: { mode: "source" }, eState: { line: n.line } }));

    const hashes = hashesOf(n.raw + "\n" + n.notes.join("\n"));
    const entries = this.log.flatMap((g) => g.entries).filter((e) => e.hashes.some((h) => hashes.some((x) => x.startsWith(h) || h.startsWith(x))) || (n.label.length > 12 && e.text.includes(n.label)));
    if (hashes.length) {
      const slot = el.createDiv();
      commitDetails(this.cfg.repo, hashes).then((list) => {
        if (!list.length) return;
        slot.createDiv({ cls: "pdx-h", text: t("commitsFor") });
        const ul = slot.createEl("ul", { cls: "pdx-commits" });
        for (const c of list) {
          const li = ul.createEl("li");
          li.createDiv({ text: c.subject });
          const meta = li.createDiv({ cls: "pdx-muted" });
          meta.createEl("code", { text: c.hash });
          meta.createSpan({ text: ` ${shortDate(c.date)} ` });
          meta.createSpan({ cls: "pdx-plus", text: `+${num(c.added)}` });
          meta.createSpan({ cls: "pdx-minus", text: ` −${num(c.removed)}` });
        }
      });
    }
    if (entries.length) {
      el.createDiv({ cls: "pdx-h", text: t("fromWorklog") });
      for (const e of entries.slice(-4).reverse()) {
        const d = el.createDiv({ cls: "pdx-logentry" });
        if (e.date) d.createDiv({ cls: "pdx-muted", text: longDate(e.date) });
        this.markdown(e.raw, d.createDiv());
      }
    }
  }

  editDetail(el, n) {
    this.editing = true;
    el.empty();
    const field = (label, value, rows, placeholder) => {
      const l = el.createEl("label", { cls: "pdx-field" });
      l.createSpan({ text: label });
      const a = l.createEl("textarea", { attr: { rows, placeholder: placeholder || "" } });
      a.value = value;
      return a;
    };
    const title = field(t("taskText"), n.raw, 4), notes = field(t("notes"), notesText(n), 8, t("notesPlaceholder"));
    const actions = el.createDiv({ cls: "pdx-actions" });
    const done = () => { this.editing = false; };
    const save = async () => {
      if (!title.value.trim()) { new Notice(t("empty")); return; }
      done();
      this.selected = n.key.slice(0, n.key.length - n.key.split("/").pop().length) + taskLabel(oneLine(title.value));
      await this.change((s) => editTask(s, n, title.value, notes.value));
    };
    const b = actions.createEl("button", { text: t("save"), cls: "mod-cta", attr: { type: "button" } });
    b.onclick = save;
    actions.createEl("button", { text: t("cancel"), attr: { type: "button" } }).onclick = () => { done(); this.draw(); };
    el.onkeydown = (e) => {
      if (e.key === "Escape") { e.stopPropagation(); done(); this.draw(); }
      if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); save(); }
    };
    (notes.value || n.raw.length < 90 ? notes : title).focus();
  }

  drawMeasures(page, rows) {
    if (rows.length < 2) return;
    page.createEl("h2", { text: t("measures") });
    const table = page.createDiv({ cls: "pdx-group-box pdx-tablewrap" }).createEl("table");
    const tr = table.createEl("thead").createEl("tr");
    rows[0].forEach((c) => tr.createEl("th", { text: c }));
    const body = table.createEl("tbody");
    for (const r of rows.slice(1)) { const x = body.createEl("tr"); r.forEach((c) => x.createEl("td", { text: c })); }
  }

  drawLately(page) {
    const days = this.log.filter((g) => g.entries.length).slice(-2).reverse();
    if (!days.length) return;
    page.createEl("h2", { text: t("lately") });
    const box = page.createDiv({ cls: "pdx-group-box pdx-lately" });
    for (const g of days) {
      box.createDiv({ cls: "pdx-h", text: g.heading });
      this.entryList(box, g.entries.slice(-5).reverse());
    }
    box.createEl("a", { cls: "pdx-all", text: t("allEntries") }).onclick = () => this.openNote(this.cfg.worklog);
  }

  async onClose() { this.editing = false; }
}

/* ---------------- New project ---------------- */

class NewProjectModal extends Modal {
  constructor(plugin) { super(plugin.app); this.plugin = plugin; this.v = { name: "", goal: "", repo: "", end: "", root: null }; }
  async onOpen() {
    this.v.root = await this.plugin.projectsRoot();
    this.titleEl.setText(t("newProject"));
    const c = this.contentEl;
    c.addClass("pdx-modal");
    new Setting(c).setName(t("name")).addText((x) => { x.onChange((v) => (this.v.name = v)); setTimeout(() => x.inputEl.focus(), 0); });
    new Setting(c).setName(t("goal")).setDesc(t("goalHint")).addText((x) => x.onChange((v) => (this.v.goal = v)));
    new Setting(c).setName(t("repo")).setDesc(t("repoHint")).addText((x) => x.setPlaceholder("~/code/my-app").onChange((v) => (this.v.repo = v)));
    new Setting(c).setName(t("target")).setDesc(t("targetHint")).addText((x) => { x.inputEl.type = "date"; x.onChange((v) => (this.v.end = v)); });
    new Setting(c).setName(t("where")).addText((x) => x.setValue(this.v.root).onChange((v) => (this.v.root = v)));
    new Setting(c).addButton((b) => b.setButtonText(t("create")).setCta().onClick(() => this.save()));
    this.scope.register(["Mod"], "Enter", () => this.save());
  }
  async save() {
    const v = this.v;
    const name = oneLine(v.name), repo = v.repo.trim();
    if (!name) { new Notice(t("needName")); return; }
    if (repo && !fs.existsSync(expandHome(repo))) { new Notice(t("noRepo")); return; }
    const folder = obsidian.normalizePath(`${v.root.trim() || "Projects"}/${name.replace(/[\\/:*?"<>|#^[\]]/g, " ").trim()}`);
    if (DESK_FILES.some((f) => this.app.vault.getAbstractFileByPath(`${folder}/${f}`))) { new Notice(t("exists", { f: folder })); return; }
    let at = "";
    for (const part of folder.split("/")) { at = at ? `${at}/${part}` : part; if (!this.app.vault.getAbstractFileByPath(at)) await this.app.vault.createFolder(at); }
    const files = deskFiles({ name, goal: oneLine(v.goal), repo, end: v.end });
    for (const f in files) if (!this.app.vault.getAbstractFileByPath(`${folder}/${f}`)) await this.app.vault.create(`${folder}/${f}`, files[f]);
    this.close();
    await this.plugin.openProject(`${folder}/${FILES[LANG].desk}`);
  }
  onClose() { this.contentEl.empty(); }
}

/* ---------------- Plugin ---------------- */

const DEFAULT_SETTINGS = { language: "auto", root: "", hours: true, sessions: "" };

class ProjectDashboardPlugin extends Plugin {
  async onload() {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
    this.setLanguage();
    this.store = { v: 1, roots: "", files: {} };
    this.perDay = new Map();
    await this.loadHours();

    for (const v of [VIEW_PROJECT, LEGACY_PROJECT]) this.registerView(v, (leaf) => new ProjectView(leaf, this));
    for (const v of [VIEW_LIST, LEGACY_LIST]) this.registerView(v, (leaf) => new ProjectListView(leaf, this));
    this.addRibbonIcon("layout-dashboard", t("projects"), () => this.openList());
    this.addCommand({ id: "open-projects", name: t("projects"), callback: () => this.openList() });
    this.addCommand({ id: "new-project", name: t("newProject"), callback: () => new NewProjectModal(this).open() });
    this.addCommand({
      id: "open-current-project", name: LANG === "tr" ? "Bu notun projesini aç" : "Open the project of this note",
      callback: async () => {
        const f = this.app.workspace.getActiveFile();
        const p = f && (await this.projects()).find((x) => f.path.startsWith(`${x.folder}/`));
        if (p) this.openProject(p.desk); else this.openList();
      },
    });
    this.addSettingTab(new ProjectDashboardSettings(this.app, this));

    for (const fence of DESK_FENCES) {
      this.registerMarkdownCodeBlockProcessor(fence, async (source, el, ctx) => {
        const cfg = this.buildConfig(ctx.sourcePath, parseDeskBlock("```desk\n" + source + "\n```") || {});
        el.addClass("pdx", "is-embedded");
        projectCard(el, await this.cardData(cfg), () => this.openProject(cfg.desk));
      });
    }
    for (const fence of LIST_FENCES) {
      this.registerMarkdownCodeBlockProcessor(fence, async (_src, el) => {
        el.addClass("pdx", "is-embedded");
        for (const x of await this.overview()) projectCard(el, x, () => this.openProject(x.cfg.desk));
      });
    }

    const refresh = debounce(() => this.refresh(), 500, true);
    const mine = /(^|\/)(Kanban|Worklog|İş Defteri|Desk|Masa)\.md$/;
    this.registerEvent(this.app.vault.on("modify", (f) => { if (mine.test(f.path)) refresh(); }));
    this.app.workspace.onLayoutReady(() => {
      for (const ev of ["create", "delete", "rename"]) this.registerEvent(this.app.vault.on(ev, (f) => { if (mine.test(f.path)) refresh(); }));
      window.setTimeout(() => this.measure(), 4000);
    });
    this.registerInterval(window.setInterval(() => this.measure(), 5 * 60e3));
  }

  setLanguage() {
    const l = this.settings.language;
    LANG = l === "en" || l === "tr" ? l : String(window.localStorage.getItem("language") || "en").startsWith("tr") ? "tr" : "en";
  }
  async saveSettings() { await this.saveData(this.settings); this.setLanguage(); this.refresh(); }

  /* ---- Files ---- */

  async read(p) {
    const f = this.app.vault.getAbstractFileByPath(p);
    return f instanceof TFile ? this.app.vault.cachedRead(f) : null;
  }

  buildConfig(desk, b) {
    const folder = desk.includes("/") ? desk.slice(0, desk.lastIndexOf("/")) : "";
    const at = (n) => (folder ? `${folder}/${n}` : n);
    const worklog = WORKLOG_FILES.map(at).find((p) => this.app.vault.getAbstractFileByPath(p) instanceof TFile) || at(WORKLOG_FILES[0]);
    return {
      desk, folder, worklog, kanban: at("Kanban.md"), title: b.title || folder.split("/").pop() || t("project"), subtitle: b.subtitle || "",
      repo: expandHome(b.repo).replace(/[\\/]+$/, ""), start: b.start || todayISO(), end: b.end || "", measures: b.measure ? [b.measure] : ["Status", "Durum tablosu"],
    };
  }

  async projects() {
    const out = [];
    for (const f of this.app.vault.getMarkdownFiles()) {
      if (!DESK_FILES.includes(f.name)) continue;
      const b = parseDeskBlock(await this.app.vault.cachedRead(f));
      if (b) out.push(this.buildConfig(f.path, b));
    }
    return out;
  }
  async projectConfig(desk) {
    const b = parseDeskBlock(await this.read(desk));
    return b ? this.buildConfig(desk, b) : null;
  }
  async projectsRoot() {
    if (this.settings.root) return this.settings.root;
    const first = (await this.projects())[0];
    return (first && first.folder.includes("/") && first.folder.slice(0, first.folder.lastIndexOf("/"))) || (LANG === "tr" ? "Projeler" : "Projects");
  }

  async cardData(cfg) {
    const [board, worklog, commits] = await Promise.all([this.read(cfg.kanban), this.read(cfg.worklog), commitDays(cfg.repo)]);
    const hours = this.settings.hours ? this.hours(cfg.folder) : null;
    const last = [...Object.keys(commits || {}), ...Object.keys(hours || {}), ...parseWorklog(worklog).map((g) => g.date)].filter(Boolean).sort().pop();
    return { cfg, sum: summarize(parseBoard(board || "")), hours, last: last || "", idle: last ? Math.max(0, dayDiff(last, todayISO())) : null };
  }
  /** Every project, the one worked on last comes first. */
  async overview() {
    const items = await Promise.all((await this.projects()).map((p) => this.cardData(p)));
    return items.sort((a, b) => b.last.localeCompare(a.last) || a.cfg.title.localeCompare(b.cfg.title, LANG));
  }

  /* ---- Hours ---- */

  get hoursPath() { return `${this.manifest.dir}/hours.json`; }
  async loadHours() {
    try {
      const s = JSON.parse(await this.app.vault.adapter.read(this.hoursPath));
      if (s && s.v === 1 && s.files) this.store = s;
    } catch (_) { /* first run */ }
  }
  hours(key) {
    if (!this.perDay.has(key)) this.perDay.set(key, hoursPerDay(this.store, key));
    return this.perDay.get(key);
  }
  async measure() {
    if (!this.settings.hours || this.measuring) return;
    const projects = (await this.projects()).map((p) => ({ key: p.folder, folder: p.folder, repo: p.repo }));
    if (!projects.length) return;
    this.measuring = true;
    try {
      const dir = expandHome(this.settings.sessions) || path.join(process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), ".claude"), "projects");
      if (await scanTranscripts(dir, projects, this.app.vault.adapter.getBasePath(), this.store)) {
        this.perDay.clear();
        await this.app.vault.adapter.write(this.hoursPath, JSON.stringify(this.store));
      }
    } catch (err) { console.error("Project Dashboard: hours", err); } finally { this.measuring = false; }
    this.refresh();
  }

  /* ---- Windows ---- */

  refresh() {
    for (const type of [VIEW_PROJECT, LEGACY_PROJECT, VIEW_LIST, LEGACY_LIST]) {
      for (const leaf of this.app.workspace.getLeavesOfType(type)) if (leaf.view.draw) leaf.view.draw();
    }
  }
  async openList() {
    const ws = this.app.workspace;
    const leaf = ws.getLeavesOfType(VIEW_LIST)[0] || ws.getLeaf("tab");
    if (leaf.view.getViewType() !== VIEW_LIST) await leaf.setViewState({ type: VIEW_LIST, active: true });
    ws.revealLeaf(leaf);
  }
  async openProject(desk) {
    const ws = this.app.workspace;
    const open = [VIEW_PROJECT, LEGACY_PROJECT].flatMap((v) => ws.getLeavesOfType(v)).find((l) => l.view.desk === desk);
    const leaf = open || ws.getLeaf("tab");
    if (!open) await leaf.setViewState({ type: VIEW_PROJECT, active: true, state: { desk } });
    ws.revealLeaf(leaf);
  }
}

class ProjectDashboardSettings extends PluginSettingTab {
  constructor(app, plugin) { super(app, plugin); this.plugin = plugin; }
  async display() {
    const el = this.containerEl, p = this.plugin, s = p.settings;
    el.empty();
    new Setting(el).setName(t("language")).addDropdown((d) => d.addOption("auto", t("auto")).addOption("en", "English").addOption("tr", "Türkçe").setValue(s.language)
      .onChange(async (v) => { s.language = v; await p.saveSettings(); this.display(); }));
    const root = await p.projectsRoot();
    new Setting(el).setName(t("projectFolder")).addText((x) => x.setPlaceholder(root).setValue(s.root).onChange(async (v) => { s.root = v.trim(); await p.saveSettings(); }));
    new Setting(el).setName(t("measureHours")).setDesc(t("measureHint")).addToggle((x) => x.setValue(s.hours).onChange(async (v) => { s.hours = v; await p.saveSettings(); p.measure(); }));
    new Setting(el).setName(t("sessions")).setDesc(t("sessionsHint")).addText((x) => x.setPlaceholder("~/.claude/projects").setValue(s.sessions).onChange(async (v) => { s.sessions = v.trim(); await p.saveSettings(); }));
    const projects = await p.projects();
    new Setting(el).setName(t("projects")).setHeading().addButton((b) => b.setButtonText(t("newProject")).onClick(() => new NewProjectModal(p).open()));
    for (const x of projects) new Setting(el).setName(x.title).setDesc(x.desk).addButton((b) => b.setButtonText(t("openDash")).onClick(() => p.openProject(x.desk)));
  }
}

module.exports = ProjectDashboardPlugin;
module.exports.core = { parseBoard, summarize, allNodes, setChecked, addChild, addRoot, editTask, notesText, bodyText, parseWorklog, parseDeskBlock, projectMatcher, feedLine, scanTranscripts, hoursPerDay, deskFiles };
