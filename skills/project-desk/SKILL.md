---
name: project-desk
description: Plan-first project work with a written record of everything, kept in plain Markdown that an Obsidian dashboard shows. Use it whenever you change anything in a project that has a desk (a Desk.md next to a Kanban.md and Worklog.md), even a one-line fix, a config change or a typo, and whenever a message from the desk hook says so. Also use it when the user starts a new project or says "set up a desk", "plan this", "grill me", "track this project", "what did we do", "what is next", gives a list of work, plans a new module, platform or release, or leaves you to work alone ("while I'm away", "go", "I'm heading out", "prepare, ask your questions").
allowed-tools: Bash(python3 "${CLAUDE_SKILL_DIR}/desk.py" *), Bash(python3 "${CLAUDE_SKILL_DIR}/new_desk.py" *)
---

# Project Desk

The user opens the desk to see three things: **what state is the project in, what was done, and how much work was it?**
They were not there while you worked, and you will not remember it in the next session. So what is not on the desk did not
happen, as far as anyone can tell. That is why everything goes on it, the one-line fix included.

The desk is a folder of Markdown notes, one per project. You write to it with one tool:

```bash
python3 "${CLAUDE_SKILL_DIR}/desk.py" status        # below: desk.py
```

The tool keeps the board and the worklog in step, dates the entries, adds the changed files and commits by itself, and refuses
to close a task while something under it is open. Use it instead of editing those two notes by hand. `desk.py --help` lists
everything; `--desk NAME` picks a project when you are not in its folder.

## Every piece of work, large or small

**1. Look.** `desk.py status` at the start: what is next, what waits for the user, what is not written down yet. What the user
tagged `#today` comes first, then `#urgent`. Do not set or remove those tags yourself unless asked.

**2. Plan, before you touch a file.** Read the code first, then put the task on the board with its plan:

```bash
desk.py add --start --lane "Doing" <<'EOF'
- Revoke button: the owner can turn a share link off
  Now: a link works forever, `share.ts` has no check.
  Change: `revoked_at` on the link, a button on the recipe page, the old link says why.
  Files: `share.ts`, `recipe-page.tsx`, one migration.
  Done when: a revoked link shows the reason to a guest, and a test proves it.
  - Migration and check
  - Button on the recipe page
  - Test as a guest
EOF
```

List items become tasks and subtasks; lines without a dash are the plan of the task above them. If the task is on the board
already: `desk.py start "Revoke button"`, and add its plan with `desk.py note` if it has none. For a typo, one line of plan
is enough. A bug you meet on the way gets its own task *before* you fix it: under the current task if that cannot be finished
without it (`--under`), in a lane of its own otherwise.

**3. Do it, leaves first.** The next task is always one with nothing open under it. Split a task that takes more than half a day
or whose parts are checked separately, into three to seven. If the plan turns out wrong, write that into the task (`note`)
and go on from there.

**4. Check it.** A test, a script that proves it, a screenshot you looked at. "It should work" is not a check.

**5. Write it down, right away, not at the end of the session.**

```bash
desk.py done "Migration and check" <<'EOF'
A revoked link now answers 410 with the reason, so a guest knows it is not a broken link. Checked: share.spec.ts 6/6, and
the migration up and down on a copy of the data.
EOF
```

What was done, why, how it was checked; in plain words, for someone who was not there. Say what you did not check or what
failed; a wrong "done" costs the user more than an open task. Write in the language of the desk (a desk with `Masa.md` is
Turkish), because the user reads it, not you. Parents do not close by themselves: check their own *done when*,
then `done`.

Which command:

| What happened | Command |
|---|---|
| A task on the board is finished | `done "Task"` |
| Something small that was not on the board (a typo, a config value, a version bump) | `did "Short title"`: adds it finished, and logs it |
| Worth knowing, but no task: a release, a finding, a failed attempt, a correction of an earlier entry | `log "Short title"` |
| You chose between ways to do it | `decide "What"`, the reason on stdin; `--by user` if the user chose |
| An idea that does not belong to the current goal | `later "Idea"` |

Count the pieces of work the way the user would: "fix the total, there is a typo in the readme, and bump the version" is three
tasks and three entries, even if it took one minute and one commit. When you write down several in a row, say which files
belong to which (`did "Typo in the readme" --files README.md`); a file that two of them share may be named twice. Commit as you normally would; the hash finds its way to the entry and the task, whether you
commit before or after.

**A guard watches this.** A hook follows which files and commits change in the project. If you finish your answer while some of
it is not written down, you get the list and write it down before you go on. Do not write an empty sentence to get past it: the
entry is for the user. If a change on the list is not yours, say that in a `log` entry.

## A list of work

1. Keep the user's text as they wrote it, at the bottom of a new note `<Topic> Plan.md` in the desk's folder.
2. Read the code. Then write the plan above it: the **decisions** first (a table: question · your recommendation · why), then the
   **order**, then for every item *now → change → files → done when*. Write "unclear" where you do not know.
3. Put every item on the board, its steps as subtasks, with a link to the plan (`[[<Topic> Plan]]`).
4. Ask all decisions at once, the recommended option first. Record the answers (`decide --by user`).
5. Work through it as above. What you cannot try yourself (a phone, a live account, a printer, real e-mail) goes to the lane
   "To test" with `🔵 yours` at its end. When the user has tried it: `done`, with "tried by <user>, works".
6. After a big round look at security: the changes themselves, permissions on every endpoint, identity and infrastructure.
   Confirm each finding in the code before you fix or report it.
7. Finish with a **work report** at the top of the plan, see [`files.md`](files.md). `desk.py report --since DATE` measures the numbers.

## Starting a project or a big piece of it

A new project, module, platform or release, or a list of work longer than a day, starts with the grill: one question per turn, each with your recommendation, until a
developer who knows nothing about it could build it from the record. No repo, no scaffold and no code before the user has read
the record and said "correct". Read [`grill.md`](grill.md) before the first question.

Then set up the desk (also when the user just says "set up a desk"). Take what you need from the record or the conversation and
use the defaults for the rest; ask only if the goal itself is unclear.

```bash
python3 "${CLAUDE_SKILL_DIR}/new_desk.py" --name "Recipe Box" --title "Recipe Box v1" --goal "What done means, in one sentence" \
  --repo ~/code/recipe-box --start 2026-11-02 --end 2026-12-14 --root "<desk root>"
```

`--repo` matters: without it neither the guard nor the dashboard can follow the code. The desk root is the `Desk root: <path>`
line in a `CLAUDE.md`, else `$DESK_ROOT`, else `Desks/` in the user's Obsidian vault, else `docs/desk/` in the repo. Say once
where you put it.

## When the user leaves you to work alone

Read [`away.md`](away.md): prepare (every question asked while they are still here), "go" (work without asking), report.

## Rules

- The user edits the same notes from the dashboard. Read a note again before you change it by hand.
- The worklog is only added to. A wrong entry stays, with a correction below it.
- **Short.** The dashboard shows one line per thing: its title. Make it a few plain words that say it alone ("Password reset works
  by e-mail", not "Auth: flow v2"), at most 60 characters, also for decisions. An entry is one or two short sentences: what changed,
  how it was checked. Reasons and details that someone may need later go to the plan.
- A task title is bold, then a colon and the detail. The formats of all notes: [`files.md`](files.md).
- Numbers are measured. What was not measured says so.
- `Desk.md` is what the user opens first: when a category, the goal or the status table changes, bring it up to date.
- Before you end a session in which you worked: push if the project has a remote and the user lets you, then `desk.py check`. It finds tasks closed over open work, parents that can be
  closed and commits nobody wrote down.
- An important bug (a security hole, silent corruption, one that hid itself) is also written down as a principle where the user
  keeps such notes, not as the story of that day.
- Commits are the user's. Leave out the `Co-Authored-By` line, also where your tool adds it by default, unless the user wants it.
- A project without a desk: write the short plan to the user first, then do it.
- No tool, no Python? Then write the same things by hand, in the formats of `files.md`.
