# Changelog

## 3.5.0 (2026-12-16)

- **Reply to a decision** instead of approving it. Under **Yours**, next to *Approve*, *Reply* opens a text box. Your words are saved next to the decision, and `desk.py` gives them to Claude with your next message and in `status`. Claude acts on them and closes them with `desk.py answered`.

## 3.4.0 (2026-12-15)

- **Six more languages** in the dashboard: German, Spanish, French, Portuguese (Brazil), Chinese (Simplified) and Japanese, next to English and Turkish. It follows the language of Obsidian; the settings can pick another one. The translations were made with Claude and no native speaker has read them yet, so corrections are welcome.
- Lanes and worklog dates written in those languages are understood, by the dashboard and by `desk.py`: "In Arbeit", "Hecho", "以后", "16 de noviembre de 2026".
- The bar for selected tasks and the label of a dragged task take their color from your theme too. They stayed grey or white in colorful themes.
- Long words no longer push the numbers next to the hours grid onto the line below.

## 3.3.3 (2026-12-15)

- Ready for the community plugins of Obsidian: `manifest.json` in the root as well, and release tags without a `v`.
- The dashboard needs Obsidian 1.5.7 or newer; the manifest said 1.5.0.
- Timers and the check for a hidden window also work when the dashboard is open in a window of its own.
- The README lists what the dashboard reads outside your vault.

## 3.3.2 (2026-12-15)

- `desk.py status` and the line at the start of a session count the work in `Earlier Work.md` too, so they give the same number as the dashboard.

## 3.3.1 (2026-12-13)

- `install.sh --uninstall` takes everything out again. Your notes, your measured hours and your other settings stay.
- "Done when" no longer ends up in the title of a task.
- A shorter README with an example, new pictures, an icon, and a security policy.

## 3.3.0 (2026-12-13)

**Cheaper.** On two small jobs the skill added 3.2 cents to a run; now it adds 0.8 (Sonnet 5.5, averages of 4 to 6 runs), with the same records.

- What everyday work needs comes at the start of the session, with where the project stands. The skill is only loaded for big work, and is half as long; `projects.md` holds lists of work and new projects.
- `desk.py did` without a title takes a list on stdin: several pieces of work in one call, each with its files. A title that is on the board closes that task.
- A quick fix (up to four files) no longer needs a plan. `plan: always` in the desk block brings the old rule back.
- `add --start` no longer repeats the plan that was just written, `status` is shorter, and `check` leaves the first commit of a repo alone.

## 3.2.1 (2026-12-13)

- The progress line, the project card and the report count the work in `Earlier Work.md` too.

## 3.2.0 (2026-12-13)

**The dashboard**
- Keeps up while Claude works: a task Claude adds shows up in about 0.2 seconds, also when it writes many in a row, and lights up once. The line at the top says which task Claude is on.
- One line per thing. Tasks, decisions and log entries show their title; the whole text opens on a click.
- The numbers now show the days since the start, the work done and the work left.
- `Earlier Work.md`, an optional note with what was done before the worklog began, is counted and shown under each day.

**The skill**
- Titles of at most 60 characters and entries of one or two sentences; `desk.py` says so when one runs long.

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
