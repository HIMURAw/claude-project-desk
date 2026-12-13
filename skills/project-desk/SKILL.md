---
name: project-desk
description: A plan-first way of working on a project with Claude. First a grill gate (nothing is built until every critical question is answered), then a project desk of plain Markdown files (Desk, Kanban, Worklog, Decisions, Later, Notes, Grill) that an Obsidian dashboard turns into progress charts, and a fixed loop of list → plan → decisions → build → verify → log → report. Includes the "while I'm away" run (prepare: question every task until it can be done alone → the user says "go" → work through all of it without asking → report). Use when the user starts a new project, says "set up a desk", "plan this", "grill me", "track this project", gives a list of work for a project, says "while I'm away", "go", "I'm heading out", "prepare / ask your questions", when a new module, platform or release is being planned, or whenever work is done in a project that has a desk.
---

# Project Desk

A way of working that makes every project answer three questions at any moment: **what state is it in, what
was done, and how much work was it?** The answers live in plain Markdown files (the *desk*) that you, Claude,
keep up to date, and that the user can open in Obsidian as a dashboard.

The rules below are the method. Follow them in every project that has a desk.

## Where desks live

One folder per project: `<desk root>/<Project>/`. The desk root is the first of:

1. a line `Desk root: <path>` in the project's or the user's `CLAUDE.md`,
2. the `DESK_ROOT` environment variable,
3. `Desks/` in the current Obsidian vault (the folder that holds `.obsidian/`), or `docs/desk/` inside the code repo
   when there is no vault.

Mention the path you chose once, the first time you create a desk.

## 0. The grill gate (before anything else)

On a new project, and on any big piece of work in an existing one (a new module, a new platform, a new release
target, a work list longer than a day), **the first thing is the grill**. Ask one question per turn, always with
your recommendation; never ask what the code, the notes or the web can answer; close 11 branches in order
(problem · users and payers · one goal · scope · flow · data and access · screens and copy · tech · time and cost ·
pre-mortem · tomorrow morning). Answers go into the `Grill.md` record as they come. **No repo, no scaffold, no code
until the ★ branches are closed and the user has read the record and said "correct".** The finish test: *could a
developer who knows nothing about this project build v1 from the record alone, without asking a single question?*
All rules, the decision tree, the detail checklist and the record format: [`grill.md`](grill.md).

## The desk

| File (`<Project>/`) | What it is for | Who writes it |
|---|---|---|
| `Desk.md` | The status page: goal, category order, decisions waiting on the user, status table. Its ` ```desk ` block registers the project with the dashboard | You, in every meaningful session |
| `Kanban.md` | The task tree: lanes Doing · To test · `1.`..`N.` categories (each with a **Done when**) · work lists · Done · Later, and under every task its subtasks. Also opens as an Obsidian Kanban board | You; the user from the dashboard |
| `Worklog.md` | The permanent record of every piece of work. **Append only: never delete or edit a line.** One `## 2026-11-07` heading per day | You, every time something is finished |
| `Decisions.md` | Decision · why · who · date | You |
| `Later.md` | Ideas that do not go into the code until the current goal is done | You |
| `Notes.md` | The user's free notes. Read them; when one becomes work, move it to the Kanban and mark it "→ Kanban" | The user |
| `Grill.md` | The grill gate's record: 11 branches, decisions, gate state ([`grill.md`](grill.md)) | You, during the grill |
| `<Topic> Plan.md` | The detailed plan of one big work list, and at the end its work report | You |

**Dashboard.** With the *Project Dashboard* Obsidian plugin (in this repo), every note named `Desk.md` that holds a
` ```desk ` block becomes a project: a ribbon icon opens **Projects**, a project opens its screen: what is next, a
year grid of the hours Claude Code worked on it (measured from the session transcripts) and of its commits, the task
tree, and for the chosen task its details, what it waits for, its commits and its worklog entries. The user can tick,
add and edit tasks and approve decisions there, so **read `Kanban.md` and `Decisions.md` again before you edit them**. A ` ```projects ` block in any note shows
the project cards. Without Obsidian the desk is still plain Markdown and the method works the same.

```desk
title: Example App v1
subtitle: One sentence: what "done" means
tag: EXAMPLE
repo: ~/code/example-app
start: 2026-11-08
end: 2026-12-01
measure: Status
note: v1 rule: no new features; what exists works flawlessly first.
```

## Setting up a desk

1. After the grill gate opens on a new project (and the repo exists), or when the user says "set up a desk for this".
2. Take the values from `Grill.md`, or from the conversation: folder name, title, one-sentence goal, repo path,
   start and target date, categories. If something is missing, **do not ask; use the defaults**: the seven v1
   categories below, no target date (no timeline bar). Ask a single question only if the goal itself is unclear.
3. Run:
   ```bash
   python3 <this skill's folder>/new_desk.py --name "<Project>" --title "<Project> v1" --goal "<goal>" \
     --tag "<TAG>" --repo "<local repo>" --start YYYY-MM-DD --end YYYY-MM-DD \
     [--category "Name|done when" ...] [--root <desk root>]
   ```
   The script never overwrites an existing file. If `Desk.md` already exists without a ` ```desk ` block, add the
   block by hand.
4. Tell the user where it is and what the first task is (the Kanban's Doing lane).

**Default v1 categories** (the first goal of any project is not new features but that what exists works):
UI / UX · Function and tests · Security · Data and backups · Performance and load · Release and monitoring · Docs.
Each has a measurable *Done when* (see `new_desk.py`).

## The task tree

Work is a tree. A subtask is an indented task, with one tab per level, at any depth. Details go on indented lines
without a checkbox, right under the task and above its subtasks:

```markdown
- [ ] **Share link:** a recipe opens without an account, read only
	Done when a guest on a phone sees the recipe and cannot change it. [[Share Link Plan]]
	- [x] **Link token:** random per recipe, can be revoked → ✅ `f2d90b4`
	- [ ] **Guest page:** the recipe without the app around it
		- [ ] **Hide owner actions:** no edit, no delete
	- [ ] **Revoke button:** the old link says why
```

- **Nothing closes before what is under it.** Never tick a task that still has an open task below it. The dashboard
  locks it, and counts a hand-made tick like that as not done.
- **Work from the leaves up.** The next task is always one with nothing open under it. Finish the subtasks, verify the
  parent's own "done when", then tick the parent.
- **Split before you start.** A task that takes more than about half a day, or has parts that are verified separately,
  gets subtasks first. Three to seven per task; a subtask that is one line of code is too small.
- **What turns up on the way goes where it belongs:** something the task cannot finish without becomes its subtask;
  anything else becomes a task of its own.
- New work under a finished task reopens the task and everything above it.
- `#today` at the end of a line is the user's choice for today: those tasks come first. `#urgent` comes next. Do not add or
  remove either yourself unless asked.
- Every task says enough for someone who was not there: a short bold title, then what and why. Progress is told by
  its subtasks, not by a growing line of text.

## The loop (every project with a desk)

**0. Grill.** A big piece of work or a new goal goes through the grill gate first. No step 1 before it opens.

**Plan before every task, no exceptions.** Before touching code, files or a release, the task is written into the
plan (`<Topic> Plan.md`, or as a Kanban item): *what the code has now → what will change → files → done when*.
Small fixes, the user's "do this too" and side bugs found on the way included: a new bug gets its item first, then
the fix. When the task is done, the same item gets the commit and how it was verified; a one-line summary is not
enough, the detail stays in the plan. In work without a desk, write the short plan to the user first, then do it.

**1. List → plan.** When the user gives a list of work, save the raw text as it is (e.g. `raw/YYYY-MM-DD-<project>-<topic>.md`
or at the bottom of the plan). Read the code, then write `<Topic> Plan.md`: first the **decisions** (D1, D2… table:
question · recommendation · why), then the **build order**, then for every item *what the code has now → what will
change → files → done when*. Open a lane for the list on the Kanban (one `- [ ]` per item, its build steps as subtasks). Do not invent what you
do not know: write "unclear".

**2. Decisions first.** Before building, ask all the decisions at once (recommended option first, marked
"(Recommended)"). Write the answers into the plan and `Decisions.md`.

**3. Build, in order, leaves first.** When a task is done: on the Kanban `- [x] … → ✅ \`commit\``, and a Worklog entry in plain
words (what, why, how it was verified, commit, whether it is live).

**4. Verify.** Every item gets an automated test or a scripted proof; check screens with a screenshot. After a big
round, a **security pass** (two or three independent reviews: the changes · authorization and tenant checks on
every endpoint · identity and infrastructure); confirm each finding in the code, fix it, list it in the report.

**5. To test.** Everything you cannot try yourself (live accounts, a phone, a printer, real e-mail) goes to the
Kanban's "To test" lane. When the user tries it: `[x]` + "tried by <user>, works (date)".

**6. Report.** At the end of a round, a **work report** at the top of the plan: *In numbers* (commits · files · lines
· migrations · tests · releases; measure with `git diff --shortstat <start>..HEAD` and `git log --oneline | wc -l`,
never estimate) · *What changed, section by section* · *Full breakdown* (table: item · what was done · commit ·
files; every test file and result, every test run, small tasks and tooling too, so no work goes unseen) ·
*Security* (severity · finding · status) · *Tests* · *To test* · *deliberately left open*. When the user asks "what
did you do, how much did we get done", this is the answer.

**7. Mistakes.** An important bug (a security hole, silent corruption, a bug that hides itself) is written down as a
**principle** in the user's notes (e.g. a `mistakes/` folder), not as the story of the incident.

**8. Closing.** `Desk.md`'s "Now" and status table are current, everything is committed and pushed. The dashboard
reads the files, so nothing else is needed.

## "While I'm away": prepare → "go" → report

The user writes down what they want done; you ask your questions until every task can be done alone; when they
leave they say "go", and you work until they are back. This is the default way of working in a project with a desk.

**A. Collect.** When the user writes work: the raw text is saved, every task becomes a Kanban `- [ ]` item (or goes
into a plan). If an older item already describes the same work, update it instead of adding a new one.

**B. Prepare (while the user is here).** Sort every open item (in a tree: every leaf) and tag the end of it:
- `🟢 ready`: code, docs, tests, measurements; no decision needed, or it has been made. Can be done alone.
- `🟡 question`: needs the user's decision (product behaviour, money, copy, scope, anything hard to undo). Write the question.
- `🔵 yours`: only the user can do it (try on a phone or camera, log in to an account or a payment panel, talk to
  another person). It goes to "To test" or to the "From you" list on the desk.

Then ask **all** the `🟡` questions together (batches of at most four, recommendation first, each question
understandable on its own). Answers go to `Decisions.md` and the item, which becomes `🟢`. The goal: before the user
leaves, **every `🟡` → `🟢`**. If an item needs a permission (a production server, a release), ask for it explicitly
in this round and record it in `Decisions.md` as "for this round"; it does not carry over to the next one. Finish with
a one-screen summary: "N items ready, M are yours; say 'go' and I'll do them in this order".

**C. "go" (while the user is away).** No questions; every `🟢` item, in order:
- Each item: plan → build → verify (test, measurement, screenshot) → commit and push → Kanban `[x]` + Worklog + close the old item.
- A new decision on the way does **not** stop you: if it can be undone, continue with the recommended option and write
  "Claude's call, for the user to confirm" in `Decisions.md`, in exactly those words and one row per decision: the dashboard
  finds the row by them and the user approves it with a click; if it cannot be undone, turn the item back into `🟡`,
  skip it, move on.
- Long runs go to the background; while waiting, take the next independent item. Use helper agents only on separate
  sets of files (and never two end-to-end test runs against the same dev server at once).
- **Not done** unless explicitly permitted in the prepare round: releases the project reserves for the user,
  writes to a production database or schema pushes, restarts/firewall/package updates on a production server,
  money and payments, messages or e-mail to other people, rotating secrets, deleting things. Prepare them and put
  them on the "From you" list.
- An error, a red test, something unexpected: solve it yourself; if you cannot, leave the item with a note and move
  on. The round never stalls on a single item.

**D. Report (when the user is back).** The work report (step 6) at the top of the plan or the desk, plus three lists:
**done** (commit, test) · **from you** (release command, things to try, decisions) · **skipped** (why).
A short summary in the chat, with the release command if there is one.

## Rules

- **Plan first, then work:** nothing is done that is not in the plan; the item is opened before the work, not
  written up after it.
- No line in the Worklog is ever deleted or edited; a wrong entry gets a "correction" line below it.
- A Kanban item starts with a short bold title (`**Title:** detail`): the dashboard shows the bold part as its label.
- Category lanes are `## 1. Name`, their first item `- [ ] **Done when:** …` (not counted; the dashboard shows it as
  the category's definition of done).
- Lanes named "Later" or "Parked" do not count towards progress.
- The category table on the desk is `| 1 | Name | 🟢 open |`.
- Numbers are measured, never estimated; what was not measured says "not measured".
- Commits are the user's: do not add yourself as a co-author unless the user wants it.
