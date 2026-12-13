# The method

[← Back](../README.md) · [Türkçe](method.tr.md)

```
 new project / big work      every task                         you leave
 ───────────────────────     ─────────────────────────────      ──────────────────────────────
 grill gate (11 branches)    plan → decide → build → verify     prepare: every task tagged
 record read, "correct"       → Kanban ✅ → Worklog entry        🟢 ready / 🟡 question / 🔵 yours
 → desk set up               end of round: work report          all 🟡 asked at once → "go"
                                                                works alone → report
```

## 1. The grill gate

Say *"grill me"* or start a new project. Claude closes 11 branches in order, one question per turn:

problem · users and payers · one goal · scope · flow · data and access · screens and copy · tech · time and cost ·
pre-mortem · tomorrow morning

Seven of them are critical (★). Vague words are not accepted ("users" → who, by name?), "I don't know" becomes a task
with a deadline, and anything the code or the web can answer is looked up instead of asked. The answers land in
`Grill.md` as they come. No repo, no scaffold, no code until the critical branches are closed and you have read the
record and said "correct". See [`grill.md`](../skills/project-desk/grill.md).

## 2. The desk

One folder per project:

| File | What it is for |
|---|---|
| `Desk.md` | Status: goal, category order, decisions waiting on you, status table, and the ` ```desk ` block |
| `Kanban.md` | The task tree, in lanes: Doing · To test · numbered categories with a **Done when** · Done · Later |
| `Worklog.md` | Every piece of work, append only, one heading per day |
| `Decisions.md` | Decision · why · who · date |
| `Later.md` | Ideas parked until the current goal is done |
| `Notes.md` | Your free notes; Claude moves them to the Kanban when they become work |
| `Grill.md` | The grill record |

The first goal of every project is the same: not new features, but that what exists works. So a new desk starts with
seven categories, each with a measurable *done when*: UI / UX · Function and tests · Security · Data and backups ·
Performance and load · Release and monitoring · Docs. Pass your own with `--category "Name|done when"`.

```bash
python3 ~/.claude/skills/project-desk/new_desk.py --name "Recipe Box" --title "Recipe Box v1" \
  --goal "Ten home cooks save and share recipes every week" --repo ~/code/recipe-box \
  --start 2026-11-02 --end 2026-12-14 --root ~/Notes/Desks
```

Claude runs this itself; the desk root comes from a `Desk root: <path>` line in your `CLAUDE.md`, `$DESK_ROOT`, or
`Desks/` in your vault.

## 3. Nothing gets lost

Telling Claude to keep a log works until the day it forgets. So the record does not depend on its memory:

- **One tool writes the notes.** `desk.py done "Task"` ticks the task, dates it, adds a worklog entry with the words Claude wrote
  and the files and commits as git saw them. It refuses to close a task while something under it is open. `desk.py did` takes a list:
  several finished pieces of work in one go, on the board or not.
- **A guard watches the project.** Claude Code's hooks tell it which files Claude edited and what its commands changed. Your own
  edits between two messages and pulled commits do not count.
- **Plan first.** When Claude changes more than four files without a started task, it is told so at once. With `plan: always` in
  the desk block that happens at the first file.
- **No answer before the record.** When Claude wants to finish and something is not written down, it is sent back with the list. If it
  still does not describe the work after two reminders, the desk writes the entry itself from the list of files and commits. The same
  happens when a session ends or crashes halfway.
- **`desk.py check`** finds tasks closed over open work and commits nobody wrote down.

A commit made after the entry links itself to it and to the task. The guard needs `repo:` in the desk block, and git. Switch it
with `desk.py guard on` and `off`.

## 4. The loop

Give Claude a list of work and it will:

1. save your raw list, read the code and write `<Topic> Plan.md`: decisions first, then the build order, then for
   every item *what the code has now → what will change → files → done when*;
2. ask all the decisions at once, with a recommendation for each;
3. build in order, subtasks before the task above them: each finished item is ticked on the Kanban with its commit and gets a Worklog entry;
4. verify every item with a test or a scripted proof, and run a security pass after a big round;
5. put what it cannot try itself (a phone, a live account) in the "To test" lane;
6. finish with a **work report** measured from git: commits, files, lines, tests, a full breakdown, security
   findings, what is left for you.

## 5. While you are away

Write down what you want done. Claude tags every item `🟢 ready`, `🟡 question` or `🔵 yours`, asks every question in
one go and asks for any permission the work needs (a release, a production server) for this round only. You say
**"go"** and leave. It works through every ready item without asking. A reversible decision on the way is made with the
recommended option and written down for you to confirm; an irreversible one is skipped. Releases, production
databases, payments, messages to other people and deletions are never done without that explicit permission. When you
are back: what is done, what needs you, what was skipped and why.
