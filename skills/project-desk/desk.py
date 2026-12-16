#!/usr/bin/env python3
"""Reads and writes a project desk, and makes sure no piece of work goes unrecorded.

  desk.py status                         where the project stands, what is next, what is not written down yet
  desk.py add [--under TASK|--lane LANE] [--start]        tasks from stdin, as an indented Markdown list
  desk.py start TASK                     the task you work on now; prints its plan
  desk.py note TASK                      text from stdin goes into the task's details
  desk.py done [TASK]                    ticks it, with commit and worklog entry; text from stdin: what, why, how checked
  desk.py did [TITLE] [--under TASK]     finished work, on the board or not. Without TITLE: a list on stdin, one line per piece of
                                         work, "- Title (file1, file2): what changed, how it was checked"
  desk.py log [TITLE]                    only a worklog entry (a release, a finding, a correction)
  desk.py reopen TASK
  desk.py decide DECISION [--by user]    the reason from stdin; without --by user it waits for the user's OK
  desk.py answered DECISION              the user's reply to a decision is dealt with
  desk.py later IDEA
  desk.py check                          looks for mistakes and for commits nobody wrote down
  desk.py report [--since YYYY-MM-DD]    commits, files, lines and tasks, measured
  desk.py desks                          every desk on this computer
  desk.py guard [on|off]                 the hook that asks for work that is not written down

TASK is the start of its title, or "Parent > Child". --desk NAME picks a desk; otherwise it follows the folder you are in
or the project you worked on last. Text comes from stdin, so quotes and backticks are safe:

  desk.py done "Share link" <<'EOF'
  A guest opens a recipe without an account. Checked: share.spec.ts 4/4, and by hand on a phone-sized screen.
  EOF

The changed files and new commits are added to the entry. --files a.js b.js (after the title) names them when several pieces
of work are written down one by one.

`desk.py hook` is what Claude Code calls (see hooks/hooks.json). It never blocks a tool, and it is silent in projects
without a desk.
"""
import argparse
import contextlib
import datetime as dt
import json
import os
import re
import subprocess
import sys
import threading
import time
import traceback
import unicodedata

DESK_FILES = ("Desk.md", "Masa.md")
FILES = {"kanban": ("Kanban.md",), "worklog": ("Worklog.md", "İş Defteri.md"), "decisions": ("Decisions.md", "Kararlar.md"),
         "later": ("Later.md", "Sonrası.md"), "earlier": ("Earlier Work.md", "Eski İşler.md")}
KEYS = {"baslik": "title", "alt": "subtitle", "baslangic": "start", "bitis": "end"}
MONTHS_TR = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"]
MONTHS_MORE = [x.split() for x in (          # headings the user writes in another language of the dashboard
    "Januar Februar März April Mai Juni Juli August September Oktober November Dezember",
    "enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre",
    "janvier février mars avril mai juin juillet août septembre octobre novembre décembre",
    "janeiro fevereiro março abril maio junho julho agosto setembro outubro novembro dezembro")]
MONTHS_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
MAX_ASKS = 2          # how often the Stop hook sends Claude back before it writes the entry itself
STALE = 12 * 3600     # unrecorded work of a session that was silent for this long is written down by the next one
FORGET = 30 * 86400
QUICK = 4            # up to this many changed files count as a quick fix, which needs no plan
TITLE, ENTRY = 60, 400  # longest title the dashboard shows whole, longest comfortable entry
SKIP_DIRS = {"node_modules", "__pycache__", "dist", "build", "target", "vendor"}


class DeskError(Exception):
    pass


def claude_dir():
    return os.environ.get("CLAUDE_CONFIG_DIR") or os.path.join(os.path.expanduser("~"), ".claude")


def home_dir():
    if os.environ.get("PROJECT_DESK_STATE"):
        return os.path.abspath(os.environ["PROJECT_DESK_STATE"])
    return os.path.join(claude_dir(), "project-desk")


# ---------------- Files ----------------

def read(path):
    with open(path, encoding="utf-8-sig", newline="") as f:
        return f.read()


@contextlib.contextmanager
def locked(name, wait=10.0):
    """One writer at a time; a lock older than a minute was left behind by a crash."""
    folder = os.path.join(home_dir(), "locks")
    os.makedirs(folder, exist_ok=True)
    path = os.path.join(folder, re.sub(r"[^\w.-]", "_", name)[-150:])
    until = time.time() + wait
    while True:
        try:
            os.close(os.open(path, os.O_CREAT | os.O_EXCL | os.O_WRONLY))
            break
        except FileExistsError:
            with contextlib.suppress(OSError):
                if time.time() - os.path.getmtime(path) > 60:
                    os.unlink(path)
                    continue
            if time.time() > until:
                raise DeskError("another desk.py is still writing; try again") from None
            time.sleep(0.03)
    try:
        yield
    finally:
        with contextlib.suppress(OSError):
            os.unlink(path)


def change(path, fn):
    """Rewrites a note: fn gets and returns text with \\n line ends. The old text is kept as a backup."""
    old = read(path)
    crlf = "\r\n" in old
    new = fn(old.replace("\r\n", "\n"))
    if crlf:
        new = new.replace("\n", "\r\n")
    if new == old:
        return
    folder = os.path.join(home_dir(), "backup")
    os.makedirs(folder, exist_ok=True)
    with open(os.path.join(folder, re.sub(r"[^\w.-]", "_", path)[-180:]), "w", encoding="utf-8", newline="") as f:
        f.write(old)
    with open(path, "w", encoding="utf-8", newline="") as f:
        f.write(new)


def norm(path):
    return unicodedata.normalize("NFC", os.path.realpath(os.path.expanduser(path)))


def inside(path, folder):
    return path == folder or path.startswith(folder.rstrip(os.sep) + os.sep)


def fold(s):
    """For comparing titles: case, dotted and dotless i, quotes and spaces do not matter."""
    s = unicodedata.normalize("NFC", s).replace("İ", "i").replace("I", "i").replace("ı", "i").lower()
    return re.sub(r"\s+", " ", re.sub(r"[*`\"'’“”]", "", s)).strip(" :.")


# ---------------- The board (the same rules as the dashboard's parser) ----------------

TASK = re.compile(r"^([ \t]*)[-*+] \[(.)\]\s+(.*)$")
DONE_WHEN = re.compile(r"^\*\*(?:Done when|Bitti ölçüsü):?\*\*:?", re.I)
GROUP = re.compile(r"^\*\*([^\W\d_]) · ([^*]+)\*\*")
TAGS = re.compile(r"\s*#(?:urgent|acil|today|bugün)(?![\w-])", re.I)


def width(ws):
    return sum(4 if c == "\t" else 1 for c in ws)


def plain(s):
    s = re.sub(r"\[\[([^\]|]+)(?:\|([^\]]*))?\]\]", lambda m: m.group(2) or m.group(1), s or "")
    return re.sub(r"\s+", " ", re.sub(r"\*\*|~~", "", re.sub(r"`([^`]+)`", r"\1", s))).strip()


def label_of(raw):
    raw = TAGS.sub("", raw)
    m = re.match(r"^\*\*(.+?)\*\*", raw)
    if m:
        return re.sub(r"[:.]$", "", plain(m.group(1)))
    s = re.split(r" \(| — | → |; |(?<!\d)\. ", plain(raw))[0]
    return s[:88].rstrip() + "…" if len(s) > 90 else s


class Task:
    def __init__(self, line, ws, box, raw, parent, lane):
        self.line, self.ws, self.raw, self.parent, self.lane = line, ws, raw, parent, lane
        self.end, self.checked, self.children, self.notes = line + 1, box != " ", [], []
        self.label = label_of(raw)

    @property
    def open_children(self):
        return [c for c in self.children if not c.done]

    @property
    def done(self):
        return self.checked and not self.open_children

    @property
    def path(self):
        return (self.parent.path + " > " if self.parent else "") + self.label

    def own_tree(self, test):
        p = self
        while p:
            if test(p):
                return True
            p = p.parent
        return False

    @property
    def mine(self):
        """Claude can take it: nothing under it is open and nobody else has to move first."""
        return not self.done and not self.open_children and not self.own_tree(lambda t: re.search("[🔵🟡⛔]", t.raw))


class Lane:
    def __init__(self, name, line):
        self.name, self.line, self.roots, self.done_when, self.done_when_line = name, line, [], "", None
        self.title = re.sub(r"^\d+\.\s*", "", name)
        low = name.lower()
        self.kind = ("doing" if re.match(r"doing|in progress|yapılıyor|in arbeit|en curso|haciendo|en cours|em andamento|fazendo|进行中|進行中|作業中", low) else "done" if re.match(r"(done|bitti|erledigt|fertig|hecho|terminado|terminé|fait|concluído|feito|已完成|完成|完了)$", low)
                     else "parked" if re.search(r"later|parked|archive|sonrası|park|arşiv|später|archiv|más tarde|plus tard|mais tarde|arquiv|以后|稍后|归档|後で|あとで|保留", low)
                     else "category" if re.match(r"\d+\.", low) else "list")


def parse_board(text):
    lanes, lane, stack = [], None, []
    lines = text.split("\n")
    for i, line in enumerate(lines):
        if line.startswith("%% kanban:settings"):
            break
        h = re.match(r"^##\s+(.+)", line)
        if h:
            lane, stack = Lane(h.group(1).strip(), i), []
            lanes.append(lane)
            continue
        if not lane:
            continue
        m = TASK.match(line)
        if m:
            ws, box, raw = m.group(1), m.group(2), m.group(3).strip()
            depth = width(ws)
            if not depth and DONE_WHEN.match(raw):
                lane.done_when, lane.done_when_line, stack = DONE_WHEN.sub("", raw).strip(), i, []
                continue
            g = not depth and GROUP.match(raw)
            if g and g.group(1).isupper():
                stack = []
                continue
            while stack and width(stack[-1].ws) >= depth:
                stack.pop()
            parent = stack[-1] if stack else None
            task = Task(i, ws, box, raw, parent, lane)
            (parent.children if parent else lane.roots).append(task)
            stack.append(task)
            while parent:
                parent.end, parent = i + 1, parent.parent
            continue
        if not line.strip():
            continue
        ws = re.match(r"^[ \t]*", line).group(0)
        if ws and stack:
            while len(stack) > 1 and width(stack[-1].ws) >= width(ws):
                stack.pop()
            stack[-1].notes.append(i)
            p = stack[-1]
            while p:
                p.end, p = i + 1, p.parent
            continue
        stack = []
    return lanes


def all_tasks(lanes):
    def walk(ts):
        for x in ts:
            yield x
            yield from walk(x.children)
    return [x for lane in lanes for x in walk(lane.roots)]


def find_task(lanes, query, want_open=True):
    """The one task a title means. Open tasks win; more than one match is an error that lists them."""
    tasks = all_tasks(lanes)
    parts = [fold(p) for p in query.split(" > ")]

    def fits(task, how):
        if not how(fold(task.label), parts[-1]):
            return False
        p = task.parent
        for want in reversed(parts[:-1]):
            while p and not fold(p.label).startswith(want):
                p = p.parent
            if not p:
                return False
            p = p.parent
        return True

    for how in (lambda a, b: a == b, lambda a, b: a.startswith(b), lambda a, b: b in a):
        hits = [x for x in tasks if fits(x, how)]
        wanted = [x for x in hits if x.done != want_open] or hits
        if len(wanted) == 1:
            return wanted[0]
        if wanted:
            raise DeskError(f'"{query}" fits {len(wanted)} tasks; name one of them in full:\n' + "\n".join(f"  {x.path}" for x in wanted[:12]))
    near = [x.path for x in tasks if not x.done and any(w in fold(x.label) for w in parts[-1].split() if len(w) > 3)]
    raise DeskError(f'No task "{query}" on the board.' + ("\nDid you mean:\n" + "\n".join(f"  {p}" for p in near[:8]) if near else "\nSee: desk.py status"))


def set_box(line, on):
    return re.sub(r"^([ \t]*[-*+] \[).(\])", lambda m: m.group(1) + ("x" if on else " ") + m.group(2), line)


def reopen_up(lines, task):
    while task:
        if task.checked:
            lines[task.line] = re.sub(r" → ✅ \d{4}-\d{2}-\d{2}$", "", set_box(lines[task.line], False))
        task = task.parent


def tree_lines(text, ws):
    """Indented Markdown from stdin as board lines under `ws`: a list item is a task, anything else is detail of the task above."""
    out, stack = [], []
    for line in text.replace("\r\n", "\n").split("\n"):
        if not line.strip():
            continue
        depth = width(re.match(r"^[ \t]*", line).group(0))
        body = line.strip()
        m = re.match(r"^[-*+]\s+(?:\[(.)\]\s+)?(.*)$", body)
        if not m and not out:
            m = re.match(r"()(.*)", body)   # a bare first line is a task too
        if m:
            if not m.group(2).strip():
                raise DeskError("a task needs a title")
            while stack and stack[-1] >= depth:
                stack.pop()
            out.append(f"{ws}{chr(9) * len(stack)}- [ ] {bold_title(m.group(2).strip())}")
            stack.append(depth)
        else:
            out.append(f"{ws}{chr(9) * max(1, len(stack))}{body}")
    if not out:
        raise DeskError("nothing on stdin; write the tasks as a Markdown list")
    return out


def bold_title(s):
    """'Title: detail' gets its title in bold, which is what the dashboard shows as the name."""
    if s.startswith("**"):
        return s
    when = re.match(r"^([^:*]{3,100}?)[.,;]? +((?:done when|bitti ölçüsü):? .*)$", s, re.I)
    if when:
        return f"**{when.group(1)}:** {when.group(2)[0].upper()}{when.group(2)[1:]}"
    m = re.match(r"^([^:`*\[]{3,70}): +(\S.*)$", s)
    return f"**{m.group(1)}:** {m.group(2)}" if m else s


def too_long(titles, text=""):
    """The dashboard shows the title alone, on one line; a word to Claude when it will not fit or the text runs on."""
    long = [t for t in titles if len(t) > TITLE]
    if long:
        print(f'Too long for one line on the dashboard ({len(long[0])} of {TITLE} characters): "{long[0][:40]}…". Keep titles to a few plain words; the rest belongs after the colon.')
    if len(text) > ENTRY:
        print(f"That entry has {len(text)} characters. People read these at a glance: next time what changed and how it was checked, in one or two short sentences.")


def place(text, lines_for, lane_query=None, under=None):
    """Puts new lines at the end of a task's subtasks or of a lane."""
    lanes, lines = parse_board(text), text.split("\n")
    if under:
        task = find_task(lanes, under)
        new = lines_for(task.children[0].ws if task.children else task.ws + "\t")
        if any(re.match(r"^[ \t]*- \[ \]", x) for x in new):
            reopen_up(lines, task)
        at = task.end
    else:
        lane = pick_lane(lanes, lane_query)
        new = lines_for("")
        at = lane.roots[-1].end if lane.roots else (lane.line if lane.done_when_line is None else lane.done_when_line) + 1
        if at == lane.line + 1:
            new = [""] + new
        if at < len(lines) and lines[at].strip():
            new = new + [""]
    lines[at:at] = new
    return "\n".join(lines)


def pick_lane(lanes, query):
    if not lanes:
        raise DeskError("the board has no lanes (## headings)")
    if not query:
        return next((x for x in lanes if x.kind == "doing"), next((x for x in lanes if x.kind not in ("parked", "done")), lanes[0]))
    q = fold(query)
    hits = [x for x in lanes if fold(x.name) == q or fold(x.title) == q] or [x for x in lanes if fold(x.title).startswith(q)] or [x for x in lanes if q in fold(x.name)]
    if len(hits) != 1:
        raise DeskError(f'{"No" if not hits else "More than one"} lane "{query}". Lanes: ' + " · ".join(x.name for x in lanes))
    return hits[0]


# ---------------- Desks ----------------

class Desk:
    def __init__(self, folder):
        self.folder = norm(folder)
        self.file = next((os.path.join(self.folder, f) for f in DESK_FILES if os.path.exists(os.path.join(self.folder, f))), None)
        if not self.file:
            raise DeskError(f"no Desk.md in {folder}")
        self.tr = os.path.basename(self.file) == "Masa.md"
        m = re.search(r"```(?:desk|pano)\s*\n(.*?)```", read(self.file).replace("\r\n", "\n"), re.S)
        self.registered = bool(m)
        self.cfg = {}
        for line in (m.group(1) if m else "").split("\n"):
            k = re.match(r"^\s*(\w+)\s*:\s*(.*?)\s*$", line)
            if k:
                self.cfg[KEYS.get(k.group(1).lower(), k.group(1).lower())] = k.group(2)
        self.name = os.path.basename(self.folder)
        self.title = self.cfg.get("title") or self.name
        self.repo = norm(self.cfg["repo"]) if self.cfg.get("repo") else None

    def note(self, kind, must=True):
        for name in FILES[kind]:
            path = os.path.join(self.folder, name)
            if os.path.exists(path):
                return path
        if must:
            raise DeskError(f"{self.name} has no {FILES[kind][1 if self.tr and len(FILES[kind]) > 1 else 0]}")
        return None

    def say(self, en, tr):
        return tr if self.tr else en

    def board(self):
        return parse_board(read(self.note("kanban")).replace("\r\n", "\n"))

    def entries(self):
        path = self.note("worklog", must=False)
        return len(re.findall(r"^- ", read(path), re.M)) if path else 0


def desk_roots():
    """Folders that can hold desks: $DESK_ROOT, 'Desk root:' lines in CLAUDE.md, Obsidian's vaults, the vault we are in."""
    home, roots = os.path.expanduser("~"), []
    if os.environ.get("DESK_ROOT"):
        roots.append(os.environ["DESK_ROOT"])
    notes, up = [os.path.join(claude_dir(), "CLAUDE.md")], os.getcwd()
    while True:
        notes += [os.path.join(up, "CLAUDE.md"), os.path.join(up, ".claude", "CLAUDE.md")]
        if os.path.isdir(os.path.join(up, ".obsidian")):
            roots.append(up)
        if os.path.isdir(os.path.join(up, "docs", "desk")):
            roots.append(os.path.join(up, "docs", "desk"))
        parent = os.path.dirname(up)
        if parent == up:
            break
        up = parent
    for note in notes:
        with contextlib.suppress(OSError, UnicodeDecodeError):
            for m in re.finditer(r"^[\s>*-]*Desk root:\s*`?([^`\n]+?)`?\s*$", read(note), re.M | re.I):
                p = os.path.expanduser(m.group(1))
                roots.append(p if os.path.isabs(p) else os.path.join(os.path.dirname(note), p))
    for p in (".config/obsidian", "Library/Application Support/obsidian", "AppData/Roaming/obsidian",
              ".var/app/md.obsidian.Obsidian/config/obsidian", "snap/obsidian/current/.config/obsidian"):
        with contextlib.suppress(OSError, ValueError):
            with open(os.path.join(home, p, "obsidian.json"), encoding="utf-8") as f:
                roots += [v["path"] for v in json.load(f).get("vaults", {}).values() if v.get("path")]
    return list(dict.fromkeys(norm(r) for r in roots if os.path.isdir(os.path.expanduser(r))))


def load_json(path, default):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def save_json(path, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = f"{path}.{os.getpid()}.tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False)
    os.replace(tmp, path)


def registry():
    return os.path.join(home_dir(), "desks.json")


def register(folder):
    known = load_json(registry(), [])
    folder = norm(folder)
    if folder not in known:
        save_json(registry(), known + [folder])


def scan():
    """Looks for desks again and remembers where they are."""
    found = [f for f in load_json(registry(), []) if any(os.path.exists(os.path.join(f, d)) for d in DESK_FILES)]
    for root in desk_roots():
        base = root.count(os.sep)
        for folder, dirs, files in os.walk(root):
            dirs[:] = [] if folder.count(os.sep) - base >= 6 else [d for d in dirs if not d.startswith(".") and d not in SKIP_DIRS]
            if any(d in files for d in DESK_FILES):
                found.append(norm(folder))
    found = list(dict.fromkeys(found))
    if found != load_json(registry(), []):
        save_json(registry(), found)
    return load_desks(found)


def load_desks(folders=None):
    out = []
    for folder in load_json(registry(), []) if folders is None else folders:
        with contextlib.suppress(DeskError, OSError, UnicodeDecodeError):
            d = Desk(folder)
            if d.registered:
                out.append(d)
    return out


def main_checkout(path):
    """(root, main repo) of the checkout a path is in; a git worktree counts as the repo it came from."""
    p = path
    while True:
        dot = os.path.join(p, ".git")
        if os.path.isfile(dot):
            with contextlib.suppress(OSError, UnicodeDecodeError):
                m = re.match(r"gitdir:\s*(.+?)[\\/]\.git[\\/]worktrees[\\/]", read(dot))
                if m:
                    return p, norm(m.group(1))
            return p, p
        if os.path.isdir(dot):
            return p, p
        up = os.path.dirname(p)
        if up == p:
            return None, None
        p = up


def desk_for(path, desks):
    """The desk whose code a path belongs to, with the checkout it is in. Files of a desk itself are not work."""
    path = norm(path)
    if any(inside(path, d.folder) for d in desks):
        return None, None
    own = [d for d in desks if d.repo and inside(path, d.repo)]
    if own:
        d = max(own, key=lambda x: len(x.repo))
        return d, main_checkout(path)[0] or d.repo
    root, main = main_checkout(path)
    if root and main != root:
        real = os.path.join(main, os.path.relpath(path, root))
        own = [d for d in desks if d.repo and inside(norm(real), d.repo)]
        if own:
            return max(own, key=lambda x: len(x.repo)), root
    return None, None


# ---------------- What changed ----------------

def git(root, *args, limit=8):
    try:
        r = subprocess.run(["git", "-c", "core.quotepath=off", "-C", root, *args], capture_output=True, timeout=limit)
        return r.stdout.decode("utf-8", "replace") if r.returncode == 0 else None
    except (OSError, subprocess.SubprocessError):
        return None


def stamp_of(root, path):
    try:
        st = os.lstat(os.path.join(root, path))
        return [st.st_mtime_ns, st.st_size]
    except OSError:
        return [0, 0]


def snapshot(root):
    """HEAD and every file that differs from it, with time and size; None when root is not a git checkout."""
    out = git(root, "status", "--porcelain=v1", "-z", "-uall")
    if out is None:
        return None
    files, parts, i = {}, out.split("\0"), 0
    while i < len(parts):
        p = parts[i]
        i += 1
        if len(p) < 4:
            continue
        if p[0] in "RC":
            i += 1
        files[p[3:]] = stamp_of(root, p[3:])
    return {"head": (git(root, "rev-parse", "HEAD") or "").strip(), "files": files, "at": int(time.time())}


def commits_between(root, old, new):
    """Commits made since `old`: hash, subject, files. Pulled or older ones have an earlier date and do not count."""
    span = [f"{old['head']}..{new['head']}"] if old["head"] else [new["head"]]
    out = git(root, "log", "--reverse", f"--since={old['at'] - 2}", "--max-count=200", "--format=%x1e%h%x1f%ct%x1f%s", "--name-only", "-z", *span, "--") or ""
    found = []
    for block in out.split("\x1e")[1:]:
        head, _, rest = block.partition("\0")
        h, at, subject = (head.split("\x1f") + ["", ""])[:3]
        files = [f.strip("\n") for f in rest.split("\0") if f.strip("\n")]
        if files and at.isdigit() and int(at) >= old["at"] - 2:
            found.append((h, subject, files))
    return found


class Session:
    """What one Claude session changed and has not written down yet. Kept on disk, because every hook is a new process."""

    def __init__(self, sid):
        self.sid = sid or "unknown"
        self.path = os.path.join(home_dir(), "sessions", re.sub(r"[^\w-]", "_", self.sid) + ".json")
        self.data = load_json(self.path, {})
        self.data.setdefault("desks", {})

    def save(self):
        save_json(self.path, self.data)

    def of(self, desk):
        d = self.data["desks"].setdefault(desk.folder, {})
        for k, v in (("base", {}), ("files", {}), ("commits", {}), ("recorded", []), ("claims", {}), ("past", {}), ("task", None), ("entries", desk.entries())):
            d.setdefault(k, v)
        return d

    def rel(self, desk, root, path):
        return path if root == desk.repo or not desk.repo else f"{os.path.basename(root)}:{path}"

    def observe(self, desk, root):
        """Compares a checkout with the last look and keeps the difference as unrecorded."""
        new = snapshot(root)
        if not new:
            return
        s = self.of(desk)
        old = s["base"].get(root)
        s["base"][root] = new
        if not old:
            return
        skip = os.path.relpath(desk.folder, root) if inside(desk.folder, root) else None
        mine = lambda f: not (skip and inside(f, skip))
        taken, taken_commits = self.others(desk)
        commits = commits_between(root, old, new) if new["head"] != old["head"] else []
        committed = {f for _, _, fs in commits for f in fs}
        for f, stamp in new["files"].items():
            name = self.rel(desk, root, f)
            if old["files"].get(f) != stamp and mine(f) and taken.get(name) != stamp:
                s["files"][name] = int(time.time())
                s["claims"][name] = stamp
        for f in old["files"]:
            if f not in new["files"] and f not in committed and mine(f):
                name = self.rel(desk, root, f)
                if name in s["files"]:
                    del s["files"][name]      # made and taken back: nothing is left of it
                elif new["head"] == old["head"]:
                    s["files"][name] = int(time.time())
        for h, subject, files in commits:
            names = {self.rel(desk, root, f): f for f in files if mine(f)}
            files = list(names)
            if not files or h in taken_commits:
                continue
            # a commit of written-down work leaves the file as it was at the last look; one that was clean then, or looks
            # different now, has been worked on again
            left = [f for f in files if f in s["files"] or old["files"].get(names[f]) != stamp_of(root, names[f])
                    or not any(f in r["files"] for r in s["recorded"])]
            if left:
                s["commits"][h] = [subject, files]
                for f in left:
                    s["files"].setdefault(f, int(time.time()))
            else:
                link_commit(desk, s, h, subject, files)

    def others(self, desk):
        """Files and commits that another session working in the same project already answers for."""
        files, commits, folder = {}, set(), os.path.dirname(self.path)
        for name in os.listdir(folder) if os.path.isdir(folder) else []:
            path = os.path.join(folder, name)
            with contextlib.suppress(OSError):
                if path == self.path or not name.endswith(".json") or time.time() - os.path.getmtime(path) > STALE:
                    continue
                s = load_json(path, {}).get("desks", {}).get(desk.folder, {})
                files.update(s.get("claims", {}))
                commits |= {*s.get("commits", {}), *s.get("past", {})}
        return files, commits

    def touch(self, desk, root, path):
        s = self.of(desk)
        path = norm(path)
        rel = os.path.relpath(path, root)
        if root not in s["base"]:
            snap = snapshot(root)
            if snap:
                s["base"][root] = snap
        else:
            with contextlib.suppress(OSError):
                st = os.lstat(path)
                if rel in s["base"][root]["files"] or git(root, "check-ignore", "-q", "--", rel) is None:
                    s["base"][root]["files"][rel] = [st.st_mtime_ns, st.st_size]
        with contextlib.suppress(OSError):
            st = os.lstat(path)
            s["claims"][self.rel(desk, root, rel)] = [st.st_mtime_ns, st.st_size]
        s["files"][self.rel(desk, root, rel)] = int(time.time())

    def recorded(self, desk, title, task=None, files=None):
        """The pending files, or only `files` of them, are now covered by the entry `title`."""
        s = self.of(desk)
        files = list(s["files"]) if files is None else files
        s["recorded"] = (s["recorded"] + [{"title": title, "task": task, "files": files}])[-40:]
        s["files"] = {f: at for f, at in s["files"].items() if f not in files}
        left = {h: c for h, c in s["commits"].items() if any(f in s["files"] for f in c[1])}
        s["past"] = dict(list({**s.get("past", {}), **{h: c for h, c in s["commits"].items() if h not in left}}.items())[-20:])
        s["commits"] = left
        s["entries"] = desk.entries()
        self.data["asks"] = 0

    def pending(self, desks):
        for d in desks:
            s = self.data["desks"].get(d.folder)
            if s and (s.get("files") or s.get("commits")):
                yield d, s


def link_commit(desk, s, h, subject, files):
    s["past"][h] = [subject, files]
    link_to_entry(desk, s, h, subject, files)


def link_to_entry(desk, s, h, subject, files):
    """A commit of work that is already written down: its hash is added under that entry and to the task."""
    rec = next((r for r in reversed(s["recorded"]) if any(f in r["files"] for f in files)), None)
    log = desk.note("worklog", must=False)
    if not rec or not log:
        s["commits"][h] = [subject, files]
        return

    def add(text):
        lines = text.split("\n")
        at = next((i for i in range(len(lines) - 1, -1, -1) if lines[i].startswith("- ") and rec["title"] in lines[i]), None)
        if at is None:
            at = next((i for i in range(len(lines) - 1, -1, -1) if lines[i].startswith("- ")), None)
        if at is None or h in text:
            return text
        end = at + 1
        while end < len(lines) and re.match(r"^[ \t]+\S", lines[end]):
            end += 1
        lines.insert(end, f"\t- Commit: `{h}` {subject}")
        return "\n".join(lines)

    with locked(desk.folder):
        change(log, add)
        if rec.get("task"):
            def stamp(text):
                with contextlib.suppress(DeskError):
                    lines, task = text.split("\n"), find_task(parse_board(text), rec["task"], want_open=False)
                    if task.checked and h not in lines[task.line]:
                        lines[task.line] = re.sub(r"✅ \d{4}-\d{2}-\d{2}$", f"✅ `{h}`", lines[task.line])
                    return "\n".join(lines)
                return text
            change(desk.note("kanban"), stamp)


# ---------------- Worklog ----------------

def day_heading(desk, day):
    return f"## {day.day} {MONTHS_TR[day.month - 1]} {day.year}" if desk.tr else f"## {day.isoformat()}"


def heading_day(line):
    m = re.search(r"(\d{4})-(\d{2})-(\d{2})", line)
    if m:
        return m.group(0)
    m = re.search(r"(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日", line)
    if m:
        return f"{m.group(1)}-{int(m.group(2)):02d}-{int(m.group(3)):02d}"
    m = re.search(r"(\d{1,2})(?:\.|er|º)?\s+(?:de\s+)?([^\W\d_]+)\.?\s+(?:de\s+)?(\d{4})", line)
    if m:
        for names in (MONTHS_TR, MONTHS_EN, *MONTHS_MORE):
            for i, n in enumerate(names):
                if fold(n) == fold(m.group(2)) or fold(n)[:3] == fold(m.group(2)):
                    return f"{m.group(3)}-{i + 1:02d}-{int(m.group(1)):02d}"
    return None


def add_entry(text, desk, entry):
    """Adds an entry to today's section, or opens one: at the end, or on top when the log runs newest first."""
    today = dt.date.today()
    lines = text.rstrip("\n").split("\n")
    heads = [(i, heading_day(x)) for i, x in enumerate(lines) if x.startswith("## ")]
    dated = [(i, d) for i, d in heads if d]
    here = [i for i, d in dated if d == today.isoformat()]
    newest_first = len(dated) > 1 and dated[0][1] > dated[-1][1]
    if here:
        at = here[0] if newest_first else here[-1]
        end = next((i for i, _ in heads if i > at), len(lines))
        while end > at + 1 and not lines[end - 1].strip():
            end -= 1
        block = entry if end > at + 1 else [""] + entry
        lines[end:end] = block + ([""] if end < len(lines) and lines[end].strip() else [])
    elif newest_first:
        lines[dated[0][0]:dated[0][0]] = [day_heading(desk, today), ""] + entry + [""]
    else:
        lines += ["", day_heading(desk, today), ""] + entry
    return "\n".join(lines) + "\n"


def make_entry(desk, title, text, files, commits):
    """One '- ' line with the words, and under it the files and commits as they were measured."""
    words = re.sub(r"\s+", " ", re.sub(r"(?m)^\s*(?:[-*+]|#+)\s+", "· ", (text or "").strip())).strip("· ").strip()
    title = re.sub(r"\s+", " ", title or "").strip().rstrip(":")
    line = "- " + (f"**{title}:** {words}" if title and words else words or f"**{title}**")
    line += "".join(f" `{h}`" for h in commits if h not in line)
    out = [line]
    if files:
        shown = sorted(files)
        more = f" +{len(shown) - 25}" if len(shown) > 25 else ""
        out.append(f"\t- {desk.say('Files', 'Dosyalar')} ({len(shown)}): " + ", ".join(f"`{f}`" for f in shown[:25]) + more)
    return out


def covered(s, a):
    """The files and commits one entry is about: everything pending, or what --files names. A file that two pieces of work
    share may be named again after the first entry."""
    asked, extra = getattr(a, "files", None), getattr(a, "commit", [])
    if asked is None:
        return list(s["files"]), list(dict.fromkeys(list(s["commits"]) + extra))
    known = list(dict.fromkeys(list(s["files"]) + [f for e in s["recorded"] for f in e["files"]]))
    asked = [x.removeprefix("./").rstrip("/") for x in asked]
    files = [f for f in known if any(f == q or f.endswith("/" + q) or f.startswith(q + "/") for q in asked)]
    if not files:
        raise DeskError("--files fits none of the changed files" + (":\n" + pending_text(s) if s["files"] else ""))
    commits = {**s.get("past", {}), **s["commits"]}
    newest = {f: h for h, c in commits.items() for f in c[1]}
    return files, list(dict.fromkeys([newest[f] for f in files if f in newest] + extra))


def record(desk, session, title, text, task=None, files=None, commits=None):
    s = session.of(desk)
    files = list(s["files"]) if files is None else files
    entry = make_entry(desk, title, text, files, list(s["commits"]) if commits is None else commits)
    change(desk.note("worklog"), lambda x: add_entry(x, desk, entry))
    session.recorded(desk, title or plain(entry[0][2:])[:60], task, files)


# ---------------- Commands ----------------

def current_session():
    return Session(os.environ.get("CLAUDE_CODE_SESSION_ID") or os.environ.get("CLAUDE_SESSION_ID") or "terminal")


def choose_desk(a, session):
    if a.desk:
        if os.path.isdir(os.path.expanduser(a.desk)):
            register(a.desk)
            return Desk(a.desk)
        q, desks = fold(a.desk), scan()
        hits = [d for d in desks if q in (fold(d.name), fold(d.title))] or [d for d in desks if q in fold(d.name) or q in fold(d.title)]
        if len(hits) == 1:
            return hits[0]
        raise DeskError(f'{"No" if not hits else "More than one"} desk "{a.desk}". Desks: ' + " · ".join(d.name for d in desks))
    desks = load_desks()
    here = norm(os.getcwd())
    for again in (False, True):
        if again:
            desks = scan()
        d = next((d for d in desks if inside(here, d.folder)), None) or desk_for(os.path.join(here, "x"), desks)[0]
        if d:
            return d
        busy = [(max(list(s["files"].values()) or [s.get("used", 0)]), d) for d in desks for s in [session.data["desks"].get(d.folder)] if s and (s["files"] or s["commits"] or s.get("used"))]
        if busy:
            return max(busy, key=lambda x: x[0])[1]
        if len(desks) == 1:
            return desks[0]
    if not desks:
        raise DeskError("No desk found. Set one up with new_desk.py, or pass --desk <folder>.")
    raise DeskError("Which desk? Pass --desk NAME: " + " · ".join(d.name for d in desks))


def tell_covered(s, files):
    if files:
        print(f"Files: {', '.join(sorted(files)[:8])}" + (f" +{len(files) - 8}" if len(files) > 8 else ""))
    if s["files"]:
        print(f"Still to write down: {', '.join(sorted(s['files'])[:8])}")


def piped(wait=4):
    """What was piped in. A pipe that stays open and silent would be waited for forever, so that counts as nothing."""
    if sys.stdin is None or sys.stdin.isatty():
        return ""
    parts, started, ended = [], threading.Event(), threading.Event()

    def pull():
        with contextlib.suppress(OSError):
            while chunk := os.read(sys.stdin.fileno(), 65536):
                parts.append(chunk)
                started.set()
        started.set()
        ended.set()

    threading.Thread(target=pull, daemon=True).start()
    if started.wait(wait):
        ended.wait(60)
    return b"".join(parts).decode("utf-8", "replace")


def stdin_text(must=None):
    text = piped().strip()
    if must and not text:
        raise DeskError(must)
    return text


def wait_words(d):
    ai, who = d.cfg.get("assistant"), d.cfg.get("user")
    return d.say(f"{ai or 'Claude'}'s call, for {who or 'the user'} to confirm", f"{ai or 'Claude'} kararı, {who or 'kullanıcı'} onaylayacak")


REPLIED = re.compile(r"((?:answered by [^💬✅|]+|cevap yazdı) )💬( \d{4}-\d{2}-\d{2})")


def is_waiting(line):
    return not REPLIED.search(line.replace("✅", "💬")) and not re.match(r"\s*[-*+] 💬 ", line) and re.search(r"(?:for|by) (?:the user|[^\W\d_]+) to confirm(?![\"”'\w])|(?:[^\W\d_]+) onaylayacak(?![\"”'\w])", line)


def replies(d):
    """Decisions the user answered on the dashboard instead of approving them, until `answered` closes them."""
    path = d.note("decisions", must=False)
    lines = read(path).replace("\r\n", "\n").split("\n") if path else []
    return [re.sub(r"\s+", " ", x.strip() + (" " + after.strip() if re.match(r"\s+[-*+] 💬 ", after) else ""))
            for x, after in zip(lines, lines[1:] + [""]) if REPLIED.search(x)]


def replies_text(d, only=None):
    found = [x for x in replies(d) if only is None or x in only]
    return "" if not found else (f'The user replied to {len(found)} decision(s) of "{d.title}" instead of approving. Act on each reply, then: '
                                 f'desk.py answered "DECISION" --desk "{d.name}"\n' + "\n".join(f"  {x}" for x in found))


def entry_days(path):
    """The day of every entry in a worklog; an entry that carries its own date counts for that day."""
    days, day = [], None
    for line in read(path).replace("\r\n", "\n").split("\n") if path else []:
        if re.match(r"##\s", line):
            day = heading_day(line)
        elif re.match(r"- .", line):
            own = re.match(r"- (\d{4}-\d{2}-\d{2})", line)
            if own or day:
                days.append(own.group(1) if own else day)
    return days


def so_far(d, tasks):
    """"a of b" as the dashboard counts it: with Earlier Work.md, that work and every worklog entry after it; without, the board."""
    done = ticked = sum(x.done for x in tasks)
    old = entry_days(d.note("earlier", must=False))
    if old:
        done = len(old) + sum(x > max(old) for x in entry_days(d.note("worklog", must=False)))
    return f"{done} of {done + len(tasks) - ticked} tasks done"


def rank(x):
    """What comes first: chosen for today, urgent, under way, the rest."""
    return (0 if x.own_tree(lambda p: re.search(r"#(?:today|bugün)\b", p.raw, re.I)) else 1 if x.own_tree(lambda p: re.search(r"#(?:urgent|acil)\b|⚠️", p.raw, re.I))
            else 2 if x.lane.kind == "doing" else 3)


def in_a_line(d):
    """Where the project stands, for the start of a session."""
    tasks = [x for lane in d.board() if lane.kind != "parked" for x in all_tasks([lane])]
    ready = [x.path for x in sorted((x for x in tasks if x.mine), key=rank)[:3]]
    path = d.note("decisions", must=False)
    waits = sum(not x.done and bool(re.search("[🔵🟡]", x.raw)) for x in tasks) + (sum(bool(is_waiting(x)) for x in read(path).split("\n")) if path else 0)
    return so_far(d, tasks) + (f"; next: {' | '.join(ready)}" if ready else "") + (f"; {waits} wait for the user" if waits else "")


def cmd_status(a, d, session):
    lanes = d.board()
    counted = [x for lane in lanes if lane.kind != "parked" for x in all_tasks([lane])]
    print(f"{d.title}: {so_far(d, counted)}" + (f" · target {d.cfg['end']}" if d.cfg.get("end") else ""))
    print(f"Desk: {d.folder}" + (f"\nCode: {d.repo}" if d.repo else ""))
    s = session.of(d)
    if s["task"]:
        print(f"Started: {s['task']}")
    ready = sorted((x for x in counted if x.mine), key=rank)
    words = ["  [today]", "  [urgent]", "", ""]
    print("\nNext:" if ready else "\nNothing is ready to start.")
    for x in ready[:a.n]:
        print(f"  {x.path}  ({x.lane.title}){words[rank(x)]}")
    if len(ready) > a.n:
        print(f"  … {len(ready) - a.n} more (-n {len(ready)})")
    theirs = [x for x in counted if not x.done and re.search("[🔵🟡]", x.raw)]
    if theirs:
        print("Waits for the user:\n" + "\n".join(f"  {x.path}" for x in theirs[:a.n]))
    path = d.note("decisions", must=False)
    waiting = [x for x in read(path).split("\n") if is_waiting(x)] if path else []
    if waiting:
        print(f"{len(waiting)} decision(s) wait for the user's OK")
    if replies(d):
        print(replies_text(d))
    with contextlib.suppress(DeskError):
        log = re.split(r"(?m)^(?=## )", read(d.note("worklog")).replace("\r\n", "\n"), maxsplit=1)[-1]     # above the first day stand the rules
        last = [label_of(x[2:]) for x in log.split("\n") if x.startswith("- ")][-3:]
        print("Last entries: " + " · ".join(x[:80] for x in last))
    if s["files"] or s["commits"]:
        print("\nNOT WRITTEN DOWN YET:\n" + pending_text(s))


def pending_text(s, limit=15):
    out = [f"  commit {h} {c[0]}" for h, c in list(s["commits"].items())[:limit]]
    files = sorted(s["files"])
    out += [f"  {f}" for f in files[:limit]]
    return "\n".join(out + ([f"  … and {len(files) - limit} more files"] if len(files) > limit else []))


def cmd_add(a, d, session):
    text = "\n".join(x for x in (a.title, stdin_text()) if x)
    kanban = d.note("kanban")
    made = []

    def put(board):
        def lines_for(ws):
            made[:] = tree_lines(text, ws)
            return made
        return place(board, lines_for, a.lane, a.under)

    change(kanban, put)
    first = label_of(TASK.match(made[0]).group(3))
    n = sum(1 for x in made if TASK.match(x))
    print(f"Added {n} task{'s' if n > 1 else ''}: {first}")
    too_long([label_of(TASK.match(x).group(3)) for x in made if TASK.match(x)])
    if a.start:
        cmd_start(argparse.Namespace(task=f"{a.under} > {first}" if a.under else first), d, session, fresh=True)


def cmd_start(a, d, session, fresh=False):
    lanes = d.board()
    x = find_task(lanes, a.task)
    if x.done:
        raise DeskError(f'"{x.path}" is already done; "reopen" it first, or add a task for the new work')
    session.of(d)["task"] = x.path
    print(f"Started: {x.path}")
    if not fresh:        # what was written a moment ago need not be read again
        lines = read(d.note("kanban")).replace("\r\n", "\n").split("\n")
        print("\n".join(lines[x.line:x.end]))
    if x.open_children:
        print(f"Work from the leaves up; first: {next((c.label for c in all_tasks([x.lane]) if c.mine and c.own_tree(lambda p: p is x)), x.open_children[0].label)}")
    elif not x.notes and len(x.raw) < 120:
        print('This task has no plan yet. Write it down before you change anything: what there is now, what will change, which files, done when (desk.py note).')


def cmd_note(a, d, session):
    text = stdin_text("the text comes from stdin")

    def put(board):
        x = find_task(parse_board(board), a.task)
        lines = board.split("\n")
        ws = x.children[0].ws if x.children else x.ws + "\t"
        own = [i for i in x.notes]
        at = (own[-1] if own else x.line) + 1
        # a checkbox here would turn into a subtask
        lines[at:at] = [ws + re.sub(r"^(\s*[-*+]) \[(.)\] ", r"\1 ", y.rstrip()) for y in text.split("\n") if y.strip()]
        return "\n".join(lines)

    change(d.note("kanban"), put)
    print("Noted.")


def close_task(d, session, query, text, files, commits):
    """Ticks the task; refuses while something under it is open."""
    s = session.of(d)
    d.note("worklog")        # both notes or neither
    done = {}

    def tick(board):
        lanes, lines = parse_board(board), board.split("\n")
        x = find_task(lanes, query)
        if x.done:
            raise DeskError(f'"{x.path}" is already done. For more work on it: desk.py did "…" --under "{x.label}", or reopen it.')
        if x.open_children:
            raise DeskError(f'"{x.path}" stays open: {len(x.open_children)} open under it. Finish these first:\n' + "\n".join(f"  {c.path}" for c in x.open_children))
        line = set_box(lines[x.line], True)
        line = re.sub(r"\s*(?:🟢|🟡|🔵)\s*(?:ready|question|yours|hazır|soru|sende)(?!\w)", "", line)
        if "✅" not in line:
            line = line.rstrip() + " → ✅ " + (" ".join(f"`{h}`" for h in commits) or dt.date.today().isoformat())
        lines[x.line] = line
        p = x.parent
        done.update(path=x.path, label=x.label, parent=p.path if p and not [c for c in p.open_children if c is not x] and not p.checked else None)
        return "\n".join(lines)

    change(d.note("kanban"), tick)
    record(d, session, done["label"], text, done["path"], files, commits)
    if s["task"] and fold(s["task"]) == fold(done["path"]):
        s["task"] = None
    print(f"Done and logged: {done['path']}" + (f" ({', '.join(commits)})" if commits else ""))
    if done["parent"]:
        print(f'Everything under "{done["parent"]}" is done. Check its own "done when", then close it too.')
    tell_covered(s, files)


WORDS = "nothing was written. Say in a line or two what was done, why, and how it was checked, on stdin: … <<'EOF'"


LINES = "On stdin, one line per piece of work: - Title (file1, file2): what changed, how it was checked"


def cmd_done(a, d, session):
    s = session.of(d)
    task = a.task or s["task"]
    if not task:
        raise DeskError("which task? No task is started")
    text = stdin_text(WORDS)
    close_task(d, session, task, text, *covered(s, a))
    too_long([], text)


def cmd_did(a, d, session):
    if not a.title:
        return did_list(a, d, session)
    finished(a, d, session, stdin_text(WORDS))


def finished(a, d, session, text):
    """Work that was not on the board goes on it as done."""
    s = session.of(d)
    files, commits = covered(s, a)
    title = re.sub(r"\s+", " ", a.title).strip().rstrip(":")
    mark = " ".join(f"`{h}`" for h in commits) or dt.date.today().isoformat()
    first = re.split(r"(?<=[.!?])\s", re.sub(r"\s+", " ", text))[0]
    under = a.under
    d.note("worklog")
    if not under and not a.lane and s["task"]:
        with contextlib.suppress(DeskError):     # the started task may be gone from the board
            under = find_task(d.board(), s["task"]).path
    change(d.note("kanban"), lambda b: place(b, lambda ws: [f"{ws}- [x] **{title}:** {first} → ✅ {mark}"], a.lane, under))
    record(d, session, title, text, f"{under} > {title}" if under else title, files, commits)
    print(f"On the board and logged: {title}")
    too_long([title], text)
    tell_covered(s, files)


def did_list(a, d, session):
    """Several finished pieces of work in one go. A title that is on the board closes that task."""
    s, items = session.of(d), []
    for line in stdin_text(LINES).split("\n"):
        m = re.match(r"^[-*+]\s+(?:\[.\]\s+)?(.+)$", line)
        if m:
            items.append(m.group(1))
        elif line.strip() and items:
            items[-1] += " " + line.strip()
    known = {f for e in s["recorded"] for f in e["files"]} | set(s["files"])
    parsed = []
    for x in items:
        m = re.match(r"^(?:\*\*)?(.{3,}?)(?:\s+\(([^()]+)\))?:(?:\*\*)?\s+(\S.*)$", x)
        if not m:
            raise DeskError(f'"{x[:60]}" has no text after its title. {LINES}')
        title, names, text = m.groups()
        files = [f.strip(" `") for f in re.split(r"[,\s]+", names or "") if f.strip(" `")]
        if files and not any(f == q or f.endswith("/" + q) or f.startswith(q.rstrip("/") + "/") for f in known for q in files):
            title, files = f"{title} ({names})", []       # an ordinary remark in brackets
        parsed.append((title.strip(), files, text))
    if not parsed:
        raise DeskError(LINES)
    bare = [p for p in parsed if not p[1]]
    if len(bare) > 1 and s["files"] and len(parsed) > 1:
        raise DeskError("which files belong to which? Name them in brackets: - Title (file1, file2): …\nChanged:\n" + pending_text(s))
    for title, files, text in sorted(parsed, key=lambda p: not p[1]):       # what is left over goes to the one without names
        one = argparse.Namespace(title=title, task=title, under=a.under, lane=a.lane, commit=a.commit, files=files or None)
        on_board = [x for x in all_tasks(d.board()) if not x.done and not x.open_children and fold(x.label) == fold(title)]
        if len(on_board) == 1:
            close_task(d, session, on_board[0].path, text, *covered(s, one))
            too_long([], text)
        else:
            finished(one, d, session, text)


def cmd_log(a, d, session):
    s = session.of(d)
    files, commits = covered(s, a)
    text = stdin_text(None if a.title else WORDS)
    record(d, session, a.title, text, None, files, commits)
    print("Logged.")
    too_long([a.title or ""], text)
    tell_covered(s, files)


def cmd_reopen(a, d, session):
    def put(board):
        lines, x = board.split("\n"), find_task(parse_board(board), a.task, want_open=False)
        if not x.checked:
            raise DeskError(f'"{x.path}" is open already')
        reopen_up(lines, x)
        return "\n".join(lines)
    change(d.note("kanban"), put)
    print("Open again, with everything above it.")


def cmd_decide(a, d, session):
    why = re.sub(r"\s+", " ", stdin_text("why? Write the reason on stdin"))
    what = re.sub(r"\s+", " ", a.decision).strip()
    user = d.cfg.get("user") or d.say("the user", "kullanıcı")
    who = user if a.by == "user" else wait_words(d)
    today = dt.date.today().isoformat()

    def put(text):
        lines = text.rstrip("\n").split("\n")
        if lines[-1].startswith("|") and lines[-1].count("|") >= 5:
            at = len(lines) - 1
            while at and lines[at - 1].startswith("|"):
                at -= 1
            row = []      # desks order their columns differently, so the heading decides
            for head in [fold(x) for x in lines[at].strip().strip("|").split("|")]:
                row.append(today if re.search("date|tarih", head) else what if re.search("decision|karar", head)
                           else who if re.search("who|kim", head) else why if re.search("why|reason|neden|not", head) else "")
            if not {what, why, who} <= set(row):
                row = [today, what, why, who]
            lines.append("| " + " | ".join(x.replace("|", "\\|") for x in row) + " |")
        else:
            lines += ([""] if lines[-1].strip() and not lines[-1].startswith("- ") else []) + [f"- {today} · **{what}** — {why} ({who})"]
        return "\n".join(lines) + "\n"

    change(d.note("decisions"), put)
    print("Written down." if a.by == "user" else "Written down; it waits for the user's OK on the dashboard.")
    too_long([what], why)


def cmd_answered(a, d, session):
    words = fold(re.sub(r"\s+", " ", a.decision).strip())

    def put(text):
        lines = text.split("\n")
        found = [i for i, x in enumerate(lines) if REPLIED.search(x) and words in fold(re.sub(r"\s+", " ", x))]
        if len(found) != 1:
            raise DeskError(f"{len(found)} replied decisions match; use words that only one of these has:\n" + "\n".join(f"  {x}" for x in replies(d)))
        lines[found[0]] = REPLIED.sub(r"\1✅\2", lines[found[0]])
        return "\n".join(lines)

    change(d.note("decisions"), put)
    print("Closed.")


def cmd_later(a, d, session):
    def put(text):
        lines = text.rstrip().split("\n")
        if lines[-1].strip() == "-":
            lines.pop()
        return "\n".join(lines + ["- " + re.sub(r"\s+", " ", a.idea).strip()]) + "\n"
    change(d.note("later"), put)
    print("Parked.")


def cmd_check(a, d, session):
    wrong, hints = [], []
    for kind in ("kanban", "worklog", "decisions"):
        if not d.note(kind, must=False):
            wrong.append(f"{FILES[kind][0]} is missing")
    lanes = d.board() if d.note("kanban", must=False) else []
    tasks = all_tasks(lanes)
    for x in tasks:
        if x.checked and x.open_children:
            wrong.append(f'ticked while work under it is open: "{x.path}"')
        elif not x.checked and x.children and not x.open_children:
            hints.append(f'everything under "{x.path}" is done; close it or say what is missing')
    for lane in lanes:
        seen = {}
        for x in all_tasks([lane]):
            if not x.done:
                seen.setdefault(fold(x.path), []).append(x)
        hints += [f'twice on the board: "{v[0].path}" ({lane.title})' for v in seen.values() if len(v) > 1]
    if d.repo and not os.path.isdir(d.repo):
        wrong.append(f"the repo in {os.path.basename(d.file)} does not exist: {d.repo}")
    elif d.repo:
        known = " ".join(re.findall(r"\b[0-9a-f]{7,40}\b", read(d.note("worklog")) + read(d.note("kanban")))) if not wrong or d.note("worklog", must=False) else ""
        since = a.since or (dt.date.today() - dt.timedelta(days=7)).isoformat()
        me = (git(d.repo, "config", "user.email") or "").strip()
        log = git(d.repo, "log", "--no-merges", f"--since={since} 00:00", *([f"--author={me}"] if me else []), "--min-parents=1", "--format=%h%x1f%ad%x1f%s", "--date=short") or ""
        for row in log.splitlines():
            h, day, subject = row.split("\x1f", 2)
            if h[:7] not in known:
                hints.append(f"commit {h} of {day} is nowhere on the desk: {subject}")
    s = session.of(d)
    if s["files"] or s["commits"]:
        wrong.append("not written down yet:\n" + pending_text(s))
    for x in wrong:
        print("✗ " + x)
    for x in hints[:40]:
        print("! " + x)
    if len(hints) > 40:
        print(f"! … {len(hints) - 40} more")
    if not wrong and not hints:
        print("Everything is in order.")
    if wrong:
        raise SystemExit(1)


def cmd_report(a, d, session):
    since = a.since or dt.date.today().isoformat()
    dt.date.fromisoformat(since)
    print(f"# {d.title}, {since} – {dt.date.today().isoformat()}\n")
    rows = []
    if d.repo and os.path.isdir(d.repo):
        log = git(d.repo, "log", "--no-merges", f"--since={since} 00:00", "--numstat", "--format=%x1e%h", limit=60)
        if log is not None:
            files, plus, minus, blocks = set(), 0, 0, log.split("\x1e")[1:]
            for b in blocks:
                for m in re.finditer(r"^(\d+|-)\t(\d+|-)\t(.+)$", b, re.M):
                    files.add(m.group(3))
                    plus += int(m.group(1)) if m.group(1) != "-" else 0
                    minus += int(m.group(2)) if m.group(2) != "-" else 0
            rows += [("Commits", len(blocks)), ("Files changed", len(files)), ("Lines", f"+{plus} −{minus}")]
    lines, day, entries = read(d.note("worklog")).replace("\r\n", "\n").split("\n"), None, []
    for x in lines:
        if x.startswith("## "):
            day = heading_day(x)
        elif x.startswith("- "):
            own = re.match(r"- (\d{4}-\d{2}-\d{2})", x)
            if (own.group(1) if own else day or "") >= since:
                entries.append(x)
    tasks = [x for lane in d.board() if lane.kind != "parked" for x in all_tasks([lane])]
    rows += [("Worklog entries", len(entries)), ("Tasks done, in total", f"{sum(x.done for x in tasks)} of {len(tasks)}")]
    print("| What | Measured |\n|---|---|\n" + "\n".join(f"| {k} | {v} |" for k, v in rows))
    print("\n" + "\n".join(entries))


def cmd_desks(a, d, session):
    for x in scan():
        print(f"{x.name}: {x.folder}" + (f"  (code: {x.repo})" if x.repo else "  (no repo: in its desk block, so changes cannot be followed)"))


# ---------------- Hooks ----------------

def log_error():
    with contextlib.suppress(OSError):
        os.makedirs(home_dir(), exist_ok=True)
        path = os.path.join(home_dir(), "errors.log")
        if os.path.exists(path) and os.path.getsize(path) > 200_000:
            os.unlink(path)
        with open(path, "a", encoding="utf-8") as f:
            f.write(f"{dt.datetime.now().isoformat(timespec='seconds')}\n{traceback.format_exc()}\n")


def tool_command():
    me = os.path.abspath(__file__)
    return f'python3 "{me}"'


def auto_entry(desk, session, why):
    """The last resort: what Claude did not write down is written down from the measurements."""
    with locked(desk.folder):
        s = session.of(desk)
        subjects = "; ".join(c[0] for c in s["commits"].values())
        text = desk.say(f"{why} What is known is the list below" + (f", and the commit messages: {subjects}" if subjects else "") + ".",
                        f"{why} Bilinen, aşağıdaki liste" + (f" ve commit mesajları: {subjects}" if subjects else "") + ".")
        record(desk, session, desk.say("Written by the desk itself", "Masanın kendi kaydı"), text)


def sweep(desks, own):
    """Sessions that ended without writing everything down."""
    folder = os.path.join(home_dir(), "sessions")
    for name in os.listdir(folder) if os.path.isdir(folder) else []:
        path = os.path.join(folder, name)
        if not name.endswith(".json") or path == own.path:
            continue
        with contextlib.suppress(OSError, DeskError):
            age = time.time() - os.path.getmtime(path)
            if age < STALE:
                continue
            with locked("session-" + name[:-5], wait=1):
                s = Session(name[:-5])
                left = list(s.pending(desks))
                for d, _ in left:
                    auto_entry(d, s, d.say("A Claude session ended before it wrote this down.", "Bir Claude oturumu bunu yazmadan kapandı."))
                if left:
                    s.save()
                elif age > FORGET:
                    os.unlink(path)


def emit(event, context=None, **more):
    out = dict(more)
    if context:
        out["hookSpecificOutput"] = {"hookEventName": event, "additionalContext": context}
    if out:
        sys.__stdout__.write(json.dumps(out))        # plain ASCII, whatever the console speaks


def hook():
    data = json.loads(sys.stdin.buffer.read().decode("utf-8", "replace") or "{}")
    event, sid = data.get("hook_event_name", ""), data.get("session_id", "")
    with contextlib.suppress(OSError):
        os.chdir(data.get("cwd") or ".")
    desks = scan() if event == "SessionStart" else load_desks()
    if not desks:
        return
    with locked("session-" + sid, wait=20):
        session = Session(sid)
        {"SessionStart": on_start, "UserPromptSubmit": on_prompt, "PostToolUse": on_tool, "PostToolUseFailure": on_tool,
         "Stop": on_stop, "SessionEnd": on_end}.get(event, lambda *_: None)(data, desks, session)


def look_at_all(desks, session):
    """A fresh starting point, so that what the user changed between two turns is not taken for Claude's work."""
    from concurrent.futures import ThreadPoolExecutor
    jobs = [(d, root) for d in desks if d.repo and os.path.isdir(d.repo)
            for root in {d.repo, *session.data["desks"].get(d.folder, {}).get("base", {})}]
    with ThreadPoolExecutor(8) as pool:
        for (d, root), snap in zip(jobs, pool.map(lambda j: snapshot(j[1]), jobs)):
            if snap:
                session.of(d)["base"][root] = snap


def plan_always(d):
    return bool(re.match(r"always|her zaman", (d.cfg.get("plan") or "").lower()))


def essentials(d, tool, several=()):
    """All that everyday work needs, so that the skill itself is only loaded for the big things."""
    name = f'"{d.name}"' if d else "NAME"
    strict = [x for x in ([d] if d else several) if plan_always(x)]
    small = " A quick fix needs no plan." if not strict else "" if d or len(strict) == len(several) else f" A quick fix needs no plan, except in {', '.join(x.name for x in strict)}."
    return f"""The user follows the work on a board and in a worklog. All you change in the code goes there, a typo too. Two things asked for are two tasks and two entries, also when they share a file or a commit.
Before: {tool} add --start --desk {name} <<'EOF', one line per task, subtasks indented:
- Revoke button: the owner can turn a share link off. Done when: a guest sees why, with a test
If it is on the board already: start "TASK". That prints its plan, so there is no need to read the notes.{small}
After, together with the commit: {tool} did --desk {name} <<'EOF', one line per piece of work, with its files:
- Revoke button (share.ts, share.spec.ts): an old link now says why it stopped. Checked: 6 tests.
- Typo in the readme (README.md): "recieve" is now "receive". Checked in the diff.
A title that is on the board closes that task; a parent can be the last line, once its "done when" is checked. Also: status, note "TASK", decide "WHAT" (a choice you made; reason on stdin), later "IDEA".
Titles: a few plain words, at most {TITLE} characters. Texts: one or two short sentences{", in Turkish" if d and d.tr else ", in the language of the desk" if not d else ""}. No Co-Authored-By line in commits.
Do this in the same calls as the work itself. The project-desk skill (or the user's own version of it) has the rest; load it only for a list of work, a new project or module, or when the user leaves you to work alone."""


def on_start(data, desks, session):
    sweep(desks, session)
    if data.get("source") in (None, "startup", "clear") or not session.data["desks"]:
        look_at_all(desks, session)
    session.save()
    here = norm(os.getcwd())
    d = next((d for d in desks if inside(here, d.folder)), None) or desk_for(os.path.join(here, "x"), desks)[0]
    tool = tool_command()
    errors = os.path.join(home_dir(), "errors.log")
    note = f"\nThe desk hook failed recently; tell the user and look at {errors}." if os.path.exists(errors) and time.time() - os.path.getmtime(errors) < 86400 else ""
    if d:
        started = session.of(d)["task"]
        try:
            stands = in_a_line(d)
        except (DeskError, OSError, ValueError):
            stands = "the board cannot be read"
        emit("SessionStart", f'Project desk "{d.title}" ({d.folder}): {stands}.' + (f"\nStarted task: {started}" if started else "") + f"\n{essentials(d, tool)}" + note)
    elif any(inside(x.folder, here) for x in desks):
        names = " · ".join(f"{x.name}" + (f" ({x.repo})" if x.repo else "") for x in desks if inside(x.folder, here))
        emit("SessionStart", f"Project desks here: {names}.\n{essentials(None, tool, [x for x in desks if inside(x.folder, here)])}" + note)
    elif note:
        emit("SessionStart", note.strip())


def new_replies(desks, session):
    """Every reply is told once per session."""
    told, out = session.data.setdefault("replies", []), []
    for d in desks:
        with contextlib.suppress(DeskError, OSError, ValueError):
            fresh = [x for x in replies(d) if x not in told]
            if fresh:
                out.append(replies_text(d, fresh))
                told += fresh
    return "\n".join(out)


def on_prompt(data, desks, session):
    if session.data.pop("background", False):     # its background work went on after the last turn
        look_again(desks, session)
    session.data["asks"] = 0
    session.data["turn"] = session.data.get("turn", 0) + 1
    look_at_all(desks, session)
    here = norm(os.getcwd())
    near = desk_for(os.path.join(here, "x"), desks)[0]
    news = new_replies([d for d in desks if d is near or inside(here, d.folder) or inside(d.folder, here)
                        or session.data["desks"].get(d.folder, {}).get("used")], session)
    session.save()
    if news:
        emit("UserPromptSubmit", news)


def roots_for(data, desks, session):
    """Checkouts a shell command can have changed: the folder it ran in, paths it names, and those already in use."""
    command = unicodedata.normalize("NFC", str((data.get("tool_input") or {}).get("command", "")))
    out = {}
    d, root = desk_for(os.path.join(norm(os.getcwd()), "x"), desks)
    if d:
        out[root] = d
    home = os.path.expanduser("~")
    for d in desks:
        if not d.repo:
            continue
        names = [d.repo, d.repo.replace(home, "~", 1), d.repo.replace(home, "$HOME", 1), d.cfg.get("repo", "")]
        bare = re.sub(r"[\\\"']", "", command)
        if any(n and n in bare for n in names):
            out.setdefault(d.repo, d)
        for root in session.data["desks"].get(d.folder, {}).get("base", {}):
            used = session.data["desks"][d.folder].get("used")
            if used or root in bare:
                out.setdefault(root, d)
    for m in re.finditer(r"(?:^|[\s;&|(])cd\s+(?:\"([^\"]+)\"|'([^']+)'|(\S+))", command):
        p = os.path.expandvars(os.path.expanduser(next(g for g in m.groups() if g)))
        if os.path.isdir(p):
            d, root = desk_for(os.path.join(norm(p), "x"), desks)
            if d:
                out.setdefault(root, d)
    return out


def on_tool(data, desks, session):
    tool, given = data.get("tool_name", ""), data.get("tool_input") or {}
    before = {d.folder: len(session.data["desks"].get(d.folder, {}).get("files", {})) for d in desks}
    if tool in ("Edit", "Write", "MultiEdit", "NotebookEdit"):
        path = given.get("file_path") or given.get("notebook_path")
        if not path or data.get("hook_event_name") == "PostToolUseFailure":
            return
        d, root = desk_for(os.path.join(os.getcwd(), os.path.expanduser(path)), desks)
        if d:
            session.touch(d, root, path)
            session.of(d)["used"] = int(time.time())
        else:
            by_hand(desks, session)
    elif tool:
        for root, d in roots_for(data, desks, session).items():
            session.observe(d, root)
        by_hand(desks, session)
    hint = []
    for d in desks:
        s = session.data["desks"].get(d.folder)
        if s and len(s.get("files", {})) > before[d.folder]:
            s["used"] = int(time.time())
            turn = session.data.get("turn", 0)
            if not s.get("task") and s.get("hinted") != turn and (plan_always(d) or len(s["files"]) > QUICK):
                s["hinted"] = turn
                hint.append(f'This is more than a quick fix and "{d.title}" has no started task: put the plan on the board now (desk.py add --start) or start its task, then go on.'
                            if not plan_always(d) else f'You changed code of "{d.title}" without a started task. Put the plan on the board now (desk.py add --start) or start its task, then go on.')
    session.save()
    if hint:
        emit(data.get("hook_event_name"), "\n".join(hint))


def by_hand(desks, session):
    """A worklog that got longer without desk.py was written with the Edit tool; that counts as well."""
    for d in desks:
        s = session.data["desks"].get(d.folder)
        if s and "entries" in s:
            n = d.entries()
            if n > s["entries"]:
                session.recorded(d, "")
            s["entries"] = n


def look_again(desks, session):
    for d in desks:
        s = session.data["desks"].get(d.folder)
        if s and s.get("used"):
            for root in list(s["base"]):
                session.observe(d, root)


def on_stop(data, desks, session):
    running = any(b.get("status", "running") == "running" for b in data.get("background_tasks") or [] if isinstance(b, dict))
    session.data["background"] = running
    look_again(desks, session)
    by_hand(desks, session)
    waiting = list(session.pending(desks))
    if not waiting:
        session.data["asks"] = 0
        session.save()
        return
    if running:
        session.save()       # the turn goes on when the background work is done; the list stays until then
        return
    session.data["asks"] = session.data.get("asks", 0) + 1
    if session.data["asks"] <= MAX_ASKS:
        session.save()
        tool, parts = tool_command(), []
        for d, s in waiting:
            parts.append(f'"{d.title}" has work that is not written down yet:\n{pending_text(s)}\n' + (f'Started task: {s["task"]}\n' if s.get("task") else "")
                         + f"""Write it down now, then give the user your answer about the work itself:
{tool} did --desk "{d.name}" <<'EOF'
- Typo in the readme (README.md): "recieve" is now "receive". Checked in the diff.
EOF
One line like this per piece of work{d.say("", ", in Turkish")}: what changed and how it was checked, or that it was not; the title of a task on the board closes it. For a task still under way, or a change that was not yours: log "TITLE" instead. Hashes are added for you.""")
        emit("Stop", decision="block", reason="\n\n".join(parts))
        return
    for d, _ in waiting:
        auto_entry(d, session, d.say("Claude did not describe this work.", "Claude bu işi anlatmadı."))
    session.data["asks"] = 0
    session.save()
    emit("Stop", systemMessage="Project desk: the work was written into the worklog from the list of changed files.")


def on_end(data, desks, session):
    for d, _ in list(session.pending(desks)):
        auto_entry(d, session, d.say("The session ended before this was written down.", "Oturum, bu yazılmadan kapandı."))
    session.save()


HOOKS = {"SessionStart": None, "UserPromptSubmit": None, "PostToolUse": "Edit|Write|MultiEdit|NotebookEdit|Bash", "PostToolUseFailure": "Bash", "Stop": None, "SessionEnd": None}


def is_ours(entry):
    return any(re.search(r"desk\.py[\"']? hook$", h.get("command", "")) for h in entry.get("hooks", []))


def cmd_guard(a, d, session):
    """Puts the hooks into Claude Code's settings. The plugin brings its own, so there only the switch is used."""
    path, flag = os.path.join(claude_dir(), "settings.json"), os.path.join(home_dir(), "guard-off")
    text = read(path) if os.path.exists(path) else "{}"
    try:
        settings = json.loads(text or "{}")
        hooks = settings.setdefault("hooks", {})
        here = any(is_ours(e) for entries in hooks.values() for e in entries)
    except (ValueError, AttributeError, TypeError):
        raise DeskError(f"{path} is not plain JSON, so it was left alone. Add the hooks from hooks/hooks.json by hand.") from None
    plugin = any(k.startswith("project-desk@") and v for k, v in settings.get("enabledPlugins", {}).items())
    if a.switch:
        for event in list(hooks):
            hooks[event] = [e for e in hooks[event] if not is_ours(e)]
            if not hooks[event]:
                del hooks[event]
        os.makedirs(home_dir(), exist_ok=True)
        if a.switch == "on":
            with contextlib.suppress(OSError):
                os.unlink(flag)
            if not plugin:
                for event, matcher in HOOKS.items():
                    entry = {"hooks": [{"type": "command", "command": f"{tool_command()} hook", "timeout": 30}]}
                    hooks.setdefault(event, []).append({"matcher": matcher, **entry} if matcher else entry)
        else:
            open(flag, "w").close()
        if not hooks:
            del settings["hooks"]
        new = json.dumps(settings, indent=2, ensure_ascii=False) + "\n"
        if json.loads(text or "{}") != settings:
            if os.path.exists(path):
                with open(path + ".before-project-desk", "w", encoding="utf-8") as f:
                    f.write(text)
            with open(path, "w", encoding="utf-8") as f:
                f.write(new)
        here = a.switch == "on" and not plugin
    on = (here or plugin) and not os.path.exists(flag)
    print("The guard is on" + (" (from the plugin)." if plugin else ". It works in sessions started from now on.") if on else "The guard is off.")


# ---------------- Command line ----------------

def main():
    if len(sys.argv) > 1 and sys.argv[1] == "hook":
        try:
            if not os.path.exists(os.path.join(home_dir(), "guard-off")):
                with contextlib.redirect_stdout(sys.stderr):      # only emit() may answer Claude Code
                    hook()
        except Exception:   # a mistake in here must never get in Claude's way
            log_error()
        return 0
    for stream in (sys.stdout, sys.stderr):
        with contextlib.suppress(AttributeError, ValueError):
            stream.reconfigure(encoding="utf-8")
    p = argparse.ArgumentParser(prog="desk.py", description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--desk", help="name or folder of the desk")
    sub = p.add_subparsers(dest="command", required=True, metavar="COMMAND")

    def command(name, fn, *args):
        c = sub.add_parser(name)
        c.add_argument("--desk", default=argparse.SUPPRESS)
        for names, kw in args:
            c.add_argument(*names, **kw)
        c.set_defaults(fn=fn)

    def arg(*names, **kw):
        return names, kw

    commit = arg("--commit", action="append", default=[], help="extra commit hash; new ones are found by themselves")
    which = arg("--files", nargs="+", help="which of the changed files this entry is about, when several pieces are written down together")
    command("status", cmd_status, arg("-n", type=int, default=8))
    command("add", cmd_add, arg("title", nargs="?"), arg("--under"), arg("--lane"), arg("--start", action="store_true"))
    command("start", cmd_start, arg("task"))
    command("note", cmd_note, arg("task"))
    command("done", cmd_done, arg("task", nargs="?"), commit, which)
    command("did", cmd_did, arg("title", nargs="?"), arg("--under"), arg("--lane"), commit, which)
    command("log", cmd_log, arg("title", nargs="?", default=""), commit, which)
    command("reopen", cmd_reopen, arg("task"))
    command("decide", cmd_decide, arg("decision"), arg("--by", choices=["claude", "user"], default="claude"))
    command("answered", cmd_answered, arg("decision"))
    command("later", cmd_later, arg("idea"))
    command("check", cmd_check, arg("--since"))
    command("report", cmd_report, arg("--since"))
    command("desks", cmd_desks)
    command("guard", cmd_guard, arg("switch", nargs="?", choices=["on", "off"]))
    a = p.parse_args()
    try:
        session = current_session()
        if a.command in ("desks", "guard"):
            a.fn(a, None, session)
            return 0
        with locked("session-" + session.sid, wait=20):
            session = Session(session.sid)
            d = choose_desk(a, session)
            s = session.of(d)
            for root in list(s["base"]) or ([d.repo] if d.repo else []):
                session.observe(d, root)     # changes made earlier in the same command
            s["used"] = int(time.time())
            try:
                with locked(d.folder):
                    a.fn(a, d, session)
            finally:
                session.save()
        return 0
    except (DeskError, OSError, ValueError) as e:
        print(f"desk.py: {e}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
