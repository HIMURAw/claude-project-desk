# Changelog

## 3.1.0 (2026-12-13)

**The dashboard**
- Click an empty day and write down work that left no trace (a meeting, another computer); the day shows it as added by hand.
- Saved changes to a project's plan count as work, 15 minutes each when nothing else is near.
- Days with little work are easier to see.

## 3.0.1 (2026-12-13)

- The skill: four small rules of version 2 are back (a short plan where there is no desk, "tried by the user", push before
  closing, the grill for a list longer than a day).

## 3.0.0 (2026-12-13)

**The skill**
- Nothing goes unrecorded: a guard follows which files and commits change in a project with a desk, and Claude cannot finish its
  answer while some of it is not written down.
- `desk.py`: one tool for the board, the worklog and the decisions. Closing a task ticks it, logs it, and adds files and commits.
- Plan first: Claude is told at once when it changes code without a started task.
- Sessions that end or crash halfway are completed by the next one.
- The text is a third shorter; `away.md` and `files.md` hold the details.
- The plugin brings its hooks; `install.sh` adds them to `settings.json` and keeps a backup. `--no-guard` leaves them out.

**The dashboard**
- A commit that came after its worklog entry shows up with it.

## 2.3.0 (2026-12-13)

**Every project**
- One screen without scrolling: hours, projects, and what is for today and what waits on you, across all of them.
- Today's list: right-click a task, or press `d`. It is a `#today` tag in `Kanban.md`.
- Search the tasks of every project with `/`.
- A green dot marks the project Claude is working on.

**One project**
- Decisions Claude made for you to confirm, approved with one click.
- Select several tasks (Ctrl+click, Shift+click) to copy them for Claude, finish, plan for today or delete them.
- Copy everything that is ready as one message for a run while you are away.
- The pace: when open work would be done if it goes on like the last two weeks.
- A timer for work that leaves no trace, added to the work hours.
- Reports for today, 7 or 30 days: copy, or save as a note.
- Paste screenshots into a task.
- Keyboard shortcuts; `?` shows them.

## 2.2.0 (2026-12-13)

- The overview: one screen per project.
- Work hours, yours and Claude's together, from sessions, messages and commits.
- Fixed: Escape jumped to another tab.

## 2.1.0 (2026-12-13)

- Drag projects and tasks with the mouse, right-click menu, undo, *Copy for Claude*, target dates, the shelf, quick add.
- Days before the oldest session file are estimated and marked as such.

## 2.0.0 (2026-12-13)

- Tasks are a tree; a task stays locked while something under it is open.
- The hours Claude worked, as a year grid.
- One plugin in English and Turkish, one-line install.
