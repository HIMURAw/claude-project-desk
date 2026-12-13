---
name: project-desk
description: Plans and records project work as plain Markdown notes (a desk) that an Obsidian dashboard shows. Use it when the user starts a project, module or release, gives a list of work, or says "set up a desk", "plan this", "grill me", "track this project", "what did we do", or leaves you to work alone ("while I'm away", "go", "prepare, ask your questions"). Also for any change in a project with a desk (Desk.md next to Kanban.md) when no desk instructions came at the start of the session.
allowed-tools: Bash(python3 "${CLAUDE_SKILL_DIR}/desk.py" *), Bash(python3 "${CLAUDE_SKILL_DIR}/new_desk.py" *)
---

# Project Desk

The user opens the desk to see **where the project stands, what was done, and how much work it was**. They were not there, and you
will not remember it. What is not on the desk did not happen, so everything goes on it, the one-line fix included.

One tool writes the board and the worklog: `python3 "${CLAUDE_SKILL_DIR}/desk.py"`, below `desk.py`. It adds dates, changed files and
commits by itself. Do not edit those two notes by hand. `--desk NAME` picks a project when you are not in its folder.

## Which part you need

| The user | Read |
|---|---|
| wants something changed | this page is enough |
| gives a list of work | [`projects.md`](projects.md), "A list of work" |
| starts a project, module, platform or release; "set up a desk" | [`projects.md`](projects.md), "A new project", then [`grill.md`](grill.md) |
| leaves you to work alone: "prepare", "go" | [`away.md`](away.md) |
| asks how a note is written | [`files.md`](files.md) |

## Every piece of work

1. **Plan before you touch a file**, as small as the work. A quick fix needs none, unless the user's rules or the desk (`plan: always`)
   say so. Otherwise read the code, then:

   ```bash
   desk.py add --start <<'EOF'
   - Revoke button: the owner can turn a share link off
     Now: a link works forever. Change: `revoked_at`, a button, the old link says why.
     Done when: a guest sees the reason, and a test proves it.
     - Migration and check
     - Button on the recipe page
   EOF
   ```

   List items are tasks and subtasks, other lines are the plan of the task above. On the board already? `start "TASK"`; `note "TASK"`
   adds to its plan. Work from the leaves up. A bug you meet on the way becomes its own task before you fix it (`--under "TASK"` if
   the current one cannot be finished without it).
2. **Check it**: a test, a script, a screenshot you looked at. "It should work" is not a check.
3. **Write it down right away**, in the same call as the commit:

   ```bash
   desk.py did <<'EOF'
   - Migration and check (share.ts, migrations/): a revoked link answers 410 with the reason. Checked: share.spec.ts 6/6.
   - Typo in the readme (README.md): "recieve" is now "receive". Checked in the diff.
   EOF
   ```

   A title that is on the board closes that task, any other is added as done. Count the pieces the way the user would: a fix, a typo and
   a version bump are three lines, even in one commit. Parents do not close by themselves: check their *done when*, then `done "PARENT"`.

| Also | Command |
|---|---|
| Where it stands, what is next | `status` (`#today` first, then `#urgent`; leave those tags to the user) |
| You chose between ways to do it | `decide "WHAT"`, the reason on stdin; `--by user` if the user chose |
| A release, a finding, a failed attempt, a correction | `log "TITLE"` |
| An idea outside the current goal | `later "IDEA"` |
| End of a session | `check`, and push if the user lets you |

## Rules

- **Short.** The dashboard shows one line per thing: its title. A few plain words that say it alone ("Password reset works by e-mail", not
  "Auth: flow v2"), at most 60 characters. An entry is one or two short sentences: what changed, how it was checked.
- Say what you did not check or what failed. A wrong "done" costs the user more than an open task. Numbers are measured.
- Write in the language of the desk; one with `Masa.md` is Turkish.
- The worklog is only added to. A wrong entry stays, with a correction below it. The user edits the same notes: read before you change one by hand.
- A guard follows which files and commits change, and sends you back when something is not written down. Do not write an empty sentence
  to get past it; if a change is not yours, say that with `log`.
- Commits are the user's: no `Co-Authored-By` line, unless they want it.
- No Python? Write the same things by hand, in the formats of `files.md`.
