# The notes of a desk

`desk.py` and `new_desk.py` write these formats. Read this when you write a note by hand, or write a report.

| Note | What it is for |
|---|---|
| `Desk.md` | Where the project stands: goal, order of the categories, decisions waiting for the user, status table, and the `desk` block |
| `Kanban.md` | The task tree |
| `Worklog.md` | Every piece of work. Only added to |
| `Earlier Work.md` | Optional: what was done before the worklog began, `## 2026-05-18` headings and one `- **Title** \`hash\`` line per piece of work. The dashboard counts it and shows it under each day |
| `Decisions.md` | Date · decision · why · who |
| `Later.md` | Ideas that wait until the goal is reached |
| `Notes.md` | The user's own notes. When one becomes work, put it on the board and write "→ Kanban" next to it |
| `Grill.md` | What was settled before the start ([`grill.md`](grill.md)) |
| `<Topic> Plan.md` | The plan of one big list of work, with its report on top |

Turkish desks (`Masa.md`, `İş Defteri.md`, `Kararlar.md`, `Sonrası.md`) work the same; the tool and the dashboard read both.

## Desk.md

````markdown
```desk
title: Recipe Box v1
subtitle: Ten home cooks save and share recipes every week
repo: ~/code/recipe-box
start: 2026-11-02
end: 2026-12-14
user: Sam
```
````

Only `title` is needed. `repo` is what the guard and the dashboard follow. `user` is the name in decisions that wait for an OK
(without it: "the user"). `plan: always`
asks for a plan before a quick fix too. The table of categories is `| 1 | Name | 🟢 open |`.

The first goal of every project is that what exists works, not new features. So a new desk has seven categories, each with a
measurable *done when*: UI / UX · Function and tests · Security · Data and backups · Performance and load · Release and
monitoring · Docs.

## Kanban.md

```markdown
## Doing

- [ ] **Share link:** a recipe opens without an account, read only [[Share Link Plan]]
	Done when: a guest on a phone sees the recipe and cannot change it.
	- [x] **Link token:** random per recipe, can be revoked → ✅ `f2d90b4`
	- [ ] **Guest page:** the recipe without the app around it 🟢 ready
```

- Lanes are `##` headings: Doing · To test · `1.` … `N.` the categories · Done · Later. Lanes named Later or Parked do not count.
- A subtask is one tab deeper than its task. Lines without a checkbox are details of the task above them.
- The first line of a category is `- [ ] **Done when:** …`. It is not a task.
- A task with open work under it is locked. A hand-made tick on it counts as not done.
- At the end of a line: `🟢 ready`, `🟡 question`, `🔵 yours`, and the user's own `#today` and `#urgent`.

## Worklog.md

One `## 2026-12-13` heading per day, today's at the end. An entry is one `- ` line, with what was measured under it:

```markdown
- **Link token:** A random token per recipe, so that links cannot be guessed. Checked: share.spec.ts 6/6. `f2d90b4`
	- Files (2): `share.ts`, `share.spec.ts`
```

## Decisions.md

`| 2026-12-11 | The guest page has no sign-up button | v1 promises a page to read | Claude's call, for the user to confirm |`

The dashboard finds a waiting decision by exactly these last words, and replaces them when the user approves it.
A reply instead of an OK reads `answered by the user 💬 2026-12-16: …` (in a list: a `💬` line below). Act on it, then
`desk.py answered "DECISION"` turns the 💬 into ✅.

## The work report

At the top of the plan, when a round is finished. It answers "what did you do, and how much was it?", so nothing is left out
because it was small.

1. **In numbers:** commits, files, lines, migrations, tests, releases. From `desk.py report --since DATE`, never from memory.
2. **What changed,** part by part, in words the user knows.
3. **Everything:** a table with item · what was done · commit · files. Every test file with its result, small tasks and tools too.
4. **Security:** severity · finding · status.
5. **To test,** and what was **left open on purpose.**
