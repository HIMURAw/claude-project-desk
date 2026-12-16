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
const { Plugin, ItemView, PluginSettingTab, Setting, TFile, Notice, Modal, FuzzySuggestModal, MarkdownRenderer, Menu, setIcon, debounce } = obsidian;
const os = require("os");
const path = require("path");
const fs = require("fs");

const VIEW_PROJECT = "project-dashboard";
const VIEW_LIST = "project-list";
const LEGACY_PROJECT = "kayit-pano"; // view ids of older versions, so saved layouts still open
const LEGACY_LIST = "proje-listesi";

const DESK_FILES = ["Desk.md", "Masa.md"];
const WORKLOG_FILES = ["Worklog.md", "İş Defteri.md"];
const DECISION_FILES = ["Decisions.md", "Kararlar.md"];
const EARLIER_FILES = ["Earlier Work.md", "Eski İşler.md"]; // work done before the worklog, written down afterwards
const DESK_FENCES = ["desk", "pano"];
const LIST_FENCES = ["projects", "projeler", "project-dashboard"];
const KEY_ALIASES = { baslik: "title", alt: "subtitle", etiket: "tag", baslangic: "start", bitis: "end", olcu: "measure", not: "note", gun: "days", ekstra: "extra", saatler: "logged" };

/* ---------------- Language ----------------
   The screen speaks every language in TEXT. What is written into notes, and messages for Claude, is Turkish or English
   (`tr`): the skill reads those. A new language: one entry in LANGUAGES, one in TEXT, and its lane names in laneKind. */

const LANGUAGES = { en: "English", de: "Deutsch", es: "Español", fr: "Français", pt: "Português (Brasil)", tr: "Türkçe", zh: "简体中文", ja: "日本語" };
const LOCALES = { en: "en-US", tr: "tr-TR", pt: "pt-BR", zh: "zh-CN" };
const localeOf = (l) => LOCALES[l] || l;

const MONTHS = {
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  tr: ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"],
};
const MONTHS_LONG = {
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
  tr: ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"],
};
const WEEKDAYS = { en: ["Mon", "", "Wed", "", "Fri", "", ""], tr: ["Pzt", "", "Çar", "", "Cum", "", ""] };
for (const l of Object.keys(LANGUAGES)) {
  if (MONTHS[l]) continue;
  const name = (o, d) => new Intl.DateTimeFormat(localeOf(l), o).format(d).replace(/\.$/, "");
  MONTHS[l] = MONTHS.en.map((_, i) => name({ month: "short" }, new Date(2026, i, 1)));
  MONTHS_LONG[l] = MONTHS.en.map((_, i) => name({ month: "long" }, new Date(2026, i, 1)));
  WEEKDAYS[l] = WEEKDAYS.en.map((d, i) => d && name({ weekday: "short" }, new Date(2026, 5, 1 + i))); // 1 June 2026 is a Monday
}

const TEXT = {
  en: {
    projects: "Projects", project: "Project", newProject: "New project", newProjectHint: "Creates the project's folder and notes",
    noProjects: "No projects yet", noProjectsHint: "A project is a folder of plain notes: a desk, a task tree and a worklog. Create the first one here, or ask Claude to set up a desk.",
    notFound: "This project's desk note was not found.", noKanban: "There is no Kanban.md next to the desk note yet.", createKanban: "Create it",
    allProjects: "All projects", desk: "Desk", openDesk: "Open the desk note", openKanban: "Open the board note", openWorklog: "Open the worklog",
    tasksDone: "{a} of {b} tasks done", daysLeft: "{n} days left", dayLeft: "1 day left", dueToday: "due today", daysLate: "{n} days late", dayLate: "1 day late",
    quiet: "quiet for {n} days", next: "Next", nothingReady: "Nothing is ready to start.", allDone: "Every task is done.", 
    hours: "Claude", work: "Work", overview: "Overview", lanes: "Lanes", workWeek: "{h} of work this week", extraHours: "Add hours without a trace", extraHint: "Meetings, paper, another computer. Added to this project.", extraDay: "Day", extraDayHint: "Leave it empty to add the hours to the total only.", addToDay: "Add hours", byHand: "{v} by hand", extraIn: "{v} added by hand", hoursWord: "Hours", openAll: "Show all", nothingYours: "Nothing is waiting on you.", workNote: "Work is worked out from the times of your commits, your messages and Claude's sessions, so it is an estimate.", howWork: "You and Claude together. Two traces of the project less than 1.5 hours apart count as work in between (coding, trying out, testing), unless you were on another project. A commit with nothing before it brings one hour along, a saved change to the plan 15 minutes.", commits: "Commits", today: "Today", last7: "Last 7 days", total: "Total", busiest: "Busiest day", workedDays: "Days worked", sinceStart: "Days since start", doneWork: "Work done", doneWorkHint: "{a} entries from before this log, {b} from the worklog", leftWork: "Work left", leftHint: "open tasks on the board", earlier: "+{n} small", olderDays: "Older days", nowDoing: "Claude now: {v}", daysN: "{n} days", since: "since {d}",
    none: "none", noHours: "No Claude Code sessions found for this project yet.", measuring: "Reading Claude Code sessions…",
    noHoursAll: "No Claude Code sessions found yet. Hours appear here after Claude works in a project's repo.", dayEmpty: "Nothing recorded on this day.",
    commitsN: "{n} commits", commit1: "1 commit", entriesN: "{n} worklog entries", entry1: "1 worklog entry",
    tasks: "Tasks", open: "Open", yours: "Yours", urgent: "Urgent", done: "Done", all: "All", search: "Search tasks",
    noMatch: "No task matches.", addTask: "Add a task", addSub: "Add a subtask", addPlaceholder: "What needs to be done? Enter adds it, Esc closes",
    doneWhen: "Done when", locked: "Locked: {n} tasks under it are still open", locked1: "Locked: 1 task under it is still open",
    lockedNotice: "Finish what is under it first: {list}", waitingFor: "Finish these first", subtasks: "Subtasks", 
    brokenTick: "Ticked in the file, but there is open work under it, so it does not count as done.",
    markDone: "Mark as done", reopen: "Reopen", edit: "Edit", save: "Save", cancel: "Cancel", taskText: "Task", notes: "Notes", notesPlaceholder: "Details, links, what done looks like. Plain Markdown.",
    showInBoard: "Show in the board note", commitsFor: "Commits", fromWorklog: "From the worklog", noDetail: "No details written yet.", addDetail: "Write some",
    ready: "ready", question: "question", you: "yours", blocked: "blocked",
    measures: "Measures", allEntries: "All entries in the worklog", parked: "{n} ideas parked for later",
    changed: "The board changed in the meantime. Try again.", empty: "Write the task first.",
    name: "Name", goal: "Goal", goalHint: "One sentence: what does done look like?", repo: "Code folder", repoHint: "Optional. Commits and Claude hours come from here.",
    target: "Target date", targetHint: "Optional.", where: "Folder", create: "Create project", exists: "{f} already has a desk.", needName: "Give the project a name.", noRepo: "That code folder does not exist.",
    language: "Language", auto: "Same as Obsidian", projectFolder: "Folder for new projects", measureHours: "Measure Claude hours",
    measureHint: "Reads Claude Code's session files on this computer. Nothing is sent anywhere; only start and end times are kept, in hours.json in the plugin folder.",
    sessions: "Claude Code sessions", sessionsHint: "Leave empty for ~/.claude/projects", openDash: "Open", howHours: "Counts from your message to the end of Claude's answer, and the time it waits for its own background jobs. The time it waits for you is left out.",
    h: "h", min: "min", hoursThisWeek: "{h} this week", first: "No tasks yet. Use + next to a lane to add the first one.",
    lately: "Lately", log: "Log", noLog: "Nothing in the worklog yet.", about: "about {v}", estimated: "Days before {d} are an estimate: Claude Code deletes old sessions, so they come from the times of your messages and commits.", measured: "{v} measured",
    undo: "Undo", undone: "Undone.", undoStale: "The note changed since then, so it cannot be undone here.", nothingToUndo: "Nothing to undo.", moved: "Moved.", deleted: "Deleted: {name}", remove: "Delete",
    moveUp: "Move up", moveDown: "Move down", makeUrgent: "Mark as urgent", notUrgent: "Not urgent any more", giveClaude: "Copy for Claude", copied: "Copied. Paste it into Claude Code.",
    changeDate: "Change the target date", clearDate: "Remove the date", shelve: "Put on the shelf", unshelve: "Take off the shelf", shelf: "On the shelf", autoOrder: "Order by last activity", close: "Close", filter: "Filter", 
    todayList: "Today", toToday: "Put on today's list", offToday: "Take off today's list", nothingToday: "Nothing chosen for today. Right-click a task and put it on the list.", nextEach: "Next in every project",
    searchAll: "Search every project", searchHint: "Find a task in any project…", markedDone: "Done: {name}",
    decisions: "{n} decisions wait for your OK", decision1: "1 decision waits for your OK", decisionsTitle: "Waiting for your OK", approve: "Approve", approved: "Approved.", reply: "Reply", replyHint: "Write what you think or what should change…", replyNote: "This does not approve it. Your reply goes next to the decision; Claude reads it and acts on it.", send: "Send", replied: "Reply saved. Claude reads it with your next message.", allApproved: "Nothing is waiting for your OK.", openNote: "Open the note",
    picked: "{n} selected", clear: "Clear the selection", deletedN: "Deleted {n} tasks.", doneN: "Marked {n} tasks as done.", givenN: "Copied {n} tasks. Paste them into Claude Code.", awayList: "Copy everything that is ready, for while I'm away",
    startTimer: "Start the timer", stopTimer: "Stop the timer", timerHint: "For work that leaves no trace: testing on a phone, a meeting, paper.", timerOn: "Timer running: {name}", timerAdded: "{v} added to {name}.", timerShort: "Under a minute, not added.", timerAsk: "The timer ran for {v}. How many minutes was it really?", minutes: "Minutes", discard: "Throw it away", timedIn: "{v} with the timer",
    report: "Report", reportFor: "Report: {name}", last30: "Last 30 days", copy: "Copy", copiedPlain: "Copied.", saveNote: "Save as a note", savedAs: "Saved: {f}", didWhat: "What was done", waiting: "Waiting on you", nothingDone: "Nothing written in the worklog in this time.", allOf: "All projects", ofWork: "about {v} of work",
    paceDate: "at this pace around {d}", paceNone: "open work is not shrinking", paceHint: "In the last {n} days {a} tasks were finished and {b} were added.",
    live: "Claude is working", pasted: "Added to the notes.", shortcuts: "Keyboard shortcuts", exportNone: "Nothing is ready to start.",
    keys: "/|Search, here or in every project~n|New task~1 2 3|Overview, Tasks, Log~r|Report~t|Start or stop the timer~↑ ↓ ← →|Move through the tree, fold and unfold~Space|Mark as done~Enter|Open or close a task~d|Put on today's list~x|Select; Ctrl+click and Shift+click do the same~Alt + ↑ ↓|Move a task~Ctrl + Z|Undo~?|This list",
    quickAdd: "Add a task to a project", lane: "Lane", options: "More", tooDeep: "A task cannot go under itself.", openThis: "Open the project of this note",
  },
  tr: {
    projects: "Projeler", project: "Proje", newProject: "Yeni proje", newProjectHint: "Projenin klasörünü ve notlarını kurar",
    noProjects: "Henüz proje yok", noProjectsHint: "Proje, düz notlardan oluşan bir klasördür: masa, iş ağacı ve iş defteri. İlkini buradan kur ya da Claude'a \"masa kur\" de.",
    notFound: "Bu projenin masa notu bulunamadı.", noKanban: "Masanın yanında henüz Kanban.md yok.", createKanban: "Oluştur",
    allProjects: "Bütün projeler", desk: "Masa", openDesk: "Masa notunu açar", openKanban: "Kanban notunu açar", openWorklog: "İş Defteri'ni açar",
    tasksDone: "{b} işin {a} tanesi bitti", daysLeft: "{n} gün kaldı", dayLeft: "1 gün kaldı", dueToday: "bugün bitiyor", daysLate: "{n} gün geçti", dayLate: "1 gün geçti",
    quiet: "{n} gündür hareket yok", next: "Sırada", nothingReady: "Başlanabilecek iş yok.", allDone: "Bütün işler bitti.", 
    hours: "Claude", work: "Çalışma", overview: "Genel", lanes: "Bölümler", workWeek: "bu hafta {h} çalışma", extraHours: "Kayıt dışı saat ekle", extraHint: "Toplantı, kâğıtta plan, başka bilgisayar. Bu projeye eklenir.", extraDay: "Gün", extraDayHint: "Boş bırakırsan yalnız toplama eklenir.", addToDay: "Saat ekle", byHand: "{v} elle", extraIn: "{v} elle eklendi", hoursWord: "Saat", openAll: "Hepsini göster", nothingYours: "Senden beklenen bir şey yok.", workNote: "Çalışma saati commit'lerinin, mesajlarının ve Claude oturumlarının saatlerinden hesaplanır; tahmindir.", howWork: "Sen ve Claude birlikte. Projedeki iki iz arası 1,5 saatten kısaysa arada çalışıldığı sayılır (kodlama, deneme, test); o arada başka projedeysen sayılmaz. Öncesinde iz olmayan commit'e bir saat, planda kaydedilen değişikliğe 15 dakika eklenir.", commits: "Commit", today: "Bugün", last7: "Son 7 gün", total: "Toplam", busiest: "En yoğun gün", workedDays: "Çalışılan gün", sinceStart: "Geçen gün", doneWork: "Yapılan iş", doneWorkHint: "{a} eski kayıt, {b} İş Defteri kaydı", leftWork: "Kalan iş", leftHint: "panodaki açık işler", earlier: "+{n} küçük iş", olderDays: "Daha eski günler", nowDoing: "Claude şimdi: {v}", daysN: "{n} gün", since: "{d} tarihinden beri",
    none: "yok", noHours: "Bu proje için henüz Claude Code oturumu bulunamadı.", measuring: "Claude Code oturumları okunuyor…",
    noHoursAll: "Henüz Claude Code oturumu bulunamadı. Claude bir projenin deposunda çalışınca saatler burada görünür.", dayEmpty: "Bu güne ait kayıt yok.",
    commitsN: "{n} commit", commit1: "1 commit", entriesN: "{n} defter kaydı", entry1: "1 defter kaydı",
    tasks: "İşler", open: "Açık", yours: "Sende", urgent: "Acil", done: "Biten", all: "Hepsi", search: "İşlerde ara",
    noMatch: "Eşleşen iş yok.", addTask: "İş ekle", addSub: "Altına iş ekle", addPlaceholder: "Ne yapılacak? Enter ekler, Esc kapatır",
    doneWhen: "Bitti ölçüsü", locked: "Kilitli: altında {n} açık iş var", locked1: "Kilitli: altında 1 açık iş var",
    lockedNotice: "Önce altındakiler bitmeli: {list}", waitingFor: "Önce bunlar bitmeli", subtasks: "Alt işler", 
    brokenTick: "Dosyada bitti işaretli ama altında açık iş var; bu yüzden bitmiş sayılmıyor.",
    markDone: "Bitti işaretle", reopen: "Yeniden aç", edit: "Düzenle", save: "Kaydet", cancel: "Vazgeç", taskText: "İş", notes: "Ayrıntı", notesPlaceholder: "Ayrıntı, bağlantı, ne olunca bitmiş sayılır. Düz Markdown.",
    showInBoard: "Kanban notunda göster", commitsFor: "Commit'ler", fromWorklog: "İş Defteri'nden", noDetail: "Henüz ayrıntı yazılmamış.", addDetail: "Yaz",
    ready: "hazır", question: "soru", you: "sende", blocked: "bekliyor",
    measures: "Ölçüler", allEntries: "İş Defteri'nin tamamı", parked: "{n} fikir sonrası için park edildi",
    changed: "Kanban bu arada değişti. Yeniden dene.", empty: "Önce işi yaz.",
    name: "Ad", goal: "Hedef", goalHint: "Tek cümle: bitince ne olmuş olacak?", repo: "Kod klasörü", repoHint: "İsteğe bağlı. Commit'ler ve Claude saati buradan okunur.",
    target: "Hedef tarih", targetHint: "İsteğe bağlı.", where: "Klasör", create: "Projeyi kur", exists: "{f} içinde zaten masa var.", needName: "Projeye bir ad ver.", noRepo: "Bu kod klasörü yok.",
    language: "Dil", auto: "Obsidian ile aynı", projectFolder: "Yeni projelerin klasörü", measureHours: "Claude saatini ölç",
    measureHint: "Claude Code'un bu bilgisayardaki oturum dosyalarını okur. Hiçbir yere bir şey gönderilmez; yalnız başlangıç ve bitiş saatleri eklenti klasöründeki hours.json'da tutulur.",
    sessions: "Claude Code oturumları", sessionsHint: "Boş bırakılırsa ~/.claude/projects", openDash: "Aç", howHours: "Mesajından Claude'un cevabının sonuna kadar geçen süre sayılır; arka planda koşan işini beklediği zaman da dahil. Seni beklediği zaman sayılmaz.",
    h: "sa", min: "dk", hoursThisWeek: "bu hafta {h}", first: "Henüz iş yok. Bir bölümün yanındaki + ile ilk işi ekle.",
    lately: "Son yapılanlar", log: "Günlük", noLog: "İş Defteri henüz boş.", about: "yaklaşık {v}", estimated: "{d} öncesi tahmini: Claude Code eski oturumları sildiği için mesajlarının ve commit'lerin saatlerinden hesaplandı.", measured: "{v} ölçüldü",
    undo: "Geri al", undone: "Geri alındı.", undoStale: "Not o zamandan beri değişti, buradan geri alınamıyor.", nothingToUndo: "Geri alınacak bir şey yok.", moved: "Taşındı.", deleted: "Silindi: {name}", remove: "Sil",
    moveUp: "Yukarı taşı", moveDown: "Aşağı taşı", makeUrgent: "Acil işaretle", notUrgent: "Acil işaretini kaldır", giveClaude: "Claude'a ver (kopyala)", copied: "Kopyalandı. Claude Code'a yapıştır.",
    changeDate: "Hedef tarihi değiştir", clearDate: "Tarihi kaldır", shelve: "Rafa kaldır", unshelve: "Raftan indir", shelf: "Raftakiler", autoOrder: "Son çalışılana göre sırala", close: "Kapat", filter: "Süzgeç", 
    todayList: "Bugün", toToday: "Bugüne al", offToday: "Bugünden çıkar", nothingToday: "Bugün için iş seçilmedi. Bir işe sağ tıklayıp Bugüne al de.", nextEach: "Projelerde sırada",
    searchAll: "Bütün projelerde ara", searchHint: "Herhangi bir projeden iş bul…", markedDone: "Bitti: {name}",
    decisions: "{n} karar onayını bekliyor", decision1: "1 karar onayını bekliyor", decisionsTitle: "Onayını bekleyenler", approve: "Onayla", approved: "Onaylandı.", reply: "Cevap yaz", replyHint: "Ne düşündüğünü ya da neyin değişeceğini yaz…", replyNote: "Onaylamaz. Cevabın kararın yanına yazılır; Claude okur ve ona göre davranır.", send: "Gönder", replied: "Cevabın yazıldı. Claude'a bir sonraki mesajında ulaşır.", allApproved: "Onayını bekleyen karar yok.", openNote: "Notu aç",
    picked: "{n} iş seçili", clear: "Seçimi bırak", deletedN: "{n} iş silindi.", doneN: "{n} iş bitti işaretlendi.", givenN: "{n} iş kopyalandı. Claude Code'a yapıştır.", awayList: "Hazır işlerin hepsini Claude'a ver (ben yokken)",
    startTimer: "Sayacı başlat", stopTimer: "Sayacı durdur", timerHint: "İz bırakmayan iş için: telefonda test, toplantı, kâğıt.", timerOn: "Sayaç çalışıyor: {name}", timerAdded: "{name} projesine {v} eklendi.", timerShort: "Bir dakikadan kısa, eklenmedi.", timerAsk: "Sayaç {v} çalıştı. Gerçekte kaç dakikaydı?", minutes: "Dakika", discard: "Sayma", timedIn: "{v} sayaçla",
    report: "Rapor", reportFor: "Rapor: {name}", last30: "Son 30 gün", copy: "Kopyala", copiedPlain: "Kopyalandı.", saveNote: "Not olarak kaydet", savedAs: "Kaydedildi: {f}", didWhat: "Yapılanlar", waiting: "Senden beklenen", nothingDone: "Bu sürede İş Defteri'ne kayıt yazılmamış.", allOf: "Bütün projeler", ofWork: "yaklaşık {v} çalışma",
    paceDate: "bu hızla {d} gibi biter", paceNone: "açık iş azalmıyor", paceHint: "Son {n} günde {a} iş bitti, {b} iş eklendi.",
    live: "Claude çalışıyor", pasted: "Ayrıntıya eklendi.", shortcuts: "Klavye kısayolları", exportNone: "Başlanabilecek iş yok.",
    keys: "/|Ara: burada ya da bütün projelerde~n|Yeni iş~1 2 3|Genel, İşler, Günlük~r|Rapor~t|Sayacı başlat ya da durdur~↑ ↓ ← →|Ağaçta gez, aç ve kapa~Boşluk|Bitti işaretle~Enter|İşi aç ya da kapat~d|Bugüne al~x|Seç; Ctrl + tık ve Shift + tık da olur~Alt + ↑ ↓|İşi taşı~Ctrl + Z|Geri al~?|Bu liste",
    quickAdd: "Projeye iş ekle", lane: "Bölüm", options: "Diğer", tooDeep: "Bir iş kendi altına taşınamaz.", openThis: "Bu notun projesini aç",
  },
  es: {
    projects: "Proyectos", project: "Proyecto", newProject: "Nuevo proyecto", newProjectHint: "Crea la carpeta y las notas del proyecto",
    noProjects: "Aún no hay proyectos", noProjectsHint: "Un proyecto es una carpeta de notas sencillas: un escritorio, un árbol de tareas y un registro de trabajo. Crea el primero aquí o pídele a Claude que prepare un escritorio.",
    notFound: "No se encontró la nota del escritorio de este proyecto.", noKanban: "Todavía no hay un Kanban.md junto a la nota del escritorio.", createKanban: "Crearlo",
    allProjects: "Todos los proyectos", desk: "Escritorio", openDesk: "Abrir la nota del escritorio", openKanban: "Abrir la nota del tablero", openWorklog: "Abrir el registro de trabajo",
    tasksDone: "{a} de {b} tareas hechas", daysLeft: "quedan {n} días", dayLeft: "queda 1 día", dueToday: "vence hoy", daysLate: "{n} días de retraso", dayLate: "1 día de retraso",
    quiet: "sin actividad desde hace {n} días", next: "Siguiente", nothingReady: "No hay nada listo para empezar.", allDone: "Todas las tareas están hechas.",
    hours: "Claude", work: "Trabajo", overview: "Resumen", lanes: "Columnas", workWeek: "{h} de trabajo esta semana", extraHours: "Añadir horas sin rastro", extraHint: "Reuniones, papel, otro ordenador. Se añaden a este proyecto.", extraDay: "Día", extraDayHint: "Déjalo vacío para sumar las horas solo al total.", addToDay: "Añadir horas", byHand: "{v} a mano", extraIn: "{v} añadidas a mano", hoursWord: "Horas", openAll: "Mostrar todo", nothingYours: "Nada está esperando por ti.", workNote: "El trabajo se calcula con las horas de tus commits, tus mensajes y las sesiones de Claude, así que es una estimación.", howWork: "Tú y Claude juntos. Si entre dos rastros del proyecto pasan menos de 1,5 horas, ese tiempo cuenta como trabajo (programar, probar, testear), salvo que estuvieras en otro proyecto. Un commit sin nada antes suma una hora; un cambio guardado en el plan, 15 minutos.", commits: "Commits", today: "Hoy", last7: "Últimos 7 días", total: "Total", busiest: "Día récord", workedDays: "Días trabajados", sinceStart: "Días en total", doneWork: "Hecho", doneWorkHint: "{a} entradas anteriores a este registro, {b} del registro de trabajo", leftWork: "Pendiente", leftHint: "tareas abiertas en el tablero", earlier: "+{n} pequeñas", olderDays: "Días anteriores", nowDoing: "Claude ahora: {v}", daysN: "{n} días", since: "desde el {d}",
    none: "nada", noHours: "Aún no se han encontrado sesiones de Claude Code para este proyecto.", measuring: "Leyendo las sesiones de Claude Code…",
    noHoursAll: "Aún no se han encontrado sesiones de Claude Code. Las horas aparecen aquí cuando Claude trabaja en el repositorio de un proyecto.", dayEmpty: "No hay nada registrado este día.",
    commitsN: "{n} commits", commit1: "1 commit", entriesN: "{n} entradas en el registro", entry1: "1 entrada en el registro",
    tasks: "Tareas", open: "Abiertas", yours: "Para ti", urgent: "Urgentes", done: "Hechas", all: "Todas", search: "Buscar tareas",
    noMatch: "Ninguna tarea coincide.", addTask: "Añadir una tarea", addSub: "Añadir una subtarea", addPlaceholder: "¿Qué hay que hacer? Intro la añade, Esc cierra",
    doneWhen: "Hecho cuando", locked: "Bloqueada: quedan {n} tareas abiertas debajo", locked1: "Bloqueada: queda 1 tarea abierta debajo",
    lockedNotice: "Termina primero lo que hay debajo: {list}", waitingFor: "Termina esto primero", subtasks: "Subtareas",
    brokenTick: "Está marcada en el archivo, pero hay trabajo abierto debajo, así que no cuenta como hecha.",
    markDone: "Marcar como hecha", reopen: "Reabrir", edit: "Editar", save: "Guardar", cancel: "Cancelar", taskText: "Tarea", notes: "Notas", notesPlaceholder: "Detalles, enlaces, cuándo se considera hecha. Markdown sencillo.",
    showInBoard: "Mostrar en la nota del tablero", commitsFor: "Commits", fromWorklog: "Del registro de trabajo", noDetail: "Aún no hay detalles.", addDetail: "Escribir",
    ready: "lista", question: "pregunta", you: "para ti", blocked: "bloqueada",
    measures: "Medidas", allEntries: "Todas las entradas del registro de trabajo", parked: "{n} ideas aparcadas para más tarde",
    changed: "El tablero cambió mientras tanto. Inténtalo de nuevo.", empty: "Escribe primero la tarea.",
    name: "Nombre", goal: "Objetivo", goalHint: "Una frase: ¿cómo se ve cuando está terminado?", repo: "Carpeta del código", repoHint: "Opcional. De aquí salen los commits y las horas de Claude.",
    target: "Fecha objetivo", targetHint: "Opcional.", where: "Carpeta", create: "Crear proyecto", exists: "{f} ya tiene un escritorio.", needName: "Ponle un nombre al proyecto.", noRepo: "Esa carpeta de código no existe.",
    language: "Idioma", auto: "El mismo que Obsidian", projectFolder: "Carpeta para proyectos nuevos", measureHours: "Medir las horas de Claude",
    measureHint: "Lee los archivos de sesión de Claude Code en este ordenador. No se envía nada a ninguna parte; solo se guardan las horas de inicio y fin, en hours.json dentro de la carpeta del plugin.",
    sessions: "Sesiones de Claude Code", sessionsHint: "Déjalo vacío para usar ~/.claude/projects", openDash: "Abrir", howHours: "Cuenta desde tu mensaje hasta el final de la respuesta de Claude, incluido el tiempo que espera a sus propias tareas en segundo plano. El tiempo que te espera a ti no cuenta.",
    h: "h", min: "min", hoursThisWeek: "{h} esta semana", first: "Aún no hay tareas. Usa + junto a una columna para añadir la primera.",
    lately: "Últimamente", log: "Registro", noLog: "El registro de trabajo aún está vacío.", about: "unas {v}", estimated: "Los días anteriores al {d} son una estimación: Claude Code borra las sesiones antiguas, así que salen de las horas de tus mensajes y commits.", measured: "{v} medidas",
    undo: "Deshacer", undone: "Deshecho.", undoStale: "La nota ha cambiado desde entonces, así que no se puede deshacer aquí.", nothingToUndo: "No hay nada que deshacer.", moved: "Movida.", deleted: "Eliminada: {name}", remove: "Eliminar",
    moveUp: "Subir", moveDown: "Bajar", makeUrgent: "Marcar como urgente", notUrgent: "Ya no es urgente", giveClaude: "Copiar para Claude", copied: "Copiado. Pégalo en Claude Code.",
    changeDate: "Cambiar la fecha objetivo", clearDate: "Quitar la fecha", shelve: "Guardar en la estantería", unshelve: "Sacar de la estantería", shelf: "En la estantería", autoOrder: "Ordenar por última actividad", close: "Cerrar", filter: "Filtro",
    todayList: "Hoy", toToday: "Poner en la lista de hoy", offToday: "Quitar de la lista de hoy", nothingToday: "No hay nada elegido para hoy. Haz clic derecho en una tarea y ponla en la lista.", nextEach: "Lo siguiente en cada proyecto",
    searchAll: "Buscar en todos los proyectos", searchHint: "Busca una tarea en cualquier proyecto…", markedDone: "Hecha: {name}",
    decisions: "{n} decisiones esperan tu visto bueno", decision1: "1 decisión espera tu visto bueno", decisionsTitle: "Esperan tu visto bueno", approve: "Aprobar", approved: "Aprobada.", reply: "Responder", replyHint: "Escribe qué piensas o qué debe cambiar…", replyNote: "No la aprueba. Tu respuesta queda junto a la decisión; Claude la lee y actúa en consecuencia.", send: "Enviar", replied: "Respuesta guardada. Claude la lee con tu próximo mensaje.", allApproved: "Nada espera tu visto bueno.", openNote: "Abrir la nota",
    picked: "{n} seleccionadas", clear: "Quitar la selección", deletedN: "{n} tareas eliminadas.", doneN: "{n} tareas marcadas como hechas.", givenN: "{n} tareas copiadas. Pégalas en Claude Code.", awayList: "Copiar todo lo que está listo, para cuando no esté",
    startTimer: "Iniciar el cronómetro", stopTimer: "Parar el cronómetro", timerHint: "Para trabajo que no deja rastro: pruebas en el móvil, una reunión, papel.", timerOn: "Cronómetro en marcha: {name}", timerAdded: "{v} añadidas a {name}.", timerShort: "Menos de un minuto, no se añade.", timerAsk: "El cronómetro estuvo en marcha {v}. ¿Cuántos minutos fueron en realidad?", minutes: "Minutos", discard: "Descartar", timedIn: "{v} con el cronómetro",
    report: "Informe", reportFor: "Informe: {name}", last30: "Últimos 30 días", copy: "Copiar", copiedPlain: "Copiado.", saveNote: "Guardar como nota", savedAs: "Guardado: {f}", didWhat: "Qué se hizo", waiting: "Espera por ti", nothingDone: "No hay nada escrito en el registro de trabajo en este periodo.", allOf: "Todos los proyectos", ofWork: "unas {v} de trabajo",
    paceDate: "a este ritmo, hacia el {d}", paceNone: "el trabajo abierto no disminuye", paceHint: "En los últimos {n} días se terminaron {a} tareas y se añadieron {b}.",
    live: "Claude está trabajando", pasted: "Añadido a las notas.", shortcuts: "Atajos de teclado", exportNone: "No hay nada listo para empezar.",
    keys: "/|Buscar, aquí o en todos los proyectos~n|Nueva tarea~1 2 3|Resumen, Tareas, Registro~r|Informe~t|Iniciar o parar el cronómetro~↑ ↓ ← →|Moverse por el árbol, plegar y desplegar~Espacio|Marcar como hecha~Intro|Abrir o cerrar una tarea~d|Poner en la lista de hoy~x|Seleccionar; Ctrl + clic y Mayús + clic hacen lo mismo~Alt + ↑ ↓|Mover una tarea~Ctrl + Z|Deshacer~?|Esta lista",
    quickAdd: "Añadir una tarea a un proyecto", lane: "Columna", options: "Más", tooDeep: "Una tarea no puede ir debajo de sí misma.", openThis: "Abrir el proyecto de esta nota",
  },
  de: {
    projects: "Projekte", project: "Projekt", newProject: "Neues Projekt", newProjectHint: "Legt den Ordner und die Notizen des Projekts an",
    noProjects: "Noch keine Projekte", noProjectsHint: "Ein Projekt ist ein Ordner mit einfachen Notizen: ein Desk, ein Aufgabenbaum und ein Arbeitsprotokoll. Lege hier das erste an oder bitte Claude, einen Desk einzurichten.",
    notFound: "Die Desk-Notiz dieses Projekts wurde nicht gefunden.", noKanban: "Neben der Desk-Notiz gibt es noch keine Kanban.md.", createKanban: "Anlegen",
    allProjects: "Alle Projekte", desk: "Desk", openDesk: "Desk-Notiz öffnen", openKanban: "Board-Notiz öffnen", openWorklog: "Arbeitsprotokoll öffnen",
    tasksDone: "{a} von {b} Aufgaben erledigt", daysLeft: "noch {n} Tage", dayLeft: "noch 1 Tag", dueToday: "heute fällig", daysLate: "{n} Tage überfällig", dayLate: "1 Tag überfällig",
    quiet: "seit {n} Tagen ruhig", next: "Als Nächstes", nothingReady: "Nichts ist startbereit.", allDone: "Alle Aufgaben sind erledigt.",
    hours: "Claude", work: "Arbeit", overview: "Übersicht", lanes: "Spalten", workWeek: "{h} Arbeit diese Woche", extraHours: "Stunden ohne Spur hinzufügen", extraHint: "Besprechungen, Papier, ein anderer Computer. Wird diesem Projekt hinzugefügt.", extraDay: "Tag", extraDayHint: "Leer lassen, um die Stunden nur zur Summe zu zählen.", addToDay: "Stunden hinzufügen", byHand: "{v} von Hand", extraIn: "{v} von Hand hinzugefügt", hoursWord: "Stunden", openAll: "Alle anzeigen", nothingYours: "Nichts wartet auf dich.", workNote: "Die Arbeitszeit wird aus den Zeiten deiner Commits, deiner Nachrichten und der Claude-Sitzungen berechnet und ist daher eine Schätzung.", howWork: "Du und Claude zusammen. Liegen zwei Spuren des Projekts weniger als 1,5 Stunden auseinander, zählt die Zeit dazwischen als Arbeit (Programmieren, Ausprobieren, Testen), außer du warst in einem anderen Projekt. Ein Commit ohne etwas davor bringt eine Stunde mit, eine gespeicherte Änderung am Plan 15 Minuten.", commits: "Commits", today: "Heute", last7: "Letzte 7 Tage", total: "Gesamt", busiest: "Stärkster Tag", workedDays: "Arbeitstage", sinceStart: "Tage seit Beginn", doneWork: "Erledigt", doneWorkHint: "{a} Einträge von vor diesem Protokoll, {b} aus dem Arbeitsprotokoll", leftWork: "Offen", leftHint: "offene Aufgaben auf dem Board", earlier: "+{n} kleine", olderDays: "Ältere Tage", nowDoing: "Claude gerade: {v}", daysN: "{n} Tage", since: "seit {d}",
    none: "keine", noHours: "Für dieses Projekt wurden noch keine Claude-Code-Sitzungen gefunden.", measuring: "Claude-Code-Sitzungen werden gelesen…",
    noHoursAll: "Noch keine Claude-Code-Sitzungen gefunden. Stunden erscheinen hier, sobald Claude im Repo eines Projekts arbeitet.", dayEmpty: "An diesem Tag wurde nichts aufgezeichnet.",
    commitsN: "{n} Commits", commit1: "1 Commit", entriesN: "{n} Protokolleinträge", entry1: "1 Protokolleintrag",
    tasks: "Aufgaben", open: "Offen", yours: "Bei dir", urgent: "Dringend", done: "Erledigt", all: "Alle", search: "Aufgaben suchen",
    noMatch: "Keine passende Aufgabe.", addTask: "Aufgabe hinzufügen", addSub: "Unteraufgabe hinzufügen", addPlaceholder: "Was ist zu tun? Enter fügt hinzu, Esc schließt",
    doneWhen: "Erledigt, wenn", locked: "Gesperrt: {n} Aufgaben darunter sind noch offen", locked1: "Gesperrt: 1 Aufgabe darunter ist noch offen",
    lockedNotice: "Erledige zuerst, was darunter liegt: {list}", waitingFor: "Zuerst diese erledigen", subtasks: "Unteraufgaben",
    brokenTick: "In der Datei abgehakt, aber darunter ist noch Arbeit offen. Deshalb zählt sie nicht als erledigt.",
    markDone: "Als erledigt markieren", reopen: "Wieder öffnen", edit: "Bearbeiten", save: "Speichern", cancel: "Abbrechen", taskText: "Aufgabe", notes: "Notizen", notesPlaceholder: "Details, Links, wann es erledigt ist. Einfaches Markdown.",
    showInBoard: "In der Board-Notiz zeigen", commitsFor: "Commits", fromWorklog: "Aus dem Arbeitsprotokoll", noDetail: "Noch keine Details.", addDetail: "Schreiben",
    ready: "bereit", question: "Frage", you: "bei dir", blocked: "blockiert",
    measures: "Messwerte", allEntries: "Alle Einträge im Arbeitsprotokoll", parked: "{n} Ideen für später geparkt",
    changed: "Das Board hat sich inzwischen geändert. Versuche es noch einmal.", empty: "Schreibe zuerst die Aufgabe.",
    name: "Name", goal: "Ziel", goalHint: "Ein Satz: Wie sieht es aus, wenn es fertig ist?", repo: "Code-Ordner", repoHint: "Optional. Commits und Claude-Stunden kommen von hier.",
    target: "Zieldatum", targetHint: "Optional.", where: "Ordner", create: "Projekt anlegen", exists: "{f} hat schon einen Desk.", needName: "Gib dem Projekt einen Namen.", noRepo: "Diesen Code-Ordner gibt es nicht.",
    language: "Sprache", auto: "Wie Obsidian", projectFolder: "Ordner für neue Projekte", measureHours: "Claude-Stunden messen",
    measureHint: "Liest die Sitzungsdateien von Claude Code auf diesem Computer. Nichts wird verschickt; nur Anfangs- und Endzeiten werden gespeichert, in hours.json im Plugin-Ordner.",
    sessions: "Claude-Code-Sitzungen", sessionsHint: "Leer lassen für ~/.claude/projects", openDash: "Öffnen", howHours: "Zählt von deiner Nachricht bis zum Ende von Claudes Antwort, samt der Zeit, in der Claude auf eigene Hintergrundaufgaben wartet. Die Zeit, in der Claude auf dich wartet, zählt nicht.",
    h: "Std.", min: "Min.", hoursThisWeek: "{h} diese Woche", first: "Noch keine Aufgaben. Füge mit + neben einer Spalte die erste hinzu.",
    lately: "Zuletzt", log: "Protokoll", noLog: "Das Arbeitsprotokoll ist noch leer.", about: "etwa {v}", estimated: "Tage vor dem {d} sind geschätzt: Claude Code löscht alte Sitzungen, deshalb stammen sie aus den Zeiten deiner Nachrichten und Commits.", measured: "{v} gemessen",
    undo: "Rückgängig", undone: "Rückgängig gemacht.", undoStale: "Die Notiz hat sich seitdem geändert, deshalb geht das hier nicht mehr rückgängig.", nothingToUndo: "Nichts rückgängig zu machen.", moved: "Verschoben.", deleted: "Gelöscht: {name}", remove: "Löschen",
    moveUp: "Nach oben", moveDown: "Nach unten", makeUrgent: "Als dringend markieren", notUrgent: "Nicht mehr dringend", giveClaude: "Für Claude kopieren", copied: "Kopiert. Füge es in Claude Code ein.",
    changeDate: "Zieldatum ändern", clearDate: "Datum entfernen", shelve: "Ins Regal legen", unshelve: "Aus dem Regal nehmen", shelf: "Im Regal", autoOrder: "Nach letzter Aktivität ordnen", close: "Schließen", filter: "Filter",
    todayList: "Heute", toToday: "Auf die Liste für heute", offToday: "Von der Liste für heute nehmen", nothingToday: "Für heute ist nichts ausgewählt. Klicke mit rechts auf eine Aufgabe und setze sie auf die Liste.", nextEach: "Als Nächstes in jedem Projekt",
    searchAll: "Alle Projekte durchsuchen", searchHint: "Aufgabe in einem beliebigen Projekt finden…", markedDone: "Erledigt: {name}",
    decisions: "{n} Entscheidungen warten auf dein OK", decision1: "1 Entscheidung wartet auf dein OK", decisionsTitle: "Wartet auf dein OK", approve: "Bestätigen", approved: "Bestätigt.", reply: "Antworten", replyHint: "Schreib, was du denkst oder was sich ändern soll…", replyNote: "Das bestätigt nichts. Deine Antwort steht dann bei der Entscheidung; Claude liest sie und richtet sich danach.", send: "Senden", replied: "Antwort gespeichert. Claude liest sie mit deiner nächsten Nachricht.", allApproved: "Nichts wartet auf dein OK.", openNote: "Notiz öffnen",
    picked: "{n} ausgewählt", clear: "Auswahl aufheben", deletedN: "{n} Aufgaben gelöscht.", doneN: "{n} Aufgaben als erledigt markiert.", givenN: "{n} Aufgaben kopiert. Füge sie in Claude Code ein.", awayList: "Alles Startbereite kopieren, für die Zeit, in der ich weg bin",
    startTimer: "Timer starten", stopTimer: "Timer stoppen", timerHint: "Für Arbeit, die keine Spur hinterlässt: Testen am Handy, eine Besprechung, Papier.", timerOn: "Timer läuft: {name}", timerAdded: "{v} zu {name} hinzugefügt.", timerShort: "Unter einer Minute, nicht hinzugefügt.", timerAsk: "Der Timer lief {v}. Wie viele Minuten waren es wirklich?", minutes: "Minuten", discard: "Verwerfen", timedIn: "{v} mit dem Timer",
    report: "Bericht", reportFor: "Bericht: {name}", last30: "Letzte 30 Tage", copy: "Kopieren", copiedPlain: "Kopiert.", saveNote: "Als Notiz speichern", savedAs: "Gespeichert: {f}", didWhat: "Was erledigt wurde", waiting: "Wartet auf dich", nothingDone: "In dieser Zeit steht nichts im Arbeitsprotokoll.", allOf: "Alle Projekte", ofWork: "etwa {v} Arbeit",
    paceDate: "bei diesem Tempo etwa am {d}", paceNone: "die offene Arbeit wird nicht weniger", paceHint: "In den letzten {n} Tagen wurden {a} Aufgaben erledigt und {b} hinzugefügt.",
    live: "Claude arbeitet", pasted: "Zu den Notizen hinzugefügt.", shortcuts: "Tastenkürzel", exportNone: "Nichts ist startbereit.",
    keys: "/|Suchen, hier oder in allen Projekten~n|Neue Aufgabe~1 2 3|Übersicht, Aufgaben, Protokoll~r|Bericht~t|Timer starten oder stoppen~↑ ↓ ← →|Im Baum bewegen, ein- und ausklappen~Leertaste|Als erledigt markieren~Enter|Aufgabe öffnen oder schließen~d|Auf die Liste für heute~x|Auswählen; Strg + Klick und Umschalt + Klick gehen auch~Alt + ↑ ↓|Aufgabe verschieben~Strg + Z|Rückgängig~?|Diese Liste",
    quickAdd: "Aufgabe zu einem Projekt hinzufügen", lane: "Spalte", options: "Mehr", tooDeep: "Eine Aufgabe kann nicht unter sich selbst liegen.", openThis: "Projekt dieser Notiz öffnen",
  },
  fr: {
    projects: "Projets", project: "Projet", newProject: "Nouveau projet", newProjectHint: "Crée le dossier et les notes du projet",
    noProjects: "Aucun projet pour l'instant", noProjectsHint: "Un projet est un dossier de notes simples : un bureau, un arbre de tâches et un journal de travail. Créez le premier ici, ou demandez à Claude d'installer un bureau.",
    notFound: "La note du bureau de ce projet est introuvable.", noKanban: "Il n'y a pas encore de Kanban.md à côté de la note du bureau.", createKanban: "Le créer",
    allProjects: "Tous les projets", desk: "Bureau", openDesk: "Ouvrir la note du bureau", openKanban: "Ouvrir la note du tableau", openWorklog: "Ouvrir le journal de travail",
    tasksDone: "{a} tâches sur {b} terminées", daysLeft: "{n} jours restants", dayLeft: "1 jour restant", dueToday: "à rendre aujourd'hui", daysLate: "{n} jours de retard", dayLate: "1 jour de retard",
    quiet: "calme depuis {n} jours", next: "À suivre", nothingReady: "Rien n'est prêt à démarrer.", allDone: "Toutes les tâches sont terminées.",
    hours: "Claude", work: "Travail", overview: "Aperçu", lanes: "Colonnes", workWeek: "{h} de travail cette semaine", extraHours: "Ajouter des heures sans trace", extraHint: "Réunions, papier, autre ordinateur. Ajoutées à ce projet.", extraDay: "Jour", extraDayHint: "Laissez vide pour ajouter les heures au total seulement.", addToDay: "Ajouter des heures", byHand: "{v} à la main", extraIn: "{v} ajoutées à la main", hoursWord: "Heures", openAll: "Tout afficher", nothingYours: "Rien ne vous attend.", workNote: "Le travail est calculé à partir des heures de vos commits, de vos messages et des sessions de Claude : c'est donc une estimation.", howWork: "Vous et Claude ensemble. Entre deux traces du projet séparées de moins de 1,5 heure, le temps compte comme du travail (coder, essayer, tester), sauf si vous étiez sur un autre projet. Un commit sans rien avant apporte une heure, une modification enregistrée du plan 15 minutes.", commits: "Commits", today: "Aujourd'hui", last7: "7 derniers jours", total: "Total", busiest: "Jour record", workedDays: "Jours travaillés", sinceStart: "Jours en tout", doneWork: "Fait", doneWorkHint: "{a} entrées d'avant ce journal, {b} du journal de travail", leftWork: "Restant", leftHint: "tâches ouvertes au tableau", earlier: "+{n} petites", olderDays: "Jours plus anciens", nowDoing: "Claude en ce moment : {v}", daysN: "{n} jours", since: "depuis le {d}",
    none: "aucun", noHours: "Aucune session Claude Code trouvée pour ce projet pour l'instant.", measuring: "Lecture des sessions Claude Code…",
    noHoursAll: "Aucune session Claude Code trouvée pour l'instant. Les heures apparaissent ici dès que Claude travaille dans le dépôt d'un projet.", dayEmpty: "Rien d'enregistré ce jour-là.",
    commitsN: "{n} commits", commit1: "1 commit", entriesN: "{n} entrées du journal", entry1: "1 entrée du journal",
    tasks: "Tâches", open: "Ouvertes", yours: "À vous", urgent: "Urgentes", done: "Terminées", all: "Toutes", search: "Chercher une tâche",
    noMatch: "Aucune tâche ne correspond.", addTask: "Ajouter une tâche", addSub: "Ajouter une sous-tâche", addPlaceholder: "Que faut-il faire ? Entrée ajoute, Échap ferme",
    doneWhen: "Terminé quand", locked: "Verrouillée : {n} tâches en dessous sont encore ouvertes", locked1: "Verrouillée : 1 tâche en dessous est encore ouverte",
    lockedNotice: "Terminez d'abord ce qui est en dessous : {list}", waitingFor: "À terminer d'abord", subtasks: "Sous-tâches",
    brokenTick: "Cochée dans le fichier, mais il reste du travail en dessous : elle ne compte donc pas comme terminée.",
    markDone: "Marquer comme terminée", reopen: "Rouvrir", edit: "Modifier", save: "Enregistrer", cancel: "Annuler", taskText: "Tâche", notes: "Notes", notesPlaceholder: "Détails, liens, à quoi on voit que c'est terminé. Markdown simple.",
    showInBoard: "Montrer dans la note du tableau", commitsFor: "Commits", fromWorklog: "Dans le journal de travail", noDetail: "Pas encore de détails.", addDetail: "En écrire",
    ready: "prête", question: "question", you: "à vous", blocked: "bloquée",
    measures: "Mesures", allEntries: "Toutes les entrées du journal de travail", parked: "{n} idées mises de côté pour plus tard",
    changed: "Le tableau a changé entre-temps. Réessayez.", empty: "Écrivez d'abord la tâche.",
    name: "Nom", goal: "Objectif", goalHint: "Une phrase : à quoi ressemble le projet terminé ?", repo: "Dossier du code", repoHint: "Facultatif. Les commits et les heures de Claude viennent d'ici.",
    target: "Date cible", targetHint: "Facultatif.", where: "Dossier", create: "Créer le projet", exists: "{f} a déjà un bureau.", needName: "Donnez un nom au projet.", noRepo: "Ce dossier de code n'existe pas.",
    language: "Langue", auto: "Comme Obsidian", projectFolder: "Dossier des nouveaux projets", measureHours: "Mesurer les heures de Claude",
    measureHint: "Lit les fichiers de session de Claude Code sur cet ordinateur. Rien n'est envoyé ; seules les heures de début et de fin sont gardées, dans hours.json dans le dossier du plugin.",
    sessions: "Sessions Claude Code", sessionsHint: "Laissez vide pour ~/.claude/projects", openDash: "Ouvrir", howHours: "Compte de votre message à la fin de la réponse de Claude, y compris le temps où il attend ses propres tâches en arrière-plan. Le temps où il vous attend n'est pas compté.",
    h: "h", min: "min", hoursThisWeek: "{h} cette semaine", first: "Pas encore de tâches. Utilisez + à côté d'une colonne pour ajouter la première.",
    lately: "Dernièrement", log: "Journal", noLog: "Le journal de travail est encore vide.", about: "environ {v}", estimated: "Les jours avant le {d} sont une estimation : Claude Code supprime les anciennes sessions, ils viennent donc des heures de vos messages et commits.", measured: "{v} mesurées",
    undo: "Annuler", undone: "Annulé.", undoStale: "La note a changé depuis, impossible d'annuler ici.", nothingToUndo: "Rien à annuler.", moved: "Déplacée.", deleted: "Supprimée : {name}", remove: "Supprimer",
    moveUp: "Monter", moveDown: "Descendre", makeUrgent: "Marquer comme urgente", notUrgent: "N'est plus urgente", giveClaude: "Copier pour Claude", copied: "Copié. Collez-le dans Claude Code.",
    changeDate: "Changer la date cible", clearDate: "Retirer la date", shelve: "Mettre sur l'étagère", unshelve: "Reprendre de l'étagère", shelf: "Sur l'étagère", autoOrder: "Trier par dernière activité", close: "Fermer", filter: "Filtre",
    todayList: "Aujourd'hui", toToday: "Mettre dans la liste du jour", offToday: "Retirer de la liste du jour", nothingToday: "Rien de choisi pour aujourd'hui. Faites un clic droit sur une tâche pour la mettre dans la liste.", nextEach: "À suivre dans chaque projet",
    searchAll: "Chercher dans tous les projets", searchHint: "Trouver une tâche dans n'importe quel projet…", markedDone: "Terminée : {name}",
    decisions: "{n} décisions attendent votre accord", decision1: "1 décision attend votre accord", decisionsTitle: "En attente de votre accord", approve: "Approuver", approved: "Approuvée.", reply: "Répondre", replyHint: "Écrivez votre avis ou ce qui doit changer…", replyNote: "Cela n'approuve rien. Votre réponse est notée à côté de la décision ; Claude la lit et en tient compte.", send: "Envoyer", replied: "Réponse enregistrée. Claude la lira avec votre prochain message.", allApproved: "Rien n'attend votre accord.", openNote: "Ouvrir la note",
    picked: "{n} sélectionnées", clear: "Effacer la sélection", deletedN: "{n} tâches supprimées.", doneN: "{n} tâches marquées comme terminées.", givenN: "{n} tâches copiées. Collez-les dans Claude Code.", awayList: "Copier tout ce qui est prêt, pour pendant mon absence",
    startTimer: "Démarrer le chronomètre", stopTimer: "Arrêter le chronomètre", timerHint: "Pour le travail qui ne laisse pas de trace : essais sur un téléphone, réunion, papier.", timerOn: "Chronomètre en marche : {name}", timerAdded: "{v} ajoutées à {name}.", timerShort: "Moins d'une minute, non ajoutée.", timerAsk: "Le chronomètre a tourné {v}. Combien de minutes était-ce vraiment ?", minutes: "Minutes", discard: "Ne pas compter", timedIn: "{v} au chronomètre",
    report: "Rapport", reportFor: "Rapport : {name}", last30: "30 derniers jours", copy: "Copier", copiedPlain: "Copié.", saveNote: "Enregistrer comme note", savedAs: "Enregistré : {f}", didWhat: "Ce qui a été fait", waiting: "Vous attend", nothingDone: "Rien dans le journal de travail pour cette période.", allOf: "Tous les projets", ofWork: "environ {v} de travail",
    paceDate: "à ce rythme, vers le {d}", paceNone: "le travail ouvert ne diminue pas", paceHint: "Ces {n} derniers jours, {a} tâches ont été terminées et {b} ajoutées.",
    live: "Claude travaille", pasted: "Ajouté aux notes.", shortcuts: "Raccourcis clavier", exportNone: "Rien n'est prêt à démarrer.",
    keys: "/|Chercher, ici ou dans tous les projets~n|Nouvelle tâche~1 2 3|Aperçu, Tâches, Journal~r|Rapport~t|Démarrer ou arrêter le chronomètre~↑ ↓ ← →|Se déplacer dans l'arbre, plier et déplier~Espace|Marquer comme terminée~Entrée|Ouvrir ou fermer une tâche~d|Mettre dans la liste du jour~x|Sélectionner ; Ctrl + clic et Maj + clic font de même~Alt + ↑ ↓|Déplacer une tâche~Ctrl + Z|Annuler~?|Cette liste",
    quickAdd: "Ajouter une tâche à un projet", lane: "Colonne", options: "Plus", tooDeep: "Une tâche ne peut pas aller sous elle-même.", openThis: "Ouvrir le projet de cette note",
  },
  pt: {
    projects: "Projetos", project: "Projeto", newProject: "Novo projeto", newProjectHint: "Cria a pasta e as notas do projeto",
    noProjects: "Ainda não há projetos", noProjectsHint: "Um projeto é uma pasta de notas simples: uma mesa, uma árvore de tarefas e um registro de trabalho. Crie o primeiro aqui ou peça ao Claude para montar uma mesa.",
    notFound: "A nota da mesa deste projeto não foi encontrada.", noKanban: "Ainda não há um Kanban.md ao lado da nota da mesa.", createKanban: "Criar",
    allProjects: "Todos os projetos", desk: "Mesa", openDesk: "Abrir a nota da mesa", openKanban: "Abrir a nota do quadro", openWorklog: "Abrir o registro de trabalho",
    tasksDone: "{a} de {b} tarefas concluídas", daysLeft: "faltam {n} dias", dayLeft: "falta 1 dia", dueToday: "vence hoje", daysLate: "{n} dias de atraso", dayLate: "1 dia de atraso",
    quiet: "parado há {n} dias", next: "A seguir", nothingReady: "Nada está pronto para começar.", allDone: "Todas as tarefas estão concluídas.",
    hours: "Claude", work: "Trabalho", overview: "Visão geral", lanes: "Colunas", workWeek: "{h} de trabalho nesta semana", extraHours: "Adicionar horas sem rastro", extraHint: "Reuniões, papel, outro computador. Somadas a este projeto.", extraDay: "Dia", extraDayHint: "Deixe vazio para somar as horas apenas ao total.", addToDay: "Adicionar horas", byHand: "{v} à mão", extraIn: "{v} adicionadas à mão", hoursWord: "Horas", openAll: "Mostrar tudo", nothingYours: "Nada está esperando por você.", workNote: "O trabalho é calculado pelos horários dos seus commits, das suas mensagens e das sessões do Claude, portanto é uma estimativa.", howWork: "Você e o Claude juntos. Quando dois rastros do projeto estão a menos de 1,5 hora um do outro, o tempo entre eles conta como trabalho (programar, experimentar, testar), a não ser que você estivesse em outro projeto. Um commit sem nada antes soma uma hora; uma mudança salva no plano, 15 minutos.", commits: "Commits", today: "Hoje", last7: "Últimos 7 dias", total: "Total", busiest: "Dia recorde", workedDays: "Dias trabalhados", sinceStart: "Dias no total", doneWork: "Feito", doneWorkHint: "{a} entradas de antes deste registro, {b} do registro de trabalho", leftWork: "Restante", leftHint: "tarefas abertas no quadro", earlier: "+{n} pequenas", olderDays: "Dias anteriores", nowDoing: "Claude agora: {v}", daysN: "{n} dias", since: "desde {d}",
    none: "nada", noHours: "Nenhuma sessão do Claude Code encontrada para este projeto ainda.", measuring: "Lendo as sessões do Claude Code…",
    noHoursAll: "Nenhuma sessão do Claude Code encontrada ainda. As horas aparecem aqui depois que o Claude trabalha no repositório de um projeto.", dayEmpty: "Nada registrado neste dia.",
    commitsN: "{n} commits", commit1: "1 commit", entriesN: "{n} entradas no registro", entry1: "1 entrada no registro",
    tasks: "Tarefas", open: "Abertas", yours: "Com você", urgent: "Urgentes", done: "Concluídas", all: "Todas", search: "Buscar tarefas",
    noMatch: "Nenhuma tarefa corresponde.", addTask: "Adicionar uma tarefa", addSub: "Adicionar uma subtarefa", addPlaceholder: "O que precisa ser feito? Enter adiciona, Esc fecha",
    doneWhen: "Concluído quando", locked: "Bloqueada: {n} tarefas abaixo ainda estão abertas", locked1: "Bloqueada: 1 tarefa abaixo ainda está aberta",
    lockedNotice: "Termine primeiro o que está abaixo: {list}", waitingFor: "Termine estas primeiro", subtasks: "Subtarefas",
    brokenTick: "Marcada no arquivo, mas há trabalho aberto abaixo, então não conta como concluída.",
    markDone: "Marcar como concluída", reopen: "Reabrir", edit: "Editar", save: "Salvar", cancel: "Cancelar", taskText: "Tarefa", notes: "Notas", notesPlaceholder: "Detalhes, links, quando está concluída. Markdown simples.",
    showInBoard: "Mostrar na nota do quadro", commitsFor: "Commits", fromWorklog: "Do registro de trabalho", noDetail: "Ainda sem detalhes.", addDetail: "Escrever",
    ready: "pronta", question: "pergunta", you: "com você", blocked: "bloqueada",
    measures: "Medidas", allEntries: "Todas as entradas do registro de trabalho", parked: "{n} ideias guardadas para mais tarde",
    changed: "O quadro mudou enquanto isso. Tente de novo.", empty: "Escreva a tarefa primeiro.",
    name: "Nome", goal: "Objetivo", goalHint: "Uma frase: como é quando está pronto?", repo: "Pasta do código", repoHint: "Opcional. Os commits e as horas do Claude vêm daqui.",
    target: "Data prevista", targetHint: "Opcional.", where: "Pasta", create: "Criar projeto", exists: "{f} já tem uma mesa.", needName: "Dê um nome ao projeto.", noRepo: "Essa pasta de código não existe.",
    language: "Idioma", auto: "O mesmo do Obsidian", projectFolder: "Pasta para novos projetos", measureHours: "Medir as horas do Claude",
    measureHint: "Lê os arquivos de sessão do Claude Code neste computador. Nada é enviado; só os horários de início e fim são guardados, em hours.json na pasta do plugin.",
    sessions: "Sessões do Claude Code", sessionsHint: "Deixe vazio para usar ~/.claude/projects", openDash: "Abrir", howHours: "Conta da sua mensagem até o fim da resposta do Claude, incluindo o tempo em que ele espera as próprias tarefas em segundo plano. O tempo em que ele espera por você não conta.",
    h: "h", min: "min", hoursThisWeek: "{h} nesta semana", first: "Ainda não há tarefas. Use + ao lado de uma coluna para adicionar a primeira.",
    lately: "Ultimamente", log: "Registro", noLog: "O registro de trabalho ainda está vazio.", about: "cerca de {v}", estimated: "Os dias antes de {d} são uma estimativa: o Claude Code apaga sessões antigas, então eles vêm dos horários das suas mensagens e commits.", measured: "{v} medidas",
    undo: "Desfazer", undone: "Desfeito.", undoStale: "A nota mudou desde então, por isso não dá para desfazer aqui.", nothingToUndo: "Nada para desfazer.", moved: "Movida.", deleted: "Excluída: {name}", remove: "Excluir",
    moveUp: "Mover para cima", moveDown: "Mover para baixo", makeUrgent: "Marcar como urgente", notUrgent: "Não é mais urgente", giveClaude: "Copiar para o Claude", copied: "Copiado. Cole no Claude Code.",
    changeDate: "Mudar a data prevista", clearDate: "Remover a data", shelve: "Colocar na prateleira", unshelve: "Tirar da prateleira", shelf: "Na prateleira", autoOrder: "Ordenar pela última atividade", close: "Fechar", filter: "Filtro",
    todayList: "Hoje", toToday: "Colocar na lista de hoje", offToday: "Tirar da lista de hoje", nothingToday: "Nada escolhido para hoje. Clique com o botão direito em uma tarefa e coloque-a na lista.", nextEach: "A seguir em cada projeto",
    searchAll: "Buscar em todos os projetos", searchHint: "Encontre uma tarefa em qualquer projeto…", markedDone: "Concluída: {name}",
    decisions: "{n} decisões esperam sua aprovação", decision1: "1 decisão espera sua aprovação", decisionsTitle: "Esperando sua aprovação", approve: "Aprovar", approved: "Aprovada.", reply: "Responder", replyHint: "Escreva o que você acha ou o que deve mudar…", replyNote: "Isso não aprova. Sua resposta fica ao lado da decisão; o Claude lê e age de acordo.", send: "Enviar", replied: "Resposta salva. O Claude lê com a sua próxima mensagem.", allApproved: "Nada espera sua aprovação.", openNote: "Abrir a nota",
    picked: "{n} selecionadas", clear: "Limpar a seleção", deletedN: "{n} tarefas excluídas.", doneN: "{n} tarefas marcadas como concluídas.", givenN: "{n} tarefas copiadas. Cole no Claude Code.", awayList: "Copiar tudo o que está pronto, para quando eu estiver fora",
    startTimer: "Iniciar o cronômetro", stopTimer: "Parar o cronômetro", timerHint: "Para trabalho que não deixa rastro: testes no celular, uma reunião, papel.", timerOn: "Cronômetro ligado: {name}", timerAdded: "{v} adicionadas a {name}.", timerShort: "Menos de um minuto, não adicionado.", timerAsk: "O cronômetro ficou ligado por {v}. Quantos minutos foram de verdade?", minutes: "Minutos", discard: "Descartar", timedIn: "{v} com o cronômetro",
    report: "Relatório", reportFor: "Relatório: {name}", last30: "Últimos 30 dias", copy: "Copiar", copiedPlain: "Copiado.", saveNote: "Salvar como nota", savedAs: "Salvo: {f}", didWhat: "O que foi feito", waiting: "Esperando por você", nothingDone: "Nada escrito no registro de trabalho neste período.", allOf: "Todos os projetos", ofWork: "cerca de {v} de trabalho",
    paceDate: "neste ritmo, por volta de {d}", paceNone: "o trabalho aberto não está diminuindo", paceHint: "Nos últimos {n} dias, {a} tarefas foram concluídas e {b} adicionadas.",
    live: "O Claude está trabalhando", pasted: "Adicionado às notas.", shortcuts: "Atalhos de teclado", exportNone: "Nada está pronto para começar.",
    keys: "/|Buscar, aqui ou em todos os projetos~n|Nova tarefa~1 2 3|Visão geral, Tarefas, Registro~r|Relatório~t|Iniciar ou parar o cronômetro~↑ ↓ ← →|Andar pela árvore, recolher e expandir~Espaço|Marcar como concluída~Enter|Abrir ou fechar uma tarefa~d|Colocar na lista de hoje~x|Selecionar; Ctrl + clique e Shift + clique fazem o mesmo~Alt + ↑ ↓|Mover uma tarefa~Ctrl + Z|Desfazer~?|Esta lista",
    quickAdd: "Adicionar uma tarefa a um projeto", lane: "Coluna", options: "Mais", tooDeep: "Uma tarefa não pode ficar abaixo dela mesma.", openThis: "Abrir o projeto desta nota",
  },
  zh: {
    projects: "项目", project: "项目", newProject: "新建项目", newProjectHint: "创建项目的文件夹和笔记",
    noProjects: "还没有项目", noProjectsHint: "一个项目就是一个装着普通笔记的文件夹：工作台、任务树和工作日志。在这里创建第一个，或者让 Claude 建一个工作台。",
    notFound: "找不到这个项目的工作台笔记。", noKanban: "工作台笔记旁边还没有 Kanban.md。", createKanban: "创建",
    allProjects: "所有项目", desk: "工作台", openDesk: "打开工作台笔记", openKanban: "打开看板笔记", openWorklog: "打开工作日志",
    tasksDone: "已完成 {a}/{b} 个任务", daysLeft: "还剩 {n} 天", dayLeft: "还剩 1 天", dueToday: "今天到期", daysLate: "已超期 {n} 天", dayLate: "已超期 1 天",
    quiet: "{n} 天没有动静", next: "接下来", nothingReady: "没有可以开始的任务。", allDone: "所有任务都完成了。",
    hours: "Claude", work: "工作", overview: "概览", lanes: "分栏", workWeek: "本周工作 {h}", extraHours: "添加没有痕迹的工时", extraHint: "会议、纸上工作、另一台电脑。计入这个项目。", extraDay: "日期", extraDayHint: "留空则只计入总数。", addToDay: "添加工时", byHand: "手动 {v}", extraIn: "手动添加了 {v}", hoursWord: "小时", openAll: "显示全部", nothingYours: "没有等你处理的事。", workNote: "工时根据你的提交、消息和 Claude 会话的时间推算，因此是估计值。", howWork: "你和 Claude 合计。同一项目的两处痕迹相隔不到 1.5 小时，中间就算作工作（写代码、试用、测试），除非那时你在做别的项目。前面没有痕迹的提交算一小时，保存一次计划改动算 15 分钟。", commits: "提交", today: "今天", last7: "最近 7 天", total: "总计", busiest: "最忙的一天", workedDays: "工作天数", sinceStart: "开始至今天数", doneWork: "已完成", doneWorkHint: "{a} 条来自日志之前，{b} 条来自工作日志", leftWork: "未完成", leftHint: "看板上未完成的任务", earlier: "+{n} 项小改动", olderDays: "更早的日子", nowDoing: "Claude 正在做：{v}", daysN: "{n} 天", since: "自 {d} 起",
    none: "无", noHours: "还没有找到这个项目的 Claude Code 会话。", measuring: "正在读取 Claude Code 会话…",
    noHoursAll: "还没有找到 Claude Code 会话。Claude 在项目的仓库里工作后，工时会显示在这里。", dayEmpty: "这一天没有记录。",
    commitsN: "{n} 次提交", commit1: "1 次提交", entriesN: "{n} 条工作日志", entry1: "1 条工作日志",
    tasks: "任务", open: "未完成", yours: "等你处理", urgent: "紧急", done: "已完成", all: "全部", search: "搜索任务",
    noMatch: "没有匹配的任务。", addTask: "添加任务", addSub: "添加子任务", addPlaceholder: "要做什么？回车添加，Esc 关闭",
    doneWhen: "完成标准", locked: "已锁定：下面还有 {n} 个任务未完成", locked1: "已锁定：下面还有 1 个任务未完成",
    lockedNotice: "请先完成下面的任务：{list}", waitingFor: "请先完成这些", subtasks: "子任务",
    brokenTick: "文件里已勾选，但下面还有未完成的工作，所以不算完成。",
    markDone: "标为完成", reopen: "重新打开", edit: "编辑", save: "保存", cancel: "取消", taskText: "任务", notes: "备注", notesPlaceholder: "细节、链接、怎样算完成。普通 Markdown。",
    showInBoard: "在看板笔记中显示", commitsFor: "提交", fromWorklog: "来自工作日志", noDetail: "还没有写细节。", addDetail: "写一点",
    ready: "可开始", question: "待确认", you: "等你处理", blocked: "受阻",
    measures: "指标", allEntries: "工作日志的全部条目", parked: "{n} 个想法留待以后",
    changed: "看板刚刚有变化，请再试一次。", empty: "请先写下任务。",
    name: "名称", goal: "目标", goalHint: "一句话：完成后是什么样子？", repo: "代码文件夹", repoHint: "可选。提交和 Claude 工时从这里读取。",
    target: "目标日期", targetHint: "可选。", where: "文件夹", create: "创建项目", exists: "{f} 里已经有工作台了。", needName: "请给项目起个名字。", noRepo: "这个代码文件夹不存在。",
    language: "语言", auto: "与 Obsidian 相同", projectFolder: "新项目的文件夹", measureHours: "统计 Claude 工时",
    measureHint: "读取这台电脑上 Claude Code 的会话文件。不会发送任何内容；只在插件文件夹的 hours.json 里保存开始和结束时间。",
    sessions: "Claude Code 会话", sessionsHint: "留空则使用 ~/.claude/projects", openDash: "打开", howHours: "从你发出消息算到 Claude 回答结束，包括它等待自己后台任务的时间。等你的时间不计入。",
    h: "小时", min: "分钟", hoursThisWeek: "本周 {h}", first: "还没有任务。点分栏旁边的 + 添加第一个。",
    lately: "最近", log: "日志", noLog: "工作日志还是空的。", about: "约 {v}", estimated: "{d} 之前是估计值：Claude Code 会删除旧会话，所以这些天根据你的消息和提交时间推算。", measured: "实测 {v}",
    undo: "撤销", undone: "已撤销。", undoStale: "笔记之后又有改动，无法在这里撤销。", nothingToUndo: "没有可撤销的操作。", moved: "已移动。", deleted: "已删除：{name}", remove: "删除",
    moveUp: "上移", moveDown: "下移", makeUrgent: "标为紧急", notUrgent: "取消紧急", giveClaude: "复制给 Claude", copied: "已复制。粘贴到 Claude Code 中。",
    changeDate: "更改目标日期", clearDate: "移除日期", shelve: "搁置", unshelve: "取消搁置", shelf: "已搁置", autoOrder: "按最近活动排序", close: "关闭", filter: "筛选",
    todayList: "今天", toToday: "加入今天的清单", offToday: "从今天的清单移除", nothingToday: "今天还没有选任务。右键点击任务，把它加入清单。", nextEach: "各项目接下来的任务",
    searchAll: "搜索所有项目", searchHint: "在任意项目中查找任务…", markedDone: "已完成：{name}",
    decisions: "{n} 个决定等你确认", decision1: "1 个决定等你确认", decisionsTitle: "等你确认", approve: "批准", approved: "已批准。", reply: "回复", replyHint: "写下你的想法或需要修改的地方…", replyNote: "这不会批准该决定。你的回复会写在决定旁边，Claude 会阅读并照此处理。", send: "发送", replied: "回复已保存。Claude 会在你发送下一条消息时读到。", allApproved: "没有等你确认的决定。", openNote: "打开笔记",
    picked: "已选 {n} 个", clear: "清除选择", deletedN: "已删除 {n} 个任务。", doneN: "已将 {n} 个任务标为完成。", givenN: "已复制 {n} 个任务。粘贴到 Claude Code 中。", awayList: "复制所有可开始的任务（我不在时用）",
    startTimer: "开始计时", stopTimer: "停止计时", timerHint: "用于不留痕迹的工作：手机测试、会议、纸上工作。", timerOn: "正在计时：{name}", timerAdded: "已为 {name} 添加 {v}。", timerShort: "不到一分钟，未添加。", timerAsk: "计时器运行了 {v}。实际是多少分钟？", minutes: "分钟", discard: "丢弃", timedIn: "计时 {v}",
    report: "报告", reportFor: "报告：{name}", last30: "最近 30 天", copy: "复制", copiedPlain: "已复制。", saveNote: "保存为笔记", savedAs: "已保存：{f}", didWhat: "完成的工作", waiting: "等你处理", nothingDone: "这段时间工作日志里没有记录。", allOf: "所有项目", ofWork: "约 {v} 工作",
    paceDate: "按这个速度约 {d} 完成", paceNone: "未完成的工作没有减少", paceHint: "最近 {n} 天完成了 {a} 个任务，新增了 {b} 个。",
    live: "Claude 正在工作", pasted: "已添加到备注。", shortcuts: "键盘快捷键", exportNone: "没有可以开始的任务。",
    keys: "/|搜索这里或所有项目~n|新任务~1 2 3|概览、任务、日志~r|报告~t|开始或停止计时~↑ ↓ ← →|在树中移动，折叠和展开~空格|标为完成~Enter|打开或关闭任务~d|加入今天的清单~x|选择；Ctrl + 点击和 Shift + 点击也可以~Alt + ↑ ↓|移动任务~Ctrl + Z|撤销~?|本列表",
    quickAdd: "向项目添加任务", lane: "分栏", options: "更多", tooDeep: "任务不能放到自己下面。", openThis: "打开这篇笔记所属的项目",
  },
  ja: {
    projects: "プロジェクト", project: "プロジェクト", newProject: "新規プロジェクト", newProjectHint: "プロジェクトのフォルダーとノートを作成します",
    noProjects: "プロジェクトはまだありません", noProjectsHint: "プロジェクトは普通のノートが入ったフォルダーです。デスク、タスクツリー、作業ログで構成されます。ここで最初の 1 つを作るか、Claude にデスクの準備を頼んでください。",
    notFound: "このプロジェクトのデスクノートが見つかりません。", noKanban: "デスクノートの隣に Kanban.md がまだありません。", createKanban: "作成",
    allProjects: "すべてのプロジェクト", desk: "デスク", openDesk: "デスクノートを開く", openKanban: "ボードノートを開く", openWorklog: "作業ログを開く",
    tasksDone: "{b} 件中 {a} 件完了", daysLeft: "残り {n} 日", dayLeft: "残り 1 日", dueToday: "今日が期限", daysLate: "{n} 日超過", dayLate: "1 日超過",
    quiet: "{n} 日間動きなし", next: "次のタスク", nothingReady: "始められるタスクはありません。", allDone: "すべてのタスクが完了しました。",
    hours: "Claude", work: "作業", overview: "概要", lanes: "レーン", workWeek: "今週の作業 {h}", extraHours: "記録に残らない時間を追加", extraHint: "会議、紙での作業、別のパソコンなど。このプロジェクトに加算されます。", extraDay: "日付", extraDayHint: "空欄にすると合計だけに加算されます。", addToDay: "時間を追加", byHand: "手入力 {v}", extraIn: "手入力で {v} 追加", hoursWord: "時間", openAll: "すべて表示", nothingYours: "あなた待ちのものはありません。", workNote: "作業時間はコミット、メッセージ、Claude のセッションの時刻から計算した推定値です。", howWork: "あなたと Claude の合計です。同じプロジェクトの 2 つの記録の間隔が 1.5 時間未満なら、その間を作業（コーディング、試用、テスト）とみなします。別のプロジェクトにいた時間は除きます。前に記録のないコミットは 1 時間、計画の変更の保存は 15 分として数えます。", commits: "コミット", today: "今日", last7: "過去 7 日間", total: "合計", busiest: "最も多い日", workedDays: "作業日数", sinceStart: "開始からの日数", doneWork: "完了した作業", doneWorkHint: "ログ開始前の {a} 件、作業ログの {b} 件", leftWork: "残りの作業", leftHint: "ボード上の未完了タスク", earlier: "+{n} 件の小さな作業", olderDays: "以前の日", nowDoing: "Claude の作業中：{v}", daysN: "{n} 日", since: "{d} から",
    none: "なし", noHours: "このプロジェクトの Claude Code セッションはまだ見つかっていません。", measuring: "Claude Code のセッションを読み込み中…",
    noHoursAll: "Claude Code のセッションはまだ見つかっていません。Claude がプロジェクトのリポジトリで作業すると、ここに時間が表示されます。", dayEmpty: "この日の記録はありません。",
    commitsN: "コミット {n} 件", commit1: "コミット 1 件", entriesN: "作業ログ {n} 件", entry1: "作業ログ 1 件",
    tasks: "タスク", open: "未完了", yours: "あなた待ち", urgent: "緊急", done: "完了", all: "すべて", search: "タスクを検索",
    noMatch: "一致するタスクはありません。", addTask: "タスクを追加", addSub: "サブタスクを追加", addPlaceholder: "何をしますか？ Enter で追加、Esc で閉じる",
    doneWhen: "完了の条件", locked: "ロック中：下に未完了のタスクが {n} 件あります", locked1: "ロック中：下に未完了のタスクが 1 件あります",
    lockedNotice: "先に下のタスクを完了してください：{list}", waitingFor: "先に完了するもの", subtasks: "サブタスク",
    brokenTick: "ファイルではチェック済みですが、下に未完了の作業があるため完了として数えません。",
    markDone: "完了にする", reopen: "未完了に戻す", edit: "編集", save: "保存", cancel: "キャンセル", taskText: "タスク", notes: "メモ", notesPlaceholder: "詳細、リンク、完了の目安。普通の Markdown で。",
    showInBoard: "ボードノートで表示", commitsFor: "コミット", fromWorklog: "作業ログより", noDetail: "詳細はまだありません。", addDetail: "書く",
    ready: "開始可", question: "質問", you: "あなた待ち", blocked: "ブロック中",
    measures: "指標", allEntries: "作業ログのすべての記録", parked: "{n} 件のアイデアを後回しにしています",
    changed: "その間にボードが変更されました。もう一度お試しください。", empty: "先にタスクを入力してください。",
    name: "名前", goal: "目標", goalHint: "一文で：完成したらどうなっていますか？", repo: "コードのフォルダー", repoHint: "任意。コミットと Claude の時間はここから読み取ります。",
    target: "目標日", targetHint: "任意。", where: "フォルダー", create: "プロジェクトを作成", exists: "{f} にはすでにデスクがあります。", needName: "プロジェクトに名前を付けてください。", noRepo: "そのコードのフォルダーは存在しません。",
    language: "言語", auto: "Obsidian と同じ", projectFolder: "新規プロジェクトのフォルダー", measureHours: "Claude の時間を計測",
    measureHint: "このパソコンにある Claude Code のセッションファイルを読み取ります。外部には何も送信されません。開始と終了の時刻だけをプラグインフォルダーの hours.json に保存します。",
    sessions: "Claude Code のセッション", sessionsHint: "空欄なら ~/.claude/projects を使います", openDash: "開く", howHours: "あなたのメッセージから Claude の回答の終わりまでを数えます。Claude が自分のバックグラウンド処理を待つ時間も含みます。あなたを待つ時間は含みません。",
    h: "時間", min: "分", hoursThisWeek: "今週 {h}", first: "タスクはまだありません。レーンの横の + で最初のタスクを追加してください。",
    lately: "最近の作業", log: "ログ", noLog: "作業ログはまだ空です。", about: "約 {v}", estimated: "{d} より前は推定値です。Claude Code は古いセッションを削除するため、メッセージとコミットの時刻から計算しています。", measured: "計測 {v}",
    undo: "元に戻す", undone: "元に戻しました。", undoStale: "その後ノートが変更されたため、ここでは元に戻せません。", nothingToUndo: "元に戻すものはありません。", moved: "移動しました。", deleted: "削除しました：{name}", remove: "削除",
    moveUp: "上へ移動", moveDown: "下へ移動", makeUrgent: "緊急にする", notUrgent: "緊急を解除", giveClaude: "Claude 用にコピー", copied: "コピーしました。Claude Code に貼り付けてください。",
    changeDate: "目標日を変更", clearDate: "日付を削除", shelve: "棚に上げる", unshelve: "棚から下ろす", shelf: "棚の上", autoOrder: "最近の活動順に並べる", close: "閉じる", filter: "フィルター",
    todayList: "今日", toToday: "今日のリストに入れる", offToday: "今日のリストから外す", nothingToday: "今日のタスクはまだ選ばれていません。タスクを右クリックしてリストに入れてください。", nextEach: "各プロジェクトの次のタスク",
    searchAll: "すべてのプロジェクトを検索", searchHint: "どのプロジェクトのタスクでも検索…", markedDone: "完了：{name}",
    decisions: "{n} 件の決定が承認待ちです", decision1: "1 件の決定が承認待ちです", decisionsTitle: "承認待ち", approve: "承認", approved: "承認しました。", reply: "返信", replyHint: "考えや変えたい点を書いてください…", replyNote: "承認にはなりません。返信は決定の横に書かれ、Claude が読んで対応します。", send: "送信", replied: "返信を保存しました。次のメッセージのときに Claude が読みます。", allApproved: "承認待ちのものはありません。", openNote: "ノートを開く",
    picked: "{n} 件選択中", clear: "選択を解除", deletedN: "{n} 件のタスクを削除しました。", doneN: "{n} 件のタスクを完了にしました。", givenN: "{n} 件のタスクをコピーしました。Claude Code に貼り付けてください。", awayList: "始められるタスクをすべてコピー（不在時用）",
    startTimer: "タイマーを開始", stopTimer: "タイマーを停止", timerHint: "記録に残らない作業用：スマホでのテスト、会議、紙での作業。", timerOn: "タイマー作動中：{name}", timerAdded: "{name} に {v} を追加しました。", timerShort: "1 分未満のため追加しませんでした。", timerAsk: "タイマーは {v} 動いていました。実際は何分でしたか？", minutes: "分", discard: "破棄", timedIn: "タイマー {v}",
    report: "レポート", reportFor: "レポート：{name}", last30: "過去 30 日間", copy: "コピー", copiedPlain: "コピーしました。", saveNote: "ノートとして保存", savedAs: "保存しました：{f}", didWhat: "完了したこと", waiting: "あなた待ち", nothingDone: "この期間の作業ログはありません。", allOf: "すべてのプロジェクト", ofWork: "作業 約 {v}",
    paceDate: "このペースなら {d} ごろ", paceNone: "未完了の作業が減っていません", paceHint: "過去 {n} 日間に {a} 件が完了し、{b} 件が追加されました。",
    live: "Claude が作業中", pasted: "メモに追加しました。", shortcuts: "キーボードショートカット", exportNone: "始められるタスクはありません。",
    keys: "/|ここ、またはすべてのプロジェクトを検索~n|新しいタスク~1 2 3|概要、タスク、ログ~r|レポート~t|タイマーを開始・停止~↑ ↓ ← →|ツリー内を移動、折りたたみと展開~Space|完了にする~Enter|タスクを開く・閉じる~d|今日のリストに入れる~x|選択（Ctrl + クリック、Shift + クリックも同じ）~Alt + ↑ ↓|タスクを移動~Ctrl + Z|元に戻す~?|この一覧",
    quickAdd: "プロジェクトにタスクを追加", lane: "レーン", options: "その他", tooDeep: "タスクを自分自身の下に置くことはできません。", openThis: "このノートのプロジェクトを開く",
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
const plainDates = () => LANG === "en" || LANG === "tr"; // day month year; the others in the order of their language
const shortDate = (iso) => (!iso ? "" : plainDates() ? `${+iso.slice(8)} ${MONTHS[LANG][+iso.slice(5, 7) - 1]}` : fromISO(iso).toLocaleDateString(localeOf(LANG), { day: "numeric", month: "short" }));
const longDate = (iso, l = LANG) => (l === "en" || l === "tr" ? `${+iso.slice(8)} ${MONTHS_LONG[l][+iso.slice(5, 7) - 1]} ${iso.slice(0, 4)}` : fromISO(iso).toLocaleDateString(localeOf(l), { day: "numeric", month: "long", year: "numeric" }));
const percent = (a, b) => (b ? Math.round((a / b) * 100) : 0);
const num = (n, digits) => n.toLocaleString(localeOf(LANG), { maximumFractionDigits: digits || 0 });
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
  raw = raw.replace(/\s*#(?:urgent|acil|today|bugün)(?![\p{L}-])/giu, "");
  const bold = raw.match(/^\*\*(.+?)\*\*/);
  if (bold) return plain(bold[1]).replace(/[:.]$/, "");
  const s = plain(raw).split(/ \(| — | → |; |(?<!\d)\. /)[0];
  return s.length > 90 ? s.slice(0, 88).trimEnd() + "…" : s;
}

/** What a row shows: the label without a long aside in parentheses; the full text is in the task's details. */
const rowLabel = (label) => { const cut = label.replace(/\s*\([^)]*\)?\s*$/, ""); return cut.length >= 6 ? cut : label; };
/** The few words a row shows; the whole text is one click away. */
function brief(text, max = 58) {
  const whole = rowLabel(calm(text)).replace(/\s*\([^)]*\)/g, "").replace(TODAY_MARK, "").trim();
  const part = whole.split(/\s[·—–→|]\s|[;:]\s|\.\s/)[0];
  const s = (part.length >= 14 ? part : whole) // a start of one or two words says too little on its own
    .replace(/[\s·,:;.→—-]+$/u, "");
  if (s.length <= max) return s;
  const cut = s.slice(0, max).replace(/[\s,]+\S*$/u, "");
  return `${cut.length > max / 2 ? cut : s.slice(0, max)}…`;
}
const calm = (s) => plain(s).replace(/[🟢🟡🔵⛔✅]\s*/gu, "");

const isUrgent = (s) => /#urgent|#acil|⚠️|\burgent\b|\bacil\b/i.test(s || "");
const TODAY_MARK = /\s*#(?:today|bugün)(?![\p{L}-])/giu;
const isToday = (s) => (s || "").search(TODAY_MARK) >= 0;
const DONE_WHEN = /^\*\*(?:Done when|Bitti ölçüsü):?\*\*:?/i;
const TASK = /^([ \t]*)[-*+] \[(.)\]\s+(.*)$/;
const width = (ws) => [...ws].reduce((a, c) => a + (c === "\t" ? 4 : 1), 0);
const HASH = /`([0-9a-f]{7,40})`/g;
const hashesOf = (s) => [...(s || "").matchAll(HASH)].map((m) => m[1]);

function laneKind(name) {
  if (/^(doing|in progress|yapılıyor|in arbeit|en curso|haciendo|en cours|em andamento|fazendo|进行中|進行中|作業中)/i.test(name)) return "doing";
  if (/^(done|bitti|erledigt|fertig|hecho|terminado|terminé|fait|concluído|feito|已完成|完成|完了)$/i.test(name)) return "done";
  if (/later|parked|archive|sonrası|park|arşiv|später|archiv|más tarde|plus tard|mais tarde|arquiv|以后|稍后|归档|後で|あとで|保留/i.test(name)) return "parked";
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
        label: taskLabel(raw), urgent: isUrgent(raw), today: isToday(raw), owner: ownerOf(raw),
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
  const rank = (n) => (ownTree(n, (x) => x.today) ? -1 : ownTree(n, (x) => x.urgent) ? 0 : n.lane.kind === "doing" ? 1 : n.lane.kind === "category" ? 2 : 3);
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

/** Where a dragged task lands. target is a task (pos: before | after | inside | first) or { lane } for the top of a lane. */
function moveTask(text, ref, target, pos) {
  const node = locate(text, ref);
  const lines = text.split("\n");
  let at, ws, parent = null;
  if (target.lane && !target.raw) {
    const lane = parseBoard(text).find((l) => l.name === target.lane);
    if (!lane) throw new BoardChanged(t("changed"));
    const first = lane.roots[0];
    at = first ? first.line : (lane.doneWhenLine ?? lane.line) + 1; ws = "";
  } else {
    const to = locate(text, target);
    for (let p = to; p; p = p.parent) if (p.line === node.line) throw new Error(t("tooDeep"));
    if (pos === "before" || pos === "after") { at = pos === "before" ? to.line : to.end; ws = to.ws; parent = to.parent; } else {
      const kid = to.children[0];
      at = pos === "first" && kid ? kid.line : to.end; ws = kid ? kid.ws : to.ws + "\t"; parent = to;
    }
  }
  if (!node.done && parent) reopenUp(lines, parent);
  const block = lines.slice(node.line, node.end).map((l) => (l.startsWith(node.ws) ? ws + l.slice(node.ws.length) : l));
  lines.splice(node.line, node.end - node.line);
  if (at > node.line) at -= node.end - node.line;
  const needsGap = at > 0 && /^## /.test(lines[at - 1] || "");
  lines.splice(at, 0, ...(needsGap ? [""] : []), ...block);
  return lines.join("\n");
}

/** One step up or down among its siblings. */
function nudgeTask(text, ref, step) {
  const node = locate(text, ref);
  const row = node.parent ? node.parent.children : node.lane.roots;
  const to = row[row.indexOf(node) + step];
  return to ? moveTask(text, node, to, step < 0 ? "before" : "after") : text;
}

function removeTask(text, ref) {
  const node = locate(text, ref);
  const lines = text.split("\n");
  lines.splice(node.line, node.end - node.line);
  return lines.join("\n");
}

const URGENT_MARK = /\s*(?:#urgent|#acil|⚠️)/gi;
function setTag(text, ref, on, mark, tag) {
  const node = locate(text, ref);
  const lines = text.split("\n"), bare = lines[node.line].replace(mark, "");
  lines[node.line] = on ? `${bare} ${tag}` : bare;
  return lines.join("\n");
}
const setUrgent = (text, ref, on) => setTag(text, ref, on, URGENT_MARK, LANG === "tr" ? "#acil" : "#urgent");
const setToday = (text, ref, on) => setTag(text, ref, on, TODAY_MARK, LANG === "tr" ? "#bugün" : "#today");

/** The same edit on several tasks, from the bottom up, so the lines above keep their place and subtasks come before their parents. */
const editMany = (text, refs, fn) => [...refs].sort((a, b) => b.line - a.line).reduce((s, n) => fn(s, n), text);
/** Without the tasks that sit under another task of the list. */
const topOf = (nodes) => nodes.filter((n) => !nodes.some((m) => m !== n && ownTree(n, (p) => p === m)));

/** Hours written down by hand for single days: "2026-11-18 3, 2026-11-19 1.5" as { day: seconds }, and back. */
function parseLogged(text) {
  const out = {};
  for (const m of String(text || "").matchAll(/(\d{4}-\d{2}-\d{2})\s+(\d+(?:\.\d+)?)/g)) if (+m[2] > 0) out[m[1]] = Math.min(24, +m[2]) * 3600;
  return out;
}
const loggedText = (days) => Object.keys(days).sort().filter((d) => days[d] > 0).map((d) => `${d} ${Math.round(days[d] / 36) / 100}`).join(", ");
/** Measured days with the written ones on top; a day has 24 hours. */
function withLogged(days, logged) {
  const out = { ...days };
  for (const d in logged) out[d] = Math.min(86400, (out[d] || 0) + logged[d]);
  return out;
}

/** Sets or removes one line of a desk note's block; `names` is the English and the Turkish name of the key. */
function setDeskKey(text, names, value) {
  return text.replace(new RegExp("(```(?:" + DESK_FENCES.join("|") + ")[ \\t]*\\n)([\\s\\S]*?)(```)"), (_, open, body, close) => {
    const english = /^\s*(title|subtitle|start)\s*:/m.test(body) || (LANG !== "tr" && !/^\s*(baslik|alt|baslangic)\s*:/m.test(body));
    const rest = body.split("\n").filter((l) => !new RegExp(`^\\s*(${names.join("|")})\\s*:`, "i").test(l)).join("\n");
    return open + rest + (value ? `${rest.endsWith("\n") || !rest ? "" : "\n"}${names[english ? 0 : 1]}: ${value}\n` : "") + close;
  });
}
const setTargetDate = (text, iso) => setDeskKey(text, ["end", "bitis"], iso);

/** A task as a message for Claude Code. */
function promptFor(cfg, node, base) {
  const tr = LANG === "tr", out = [tr ? `"${cfg.title}" projesinde şu işi yap: ${node.label}` : `In the project "${cfg.title}", do this task: ${node.label}`];
  const more = [bodyText(node), notesText(node)].filter(Boolean).join("\n");
  if (more) out.push(more);
  if (node.openChildren.length) out.push(`${tr ? "Önce altındaki işler bitmeli" : "The tasks under it come first"}:\n${node.openChildren.map((c) => `- ${c.label}`).join("\n")}`);
  const at = (p) => (base ? path.join(base, p) : p);
  out.push([cfg.repo && `${tr ? "Kod" : "Code"}: ${cfg.repo}`, `Kanban: ${at(cfg.kanban)} (${node.lane.title})`].filter(Boolean).join("\n"));
  out.push(tr ? `Bitince işi Kanban'da işaretle ve ${at(cfg.worklog)} dosyasına yaz.` : `When it is done, tick it on the board and add an entry to ${at(cfg.worklog)}.`);
  return out.join("\n\n");
}

/** Several tasks as one message. With `away` it also carries the rules of a "while I'm away" run. */
function promptForMany(cfg, nodes, base, away) {
  const tr = LANG === "tr", at = (p) => (base ? path.join(base, p) : p);
  const out = [tr ? `"${cfg.title}" projesinde şu ${nodes.length} işi sırayla yap:` : `In the project "${cfg.title}", do these ${nodes.length} tasks in order:`];
  out.push(nodes.map((n, i) => {
    const more = [bodyText(n), notesText(n)].filter(Boolean).join("\n").split("\n").filter((l) => l.trim()).map((l) => `   ${l}`).join("\n");
    return `${i + 1}. ${n.label}${n.parent ? ` (${n.parent.label})` : ` (${calm(n.lane.title)})`}${more ? `\n${more}` : ""}`;
  }).join("\n"));
  if (away) out.push(tr
    ? `Ben yokum; dönene kadar soru sormadan çalış.\n- Her iş: önce plan, sonra yap, dene, commit at.\n- Yolda karar çıkarsa ve geri alınabiliyorsa önerdiğinle devam et, ${at(cfg.decisions)} dosyasına "Claude kararı, kullanıcı onaylayacak" diye yaz.\n- Geri alınamayan, para harcayan, canlıya çıkan, silen ya da başkasına mesaj atan hiçbir şeyi yapma; o işi atla, nedenini yaz.\n- Takılırsan sıradakine geç.\n- Sonunda bitenleri, atlananları ve benden bekleneni yaz.`
    : `I am away; work until I am back, without asking.\n- For each task: plan first, then do it, check it, commit.\n- If a decision comes up and it can be undone, go with your recommendation and write it into ${at(cfg.decisions)} as "Claude's call, for the user to confirm".\n- Do nothing that cannot be undone, costs money, goes live, deletes data or messages other people; skip that task and say why.\n- If you get stuck, go on with the next one.\n- End with what is done, what was skipped and what you need from me.`);
  out.push([cfg.repo && `${tr ? "Kod" : "Code"}: ${cfg.repo}`, `Kanban: ${at(cfg.kanban)}`].filter(Boolean).join("\n"));
  out.push(tr ? `Biten her işi Kanban'da işaretle ve ${at(cfg.worklog)} dosyasına yaz.` : `Tick every finished task on the board and add an entry to ${at(cfg.worklog)}.`);
  return out.join("\n\n");
}

/* ---------------- Decisions that wait for an OK ----------------
   "Claude's call, for the user to confirm" or "Claude kararı, Ayşe onaylayacak" in the decisions note. In quotes it is
   only talk about the phrase. Approving changes those words and nothing else. */

const PENDING = [
  /(?:for|by) (the user|\p{Lu}\p{L}+) to confirm(?!["”'\p{L}])/u,
  /((?:\p{Lu}\p{L}+ )?\p{Lu}\p{L}+|kullanıcı) onaylayacak(?!["”'\p{L}])/u,
];
const REPLIED = /(?:answered by [^💬✅|]+|cevap yazdı) [💬✅] \d{4}-|^\s*[-*+] 💬 /u; // what the user wrote is not a question again
const pendingIn = (line) => REPLIED.test(line) ? null : PENDING.map((re) => line.match(re)).find(Boolean) || null;

function parseDecisions(text) {
  const lines = (text || "").split("\n"), found = [];
  for (let i = 0; i < lines.length; i++) {
    const m = pendingIn(lines[i]);
    if (!m) continue;
    const depth = width(lines[i].match(/^[ \t]*/)[0]), more = [];
    if (/^\s*[-*+] /.test(lines[i])) for (let j = i + 1; j < lines.length && lines[j].trim() && width(lines[j].match(/^[ \t]*/)[0]) > depth; j++) more.push(lines[j]);
    const cells = lines[i].trim().startsWith("|") ? lines[i].trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim()) : [lines[i].replace(/^\s*[-*+] /, "")];
    const date = (lines[i].match(/\d{4}-\d{2}-\d{2}/) || [""])[0];
    const body = cells.map((c) => c.replace(/^(\**)\d{4}-\d{2}-\d{2}\**\s*[·|:—-]?\s*/, "$1")
      .replace(new RegExp(`\\(?(?:[^\\s|(*]+ (?:kararı|önerisi|call|idea),? )?${m[0].replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?: \\([^)]*\\))?\\)?\\s*[—:·-]*\\s*`, "u"), ""))
      .map((c) => ((c.match(/\*\*/g) || []).length % 2 ? c.replace(/\*\*/, "") : c).replace(/\*\*\s*\*\*/g, "").replace(/(\S)\s+\*\*(?=\s|$)/g, "$1**").replace(/^[\s:·—-]+/, "").trim()).filter((c) => /\p{L}/u.test(c)).join(" · ");
    const real = body.replace(/^\([^)]*\)\s*:?\s*$/, "");
    found.push({ line: i, raw: lines[i], who: m[1], date, text: real || plain((more[0] || "").replace(/^\s*[-*+] /, "")), more: real ? more : more.slice(1) });
  }
  // a note can also name someone else who has to agree; the one named most is the owner of the desk
  const by = {};
  for (const d of found) by[d.who] = (by[d.who] || 0) + 1;
  const owner = Object.keys(by).sort((a, b) => by[b] - by[a])[0];
  return found.filter((d) => d.who === owner);
}

function decisionAt(lines, d) {
  const at = lines[d.line] === d.raw ? d.line : lines.indexOf(d.raw);
  if (at < 0) throw new BoardChanged(t("undoStale"));
  return at;
}

function approveDecision(text, d) {
  const lines = text.split("\n"), at = decisionAt(lines, d);
  lines[at] = lines[at].replace(PENDING[0], (_, who) => `confirmed by ${who} ✅ ${todayISO()}`).replace(PENDING[1], (_, who) => `${who} onayladı ✅ ${todayISO()}`);
  return lines.join("\n");
}

/** The user's answer instead of an OK: in the same table cell, or as a note under a list item. desk.py shows it to Claude. */
function replyDecision(text, d, reply) {
  const lines = text.split("\n"), at = decisionAt(lines, d), table = lines[at].trim().startsWith("|");
  const said = reply.replace(/\s+/g, " ").trim();
  if (!said) return text;
  const tail = table ? `: ${said.replace(/\\?\|/g, "\\|")}` : "";
  const tr = !PENDING[0].test(lines[at]);
  lines[at] = lines[at].replace(PENDING[tr ? 1 : 0], (_, who) => `${tr ? `${who} cevap yazdı` : `answered by ${who}`} 💬 ${todayISO()}${tail}`);
  if (!table) lines.splice(at + 1, 0, `${lines[at].match(/^[ \t]*/)[0]}\t- 💬 ${said}`);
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
  return s.replace(OWNER_TAG, "").replace(TODAY_MARK, "").trim();
}

/* ---------------- Worklog, desk, git ---------------- */

const MONTH_LOOKUP = {};
for (const l of Object.keys(LANGUAGES)) {
  MONTHS_LONG[l].forEach((n, i) => { MONTH_LOOKUP[n.toLocaleLowerCase(l)] = i; });
  MONTHS[l].forEach((n, i) => { MONTH_LOOKUP[n.toLocaleLowerCase(l)] = i; });
}

function headingDate(s) {
  const iso = (s || "").match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (iso) return `${iso[1]}-${pad(iso[2])}-${pad(iso[3])}`;
  const east = (s || "").match(/(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日/);
  if (east) return `${east[1]}-${pad(east[2])}-${pad(east[3])}`;
  const m = (s || "").match(/(\d{1,2})(?:\.|er|º)?\s+(?:de\s+)?(\p{L}+)\.?\s+(?:de\s+)?(\d{4})/u);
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
    if (!m) { // a commit that came after the entry stands on its own line under it
      const last = day && /^\s+\S/.test(line) && day.entries[day.entries.length - 1];
      if (last) last.hashes.push(...hashesOf(line).filter((h) => !last.hashes.includes(h)));
      continue;
    }
    const own = m[1].match(/^(\d{4}-\d{2}-\d{2})\s*[·:—-]?\s*(.+)/); // an entry that carries its own date was written then, wherever it stands
    const raw = own ? own[2] : m[1];
    day.entries.push({ raw, text: plain(raw), hashes: hashesOf(raw), date: own ? own[1] : day.date });
  }
  return days;
}

/** What an entry is about: its bold start, or its first words. */
const entryTitle = (e) => { const b = e.raw.match(/^\*\*(.+?)\*\*/); return brief(b ? b[1] : e.raw, 70); };

/** How much was done: entries from before the worklog, then the worklog's own; a project without the first counts the board. */
function workDone(log, earlier, sum) {
  const old = earlier.flatMap((g) => g.entries).filter((e) => e.date), till = old.reduce((a, e) => (e.date > a ? e.date : a), "");
  const now = log.flatMap((g) => g.entries).filter((e) => e.date && e.date > till).length;
  return old.length ? { n: old.length + now, old: old.length, now } : { n: sum.done };
}

/** What "a of b" says everywhere: the board, and what was done before it. */
function counted(sum, tally) {
  const done = tally && tally.old ? tally.n : sum.done;
  return { done, total: done + sum.total - sum.done };
}
const doneText = (c) => t("tasksDone", { a: num(c.done), b: num(c.total) });

const firstDayOf = (...logs) => logs.flat().flatMap((g) => g.entries.map((e) => e.date)).filter(Boolean).sort()[0] || "";

/** [[day, entries]], newest first. */
function entriesByDay(log) {
  const days = new Map();
  for (const e of log.flatMap((g) => g.entries)) if (e.date) { if (!days.has(e.date)) days.set(e.date, []); days.get(e.date).push(e); }
  return [...days].sort((a, b) => b[0].localeCompare(a[0]));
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
const RULES = 2; // goes up when the way of counting changes, so transcripts are read again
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
  const said = e.type === "user" && !isResult ? (blocks.length ? blocks.map((b) => (b && b.text) || "").join(" ") : String((e.message && e.message.content) || "")) : "";
  const isPrompt = e.type === "user" && !isResult && !said.trimStart().startsWith("<task-notification"); // its own background job came back: Claude was waiting for that, not for the person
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
      await new Promise((r) => window.setTimeout(r, 0)); // keep Obsidian responsive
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
  const roots = JSON.stringify([RULES, ...projects.map((p) => [p.key, p.repo || ""]).sort()]);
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

/** Seconds per day covered by [start, end] stretches; overlapping ones count once. */
function perDay(spans) {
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

/** Measured seconds per day for a project key, or for all projects with key null. */
function hoursPerDay(store, key) {
  const spans = [];
  for (const f of Object.values(store.files)) {
    for (const k in f.sp) if (key === null ? k !== "?" && k !== NOWHERE : k === key) spans.push(...f.sp[k]);
  }
  return perDay(spans);
}

/* ---------------- Older days: an estimate ----------------
   Claude Code deletes a transcript after about a month, but keeps the list of your messages (history.jsonl) and git keeps
   the commits. A message starts a stretch of work; it lasts for part of the time until the next message in that session,
   and at least until the last commit made in between. The days that also have transcripts tell how far off this is,
   and the result is scaled by that. */

const GUESS = { cap: 1800, share: 0.5, tail: 300, commitGap: 3600, inherit: 7200, scale: 0.75 };

/** prompts: [{ at, session, text, cwd }], commits: [{ at, key }] in seconds, projects: [{ key, names, since }]. Returns { key: spans }. */
function guessSpans(prompts, commits, projects) {
  const names = projects.map((p) => ({ key: p.key, since: p.since || 0, re: new RegExp(`(?<!\\p{L})(?:${p.names.filter((n) => n.length > 2).map((n) => escapeRe(n.toLowerCase())).join("|") || "(?!)"})`, "u") }));
  const sorted = [...commits].sort((a, b) => a.at - b.at);
  const sessions = new Map();
  for (const p of prompts) { if (!sessions.has(p.session)) sessions.set(p.session, []); sessions.get(p.session).push(p); }
  const out = {};
  for (const list of sessions.values()) {
    list.sort((a, b) => a.at - b.at);
    const work = list.map((p, i) => {
      const next = list[i + 1] ? list[i + 1].at : p.at + 6 * 3600;
      const seen = {};
      let last = p.at, lo = 0, hi = sorted.length;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (sorted[mid].at <= p.at) lo = mid + 1; else hi = mid; }
      for (; lo < sorted.length && sorted[lo].at <= next && sorted[lo].at - last <= GUESS.commitGap; lo++) { last = sorted[lo].at; seen[sorted[lo].key] = (seen[sorted[lo].key] || 0) + 1; }
      const long = list[i + 1] ? Math.min(next - p.at, GUESS.cap) * GUESS.share : GUESS.tail;
      let key = Object.keys(seen).sort((a, b) => seen[b] - seen[a])[0] || null;
      if (!key) {
        const said = `${p.text || ""} ${path.basename(p.cwd || "")}`.toLowerCase();
        const hit = names.filter((n) => p.at >= n.since && n.re.test(said));
        if (hit.length === 1) key = hit[0].key;
      }
      return { from: p.at, to: Math.min(next, Math.max(p.at + long, last)), key };
    });
    for (let i = 1; i < work.length; i++) if (!work[i].key && work[i].from - work[i - 1].from < GUESS.inherit) work[i].key = work[i - 1].key;
    for (let i = work.length - 2; i >= 0; i--) if (!work[i].key && work[i + 1].from - work[i].from < GUESS.inherit) work[i].key = work[i + 1].key;
    for (const w of work) if (w.key) (out[w.key] || (out[w.key] = [])).push([w.from, w.to]);
  }
  return out;
}

/* Work hours: the time that went into a project, by you or by Claude. Traces are Claude's stretches, your messages and your
   commits. Two traces of the same project close to each other mean the work went on in between (coding, trying it out,
   testing), unless there is a trace of another project in the gap. Coding comes before its commit, so a commit with nothing
   before it brings some time along. */
const WORK = { gap: 5400, lead: 3600, planLead: 900 }; // seconds; git-hours uses two hours for the first two

/** claude: { key: spans }, commits: [{ at, key, plan }]; `plan` marks a commit of the project's notes. Returns { key: spans }. */
function workSpans(claude, commits) {
  const all = [];
  for (const k in claude) if (k !== "?") for (const [a, b] of claude[k]) all.push([a, b, k, 0]);
  for (const c of commits) all.push([c.at, c.at, c.key, c.plan ? WORK.planLead : WORK.lead, !!c.plan]);
  all.sort((x, y) => x[0] - y[0]);
  const out = {};
  let recent = []; // the last trace of every project
  for (const [a, b, k, lead, plan] of all) {
    const list = out[k] || (out[k] = []), last = list[list.length - 1];
    const between = last && recent.some((r) => r.key !== k && r.to > last[1]);
    if (last && a - last[1] <= WORK.gap && !between) last[1] = Math.max(last[1], b);
    else if (last && a <= last[1]) last[1] = Math.max(last[1], b);
    else {
      const others = recent.filter((r) => r.key !== k && r.to <= a).map((r) => r.to); // the hour before a commit cannot reach into other work
      list.push([lead ? Math.max(a - lead, last ? last[1] : 0, ...others) : a, b]);
    }
    if (plan) continue; // one commit often saves the notes of several projects, so it does not say you left the other one
    recent = recent.filter((r) => r.key !== k);
    recent.push({ key: k, to: b });
  }
  return out;
}

/** The days before the first transcript: { before, scale, all: { day: sec }, keys: { key: { day: sec } } } or null. */
function estimateOlder(prompts, commits, projects, store) {
  let first = Infinity;
  for (const f of Object.values(store.files)) for (const k in f.sp) for (const [a] of f.sp[k]) first = Math.min(first, a);
  if (!isFinite(first)) return null;
  const before = isoOf(new Date(first * 1000));
  const spans = guessSpans(prompts, commits, projects);
  delete spans[NOWHERE];
  const all = perDay(Object.values(spans).flat().map((s) => [...s]));
  const real = hoursPerDay(store, null);
  const guessed = sumSince(all, before), known = sumSince(real, before);
  const scale = guessed > 5 * 3600 && known > 5 * 3600 ? Math.max(0.3, Math.min(1.5, known / guessed)) : GUESS.scale;
  const old = (days) => Object.fromEntries(Object.entries(days).filter(([d]) => d < before).map(([d, v]) => [d, Math.round(v * scale)]).filter(([, v]) => v >= 60));
  return { before, scale: +scale.toFixed(3), all: old(all), keys: Object.fromEntries(projects.map((p) => [p.key, old(perDay(spans[p.key] || []))])) };
}

async function readHistory(file) {
  let text;
  try { text = await fs.promises.readFile(file, "utf8"); } catch (_) { return []; }
  const out = [];
  for (const line of text.split("\n")) {
    if (!line) continue;
    try { const e = JSON.parse(line); if (e.timestamp && e.sessionId) out.push({ at: Math.floor(e.timestamp / 1000), session: e.sessionId, text: String(e.display || "").slice(0, 2000), cwd: e.project || "" }); } catch (_) { /* a half written line */ }
  }
  return out;
}

/** Commit times of the projects' repos, and of their neighbours under NOWHERE, so work there is not counted here. */
async function commitTimes(projects) {
  const repos = new Map(projects.filter((p) => p.repo).map((p) => [p.repo, p.key]));
  for (const dir of new Set([...repos.keys()].map((r) => path.dirname(r)))) {
    if (dir === os.homedir() || dir === path.sep) continue;
    let items;
    try { items = await fs.promises.readdir(dir); } catch (_) { continue; }
    for (const it of items) { const r = path.join(dir, it); if (!repos.has(r) && fs.existsSync(path.join(r, ".git"))) repos.set(r, NOWHERE); }
  }
  const out = [];
  for (const [repo, key] of repos) {
    const rows = ((await runGit(repo, ["log", "--branches", "HEAD", "--pretty=%at %ae"])) || "").split("\n").filter(Boolean).map((l) => [+l.slice(0, l.indexOf(" ")), l.slice(l.indexOf(" ") + 1)]);
    const me = ((await runGit(repo, ["config", "user.email"])) || "").trim();
    const mine = rows.filter((r) => r[1] === me); // in a shared repo the others' commits are not your hours
    for (const at of new Set((mine.length ? mine : rows).map((r) => r[0]))) out.push({ at, key });
  }
  for (const p of projects) { // planning is work too: the commits that changed the notes of the desk
    const rows = p.notes ? ((await runGit(p.notes, ["log", "HEAD", "--pretty=%at", "--", "."])) || "").split("\n").filter(Boolean) : [];
    for (const at of new Set(rows)) out.push({ at: +at, key: p.key, plan: true });
  }
  const ours = new Set(out.filter((c) => c.key !== NOWHERE).map((c) => c.at)); // a worktree or copy of a project's repo has the same commits
  return out.filter((c) => c.key !== NOWHERE || !ours.has(c.at));
}

/* ---------------- Projects ---------------- */

const FILES = {
  en: { desk: "Desk.md", worklog: "Worklog.md", decisions: "Decisions.md", later: "Later.md", notes: "Notes.md", fence: "desk" },
  tr: { desk: "Masa.md", worklog: "İş Defteri.md", decisions: "Kararlar.md", later: "Sonrası.md", notes: "Notlarım.md", fence: "pano" },
};

/** The notes of a new project, as { file name: text }. Same shape as the desk the Claude skill sets up. */
function deskFiles({ name, goal, repo, end }) {
  const tr = LANG === "tr", f = FILES[tr ? "tr" : "en"], today = todayISO();
  const keys = tr ? ["baslik", "alt", "repo", "baslangic", "bitis"] : ["title", "subtitle", "repo", "start", "end"];
  const block = [name, goal, repo, today, end].map((v, i) => (v ? `${keys[i]}: ${v}` : null)).filter(Boolean).join("\n");
  const L = tr
    ? ["Yapılıyor", "Denenecek", "1. İlk sürüm", "Bitti", "Sonrası", "**Bitti ölçüsü:**"]
    : ["Doing", "To test", "1. First version", "Done", "Later", "**Done when:**"];
  const lanes = L.slice(0, 5).map((l, i) => `## ${l}\n\n${i === 2 ? `- [ ] ${L[5]} ${goal || "…"}\n` : ""}`).join("\n\n");
  return {
    [f.desk]: `# ${name}\n\n\`\`\`${f.fence}\n${block}\n\`\`\`\n\n## ${tr ? "Hedef" : "Goal"}\n\n${goal || "…"}\n\n## ${tr ? "Senden bekleyen kararlar" : "Decisions waiting on you"}\n\n\n## ${tr ? "Durum tablosu" : "Status"}\n\n| ${tr ? "Alan | Ölçü | Bugün | Hedef" : "Area | Measure | Today | Target"} |\n|---|---|---|---|\n`,
    "Kanban.md": `---\n\nkanban-plugin: board\n\n---\n\n${lanes}\n\n%% kanban:settings\n\`\`\`\n{"kanban-plugin":"board"}\n\`\`\`\n%%\n`,
    [f.worklog]: `# ${f.worklog.slice(0, -3)}: ${name}\n\n${tr ? "Yapılan her işin kaydı. Satır silinmez, yalnız eklenir." : "Every piece of work. Nothing is deleted, only added."}\n\n## ${longDate(today, tr ? "tr" : "en")}\n\n- ${tr ? "Proje kuruldu." : "Project set up."}\n`,
    [f.decisions]: `# ${f.decisions.slice(0, -3)}: ${name}\n\n| ${tr ? "Tarih | Karar | Neden | Kim" : "Date | Decision | Why | Who"} |\n|---|---|---|---|\n`,
    [f.later]: `# ${f.later.slice(0, -3)}: ${name}\n\n${tr ? "Şimdiki hedef bitene kadar bekleyen fikirler." : "Ideas that wait until the current goal is done."}\n`,
    [f.notes]: `# ${f.notes.slice(0, -3)}: ${name}\n`,
  };
}

/** How fast open work shrinks. `history` is { day: [done, total] }. null when there is too little to go on. */
function pace(history, done, total) {
  const today = todayISO(), days = Object.keys(history || {}).filter((d) => d < today).sort();
  if (!days.length || total <= done) return null;
  const want = isoOf(addDays(new Date(), -14));
  const from = days.filter((d) => d <= want).pop() || days[0], n = dayDiff(from, today);
  if (n < 5) return null;
  const [d0, t0] = history[from], finished = done - d0, added = total - t0, net = (finished - added) / n;
  if (!finished && !added) return null; // a project at rest has no pace
  const left = net > 0 ? Math.ceil((total - done) / net) : Infinity;
  return { days: n, finished, added, date: left <= 365 ? isoOf(addDays(new Date(), left)) : null };
}

/** The board's state per day over the last month, from the git history of the notes, if they have one. */
async function boardHistory(folder) {
  const out = await runGit(folder, ["log", "--since=40.days", "--pretty=%H %ad", "--date=short", "--", "./Kanban.md"]);
  const days = {};
  for (const l of (out || "").split("\n")) { const [h, d] = l.split(" "); if (d && !days[d]) days[d] = h; } // newest first, so this is the last one of the day
  for (const d in days) { const text = await runGit(folder, ["show", `${days[d]}:./Kanban.md`]); const x = text === null ? null : summarize(parseBoard(text)); if (x) days[d] = [x.done, x.total]; else delete days[d]; }
  return days;
}

/** The work of a period as Markdown. rows: [{ title, sum, work, commits, log, yours }] */
function reportText(rows, from, to) {
  const many = rows.length > 1, sub = many ? "###" : "##", out = [];
  const span = from === to ? longDate(to) : `${shortDate(from)} – ${longDate(to)}`;
  const within = (days) => Object.keys(days || {}).reduce((a, d) => (d >= from && d <= to ? a + days[d] : a), 0);
  out.push(many ? `# ${t("report")}, ${span}` : `# ${rows[0].title}, ${span}`);
  for (const x of rows) {
    const days = entriesByDay(x.log).filter(([d]) => d >= from && d <= to), hours = within(x.work), commits = within(x.commits);
    if (many && !days.length && !hours && !commits) continue;
    if (many) out.push(`## ${x.title}`);
    out.push([hours && t("ofWork", { v: duration(hours) }), commits && HEAT.commits.text(commits), doneText(counted(x.sum, x.tally))].filter(Boolean).join(" · "));
    out.push(`${sub} ${t("didWhat")}\n\n${days.length ? days.flatMap(([d, list]) => [...list].reverse().map((e) => {
      const bold = e.raw.match(/^\*\*(.+?)\*\*/), text = excerpt(bold ? bold[1] : e.raw);
      return `- ${from === to ? "" : `${shortDate(d)}: `}${text.length > 160 ? `${text.slice(0, 158).trimEnd()}…` : text}`;
    })).join("\n") : t("nothingDone")}`);
    if (x.sum.ready.length) out.push(`${sub} ${t("next")}\n\n${x.sum.ready.slice(0, 5).map((n) => `- ${rowLabel(n.label)}`).join("\n")}`);
    if (x.yours.length) out.push(`${sub} ${t("waiting")}\n\n${x.yours.slice(0, 8).map((n) => `- ${rowLabel(n.label)}`).join("\n")}`);
  }
  return `${out.join("\n\n")}\n`;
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

/** A redraw replaces every element; this puts the keyboard back where it was. Returns the function that does it. */
function keepFocus(root) {
  const el = root.ownerDocument.activeElement;
  if (!el || el === root || !root.contains(el)) return () => {};
  const find = el.dataset.key !== undefined ? () => [...root.querySelectorAll("[data-key]")].find((x) => x.dataset.key === el.dataset.key)
    : el.dataset.lane !== undefined ? () => [...root.querySelectorAll("[data-lane]")].find((x) => x.dataset.lane === el.dataset.lane)
      : el.hasClass("pdx-search") ? () => root.querySelector(".pdx-search") : null;
  if (!find) return () => {};
  const caret = el.selectionStart;
  return () => { const to = find(); if (!to) return; to.focus({ preventScroll: true }); if (caret != null && to.setSelectionRange) to.setSelectionRange(caret, caret); };
}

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
  get work() { return HEAT.hours; },
  commits: { steps: [1, 3, 7, 15], names: ["0", "1-2", "3-6", "7-14", "15+"], text: (n) => (n === 1 ? t("commit1") : t("commitsN", { n })) },
};
const levelOf = (kind, v) => HEAT[kind].steps.filter((s) => v >= s).length;

/** The year grid: one column per week, Monday first. `onPick(iso)` runs when a day is clicked. */
function heatmap(parent, days, kind, { weeks, cell, picked, onPick, guessed }) {
  const today = new Date();
  const monday = addDays(today, -((today.getDay() + 6) % 7));
  const first = addDays(monday, -7 * (weeks - 1));
  const wrap = parent.createDiv({ cls: "pdx-heat" });
  wrap.style.setProperty("--weeks", weeks);
  {
    wrap.style.setProperty("--cell", `${cell}px`);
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
    cell.setAttribute("aria-label", `${longDate(iso)}: ${!v ? t("none") : guessed && iso < guessed ? t("about", { v: HEAT[kind].text(v) }) : HEAT[kind].text(v)}`);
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

/** A line about a task or an entry: no Markdown, no pictures, no commit hashes, no loose separators. */
function excerpt(md) {
  return calm(plain(md.replace(/!\[\[[^\]]*\]\]/g, "").replace(/`[0-9a-f]{7,40}`/g, "").replace(TODAY_MARK, "").replace(/(^|\n)\s*- /g, "$1· ")))
    .replace(/\s+/g, " ").replace(/(?:\s*[·,;]\s*){2,}/g, " · ").replace(/^[\s·,:;.)→—-]+|[\s·,:;→—-]+$/gu, "");
}

const yoursOf = (nodes) => nodes.filter((n) => n.lane.kind !== "parked" && isReady(n) && (n.owner === "you" || n.owner === "question"));

/** One box of a one-screen page; its title leads to the whole list. Returns the part the rows go in. */
function panelIn(grid, cls, title, count, open, label) {
  const el = grid.createDiv({ cls: `pdx-panel ${cls}` });
  const head = open ? el.createEl("button", { cls: "pdx-panel-head", attr: { type: "button", "aria-label": label || t("openAll") } }) : el.createDiv({ cls: "pdx-panel-head" });
  head.createSpan({ cls: "pdx-panel-title", text: title });
  if (count !== null) head.createSpan({ cls: "pdx-num", text: String(count) });
  if (open) { setIcon(head.createSpan({ cls: "pdx-go" }), "chevron-right"); head.onclick = open; }
  return el.createDiv({ cls: "pdx-fill" });
}

/** Draws as many rows as the box has room for; the panel's title leads to the rest. */
function fillRows(fit, box, rows, draw, empty) {
  if (!rows.length) { box.createDiv({ cls: "pdx-muted", text: empty }); return; }
  const max = fit ? rows.length : 7;
  for (let i = 0; i < rows.length && i < max; i++) {
    const el = draw(box, rows[i]);
    if (!fit || !i || box.scrollHeight <= box.clientHeight + 1) continue;
    el.remove();
    const last = box.lastElementChild;
    if (last && last.hasClass("pdx-h") && box.childElementCount > 1) last.remove(); // a heading with nothing under it
    break;
  }
}

/** The hours box of a one-screen page, sized to the room it has. */
function activitySlot(grid, fit, opts) {
  const slot = grid.createDiv({ cls: "pdx-panel is-activity" });
  const tight = fit && slot.clientHeight < 250; // no room for the note; the info icon says the same
  slot.toggleClass("is-tight", tight);
  return activityPanel(slot, { ...opts, w: slot.clientWidth - 40, h: fit ? Math.max(90, slot.clientHeight - (tight ? 80 : 108)) : 130 });
}

function taskLine(box, n, { project, open, toggle, menu }) {
  const row = box.createDiv({ cls: "pdx-line is-task", attr: { role: "button", tabindex: "0" } });
  if (n.openChildren.length) setIcon(row.createSpan({ cls: "pdx-lineicon", attr: { "aria-label": n.openChildren.length === 1 ? t("locked1") : t("locked", { n: n.openChildren.length }) } }), "lock");
  else {
    const cb = row.createEl("input", { cls: "task-list-item-checkbox", attr: { type: "checkbox", "aria-label": t("markDone") } });
    cb.onclick = (e) => { e.stopPropagation(); e.preventDefault(); toggle(); };
  }
  const text = row.createDiv({ cls: "pdx-line-text" }), first = text.createDiv({ cls: "pdx-line-top" });
  first.createSpan({ cls: "pdx-line-name", text: brief(n.label) });
  if (n.fresh) row.addClass("is-new");
  if (n.urgent) first.createSpan({ cls: "pdx-chip is-late", text: t("urgent") });
  if (n.today && !project) first.createSpan({ cls: "pdx-chip", text: t("todayList") });
  if (project) first.createSpan({ cls: "pdx-line-where", text: project });
  row.onclick = open;
  row.onkeydown = (e) => { if (e.key === "Enter" && e.target === row) open(); };
  row.oncontextmenu = menu;
  return row;
}

function decisionLine(plugin, box, cfg, list, project) {
  const row = box.createDiv({ cls: "pdx-line is-decision", attr: { role: "button", tabindex: "0" } });
  setIcon(row.createSpan({ cls: "pdx-lineicon" }), "stamp");
  const text = row.createDiv({ cls: "pdx-line-text pdx-line-top" });
  text.createDiv({ cls: "pdx-line-name", text: list.length === 1 ? t("decision1") : t("decisions", { n: list.length }) });
  if (project) text.createSpan({ cls: "pdx-line-where", text: project });
  row.onclick = () => new DecisionsModal(plugin, cfg).open();
  row.onkeydown = (e) => { if (e.key === "Enter") row.onclick(); };
  return row;
}

/** A short line that opens to the whole text. */
function foldable(box, title, note, render) {
  const el = box.createDiv({ cls: "pdx-foldable" });
  const head = el.createEl("button", { cls: "pdx-foldable-head", attr: { type: "button", "aria-expanded": "false" } });
  head.createSpan({ text: title });
  if (note) head.createSpan({ cls: "pdx-line-where", text: note });
  let full = null;
  head.onclick = () => {
    if (full) { full.remove(); full = null; } else render((full = el.createDiv({ cls: "pdx-foldable-full pdx-md" })));
    head.setAttribute("aria-expanded", String(!!full));
  };
  return el;
}

const capital = (s) => s.replace(/^./, (c) => c.toLocaleUpperCase(LANG));

/** Week columns and cell size for a grid of at most w by h pixels. It reaches back to the first day with something on it when that fits; room left over shows more weeks, up to a year. */
function gridSize(w, h, first) {
  const room = w - 40, need = Math.max(12, Math.min(53, first ? Math.ceil(dayDiff(first, todayISO()) / 7) + 2 : 0));
  const cell = Math.max(10, Math.min(26, Math.floor((h - 20) / 7) - 3, Math.floor(room / need) - 3));
  return { cell, weeks: Math.max(8, Math.min(53, Math.floor(room / (cell + 3)))) };
}

/** Heatmap with its numbers. `sets` is { work, hours, commits }, `state` is { kind, day } and lives in the view. */
function activityPanel(parent, { sets, guess, extra, tally, state, redraw, dayDetails, busy, noHoursText, w, h }) {
  const box = parent.createDiv({ cls: "pdx-activity" });
  const kinds = ["work", "hours", "commits"].filter((k) => sets[k]);
  const kind = kinds.includes(state.kind) ? state.kind : kinds[0];
  const days = sets[kind] || {}, text = HEAT[kind].text;
  const head = box.createDiv({ cls: "pdx-activity-head" });
  const seg = head.createDiv({ cls: "pdx-seg" });
  for (const k of kinds) {
    const b = seg.createEl("button", { text: t(k), cls: k === kind ? "is-active" : "", attr: { type: "button", "aria-pressed": String(k === kind) } });
    b.dataset.kind = k;
    b.onclick = () => { state.kind = k; redraw(); };
  }
  heatLegend(head, kind);
  if (kind !== "commits") setIcon(head.createSpan({ cls: "pdx-info", attr: { "aria-label": t(kind === "work" ? "howWork" : "howHours") } }), "info");
  const keys = Object.keys(days).sort();
  const guessed = kind === "hours" && guess && keys.length && keys[0] < guess ? guess : null; // days before this one are an estimate
  const body = box.createDiv({ cls: "pdx-activity-body" });
  const beside = w > 560;
  const size = gridSize(beside ? w - 325 : w, h, Object.values(sets).flatMap((d) => Object.keys(d || {})).sort()[0]);
  heatmap(body, days, kind, { ...size, guessed: kind === "work" ? "9999" : guessed, picked: state.day, onPick: (d) => { state.day = state.day === d ? null : d; redraw(); } });
  if (keys.length) {
    const top = keys.reduce((a, d) => (days[d] > days[a] ? d : a), keys[0]);
    const more = kind === "work" && extra ? extra * 3600 : 0;
    const stats = body.createDiv({ cls: `pdx-stats ${beside ? "" : "is-row"}` });
    const hint = [t("since", { d: longDate(keys[0]) }), guessed && t("measured", { v: text(sumSince(days, guessed)) }), more && t("extraIn", { v: duration(more) })].filter(Boolean).join(", ");
    stat(stats, t("total"), (guessed || kind === "work" ? "≈ " : "") + text(sumSince(days, "") + more), hint);
    stat(stats, t("last7"), text(sumSince(days, isoOf(addDays(new Date(), -6)))));
    stat(stats, t("today"), text(days[todayISO()] || 0));
    stat(stats, t("busiest"), text(days[top]), longDate(top));
    stat(stats, t("workedDays"), num(keys.length));
    const first = [...Object.values(sets).flatMap((d) => Object.keys(d || {})), ...(tally && tally.first ? [tally.first] : [])].sort()[0];
    stat(stats, t("sinceStart"), num(dayDiff(first, todayISO()) + 1), t("since", { d: longDate(first) }));
    if (tally) {
      stat(stats, t("doneWork"), num(tally.n), tally.old ? t("doneWorkHint", { a: num(tally.old), b: num(tally.now) }) : "");
      stat(stats, t("leftWork"), num(tally.left), t("leftHint"));
    }
  } else box.createDiv({ cls: "pdx-muted", text: busy ? t("measuring") : kind === "commits" ? t("dayEmpty") : noHoursText });
  if (keys.length && kind !== "commits" && (guessed || kind === "work")) box.createDiv({ cls: "pdx-fine", text: kind === "work" ? t("workNote") : t("estimated", { d: longDate(guessed) }) });
  if (state.day && dayDetails) {
    const d = box.createDiv({ cls: "pdx-day" });
    const hd = d.createDiv({ cls: "pdx-day-head" });
    hd.createEl("strong", { text: longDate(state.day) });
    dayDetails(d, hd, state.day);
  }
  return box;
}

/** Lets rows be picked up with the mouse. `spot(row, event)` says where a row would land, `drop(row, spot)` does it. */
function draggable(view, root, selector, { spot, drop }) {
  root.addEventListener("pointerdown", (down) => {
    const row = down.target.closest && down.target.closest(selector);
    if (!row || down.button || down.pointerType === "touch" || down.target.closest("button, input, textarea, a, .pdx-fold, .pdx-detail")) return;
    const doc = row.ownerDocument, win = doc.defaultView, scroller = view.scroller || view.contentEl;
    let ghost = null, mark = null, at = null, timer = 0, y = down.clientY, lit = null;
    const aim = (e) => {
      const rows = [...root.querySelectorAll(selector)].filter((r) => r.offsetParent !== null);
      const near = rows.map((r) => [r, r.getBoundingClientRect()]).sort((a, b) => dist(a[1], e.clientY) - dist(b[1], e.clientY))[0];
      at = near ? spot(row, near[0], (e.clientY - near[1].top) / near[1].height) : null;
      if (lit) lit.removeClass("is-target");
      lit = at && at.inside ? at.el : null;
      if (lit) lit.addClass("is-target");
      mark.toggle(!!at && !at.inside);
      if (at && !at.inside) {
        const box = root.getBoundingClientRect(), r = at.el.getBoundingClientRect();
        mark.style.top = `${(at.below ? r.bottom : r.top) - box.top + root.scrollTop - 1}px`;
        mark.style.left = `${(at.left || r.left) - box.left}px`;
      }
    };
    const dist = (r, v) => (v < r.top ? r.top - v : v > r.bottom ? v - r.bottom : 0);
    const move = (e) => {
      if (!ghost) {
        if (Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) < 6) return;
        view.dragging = true;
        row.addClass("is-dragged");
        doc.body.addClass("pdx-grabbing");
        ghost = doc.body.createDiv({ cls: "pdx-ghost", text: (row.querySelector(".pdx-label, .pdx-card-title") || row).textContent });
        mark = root.createDiv({ cls: "pdx-mark" });
        timer = win.setInterval(() => {
          const r = scroller.getBoundingClientRect(), up = r.top + 48 - y, under = y - (r.bottom - 48);
          if (up > 0) scroller.scrollTop -= up / 3; else if (under > 0) scroller.scrollTop += under / 3;
        }, 16);
      }
      y = e.clientY;
      ghost.style.transform = `translate(${e.clientX + 12}px, ${e.clientY + 8}px)`;
      aim(e);
    };
    const end = (keep) => {
      for (const [n, f] of Object.entries(on)) doc.removeEventListener(n, f, true);
      if (!ghost) return;
      win.clearInterval(timer);
      ghost.remove(); mark.remove();
      row.removeClass("is-dragged"); if (lit) lit.removeClass("is-target");
      doc.body.removeClass("pdx-grabbing");
      view.dragging = false;
      const kill = (e) => { e.stopPropagation(); e.preventDefault(); };
      doc.addEventListener("click", kill, { capture: true, once: true }); // the release is not a click on the row
      win.setTimeout(() => doc.removeEventListener("click", kill, true), 30);
      if (keep && at) drop(row, at); else if (view.missed) view.draw();
      view.missed = false;
    };
    const on = {
      pointermove: move, pointerup: () => end(true), pointercancel: () => end(false),
      keydown: (e) => { if (e.key === "Escape" && ghost) { e.preventDefault(); e.stopPropagation(); end(false); } },
    };
    for (const [n, f] of Object.entries(on)) doc.addEventListener(n, f, true);
  });
}

function menuAt(e, items) {
  const menu = new Menu();
  for (const it of items) {
    if (!it) menu.addSeparator();
    else menu.addItem((m) => { m.setTitle(it.title).setIcon(it.icon || null).onClick(it.run); if (it.checked !== undefined) m.setChecked(it.checked); if (it.warn && m.setWarning) m.setWarning(true); });
  }
  if (e.type === "contextmenu") { e.preventDefault(); menu.showAtMouseEvent(e); } else { const r = e.currentTarget.getBoundingClientRect(); menu.showAtPosition({ x: r.left, y: r.bottom + 4 }, e.currentTarget.ownerDocument); }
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
  if (x.live) head.createSpan({ cls: "pdx-live", text: t("live") });
  const next = main.createDiv({ cls: "pdx-card-next", attr: cfg.subtitle ? { "aria-label": cfg.subtitle } : {} });
  if (sum.ready.length) next.setText(`${t("next")}: ${brief(sum.ready[0].label)}`);
  else next.setText(sum.total && !open ? t("allDone") : t("nothingReady"));
  const side = card.createDiv({ cls: "pdx-card-side" });
  const row = side.createDiv({ cls: "pdx-card-progress" });
  const c = counted(sum, x.tally);
  progressBar(row, percent(c.done, c.total), doneText(c));
  row.createSpan({ cls: "pdx-num", text: `${num(c.done)}/${num(c.total)}` });
  const week = hours ? sumSince(hours, isoOf(addDays(new Date(), -6))) : 0;
  side.createDiv({ cls: "pdx-card-week", text: week ? t("hoursThisWeek", { h: duration(week) }) : x.idle >= QUIET_DAYS && open ? t("quiet", { n: x.idle }) : "\u00a0" });
  setIcon(card.createSpan({ cls: "pdx-go" }), "chevron-right");
  return card;
}

/* ---------------- All projects ---------------- */

class ProjectListView extends ItemView {
  constructor(leaf, plugin) { super(leaf); this.plugin = plugin; this.heat = { kind: "work", day: null }; }
  getViewType() { return VIEW_LIST; }
  getDisplayText() { return t("projects"); }
  getIcon() { return "layout-dashboard"; }
  async onOpen() { await this.draw(); this.plugin.measure(); }
  onResize() {
    const w = this.contentEl.clientWidth, h = this.contentEl.clientHeight;
    if (!w || (Math.abs(w - (this.drawnWidth || 0)) < 12 && Math.abs(h - (this.drawnHeight || 0)) < 12)) return;
    window.clearTimeout(this.resizing);
    this.resizing = window.setTimeout(() => this.draw(), 120);
  }
  get scroller() { return (this.fit && this.listEl) || this.contentEl; }

  async draw() {
    if (this.dragging) { this.missed = true; return; }
    const turn = (this.turn = (this.turn || 0) + 1);
    const { items, shelf } = await this.plugin.overview();
    if (turn !== this.turn || this.dragging) return;
    const root = this.contentEl, was = this.scroller, scroll = was.isConnected ? was.scrollTop : 0;
    const refocus = keepFocus(root);
    root.empty();
    root.addClass("pdx");
    this.drawnWidth = root.clientWidth; this.drawnHeight = root.clientHeight;
    this.fit = root.clientWidth >= 900 && root.clientHeight >= 520 && items.length + shelf.length > 0;
    root.toggleClass("is-fit", this.fit);
    this.items = items;
    const page = root.createDiv({ cls: "pdx-page" });
    const top = page.createDiv({ cls: "pdx-top" });
    top.createEl("h1", { text: t("projects") });
    const bar = top.createDiv({ cls: "pdx-actions" });
    if (items.length || shelf.length) {
      iconButton(bar, "search", t("searchAll"), () => this.plugin.search());
      iconButton(bar, "scroll-text", t("report"), () => new ReportModal(this.plugin, null).open());
    }
    const add = bar.createEl("button", { text: t("newProject"), attr: { "aria-label": t("newProjectHint"), type: "button" } });
    add.onclick = () => new NewProjectModal(this.plugin).open();
    if (!items.length && !shelf.length) {
      add.addClass("mod-cta");
      page.createDiv({ cls: "pdx-empty", text: t("noProjectsHint") });
      return;
    }
    const hours = this.plugin.settings.hours;
    const grid = page.createDiv({ cls: `pdx-home is-all ${hours ? "" : "is-nohours"}` });
    if (hours) activitySlot(grid, this.fit, { sets: { work: this.plugin.work(null), hours: this.plugin.hours(null) }, guess: this.plugin.guessedBefore(), tally: this.tally(items), state: this.heat, redraw: () => this.draw(), busy: this.plugin.measuring, noHoursText: t("noHoursAll") });
    this.drawToday(grid, items, shelf);

    this.listEl = grid.createDiv({ cls: "pdx-panel is-projects" });
    const list = this.listEl.createDiv({ cls: "pdx-cards" });
    const card = (parent, x, shelved) => {
      const el = projectCard(parent, x, () => this.plugin.openProject(x.cfg.desk));
      el.dataset.key = x.cfg.folder;
      el.oncontextmenu = (e) => this.menu(e, x.cfg, items, shelved);
      if (!shelved) el.addEventListener("keydown", (e) => {
        if (!e.altKey || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
        e.preventDefault();
        const order = items.map((i) => i.cfg.folder), at = order.indexOf(x.cfg.folder), to = at + (e.key === "ArrowUp" ? -1 : 1);
        if (to >= 0 && to < order.length) { order.splice(to, 0, ...order.splice(at, 1)); this.reorder(order, x.cfg.folder); }
      });
    };
    for (const x of items) card(list, x, false);
    if (!items.length) list.remove();
    draggable(this, list, ".pdx-card", {
      spot: (row, over, part) => (over === row ? null : { el: over, below: part > 0.5 }),
      drop: (row, at) => {
        const order = items.map((i) => i.cfg.folder).filter((k) => k !== row.dataset.key);
        order.splice(order.indexOf(at.el.dataset.key) + (at.below ? 1 : 0), 0, row.dataset.key);
        this.reorder(order);
      },
    });
    if (shelf.length) {
      const box = this.listEl.createDiv({ cls: "pdx-shelf" });
      const head = box.createEl("button", { cls: "pdx-shelf-head", attr: { type: "button", "aria-expanded": String(!!this.shelfOpen) } });
      setIcon(head.createSpan({ cls: `pdx-fold ${this.shelfOpen ? "" : "is-folded"}` }), "chevron-down");
      head.createSpan({ text: t("shelf") });
      head.createSpan({ cls: "pdx-num", text: String(shelf.length) });
      head.onclick = () => { this.shelfOpen = !this.shelfOpen; this.draw(); };
      if (this.shelfOpen) { const rest = box.createDiv({ cls: "pdx-cards" }); for (const x of shelf) card(rest, x, true); }
    }

    const yours = items.flatMap((x) => [...(x.decisions.length ? [{ x, decisions: x.decisions }] : []), ...x.yours.map((n) => ({ x, n }))]);
    const count = items.reduce((a, x) => a + x.yours.length + x.decisions.length, 0);
    fillRows(this.fit, panelIn(grid, "is-yours", capital(t("you")), count, null), yours, (box, y) => (y.n ? this.taskRow(box, y.x, y.n) : decisionLine(this.plugin, box, y.x.cfg, y.decisions, y.x.cfg.title)), t("nothingYours"));
    this.scroller.scrollTop = scroll;
    refocus();
  }

  tally(items) {
    const add = (f) => items.reduce((a, x) => a + f(x), 0);
    return { n: add((x) => x.tally.n), left: add((x) => x.sum.total - x.sum.done), first: items.map((x) => x.tally.first).filter(Boolean).sort()[0] };
  }

  /** What was chosen for today, then what comes next in every project. With a day picked in the grid: that day. */
  drawToday(grid, items, shelf) {
    const day = this.heat.day;
    if (day) {
      const box = panelIn(grid, "is-today", longDate(day), null, () => { this.heat.day = null; this.draw(); }, t("close"));
      const of = (x) => ((this.heat.kind === "hours" ? x.claude : x.hours) || {})[day] || 0;
      const rows = [...items, ...shelf].filter((x) => of(x) || x.log.some((e) => e.date === day)).sort((a, b) => of(b) - of(a));
      fillRows(this.fit, box, rows, (el, x) => {
        const row = el.createDiv({ cls: "pdx-line is-dayrow", attr: { role: "button", tabindex: "0" } });
        const first = row.createDiv({ cls: "pdx-line-top" });
        first.createSpan({ cls: "pdx-line-name", text: x.cfg.title });
        first.createSpan({ cls: "pdx-num", text: of(x) ? duration(of(x)) : "" });
        const did = x.log.filter((e) => e.date === day).map((e) => { const b = e.raw.match(/^\*\*(.+?)\*\*/); return brief(b ? b[1] : e.raw, 40); });
        if (did.length) row.createDiv({ cls: "pdx-line-about", text: `${did.slice(0, 2).join(" · ")}${did.length > 2 ? ` +${did.length - 2}` : ""}` });
        row.onclick = () => this.plugin.openProject(x.cfg.desk);
        row.onkeydown = (e) => { if (e.key === "Enter") row.onclick(); };
        return row;
      }, t("dayEmpty"));
      return;
    }
    const chosen = items.flatMap((x) => x.today.map((n) => ({ x, n })));
    const next = items.map((x) => ({ x, n: x.sum.ready.find((n) => !ownTree(n, (p) => p.today)) })).filter((y) => y.n);
    const box = panelIn(grid, "is-today", t("todayList"), chosen.length || null, null);
    const rows = [...(chosen.length ? chosen : [{ hint: t("nothingToday") }]), ...(next.length ? [{ note: t("nextEach") }, ...next] : [])];
    fillRows(this.fit, box, rows, (el, y) => (y.hint ? el.createDiv({ cls: "pdx-muted pdx-hint", text: y.hint }) : y.note ? el.createDiv({ cls: "pdx-h", text: y.note }) : this.taskRow(el, y.x, y.n)), "");
  }

  taskRow(box, x, n) {
    const { plugin } = this, kanban = x.cfg.kanban;
    const open = () => plugin.openTask(x.cfg.desk, n.key), toggle = () => plugin.edit(kanban, (s) => setChecked(s, n, true), t("markedDone", { name: rowLabel(n.label) }));
    return taskLine(box, n, { project: x.cfg.title, open, toggle, menu: (e) => menuAt(e, [
      { title: t("openDash"), icon: "arrow-right", run: open },
      n.openChildren.length ? false : { title: t("markDone"), icon: "check", run: toggle },
      { title: n.today ? t("offToday") : t("toToday"), icon: "sun", run: () => plugin.edit(kanban, (s) => setToday(s, n, !n.today)) },
      { title: t("giveClaude"), icon: "clipboard-copy", run: () => plugin.copy(promptFor(x.cfg, n, plugin.base), t("copied")) },
    ].filter(Boolean)) });
  }

  async reorder(order, focus) {
    this.plugin.settings.order = order;
    await this.plugin.saveData(this.plugin.settings);
    await this.draw();
    if (focus) { const el = [...this.contentEl.querySelectorAll(".pdx-card")].find((c) => c.dataset.key === focus); if (el) el.focus(); }
  }

  menu(e, cfg, items, shelved) {
    const s = this.plugin.settings;
    const save = async () => { await this.plugin.saveData(s); this.plugin.refresh(); };
    menuAt(e, [
      { title: t("openDash"), icon: "arrow-right", run: () => this.plugin.openProject(cfg.desk) },
      { title: t("addTask"), icon: "plus", run: () => new QuickAddModal(this.plugin, cfg.folder).open() },
      { title: t("changeDate"), icon: "calendar", run: () => new DateModal(this.plugin, cfg).open() },
      { title: t("report"), icon: "scroll-text", run: () => new ReportModal(this.plugin, cfg.folder).open() },
      this.plugin.timerItem(cfg),
      { title: t("openDesk"), icon: "file-text", run: () => this.app.workspace.openLinkText(cfg.desk, "", "tab") },
      null,
      s.order.length ? { title: t("autoOrder"), icon: "arrow-down-up", run: () => { s.order = []; save(); } } : false,
      { title: shelved ? t("unshelve") : t("shelve"), icon: shelved ? "archive-restore" : "archive", run: () => { s.shelf = shelved ? s.shelf.filter((k) => k !== cfg.folder) : [...s.shelf, cfg.folder]; save(); } },
    ].filter((x) => x !== false));
  }
}

/* ---------------- One project ---------------- */

const WIDE = 780;

class ProjectView extends ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
    this.desk = null; this.cfg = null;
    this.heat = { kind: "work", day: null };
    this.tab = "home"; // home | tasks | log
    this.marked = new Set(); // keys of the tasks picked for a bulk action
    this.filter = "open"; this.query = "";
    this.folded = new Map(); // lane name or task key -> true (folded) / false (unfolded)
    this.selected = null; // task key
    this.adding = null; // { key | lane, value }
    this.editing = false;
  }
  getViewType() { return VIEW_PROJECT; }
  getDisplayText() { return this.cfg ? this.cfg.title : t("project"); }
  getIcon() { return "list-tree"; }
  getState() { return { desk: this.desk, tab: this.tab }; }
  async setState(state, result) {
    this.desk = (state && (state.desk || state.masa)) || this.desk;
    if (state && ["home", "tasks", "log"].includes(state.tab)) this.tab = state.tab;
    await super.setState(state, result);
    await this.draw();
    if (this.leaf.updateHeader) this.leaf.updateHeader(); // the tab; the bar above the view is separate
    if (this.titleEl) this.titleEl.setText(this.getDisplayText());
    this.plugin.measure();
  }
  onResize() {
    const w = this.contentEl.clientWidth, h = this.contentEl.clientHeight;
    if (!w || (Math.abs(w - (this.drawnWidth || 0)) < 8 && Math.abs(h - (this.drawnHeight || 0)) < 8)) return;
    window.clearTimeout(this.resizing);
    this.resizing = window.setTimeout(() => { if (!this.editing) this.draw(); }, 120);
  }
  /** The part that scrolls: on a big enough window the page itself never does. */
  get scroller() { return (this.fit && (this.tab === "tasks" && this.treeEl && this.treeEl.isConnected ? this.treeEl : this.body)) || this.contentEl; }

  openNote(p) { this.app.workspace.openLinkText(p, this.desk || "", "tab"); }

  async draw() {
    if (this.editing) return;
    if (this.dragging) { this.missed = true; return; }
    const turn = (this.turn = (this.turn || 0) + 1);
    const cfg = this.desk ? await this.plugin.projectConfig(this.desk) : null;
    const [board, worklog, deskText, commits, decisions, older] = cfg
      ? await Promise.all([this.plugin.read(cfg.kanban), this.plugin.read(cfg.worklog), this.plugin.read(cfg.desk), commitDays(cfg.repo), this.plugin.read(cfg.decisions), this.plugin.read(cfg.earlier)]) : [];
    if (turn !== this.turn || this.editing || this.dragging) return;
    this.cfg = cfg;
    const root = this.contentEl, was = this.scroller, scroll = this.drawnTab === this.tab && was.isConnected ? was.scrollTop : 0;
    const refocus = keepFocus(root);
    root.empty();
    root.addClass("pdx");
    this.drawnWidth = root.clientWidth; this.drawnHeight = root.clientHeight; this.drawnTab = this.tab;
    this.fit = root.clientWidth >= 900 && root.clientHeight >= 520;
    root.toggleClass("is-fit", this.fit);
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
    this.earlier = parseWorklog(older);
    this.tally = { ...workDone(this.log, this.earlier, this.sum), first: firstDayOf(this.log, this.earlier) };
    this.markFresh();
    this.commits = commits;
    this.decisions = parseDecisions(decisions);

    this.drawTop(page);
    if (board === null) {
      page.createDiv({ cls: "pdx-empty", text: t("noKanban") });
      page.createEl("button", { text: t("createKanban"), cls: "mod-cta" }).onclick = async () => {
        await this.app.vault.create(cfg.kanban, deskFiles({ name: cfg.title, goal: cfg.subtitle })["Kanban.md"]);
        this.draw();
      };
      return;
    }
    this.drawTabs(page);
    this.body = page.createDiv({ cls: `pdx-body is-${this.tab}` });
    if (this.tab === "tasks") this.drawTasks(this.body);
    else if (this.tab === "log") { this.drawLately(this.body); this.drawMeasures(this.body, parseMeasures(deskText, cfg.measures)); }
    else this.drawHome(this.body);
    this.scroller.scrollTop = scroll;
    refocus();
  }

  /** What was not there at the last look lights up once. */
  markFresh() {
    const now = new Set(), was = this.seen && this.seen.folder === this.cfg.folder ? this.seen.keys : null;
    const look = (key, x) => { now.add(key); if (was && !was.has(key)) x.fresh = true; };
    for (const n of this.nodes) look(`${n.key}${n.done ? " x" : ""}`, n);
    for (const e of this.log.flatMap((g) => g.entries)) look(`${e.date} ${entryTitle(e)}`, e);
    this.seen = { folder: this.cfg.folder, keys: now };
  }

  drawTop(page) {
    const { cfg, sum } = this;
    const top = page.createDiv({ cls: "pdx-top" });
    iconButton(top, "chevron-left", t("allProjects"), () => this.plugin.openList(), "pdx-back");
    const name = top.createDiv({ cls: "pdx-name" });
    name.createEl("h1", { text: cfg.title });
    if (cfg.subtitle) name.createDiv({ cls: "pdx-goal", text: cfg.subtitle });
    const { plugin } = this, running = plugin.timing(cfg.folder);
    if (plugin.settings.hours) iconButton(top, running ? "circle-stop" : "timer", running ? t("stopTimer") : `${t("startTimer")}. ${t("timerHint")}`, () => plugin.toggleTimer(cfg), `pdx-timer ${running ? "is-on" : ""}`);
    iconButton(top, "more-horizontal", t("options"), (e) => menuAt(e, [
      { title: t("openDesk"), icon: "file-text", run: () => this.openNote(cfg.desk) },
      { title: t("openKanban"), icon: "square-kanban", run: () => this.openNote(cfg.kanban) },
      { title: t("openWorklog"), icon: "book-open", run: () => this.openNote(cfg.worklog) },
      null,
      { title: t("changeDate"), icon: "calendar", run: () => new DateModal(this.plugin, cfg).open() },
      { title: t("extraHours"), icon: "clock", run: () => new HoursModal(this.plugin, cfg, this.heat.day).open() },
      { title: t("report"), icon: "scroll-text", run: () => new ReportModal(this.plugin, cfg.folder).open() },
      { title: t("awayList"), icon: "clipboard-list", run: () => this.copyMany(sum.ready, true) },
      { title: t("shortcuts"), icon: "keyboard", run: () => new KeysModal(this.app).open() },
      { title: t("undo"), icon: "undo-2", run: () => this.undo() },
    ]), "pdx-more");

    const due = deadline(cfg), open = sum.done < sum.total;
    const box = page.createDiv({ cls: "pdx-progress" });
    const c = counted(sum, this.tally);
    progressBar(box, percent(c.done, c.total), doneText(c));
    const line = box.createDiv({ cls: "pdx-progress-text" });
    line.createSpan({ text: doneText(c) });
    if (open && due) {
      const b = line.createEl("button", { cls: `pdx-due ${due.late ? "is-late" : due.soon ? "is-soon" : ""}`, text: due.text, attr: { type: "button", "aria-label": t("changeDate") } });
      b.onclick = () => new DateModal(this.plugin, cfg).open();
    }
    const week = this.plugin.settings.hours ? sumSince(this.plugin.work(cfg.folder), isoOf(addDays(new Date(), -6))) : 0;
    if (week) line.createSpan({ text: t("workWeek", { h: duration(week) }) });
    const speed = pace(plugin.store.progress && plugin.store.progress[cfg.folder], sum.done, sum.total);
    if (speed) line.createSpan({ cls: "pdx-pace", text: speed.date ? t("paceDate", { d: speed.date.slice(0, 4) === todayISO().slice(0, 4) ? shortDate(speed.date) : longDate(speed.date) }) : t("paceNone"), attr: { "aria-label": t("paceHint", { n: speed.days, a: speed.finished, b: speed.added }) } });
    const doing = plugin.doing(cfg.folder);
    if (doing || plugin.live(cfg.folder)) line.createSpan({ cls: "pdx-live", text: doing ? t("nowDoing", { v: brief(doing.split(" > ").pop(), 44) }) : t("live"), attr: doing ? { "aria-label": doing } : {} });
  }

  drawTabs(page) {
    this.tabBar = page.createDiv({ cls: "pdx-tabs" });
    const seg = this.tabBar.createDiv({ cls: "pdx-tablist", attr: { role: "tablist" } });
    for (const [id, label] of [["home", t("overview")], ["tasks", t("tasks")], ["log", t("log")]]) {
      const b = seg.createEl("button", { cls: `pdx-tab ${this.tab === id ? "is-active" : ""}`, text: label, attr: { type: "button", role: "tab", "aria-selected": String(this.tab === id) } });
      b.dataset.tab = id; b.id = `pdx-tab-${id}`;
      b.onclick = () => { this.goTab(id); this.app.workspace.requestSaveLayout(); };
    }
  }

  async goTab(id) { if (this.editing) return; this.tab = id; await this.draw(); }
  /** The log, at that day and with everything of it. */
  async openLog(day) {
    this.logAt = day;
    await this.goTab("log");
    const head = day && this.body.querySelector(`.pdx-lately [data-day="${day}"]`);
    if (head) head.scrollIntoView({ block: "start" });
    this.logAt = null;
  }
  async showTask(key) { this.tab = "tasks"; await this.draw(); this.select(key, true); }

  /* ---- The overview: one screen, nothing to scroll ---- */

  drawHome(page) {
    const { cfg } = this, hours = this.plugin.settings.hours, day = this.heat.day;
    const grid = page.createDiv({ cls: "pdx-home" });
    const work = hours ? this.plugin.work(cfg.folder) : null, claude = hours ? this.plugin.hours(cfg.folder) : null;
    if (hours || this.commits) activitySlot(grid, this.fit, { sets: { work, hours: claude, commits: this.commits }, guess: this.plugin.guessedBefore(), extra: cfg.extra, tally: { ...this.tally, left: this.sum.total - this.sum.done }, state: this.heat, redraw: () => this.draw(), busy: this.plugin.measuring, noHoursText: t("noHours") });
    const panel = (...a) => panelIn(grid, ...a);
    const openTasks = (f) => { this.filter = f; this.goTab("tasks"); };

    const lanes = this.lanes.filter((l) => l.kind !== "parked" && l.total).map((l) => [l.done === l.total, l]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
    fillRows(this.fit, panel("is-lanes", t("lanes"), lanes.length, () => openTasks("open")), lanes, (box, l) => {
      const row = box.createEl("button", { cls: `pdx-line is-lane ${l.done === l.total ? "is-done" : ""}`, attr: { type: "button", ...(l.doneWhen ? { "aria-label": `${t("doneWhen")}: ${calm(l.doneWhen)}` } : {}) } });
      row.createSpan({ cls: "pdx-line-name", text: calm(l.title) });
      progressBar(row, percent(l.done, l.total), t("tasksDone", { a: l.done, b: l.total }));
      row.createSpan({ cls: "pdx-num", text: `${l.done}/${l.total}` });
      row.onclick = async () => {
        this.filter = l.done === l.total ? "all" : "open"; this.query = ""; this.folded.set(l.name, false); this.selected = null; this.picked = true;
        await this.goTab("tasks");
        const head = [...this.treeEl.querySelectorAll(".pdx-lane-head")].find((x) => x.dataset.lane === l.name);
        if (head) { head.scrollIntoView({ block: "start" }); head.focus({ preventScroll: true }); }
      };
      return row;
    }, t("first"));

    const task = (box, n) => taskLine(box, n, { open: () => this.showTask(n.key), toggle: () => this.toggle(n), menu: (e) => this.taskMenu(e, n) });
    const ready = this.sum.ready;
    fillRows(this.fit, panel("is-next", t("next"), ready.length, () => openTasks("open")), ready, task, this.sum.total && this.sum.done === this.sum.total ? t("allDone") : t("nothingReady"));
    const yours = yoursOf(this.nodes), waiting = this.decisions;
    fillRows(this.fit, panel("is-yours", capital(t("you")), yours.length + waiting.length, () => openTasks("yours")), [...(waiting.length ? [waiting] : []), ...yours],
      (box, y) => (Array.isArray(y) ? decisionLine(this.plugin, box, cfg, y) : task(box, y)), t("nothingYours"));

    const byDay = entriesByDay(this.log), shown = day ? byDay.filter((x) => x[0] === day) : byDay.slice(0, 12);
    const box = panel("is-log", day ? longDate(day) : t("lately"), null, () => this.openLog(day));
    const rows = [];
    if (day) rows.push({ add: hours, note: [work && work[day] && `${t("work")} ${duration(work[day])}${cfg.logged[day] ? ` (${t("byHand", { v: duration(cfg.logged[day]) })})` : ""}`, claude && claude[day] && `Claude ${duration(claude[day])}`, (this.commits || {})[day] && HEAT.commits.text(this.commits[day])].filter(Boolean).join(" · ") || t("dayEmpty") });
    for (const [d, entries] of shown) { if (!day) rows.push({ note: longDate(d) }); for (const e of [...entries].reverse()) rows.push({ e }); }
    if (day) for (const [d, entries] of entriesByDay(this.earlier)) if (d === day) for (const e of entries) rows.push({ e });
    fillRows(this.fit, box, rows, (el, r) => {
      if (r.note) {
        const h = el.createDiv({ cls: `pdx-h ${r.add ? "has-button" : ""}`, text: r.note });
        if (r.add) h.createEl("button", { cls: "pdx-addhours", text: t("addToDay"), attr: { type: "button" } }).onclick = () => new HoursModal(this.plugin, cfg, day).open();
        return h;
      }
      const row = el.createDiv({ cls: "pdx-line is-entry" });
      row.createDiv({ cls: "pdx-line-name", text: entryTitle(r.e) });
      if (r.e.fresh) row.addClass("is-new");
      row.onclick = () => this.openLog(day);
      return row;
    }, t("noLog"));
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
    if (this.filter === "todayList") return !n.done && n.today;
    if (this.filter === "yours") return !n.done && (n.owner === "you" || n.owner === "question");
    return true;
  }

  countOf(f) {
    const was = [this.filter, this.query];
    this.filter = f; this.query = "";
    const n = this.nodes.filter((x) => x.lane.kind !== "parked" && this.matches(x)).length;
    [this.filter, this.query] = was;
    return n;
  }

  drawTasks(page) {
    const tools = this.tabBar.createDiv({ cls: "pdx-tools" });
    const search = tools.createEl("input", { cls: "pdx-search", attr: { type: "search", placeholder: t("search"), "aria-label": t("search") } });
    search.value = this.query;
    search.oninput = () => { this.query = search.value; this.drawTree(); };
    this.filterButton = tools.createEl("button", { cls: "pdx-filter", attr: { type: "button", "aria-label": t("filter") } });
    this.filterButton.onclick = (e) => menuAt(e, ["open", "todayList", "yours", "urgent", "done", "all"]
      .map((f) => [f, this.countOf(f)]).filter(([f, n]) => n || !["todayList", "yours", "urgent"].includes(f) || f === this.filter)
      .map(([f, n]) => ({ title: `${t(f)} (${n})`, checked: f === this.filter, run: () => { this.filter = f; this.drawTree(); } })));

    if (this.fit && !this.picked && !this.selected && this.sum.ready.length) this.selected = this.sum.ready[0].key; // the first visit shows what is next
    this.picked = true;
    this.work = page.createDiv({ cls: "pdx-work" });
    this.treeEl = this.work.createDiv({ cls: "pdx-tree", attr: { role: "tree", "aria-labelledby": "pdx-tab-tasks" } }); // an aria-label would show as a tooltip over the whole list
    this.treeEl.onkeydown = (e) => this.treeKeys(e);
    this.side = this.work.createDiv({ cls: "pdx-side" });
    if (this.follow) { const n = this.nodes.find((x) => x.raw === this.follow); if (n && this.selected) this.selected = n.key; this.follow = null; }
    if (!this.nodes.some((n) => n.key === this.selected)) this.selected = null;
    draggable(this, this.treeEl, ".pdx-row, .pdx-lane-head", {
      spot: (row, over, part) => this.dropSpot(row, over, part),
      drop: (row, at) => this.dropTask(row, at),
    });
    if (this.sum.parked) page.createDiv({ cls: "pdx-fine", text: t("parked", { n: this.sum.parked }) });
    this.bulk = page.createDiv({ cls: "pdx-bulk", attr: { role: "toolbar", "aria-label": t("options") } });
    for (const k of [...this.marked]) if (!this.nodes.some((n) => n.key === k)) this.marked.delete(k);
    this.drawTree();
  }

  /** The edges of a row mean before and after it, the middle means under it. */
  dropSpot(row, over, part) {
    const n = this.nodes.find((x) => x.key === row.dataset.key);
    if (!n || over === row) return null;
    if (over.dataset.lane !== undefined) return { el: over, inside: true, target: { lane: over.dataset.lane } };
    const to = this.nodes.find((x) => x.key === over.dataset.key);
    if (!to || ownTree(to, (x) => x === n)) return null;
    const unfolded = over.getAttribute("aria-expanded") === "true";
    if (part < 0.28) return { el: over, left: over.querySelector(".pdx-label").getBoundingClientRect().left - 24, target: to, pos: "before" };
    if (part > 0.72) return { el: over, below: true, left: over.querySelector(".pdx-label").getBoundingClientRect().left - (unfolded ? 0 : 24), target: to, pos: unfolded ? "first" : "after" };
    return { el: over, inside: true, target: to, pos: "inside" };
  }
  async dropTask(row, at) {
    const n = this.nodes.find((x) => x.key === row.dataset.key);
    if (at.pos === "inside" || at.pos === "first") this.folded.set(at.target.key, false);
    if (at.target.lane && !at.target.raw) this.folded.set(at.target.lane, false);
    this.follow = n.raw;
    await this.change((s) => moveTask(s, n, at.target, at.pos), t("moved"));
  }

  /* Several at once: Ctrl+click adds one, Shift+click everything up to it */
  mark(key, range) {
    if (range && this.anchor) {
      const keys = [...this.treeEl.querySelectorAll(".pdx-row")].map((x) => x.dataset.key);
      const [a, b] = [keys.indexOf(this.anchor), keys.indexOf(key)].sort((x, y) => x - y);
      if (a >= 0) keys.slice(a, b + 1).forEach((k) => this.marked.add(k)); else this.marked.add(key);
    } else if (this.marked.has(key)) this.marked.delete(key); else this.marked.add(key);
    if (!range) this.anchor = key;
    this.drawBulk();
  }
  clearMarks() { this.marked.clear(); this.drawBulk(); }
  drawBulk() {
    for (const row of this.treeEl.querySelectorAll(".pdx-row")) row.toggleClass("is-marked", this.marked.has(row.dataset.key));
    const bar = this.bulk, list = this.nodes.filter((n) => this.marked.has(n.key)), open = list.filter((n) => !n.done);
    bar.empty();
    bar.toggle(list.length > 0);
    if (!list.length) return;
    const run = async (fn, say) => { if (await this.change(fn, say)) this.clearMarks(); };
    bar.createSpan({ cls: "pdx-bulk-count", text: t("picked", { n: list.length }) });
    const act = (label, icon, fn) => { const b = bar.createEl("button", { attr: { type: "button" } }); setIcon(b.createSpan(), icon); b.createSpan({ text: label }); b.onclick = fn; };
    if (open.length) {
      act(t("giveClaude"), "clipboard-copy", () => this.copyMany(open));
      act(t("markDone"), "check", () => run((s) => editMany(s, open, (x, n) => setChecked(x, n, true)), t("doneN", { n: open.length })));
      const off = open.every((n) => n.today);
      act(off ? t("offToday") : t("toToday"), "sun", () => run((s) => editMany(s, open, (x, n) => setToday(x, n, !off))));
    }
    act(t("remove"), "trash-2", () => { const top = topOf(list); run((s) => editMany(s, top, removeTask), t("deletedN", { n: list.length })); });
    iconButton(bar, "x", t("clear"), () => this.clearMarks());
  }
  async copyMany(nodes, away) {
    if (!nodes.length) { new Notice(t("exportNone")); return; }
    await this.plugin.copy(promptForMany(this.cfg, nodes, this.plugin.base, away), t("givenN", { n: nodes.length }));
  }

  taskMenu(e, n) {
    const row = n.parent ? n.parent.children : n.lane.roots, at = row.indexOf(n);
    const strippable = !isUrgent(n.raw.replace(URGENT_MARK, ""));
    menuAt(e, [
      n.openChildren.length && !n.done ? false : { title: n.done ? t("reopen") : t("markDone"), icon: n.done ? "rotate-ccw" : "check", run: () => this.toggle(n) },
      { title: t("addSub"), icon: "plus", run: () => this.addUnder(n) },
      { title: t("edit"), icon: "pencil", run: () => { this.select(n.key, true); this.editSelected(); } },
      n.done ? false : { title: t("giveClaude"), icon: "clipboard-copy", run: () => this.copyForClaude(n) },
      n.done ? false : { title: n.today ? t("offToday") : t("toToday"), icon: "sun", run: () => this.change((s) => setToday(s, n, !n.today)) },
      n.urgent && !strippable ? false : { title: n.urgent ? t("notUrgent") : t("makeUrgent"), icon: "flag", run: () => this.change((s) => setUrgent(s, n, !n.urgent)) },
      null,
      at > 0 ? { title: t("moveUp"), icon: "arrow-up", run: () => this.nudge(n, -1) } : false,
      at < row.length - 1 ? { title: t("moveDown"), icon: "arrow-down", run: () => this.nudge(n, 1) } : false,
      { title: t("showInBoard"), icon: "square-kanban", run: () => this.showInBoard(n) },
      null,
      { title: t("remove"), icon: "trash-2", warn: true, run: () => this.change((s) => removeTask(s, n), t("deleted", { name: rowLabel(n.label) })) },
    ].filter((x) => x !== false));
  }
  addUnder(n) { this.folded.set(n.key, false); this.folded.set(n.lane.name, false); this.adding = { key: n.key, value: "" }; this.drawTree(); }
  async nudge(n, step) { this.follow = n.raw; await this.change((s) => nudgeTask(s, n, step)); const now = this.nodes.find((x) => x.raw === n.raw); if (now) this.focusRow(now.key); }
  copyForClaude(n) { return this.plugin.copy(promptFor(this.cfg, n, this.plugin.base), t("copied")); }
  showInBoard(n) { this.app.workspace.getLeaf("tab").openFile(this.app.vault.getAbstractFileByPath(this.cfg.kanban), { state: { mode: "source" }, eState: { line: n.line } }); }

  drawTree() {
    if (this.editing) return;
    const tree = this.treeEl;
    tree.empty();
    this.filterButton.empty();
    this.filterButton.createSpan({ text: t(this.filter) });
    this.filterButton.createSpan({ cls: "pdx-num", text: String(this.countOf(this.filter)) });
    setIcon(this.filterButton.createSpan({ cls: "pdx-go" }), "chevron-down");
    let any = false, opened = false;
    for (const lane of this.lanes) {
      const keep = new Set();
      walk(lane.roots, (n) => { if (this.matches(n)) for (let p = n; p; p = p.parent) keep.add(p); });
      const addingHere = this.adding && this.adding.lane === lane.name;
      if (!keep.size && !addingHere && (this.query || this.filter !== "all") && !(this.filter === "open" && !this.nodes.length && lane.kind !== "done" && lane.kind !== "parked")) continue;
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
      head.dataset.lane = lane.name;
      if (lane.doneWhen) head.setAttribute("aria-label", `${t("doneWhen")}: ${calm(lane.doneWhen)}`);
      setIcon(head.createSpan({ cls: "pdx-fold" }), "chevron-down");
      head.createSpan({ cls: "pdx-lane-name", text: calm(lane.title) });
      if (lane.total) head.createSpan({ cls: "pdx-num", text: `${lane.done}/${lane.total}` });
      const fold = () => { this.folded.set(lane.name, !folded); this.drawTree(); };
      head.onclick = fold;
      head.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); fold(); } };
      iconButton(head, "plus", t("addTask"), () => { this.folded.set(lane.name, false); this.adding = { lane: lane.name, value: "" }; this.drawTree(); }, "pdx-add");
      if (folded) continue;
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
    if (!this.nodes.length && !any) tree.createDiv({ cls: "pdx-muted pdx-nomatch", text: t("first") });
    else if (!any && (this.query || this.nodes.length || this.filter !== "open")) tree.createDiv({ cls: "pdx-muted pdx-nomatch", text: this.filter === "open" && !this.query ? t("allDone") : t("noMatch") });
    this.drawDetail();
    this.drawBulk();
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
    row.toggleClass("is-marked", this.marked.has(n.key));
    row.onclick = (e) => { // a second click soon after the first one means edit; the row is redrawn in between, so "dblclick" never comes
      if (e.ctrlKey || e.metaKey || e.shiftKey) { this.mark(n.key, e.shiftKey); return; }
      if (this.marked.size) this.clearMarks();
      this.anchor = n.key;
      const again = this.clicked && this.clicked.key === n.key && Date.now() - this.clicked.at < 400;
      this.clicked = { key: n.key, at: Date.now() };
      if (again) { this.select(n.key); this.editSelected(); } else this.select(this.selected === n.key ? null : n.key);
    };
    row.oncontextmenu = (e) => this.taskMenu(e, n);
    const fold = row.createSpan({ cls: `pdx-fold ${folded ? "is-folded" : ""}` });
    if (n.children.length) { setIcon(fold, "chevron-down"); fold.onclick = (e) => { e.stopPropagation(); this.folded.set(n.key, !folded); this.drawTree(); }; }
    if (lockedBy) iconButton(row, "lock", lockedBy === 1 ? t("locked1") : t("locked", { n: lockedBy }), () => this.toggle(n), "pdx-lock");
    else {
      const cb = row.createEl("input", { cls: "task-list-item-checkbox", attr: { type: "checkbox", "aria-label": n.done ? t("reopen") : t("markDone") } });
      cb.checked = n.done;
      cb.onclick = (e) => { e.stopPropagation(); e.preventDefault(); this.toggle(n); };
    }
    row.createSpan({ cls: "pdx-label", text: brief(n.label, 70) });
    if (n.fresh) row.addClass("is-new");
    if (n.today && !n.done) row.createSpan({ cls: "pdx-chip is-today", text: t("todayList") });
    if (n.urgent && !n.done) row.createSpan({ cls: "pdx-chip is-late", text: t("urgent") });
    if (!n.done && n.owner && n.owner !== "ready") row.createSpan({ cls: "pdx-chip", text: t(n.owner) });
    if (n.children.length) row.createSpan({ cls: "pdx-num", text: `${n.children.length - n.openChildren.length}/${n.children.length}` });
    iconButton(row, "plus", t("addSub"), () => this.addUnder(n), "pdx-add");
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
    window.setTimeout(() => input.focus({ preventScroll: false }), 0);
  }

  treeKeys(e) {
    const row = e.target.closest && e.target.closest("[role=treeitem]");
    if (!row || e.target !== row) return;
    const rows = [...this.treeEl.querySelectorAll("[role=treeitem]")];
    const at = rows.indexOf(row), key = row.dataset.key, n = key && this.nodes.find((x) => x.key === key);
    const go = (i) => { if (rows[i]) { e.preventDefault(); rows[i].focus(); } };
    if (n && e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) { e.preventDefault(); this.nudge(n, e.key === "ArrowUp" ? -1 : 1); }
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") { e.preventDefault(); e.stopPropagation(); this.undo(); }
    else if (e.key === "Escape" && this.marked.size) { e.preventDefault(); this.clearMarks(); }
    else if (n && !e.ctrlKey && !e.metaKey && !e.altKey && e.key === "x") { e.preventDefault(); this.mark(n.key); }
    else if (n && !n.done && !e.ctrlKey && !e.metaKey && !e.altKey && e.key === "d") { e.preventDefault(); this.change((s) => setToday(s, n, !n.today)); }
    else if (e.key === "Escape" && this.selected) { e.preventDefault(); const k = this.selected; this.select(null); this.focusRow(k); }
    else if (e.key === "ArrowDown") go(at + 1);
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

  /** Applies a text edit to the board file and redraws. With `say`, a notice offers to take it back. */
  async change(fn, say) { const ok = await this.plugin.edit(this.cfg.kanban, fn, say); await this.draw(); return ok; }
  async undo() { await this.plugin.undo(this.cfg.folder); await this.draw(); }

  /* ---- What a task is ---- */

  drawDetail() {
    const wide = this.drawnWidth >= WIDE;
    this.side.toggle(wide && !!this.selected);
    this.work.toggleClass("has-side", wide && !!this.selected);
    this.side.empty();
    const n = this.selected && this.nodes.find((x) => x.key === this.selected);
    const el = !n ? null : wide ? this.side.createDiv({ cls: "pdx-detail" }) : this.inlineDetail;
    this.inlineDetail = null;
    if (!el) return;
    this.detailEl = el;
    const path = [];
    for (let p = n.parent; p; p = p.parent) path.unshift(p);
    iconButton(el, "x", t("close"), () => { const k = this.selected; this.select(null); this.focusRow(k); }, "pdx-close");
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
    act(t("addSub"), () => this.addUnder(n));
    act(t("edit"), () => this.editDetail(el, n));
    if (!n.done) iconButton(actions, "clipboard-copy", t("giveClaude"), () => this.copyForClaude(n));
    iconButton(actions, "more-horizontal", t("options"), (e) => this.taskMenu(e, n));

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

  editSelected() { const n = this.nodes.find((x) => x.key === this.selected); if (n && this.detailEl) this.editDetail(this.detailEl, n); }

  editDetail(el, n) {
    this.editing = true;
    this.contentEl.addClass("is-editing"); // the rest of the page rests until this is saved or cancelled
    el.empty();
    const field = (label, value, rows, placeholder) => {
      const l = el.createEl("label", { cls: "pdx-field" });
      l.createSpan({ text: label });
      const a = l.createEl("textarea", { attr: { rows, placeholder: placeholder || "" } });
      a.value = value;
      return a;
    };
    const title = field(t("taskText"), n.raw, 4), notes = field(t("notes"), notesText(n), 8, t("notesPlaceholder"));
    const keepFiles = async (files) => {
      for (const f of files) {
        const stamp = `${todayISO()} ${new Date().toTimeString().slice(0, 8).replace(/:/g, "")}`;
        const name = f.name && !/^image\.\w+$/i.test(f.name) ? f.name : `${rowLabel(n.label).replace(/[\\/:*?"<>|#^[\]]/g, " ").replace(/\s+/g, " ").trim().slice(0, 40)} ${stamp}.${(f.type.split("/")[1] || "png").replace("jpeg", "jpg").replace("svg+xml", "svg")}`;
        const to = await this.app.fileManager.getAvailablePathForAttachment(name, this.cfg.kanban);
        const file = await this.app.vault.createBinary(to, await f.arrayBuffer());
        notes.value = `${notes.value.replace(/\s+$/, "")}${notes.value.trim() ? "\n" : ""}![[${file.name}]]`;
        new Notice(t("pasted"));
      }
    };
    el.onpaste = (e) => { const files = [...(e.clipboardData ? e.clipboardData.files : [])]; if (files.length) { e.preventDefault(); keepFiles(files); } };
    el.ondragover = (e) => { if (e.dataTransfer && [...e.dataTransfer.types].includes("Files")) e.preventDefault(); };
    el.ondrop = (e) => { const files = [...(e.dataTransfer ? e.dataTransfer.files : [])]; if (files.length) { e.preventDefault(); e.stopPropagation(); keepFiles(files); } };
    const actions = el.createDiv({ cls: "pdx-actions" });
    const done = () => { this.editing = false; this.contentEl.removeClass("is-editing"); };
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
    const box = page.createDiv({ cls: "pdx-group-box pdx-tablewrap" });
    box.createDiv({ cls: "pdx-h", text: t("measures") });
    const table = box.createEl("table");
    const tr = table.createEl("thead").createEl("tr");
    rows[0].forEach((c) => tr.createEl("th", { text: c }));
    const body = table.createEl("tbody");
    for (const r of rows.slice(1)) { const x = body.createEl("tr"); r.forEach((c) => x.createEl("td", { text: c })); }
  }

  drawLately(page) {
    const log = new Map(entriesByDay(this.log)), old = new Map(entriesByDay(this.earlier));
    const days = [...new Set([...log.keys(), ...old.keys()])].sort().reverse(), show = Math.max(this.logDays || (this.fit ? 14 : 7), days.indexOf(this.logAt) + 8);
    const box = page.createDiv({ cls: "pdx-group-box pdx-lately" });
    if (!days.length) { box.createDiv({ cls: "pdx-muted", text: t("noLog") }); return; }
    for (const day of days.slice(0, show)) {
      const mine = log.get(day) || [], before = old.get(day) || [];
      const h = box.createDiv({ cls: "pdx-h", text: longDate(day) });
      h.dataset.day = day;
      h.createSpan({ cls: "pdx-num", text: String(Math.max(mine.length, before.length)) });
      for (const e of [...mine].reverse()) {
        const row = foldable(box, entryTitle(e), "", (el) => this.markdown(e.raw, el));
        if (e.fresh) row.addClass("is-new");
      }
      const list = (els) => { for (const e of els) box.createDiv({ cls: "pdx-old", text: excerpt(e.raw) }); };
      const some = day === this.logAt ? before.length : mine.length ? 0 : 6, rest = before.slice(some);
      list(before.slice(0, some));
      if (rest.length) {
        const more = box.createEl("button", { cls: "pdx-more-old", text: t("earlier", { n: num(rest.length) }), attr: { type: "button" } });
        more.onclick = () => { const all = createDiv(); for (const e of rest) all.createDiv({ cls: "pdx-old", text: excerpt(e.raw) }); more.replaceWith(...all.childNodes); };
      }
    }
    const foot = box.createDiv({ cls: "pdx-actions" });
    if (days.length > show) foot.createEl("button", { text: t("olderDays"), attr: { type: "button" } }).onclick = () => { this.logDays = show + 30; this.draw(); };
    foot.createEl("a", { cls: "pdx-all", text: t("allEntries") }).onclick = () => this.openNote(this.cfg.worklog);
  }

  async onClose() { this.editing = false; }
}

/* ---------------- Small windows ---------------- */

class DateModal extends Modal {
  constructor(plugin, cfg) { super(plugin.app); this.plugin = plugin; this.cfg = cfg; this.v = cfg.end || ""; }
  onOpen() {
    this.titleEl.setText(this.cfg.title);
    const c = this.contentEl;
    c.addClass("pdx-modal");
    new Setting(c).setName(t("target")).addText((x) => { x.inputEl.type = "date"; x.setValue(this.v).onChange((v) => (this.v = v)); window.setTimeout(() => x.inputEl.focus(), 0); });
    const row = new Setting(c);
    if (this.cfg.end) row.addButton((b) => b.setButtonText(t("clearDate")).onClick(() => this.save("")));
    row.addButton((b) => b.setButtonText(t("save")).setCta().onClick(() => this.save(this.v)));
    this.scope.register([], "Enter", () => { this.save(this.v); return false; });
  }
  async save(v) {
    await this.app.vault.process(this.app.vault.getAbstractFileByPath(this.cfg.desk), (s) => setTargetDate(s, v));
    this.close();
    this.plugin.refresh();
  }
  onClose() { this.contentEl.empty(); }
}

class HoursModal extends Modal {
  constructor(plugin, cfg, day) { super(plugin.app); this.plugin = plugin; this.cfg = cfg; this.day = day || ""; }
  value() { const n = this.day ? (this.cfg.logged[this.day] || 0) / 3600 : this.cfg.extra; return n ? String(Math.round(n * 100) / 100) : ""; }
  onOpen() {
    this.titleEl.setText(t("extraHours"));
    const c = this.contentEl;
    c.addClass("pdx-modal");
    let hours;
    this.v = this.value();
    new Setting(c).setName(t("hoursWord")).setDesc(t("extraHint")).addText((x) => { hours = x; x.inputEl.type = "number"; x.inputEl.min = "0"; x.inputEl.step = "any"; x.setValue(this.v).onChange((v) => (this.v = v)); window.setTimeout(() => x.inputEl.focus(), 0); });
    new Setting(c).setName(t("extraDay")).setDesc(t("extraDayHint")).addText((x) => {
      x.inputEl.type = "date"; x.inputEl.max = todayISO();
      x.setValue(this.day).onChange((v) => {
        const typed = this.v !== this.value();
        this.day = v;
        if (!typed) hours.setValue((this.v = this.value())); // shows what that day has; a number you typed stays
      });
    });
    new Setting(c).addButton((b) => b.setButtonText(t("save")).setCta().onClick(() => this.save()));
    this.scope.register([], "Enter", () => { this.save(); return false; });
  }
  async save() {
    const n = Math.max(0, parseFloat(String(this.v).replace(",", ".")) || 0), { day } = this;
    if (day > todayISO()) return;
    await this.app.vault.process(this.app.vault.getAbstractFileByPath(this.cfg.desk), (s) => {
      if (!day) return setDeskKey(s, ["extra", "ekstra"], n ? String(n) : "");
      const days = parseLogged((parseDeskBlock(s) || {}).logged);
      days[day] = Math.min(24, n) * 3600;
      return setDeskKey(s, ["logged", "saatler"], loggedText(days));
    });
    this.close();
    this.plugin.refresh();
  }
  onClose() { this.contentEl.empty(); }
}

class DecisionsModal extends Modal {
  constructor(plugin, cfg) { super(plugin.app); this.plugin = plugin; this.cfg = cfg; this.drafts = new Map(); } // half-written replies survive a redraw
  onOpen() { this.titleEl.setText(t("decisionsTitle")); this.modalEl.addClass("pdx-wide"); this.contentEl.addClass("pdx", "pdx-modal"); return this.draw(); }
  async draw() {
    const list = parseDecisions(await this.plugin.read(this.cfg.decisions)), c = this.contentEl, scroll = c.scrollTop;
    c.empty();
    if (!list.length) c.createDiv({ cls: "pdx-muted", text: t("allApproved") });
    for (const d of list) {
      const row = c.createDiv({ cls: "pdx-decision" }), text = row.createDiv({ cls: "pdx-md" }), bold = d.text.match(/\*\*(.+?)\*\*/);
      const full = [d.text, ...d.more.map((l) => l.replace(/^\s+/, ""))].join("\n");
      foldable(text, brief(bold ? bold[1] : d.text, 80), d.date ? shortDate(d.date) : "", (el) => MarkdownRenderer.render(this.app, full, el, this.cfg.decisions, this.plugin));
      const side = row.createDiv({ cls: "pdx-decision-buttons" });
      const answer = side.createEl("button", { text: t("reply"), attr: { type: "button", "aria-expanded": "false" } });
      answer.onclick = () => this.replyBox(row, answer, d);
      if (this.drafts.has(d.raw)) this.replyBox(row, answer, d, false);
      const b = side.createEl("button", { text: t("approve"), attr: { type: "button" } });
      b.onclick = async () => { b.disabled = true; await this.plugin.edit(this.cfg.decisions, (s) => approveDecision(s, d), t("approved")); await this.draw(); };
    }
    const foot = c.createDiv({ cls: "pdx-actions" });
    foot.createEl("button", { text: t("openNote"), attr: { type: "button" } }).onclick = () => { this.close(); this.app.workspace.openLinkText(this.cfg.decisions, "", "tab"); };
    c.scrollTop = scroll;
  }
  replyBox(row, button, d, focus = true) {
    const open = row.querySelector(".pdx-reply");
    button.setAttribute("aria-expanded", String(!open));
    if (open) { open.remove(); return; }
    const box = row.createDiv({ cls: "pdx-reply" });
    const area = box.createEl("textarea", { attr: { rows: 3, placeholder: t("replyHint"), "aria-label": t("reply") } });
    area.value = this.drafts.get(d.raw) || "";
    const foot = box.createDiv({ cls: "pdx-reply-foot" });
    foot.createSpan({ text: t("replyNote") });
    const send = foot.createEl("button", { cls: "mod-cta", text: t("send"), attr: { type: "button" } });
    send.disabled = !area.value.trim();
    area.oninput = () => {
      send.disabled = !area.value.trim();
      if (send.disabled) this.drafts.delete(d.raw); else this.drafts.set(d.raw, area.value);
    };
    send.onclick = async () => {
      send.disabled = true;
      if (!await this.plugin.edit(this.cfg.decisions, (s) => replyDecision(s, d, area.value), t("replied"))) { send.disabled = false; return; }
      this.drafts.delete(d.raw);
      await this.draw();
    };
    area.onkeydown = (e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && !e.isComposing) { e.preventDefault(); send.click(); } };
    if (focus) area.focus();
  }
  onClose() { this.contentEl.empty(); this.plugin.refresh(); }
}

class ReportModal extends Modal {
  constructor(plugin, folder) { super(plugin.app); this.plugin = plugin; this.folder = folder; this.days = 7; }
  async onOpen() {
    this.modalEl.addClass("pdx-wide");
    this.contentEl.addClass("pdx", "pdx-modal");
    const { items, shelf } = await this.plugin.overview();
    this.rows = this.folder ? [...items, ...shelf].filter((x) => x.cfg.folder === this.folder) : items;
    this.titleEl.setText(t("reportFor", { name: this.folder && this.rows[0] ? this.rows[0].cfg.title : t("allOf") }));
    this.draw();
  }
  draw() {
    const c = this.contentEl;
    c.empty();
    const seg = c.createDiv({ cls: "pdx-seg" });
    for (const [n, label] of [[1, t("today")], [7, t("last7")], [30, t("last30")]]) {
      const b = seg.createEl("button", { text: label, cls: n === this.days ? "is-active" : "", attr: { type: "button", "aria-pressed": String(n === this.days) } });
      b.onclick = () => { this.days = n; this.draw(); };
    }
    const area = c.createEl("textarea", { cls: "pdx-report", attr: { rows: 18, "aria-label": t("report"), spellcheck: "false" } });
    area.value = reportText(this.rows.map((x) => ({ title: x.cfg.title, sum: x.sum, work: x.hours, commits: x.commits, log: [{ entries: x.log }], yours: x.yours })), isoOf(addDays(new Date(), 1 - this.days)), todayISO());
    const foot = c.createDiv({ cls: "pdx-actions" });
    const act = (label, cls, fn) => { foot.createEl("button", { text: label, cls, attr: { type: "button" } }).onclick = fn; };
    act(t("copy"), "mod-cta", () => this.plugin.copy(area.value, t("copiedPlain")));
    act(t("saveNote"), "", async () => {
      const folder = this.folder || (await this.plugin.projectsRoot()), vault = this.app.vault;
      let p = `${folder}/${t("report")} ${todayISO()}.md`;
      for (let i = 2; vault.getAbstractFileByPath(p); i++) p = `${folder}/${t("report")} ${todayISO()} (${i}).md`;
      await vault.create(p, area.value);
      this.close();
      new Notice(t("savedAs", { f: p }));
      this.app.workspace.openLinkText(p, "", "tab");
    });
  }
  onClose() { this.contentEl.empty(); }
}

/** Asked when the timer ran so long that it may have been forgotten. */
class TimerModal extends Modal {
  constructor(plugin, sec, done) { super(plugin.app); this.sec = sec; this.done = done; this.v = Math.round(sec / 60); }
  onOpen() {
    this.titleEl.setText(t("stopTimer"));
    const c = this.contentEl;
    c.addClass("pdx-modal");
    c.createEl("p", { text: t("timerAsk", { v: duration(this.sec) }) });
    new Setting(c).setName(t("minutes")).addText((x) => { x.inputEl.type = "number"; x.inputEl.min = "0"; x.setValue(String(this.v)).onChange((v) => (this.v = v)); window.setTimeout(() => x.inputEl.select(), 0); });
    const save = () => { this.close(); this.done(Math.max(0, Math.min(this.sec, (parseFloat(this.v) || 0) * 60))); };
    new Setting(c).addButton((b) => b.setButtonText(t("discard")).onClick(() => { this.close(); this.done(0); })).addButton((b) => b.setButtonText(t("save")).setCta().onClick(save));
    this.scope.register([], "Enter", () => { save(); return false; });
  }
  onClose() { this.contentEl.empty(); }
}

class KeysModal extends Modal {
  onOpen() {
    this.titleEl.setText(t("shortcuts"));
    const table = this.contentEl.createEl("table", { cls: "pdx-keys" });
    for (const line of t("keys").split("~")) { const [k, what] = line.split("|"), tr = table.createEl("tr"); tr.createEl("td").createEl("kbd", { text: k }); tr.createEl("td", { text: what }); }
  }
  onClose() { this.contentEl.empty(); }
}

class SearchModal extends FuzzySuggestModal {
  constructor(plugin, items) { super(plugin.app); this.plugin = plugin; this.list = items; this.limit = 40; this.setPlaceholder(t("searchHint")); }
  getItems() { return this.list; }
  getItemText(x) { return `${plain(x.n.raw)} ${x.cfg.title}`; }
  renderSuggestion(m, el) {
    const { n, cfg } = m.item;
    el.addClass("pdx-found");
    el.createDiv({ cls: n.done ? "is-done" : "", text: rowLabel(n.label) });
    el.createEl("small", { text: [cfg.title, calm(n.lane.title), n.done && t("done")].filter(Boolean).join(" · ") });
  }
  onChooseItem(x) { this.plugin.openTask(x.cfg.desk, x.n.key); }
}

class QuickAddModal extends Modal {
  constructor(plugin, folder) { super(plugin.app); this.plugin = plugin; this.folder = folder || plugin.lastFolder; this.text = ""; }
  async onOpen() {
    this.titleEl.setText(t("quickAdd"));
    const c = this.contentEl;
    c.addClass("pdx-modal");
    const { items } = await this.plugin.overview();
    if (!items.length) { c.createDiv({ cls: "pdx-muted", text: t("noProjects") }); return; }
    const cfgs = items.map((x) => x.cfg);
    if (!cfgs.some((x) => x.folder === this.folder)) this.folder = cfgs[0].folder;
    new Setting(c).setName(t("taskText")).addText((x) => { x.onChange((v) => (this.text = v)); window.setTimeout(() => x.inputEl.focus(), 0); });
    let lanes;
    const fill = async () => {
      this.cfg = cfgs.find((x) => x.folder === this.folder);
      const all = parseBoard((await this.plugin.read(this.cfg.kanban)) || "").filter((l) => l.kind !== "done");
      lanes.selectEl.empty();
      for (const l of all) lanes.addOption(l.name, calm(l.title));
      this.lane = (all[0] || {}).name;
      if (this.lane) lanes.setValue(this.lane);
    };
    new Setting(c).setName(t("project")).addDropdown((d) => { for (const x of cfgs) d.addOption(x.folder, x.title); d.setValue(this.folder).onChange((v) => { this.folder = v; fill(); }); });
    new Setting(c).setName(t("lane")).addDropdown((d) => { lanes = d; d.onChange((v) => (this.lane = v)); });
    await fill();
    new Setting(c).addButton((b) => b.setButtonText(t("addTask")).setCta().onClick(() => this.save()));
    this.scope.register([], "Enter", () => { this.save(); return false; });
  }
  async save() {
    const file = this.cfg && this.app.vault.getAbstractFileByPath(this.cfg.kanban);
    if (!this.text.trim()) { new Notice(t("empty")); return; }
    if (!file || !this.lane) { new Notice(t("noKanban")); return; }
    try { await this.app.vault.process(file, (s) => addRoot(s, this.lane, this.text)); } catch (err) { new Notice(err.message || String(err)); return; }
    this.plugin.lastFolder = this.folder;
    new Notice(`${this.cfg.title}: ${oneLine(this.text)}`);
    this.close();
    this.plugin.refresh();
  }
  onClose() { this.contentEl.empty(); }
}

/* ---------------- New project ---------------- */

class NewProjectModal extends Modal {
  constructor(plugin) { super(plugin.app); this.plugin = plugin; this.v = { name: "", goal: "", repo: "", end: "", root: null }; }
  async onOpen() {
    this.v.root = await this.plugin.projectsRoot();
    this.titleEl.setText(t("newProject"));
    const c = this.contentEl;
    c.addClass("pdx-modal");
    new Setting(c).setName(t("name")).addText((x) => { x.onChange((v) => (this.v.name = v)); window.setTimeout(() => x.inputEl.focus(), 0); });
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
    await this.plugin.openProject(`${folder}/${FILES[LANG === "tr" ? "tr" : "en"].desk}`);
  }
  onClose() { this.contentEl.empty(); }
}

/* ---------------- Plugin ---------------- */

const DEFAULT_SETTINGS = { language: "auto", root: "", hours: true, sessions: "", order: [], shelf: [] };

class ProjectDashboardPlugin extends Plugin {
  async onload() {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
    this.setLanguage();
    this.store = { v: 1, roots: "", files: {} };
    this.perDay = new Map();
    this.logged = new Map(); // folder: hours written by hand, per day
    await this.loadHours();

    // On Escape Obsidian jumps to the last note tab. In our pages the key only closes what is open in the page, so by the time it gets here it is done.
    this.registerDomEvent(document, "keydown", (e) => {
      const leaf = this.app.workspace.activeLeaf;
      if (!leaf || ![VIEW_PROJECT, VIEW_LIST].includes(leaf.view.getViewType())) return;
      if (e.key === "Escape") e.preventDefault(); else this.shortcut(e, leaf.view);
    });
    this.undos = []; // { path, before, after }
    this.clock = this.addStatusBarItem();
    this.clock.addClass("mod-clickable", "pdx-clock");
    this.clock.onclick = () => this.toggleTimer();
    this.drawClock();
    this.registerInterval(window.setInterval(() => this.drawClock(), 20e3));
    for (const v of [VIEW_PROJECT, LEGACY_PROJECT]) this.registerView(v, (leaf) => new ProjectView(leaf, this));
    for (const v of [VIEW_LIST, LEGACY_LIST]) this.registerView(v, (leaf) => new ProjectListView(leaf, this));
    this.addRibbonIcon("layout-dashboard", t("projects"), () => this.openList());
    this.addCommand({ id: "open-projects", name: t("projects"), callback: () => this.openList() });
    this.addCommand({ id: "new-project", name: t("newProject"), callback: () => new NewProjectModal(this).open() });
    this.addCommand({ id: "add-task", name: t("quickAdd"), callback: () => new QuickAddModal(this).open() });
    this.addCommand({ id: "search-tasks", name: t("searchAll"), callback: () => this.search() });
    this.addCommand({ id: "report", name: t("report"), callback: async () => new ReportModal(this, (await this.currentProject())?.folder || null).open() });
    this.addCommand({ id: "toggle-timer", name: `${t("startTimer")} / ${t("stopTimer")}`, callback: async () => { const p = await this.currentProject(); if (this.store.timer || p) this.toggleTimer(this.store.timer ? null : p); else this.openList(); } });
    this.addCommand({
      id: "open-current-project", name: t("openThis"),
      callback: async () => {
        const p = await this.currentProject();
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
        for (const x of (await this.overview()).items) projectCard(el, x, () => this.openProject(x.cfg.desk));
      });
    }

    const refresh = debounce(() => this.refresh(), 60, false); // does not start over: while Claude keeps writing, the page keeps up
    const mine = /(^|\/)(Kanban|Worklog|İş Defteri|Desk|Masa|Decisions|Kararlar|Earlier Work|Eski İşler)\.md$/;
    this.registerEvent(this.app.vault.on("modify", (f) => { if (mine.test(f.path)) refresh(); }));
    this.app.workspace.onLayoutReady(() => {
      for (const ev of ["create", "delete", "rename"]) this.registerEvent(this.app.vault.on(ev, (f) => { if (mine.test(f.path)) refresh(); }));
      window.setTimeout(() => this.measure(), 4000);
    });
    this.registerInterval(window.setInterval(async () => { // Obsidian can miss a change made by another program
      if (activeDocument.hidden || !this.views().some((v) => v.containerEl.isShown())) return;
      if (!this.known) await this.projects();
      if (this.stamps() !== this.stamp) this.refresh();
    }, 1000));
    this.registerInterval(window.setInterval(() => this.measure(), 5 * 60e3));
    this.registerInterval(window.setInterval(() => { if (this.views().some((v) => v.containerEl.isShown()) && !activeDocument.hidden) this.measure(); }, 60e3));
  }

  get base() { return this.app.vault.adapter.getBasePath(); }
  async copy(text, say) { await navigator.clipboard.writeText(text); new Notice(say); }
  async currentProject() {
    const view = this.app.workspace.activeLeaf && this.app.workspace.activeLeaf.view, f = this.app.workspace.getActiveFile();
    if (view && view.getViewType() === VIEW_PROJECT && view.cfg) return view.cfg;
    return (f && (await this.projects()).find((x) => f.path.startsWith(`${x.folder}/`))) || null;
  }

  /** Single keys, while one of our pages is open and nobody is typing. */
  shortcut(e, view) {
    const el = e.target;
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || view.editing || (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) && el.type !== "checkbox")) || activeDocument.querySelector(".modal-container, .menu")) return;
    const one = view.getViewType() === VIEW_PROJECT && view.cfg ? view : null;
    const tab = { 1: "home", 2: "tasks", 3: "log" }[e.key];
    const run = e.key === "/" ? () => { const s = one && one.tab === "tasks" && one.contentEl.querySelector(".pdx-search"); if (s) s.focus(); else this.search(); }
      : e.key === "n" ? () => new QuickAddModal(this, one && one.cfg.folder).open()
        : e.key === "r" ? () => new ReportModal(this, one && one.cfg.folder).open()
          : e.key === "?" ? () => new KeysModal(this.app).open()
            : e.key === "t" && one && this.settings.hours ? () => this.toggleTimer(one.cfg)
              : tab && one ? () => one.goTab(tab) : null;
    if (run) { e.preventDefault(); run(); }
  }

  async search() {
    const { items, shelf } = await this.overview();
    const all = [...items, ...shelf].flatMap((x) => x.nodes.map((n) => ({ n, cfg: x.cfg })));
    new SearchModal(this, [...all.filter((x) => !x.n.done), ...all.filter((x) => x.n.done)]).open();
  }

  /* ---- Editing ---- */

  /** Applies a text edit to a note. With `say`, a notice offers to take it back. Returns false when it was refused. */
  async edit(p, fn, say) {
    const file = this.app.vault.getAbstractFileByPath(p);
    try {
      let before, after;
      await this.app.vault.process(file, (s) => { before = s; return (after = fn(s)); });
      if (before === after) return true;
      const step = { path: p, before, after };
      this.undos.push(step);
      if (this.undos.length > 30) this.undos.shift();
      if (say) {
        const note = new Notice("", 6000), el = note.noticeEl || note.messageEl;
        el.createSpan({ text: `${say} ` });
        el.createEl("a", { cls: "pdx-undo", text: t("undo") }).onclick = async () => { note.hide(); await this.undo(null, step); this.refresh(); };
      }
      return true;
    } catch (err) { new Notice(err.message || String(err)); return false; }
  }

  /** Takes back the last change of a project, or one certain change. */
  async undo(folder, step) {
    const last = step ? this.undos.find((u) => u === step) : [...this.undos].reverse().find((u) => u.path.startsWith(`${folder}/`));
    if (!last) { new Notice(t("nothingToUndo")); return; }
    this.undos.remove(last);
    try {
      await this.app.vault.process(this.app.vault.getAbstractFileByPath(last.path), (s) => { if (s !== last.after) throw new BoardChanged(t("undoStale")); return last.before; });
      new Notice(t("undone"));
    } catch (err) { this.undos = this.undos.filter((u) => u.path !== last.path); new Notice(err.message || String(err)); }
  }

  /* ---- The timer ---- */

  timing(folder) { return !!this.store.timer && this.store.timer.key === folder; }
  timerItem(cfg) { const on = this.timing(cfg.folder); return this.settings.hours && { title: on ? t("stopTimer") : t("startTimer"), icon: on ? "circle-stop" : "timer", run: () => this.toggleTimer(cfg) }; }
  drawClock() {
    const on = this.store.timer;
    this.clock.toggle(!!on);
    if (!on) return;
    const min = Math.floor((Date.now() / 1000 - on.at) / 60);
    this.clock.empty();
    setIcon(this.clock.createSpan({ cls: "status-bar-item-icon" }), "timer");
    this.clock.createSpan({ text: ` ${on.title} ${Math.floor(min / 60)}:${pad(min % 60)}` });
    this.clock.setAttribute("aria-label", t("stopTimer"));
    this.clock.setAttribute("data-tooltip-position", "top");
  }
  /** Starts the timer of a project; a timer that is running stops first. */
  async toggleTimer(cfg) {
    const on = this.store.timer, now = Math.floor(Date.now() / 1000);
    if (on) {
      const sec = now - on.at;
      const kept = sec > 3 * 3600 ? await new Promise((done) => { const m = new TimerModal(this, sec, done), close = m.onClose.bind(m); m.onClose = () => { close(); window.setTimeout(() => done(null), 0); }; m.open(); }) : sec;
      if (kept === null || this.store.timer !== on) return; // closed without an answer: it goes on
      this.store.timer = null;
      if (kept >= 60) {
        const all = this.store.manual || (this.store.manual = {});
        (all[on.key] || (all[on.key] = [])).push([on.at, Math.round(on.at + kept)]);
        new Notice(t("timerAdded", { name: on.title, v: duration(kept) }));
      } else new Notice(t("timerShort"));
    }
    if (cfg && !(on && on.key === cfg.folder)) { this.store.timer = { key: cfg.folder, title: cfg.title, at: now }; new Notice(t("timerOn", { name: cfg.title })); }
    await this.saveHours();
    this.drawClock();
    while (this.measuring) await new Promise((r) => window.setTimeout(r, 50)); // a count that is under way would miss it
    this.traced = 0;
    await this.measure();
    this.refresh();
  }

  setLanguage() {
    const own = String(window.localStorage.getItem("language") || "en"); // Obsidian's: "de", "pt-BR", "zh"; "zh-TW" is another script
    LANG = [this.settings.language, own === "zh-TW" ? "en" : own.slice(0, 2)].find((l) => LANGUAGES[l]) || "en";
  }
  async saveSettings() { await this.saveData(this.settings); this.setLanguage(); this.refresh(); }

  /* ---- Files ---- */

  async read(p) {
    const f = this.app.vault.getAbstractFileByPath(p);
    if (!(f instanceof TFile)) return null;
    try { return await this.app.vault.read(f); } catch (_) { return null; } // from the disk, because the cache can be one change behind; the file may just have been deleted
  }
  /** When each note of the projects last changed, as one text. */
  stamps() {
    const all = [];
    for (const p of this.known || []) { try { all.push(fs.statSync(path.join(this.base, p)).mtimeMs); } catch (_) { all.push(0); } }
    for (const folder of this.folders || []) all.push(this.doing(folder) || "");
    return all.join(" ");
  }

  buildConfig(desk, b) {
    const folder = desk.includes("/") ? desk.slice(0, desk.lastIndexOf("/")) : "";
    const at = (n) => (folder ? `${folder}/${n}` : n);
    const there = (names) => names.map(at).find((p) => this.app.vault.getAbstractFileByPath(p) instanceof TFile) || at(names[0]);
    const worklog = there(WORKLOG_FILES), decisions = there(DECISION_FILES);
    const logged = parseLogged(b.logged);
    this.logged.set(folder, logged);
    return {
      logged, desk, folder, worklog, decisions, earlier: there(EARLIER_FILES), kanban: at("Kanban.md"), title: b.title || folder.split("/").pop() || t("project"), subtitle: b.subtitle || "",
      repo: expandHome(b.repo).replace(/[\\/]+$/, ""), start: b.start || todayISO(), extra: Math.max(0, parseFloat(String(b.extra || "").replace(",", ".")) || 0), end: b.end || "", measures: b.measure ? [b.measure] : ["Status", "Durum tablosu"],
    };
  }

  async projects() {
    const out = [];
    for (const f of this.app.vault.getMarkdownFiles()) {
      if (!DESK_FILES.includes(f.name)) continue;
      const b = parseDeskBlock(await this.app.vault.cachedRead(f));
      if (b) out.push(this.buildConfig(f.path, b));
    }
    this.known = out.flatMap((c) => [c.desk, c.kanban, c.worklog, c.decisions, c.earlier]);
    this.folders = out.map((c) => c.folder);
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
    const [board, worklog, commits, decisions, older] = await Promise.all([this.read(cfg.kanban), this.read(cfg.worklog), commitDays(cfg.repo), this.read(cfg.decisions), this.read(cfg.earlier)]);
    const lanes = parseBoard(board || ""), nodes = allNodes(lanes), log = parseWorklog(worklog), earlier = parseWorklog(older), sum = summarize(lanes);
    const hours = this.settings.hours ? this.work(cfg.folder) : null, claude = this.settings.hours ? this.hours(cfg.folder) : null;
    const last = [...Object.keys(commits || {}), ...Object.keys(hours || {}), ...entriesByDay(log).map((d) => d[0])].filter(Boolean).sort().pop();
    return { cfg, nodes, commits, log: log.flatMap((g) => g.entries), decisions: parseDecisions(decisions), yours: yoursOf(nodes), today: nodes.filter((n) => n.today && !n.done && n.lane.kind !== "parked"), live: this.live(cfg.folder), sum, tally: { ...workDone(log, earlier, sum), first: firstDayOf(log, earlier) }, hours, claude, last: last || "", idle: last ? Math.max(0, dayDiff(last, todayISO())) : null };
  }
  /** Projects in your order; without one, the one worked on last comes first. Returns { items, shelf }. */
  async overview() {
    const all = await Promise.all((await this.projects()).map((p) => this.cardData(p)));
    const place = (x) => this.settings.order.indexOf(x.cfg.folder);
    all.sort((a, b) => place(a) - place(b) || b.last.localeCompare(a.last) || a.cfg.title.localeCompare(b.cfg.title, LANG));
    const away = (x) => this.settings.shelf.includes(x.cfg.folder);
    return { items: all.filter((x) => !away(x)), shelf: all.filter(away) };
  }

  /* ---- Hours ---- */

  get hoursPath() { return `${this.manifest.dir}/hours.json`; }
  async loadHours() {
    try {
      const s = JSON.parse(await this.app.vault.adapter.read(this.hoursPath));
      if (s && s.v === 1 && s.files) this.store = s;
    } catch (_) { /* first run */ }
  }
  saveHours() { return this.app.vault.adapter.write(this.hoursPath, JSON.stringify(this.store)); }
  /** The task Claude has started in this project, from the state that desk.py keeps. */
  doing(key) {
    const root = process.env.PROJECT_DESK_STATE || path.join(process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), ".claude"), "project-desk"), here = path.join(this.base, key).normalize("NFC");
    let best = null;
    try {
      for (const name of fs.readdirSync(path.join(root, "sessions"))) {
        const file = path.join(root, "sessions", name), at = name.endsWith(".json") ? fs.statSync(file).mtimeMs : 0;
        if (Date.now() - at > 15 * 60e3 || (best && best.at > at)) continue;
        const desks = JSON.parse(fs.readFileSync(file, "utf8")).desks || {}, mine = Object.keys(desks).find((d) => d.normalize("NFC") === here);
        if (mine && desks[mine].task) best = { at, task: desks[mine].task };
      }
    } catch (_) { /* no desk.py on this computer */ }
    return best && best.task;
  }
  /** Claude touched this project in the last minutes. */
  live(key) { const since = Date.now() / 1000 - 300; return this.settings.hours && Object.values(this.store.files).some((f) => f.last > since && f.sp[key] && f.sp[key].some((x) => x[1] > since)); }
  hours(key) {
    if (!this.perDay.has(key)) {
      const est = this.store.est;
      this.perDay.set(key, { ...(est ? (key === null ? est.all : est.keys[key]) : {}), ...hoursPerDay(this.store, key) });
    }
    return this.perDay.get(key);
  }
  /** Seconds of work per day, yours and Claude's together. */
  work(key) {
    const w = this.store.work, days = (w && (key === null ? w.all : w.keys[key])) || {};
    return (key === null ? [...this.logged.values()] : [this.logged.get(key)]).reduce((a, l) => (l && Object.keys(l).length ? withLogged(a, l) : a), days);
  }
  /** Days before this one are an estimate. */
  guessedBefore() { return this.store.est ? this.store.est.before : null; }
  async measure() {
    if (!this.settings.hours || this.measuring) return;
    const projects = (await this.projects()).map((p) => ({ key: p.folder, folder: p.folder, repo: p.repo, title: p.title, start: p.start, notes: path.join(this.base, p.folder) }));
    if (!projects.length) return;
    this.measuring = true;
    const alive = () => projects.filter((p) => this.live(p.key)).map((p) => p.key).join(), was = alive();
    let news = false;
    try {
      const dir = expandHome(this.settings.sessions) || path.join(process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), ".claude"), "projects");
      news = await scanTranscripts(dir, projects, this.base, this.store);
      if (news) this.perDay.clear();
      this.late = this.late || news;
      const age = Date.now() - (this.traced || 0);
      if (!this.traced || age > 10 * 60e3 || (this.late && age > 4 * 60e3)) { // messages and commits are read less often than sessions
        await this.trace(path.join(path.dirname(dir), "history.jsonl"), projects);
        await this.recordProgress(projects);
        this.traced = Date.now();
        this.late = false; news = true;
        this.perDay.clear();
        await this.saveHours();
      }
    } catch (err) { console.error("Project Dashboard: hours", err); } finally { this.measuring = false; }
    if (news || alive() !== was) this.refresh();
  }

  /** Remembers how many tasks are done each day; the first time, the git history of the notes fills in the last weeks. */
  async recordProgress(projects) {
    const all = this.store.progress || (this.store.progress = {}), old = isoOf(addDays(new Date(), -120));
    for (const p of projects) {
      if (!all[p.key]) all[p.key] = await boardHistory(path.join(this.base, p.folder));
      const board = await this.read(p.folder ? `${p.folder}/Kanban.md` : "Kanban.md");
      if (board === null) continue;
      const sum = summarize(parseBoard(board));
      all[p.key][todayISO()] = [sum.done, sum.total];
      for (const d in all[p.key]) if (d < old) delete all[p.key][d];
    }
  }

  /** Everything that comes from messages and commits: the estimate of Claude's older days, and the work hours. */
  async trace(historyFile, projects) {
    const [prompts, traces] = await Promise.all([readHistory(historyFile), commitTimes(projects)]);
    const commits = traces.filter((c) => !c.plan);
    const named = projects.map((p) => {
      const first = commits.reduce((a, c) => (c.key === p.key && c.at < a ? c.at : a), Infinity);
      const start = Date.parse(p.start) / 1000 || Infinity;
      return { key: p.key, since: Math.min(first, start), names: [p.title.replace(/ v\d+$/, ""), path.basename(p.folder), p.repo ? path.basename(p.repo) : ""] };
    });
    if (prompts.length && this.store.estRoots !== this.store.roots) {
      this.store.est = estimateOlder(prompts, commits, named, this.store);
      this.store.estRoots = this.store.roots;
    }
    const before = this.store.est ? Date.parse(`${this.store.est.before}T00:00`) / 1000 : Infinity;
    const claude = guessSpans(prompts, commits, named);
    for (const k in claude) claude[k] = claude[k].filter((x) => x[0] < before);
    for (const f of Object.values(this.store.files)) for (const k in f.sp) (claude[k] || (claude[k] = [])).push(...f.sp[k]);
    for (const k in this.store.manual || {}) (claude[k] || (claude[k] = [])).push(...this.store.manual[k]);
    const work = workSpans(claude, traces), copy = (list) => list.map((x) => [...x]);
    this.store.work = {
      all: perDay(projects.flatMap((p) => copy(work[p.key] || []))),
      keys: Object.fromEntries(projects.map((p) => [p.key, perDay(copy(work[p.key] || []))])),
    };
  }

  /* ---- Windows ---- */

  views() { return [VIEW_PROJECT, LEGACY_PROJECT, VIEW_LIST, LEGACY_LIST].flatMap((type) => this.app.workspace.getLeavesOfType(type)).map((l) => l.view).filter((v) => v.draw); }
  refresh() { this.stamp = this.stamps(); for (const v of this.views()) v.draw(); }
  async openTask(desk, key) { const view = await this.openProject(desk); if (view && view.showTask) await view.showTask(key); }
  async openList() {
    const ws = this.app.workspace;
    const leaf = ws.getLeavesOfType(VIEW_LIST)[0] || ws.getLeaf("tab");
    if (leaf.view.getViewType() !== VIEW_LIST) await leaf.setViewState({ type: VIEW_LIST, active: true });
    ws.setActiveLeaf(leaf, { focus: true });
    ws.revealLeaf(leaf);
  }
  async openProject(desk) {
    const ws = this.app.workspace;
    const open = [VIEW_PROJECT, LEGACY_PROJECT].flatMap((v) => ws.getLeavesOfType(v)).find((l) => l.view.desk === desk);
    const leaf = open || ws.getLeaf("tab");
    if (!open) await leaf.setViewState({ type: VIEW_PROJECT, active: true, state: { desk } });
    ws.setActiveLeaf(leaf, { focus: true });
    ws.revealLeaf(leaf);
    return leaf.view;
  }
}

class ProjectDashboardSettings extends PluginSettingTab {
  constructor(app, plugin) { super(app, plugin); this.plugin = plugin; }
  async display() {
    const el = this.containerEl, p = this.plugin, s = p.settings;
    el.empty();
    new Setting(el).setName(t("language")).addDropdown((d) => d.addOption("auto", t("auto")).addOptions(LANGUAGES).setValue(s.language)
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
module.exports.core = { TEXT, LANGUAGES, MONTHS, MONTHS_LONG, headingDate, laneKind, parseBoard, summarize, allNodes, setChecked, addChild, addRoot, editTask, notesText, bodyText, parseWorklog, entriesByDay, brief, entryTitle, workDone, counted, parseDeskBlock, projectMatcher, feedLine, scanTranscripts, hoursPerDay, guessSpans, workSpans, commitTimes, readHistory, perDay, estimateOlder, moveTask, nudgeTask, removeTask, setUrgent, setToday, editMany, topOf, promptForMany, parseDecisions, approveDecision, replyDecision, pace, reportText, excerpt, setTargetDate, setDeskKey, parseLogged, loggedText, withLogged, gridSize, promptFor, deskFiles };
