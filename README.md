# claude-project-desk

**A plan-first way of working with Claude Code.** Claude grills you before a single line of code, keeps every
project on a desk of plain Markdown files, plans before every task, logs every piece of work, and can work through a
whole list on its own while you are away. An Obsidian plugin shows every project as a tree of tasks, next to a
year grid of the hours that went into it.

[Türkçe](README.tr.md)

![A project: its progress and the task tree](docs/project.webp)

## Why

Working with an AI coding agent goes wrong in familiar ways: it starts building before anyone knows what "done"
means, a week later nobody remembers what was changed or why, and "how much did we actually get done?" has no
answer. This skill fixes the process rather than the prompts:

- **Nothing is built until it has been decided.** The grill gate asks one question at a time, each with a
  recommendation, across 11 branches, until a developer who knows nothing about the project could build v1 from the
  written record alone.
- **Every task is planned first,** small fixes and side bugs included: what the code has now → what will change →
  files → done when.
- **Work is a tree, and nothing closes before what is under it.** A task can hold subtasks at any depth. While one of
  them is open, the task above is locked.
- **Every piece of work is logged** in an append-only worklog: what, why, how it was verified, the commit.
- **Numbers are measured.** The work report counts commits, lines and tests from git; Claude's hours come from its own
  session files, and what can only be estimated says so.
- **"While I'm away" mode:** Claude asks all its questions up front, you say "go" and leave, it works through the
  list without asking and reports when you are back.

I built this for my own projects with Claude Code, where it has run every day since November 2026.

## What is in the repo

| Path | What |
|---|---|
| [`skills/project-desk/SKILL.md`](skills/project-desk/SKILL.md) | The Claude Code skill: the desk, the loop, the "while I'm away" run, the rules |
| [`skills/project-desk/grill.md`](skills/project-desk/grill.md) | The grill gate: rules, the 11-branch decision tree, the detail checklist, the record format |
| [`skills/project-desk/new_desk.py`](skills/project-desk/new_desk.py) | Sets up a desk (Python 3, no dependencies) |
| [`obsidian-plugin/project-dashboard/`](obsidian-plugin/project-dashboard/) | The Obsidian plugin: every project on one screen, and the task tree, hours and commits of each |
| [`examples/Desks/Recipe Box/`](examples/Desks/Recipe%20Box/) | A filled-in example desk, a few weeks into a project |

## Install

```bash
curl -fsSL https://raw.githubusercontent.com/HIMURAw/claude-project-desk/main/install.sh | bash
```

It installs the skill for Claude Code, lists your Obsidian vaults and puts the dashboard in the one you pick. Restart
Obsidian, and click the dashboard icon in the left ribbon. Run the same line again to update. It needs `git` and
`python3`, on Linux or macOS.

Then either say *"grill me"* in Claude Code, or press **New project** in the dashboard.

<details>
<summary>Other ways to install</summary>

**Only the skill, as a Claude Code plugin** (Windows too):

```
/plugin install project-desk --marketplace HIMURAw/claude-project-desk
```

**Only the dashboard, by hand** (Windows too): copy `main.js`, `manifest.json` and `styles.css` from
[`obsidian-plugin/project-dashboard/`](obsidian-plugin/project-dashboard/) to
`<your vault>/.obsidian/plugins/project-dashboard/`, then turn on **Project Dashboard** in Settings → Community plugins.

**From a clone:** `./install.sh --vault ~/Notes` (no questions), `--no-vault` (skill only), `--project ~/code/my-app`
(skill for one project).

</details>

Obsidian is optional: without it the desk is plain Markdown and the method works the same.

## How it works

```
 new project / big work      every task                         you leave
 ───────────────────────     ─────────────────────────────      ──────────────────────────────
 grill gate (11 branches)    plan → decide → build → verify     prepare: every task tagged
 record read, "correct"       → Kanban ✅ → Worklog entry        🟢 ready / 🟡 question / 🔵 yours
 → desk set up               end of round: work report          all 🟡 asked at once → "go"
                                                                works alone → report
```

### 1. The grill gate

Say *"grill me"* or start a new project. Claude closes 11 branches in order, one question per turn:

problem · users and payers · one goal · scope · flow · data and access · screens and copy · tech · time and cost ·
pre-mortem · tomorrow morning

Seven of them are critical (★). Vague words are not accepted ("users" → who, by name?), "I don't know" becomes a task
with a deadline, and anything the code or the web can answer is looked up instead of asked. The answers land in
`Grill.md` as they come. No repo, no scaffold, no code until the critical branches are closed and you have read the
record and said "correct". See [`grill.md`](skills/project-desk/grill.md).

### 2. The desk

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

### 3. The loop

Give Claude a list of work and it will:

1. save your raw list, read the code and write `<Topic> Plan.md`: decisions first, then the build order, then for
   every item *what the code has now → what will change → files → done when*;
2. ask all the decisions at once, with a recommendation for each;
3. build in order, subtasks before the task above them: each finished item is ticked on the Kanban with its commit and gets a Worklog entry;
4. verify every item with a test or a scripted proof, and run a security pass after a big round;
5. put what it cannot try itself (a phone, a live account) in the "To test" lane;
6. finish with a **work report** measured from git: commits, files, lines, tests, a full breakdown, security
   findings, what is left for you.

### 4. While you are away

Write down what you want done. Claude tags every item `🟢 ready`, `🟡 question` or `🔵 yours`, asks every question in
one go and asks for any permission the work needs (a release, a production server) for this round only. You say
**"go"** and leave. It works through every ready item without asking. A reversible decision on the way is made with the
recommended option and written down for you to confirm; an irreversible one is skipped. Releases, production
databases, payments, messages to other people and deletions are never done without that explicit permission. When you
are back: what is done, what needs you, what was skipped and why.

## The dashboard

The plugin uses your Obsidian theme's own colors and fonts, in English or Turkish. Every `Desk.md` with a ` ```desk `
block in your vault is a project.

**The task tree.** `Kanban.md` holds it as ordinary indented tasks, so you, Claude and the
[Kanban](https://github.com/mgmeyers/obsidian-kanban) plugin can all work on the same file:

```markdown
- [ ] **Share link:** a recipe opens without an account, read only
	Done when a guest on a phone sees the recipe and cannot change it.
	- [x] **Link token:** random per recipe, can be revoked → ✅ `f2d90b4`
	- [ ] **Guest page:** the recipe without the app around it
		- [ ] **Hide owner actions:** no edit, no delete
```

- **Overview** is one screen with nothing to scroll: the hours, the progress of every lane, what is next, what waits on you
  and what was done lately. Click anything to get to it. In a narrow pane it becomes an ordinary page.
- A task with open work under it shows a lock instead of a checkbox, and tells you what it waits for.
- Adding or reopening work under a finished task reopens everything above it.
- **Next** is always a task that can really be started: nothing open under it, nothing it waits on you for.
- Pick a task to read what it is: its details, what must finish first, its commits with their size, and what the
  worklog says about it. Tick it, edit it or add subtasks right there.
- **Drag a task** with the mouse: between two rows to reorder it, onto a row to put it under that task, onto a lane to
  move it there. Everything under it comes along.
- **Right-click** for the rest: mark as urgent, move, delete, or *Copy for Claude*, which puts the task, its details and
  its files on the clipboard as a message for Claude Code. Double-click edits.
- **Ctrl+Z** takes back the last change, as long as nobody else changed the file since.
- Arrow keys move through the tree, Space ticks, Enter opens, Alt+↑/↓ moves the task.

![A finished task with its commit and its worklog entry](docs/task.webp)

**All projects.** Drag them into the order you want, right-click to change a target date or to put a project on the shelf.
The command *Add a task to a project* works from any note; give it a hotkey.

![Every project and the hours that went into them](docs/hours.webp)

**The hours.** A grid like the one on GitHub, up to a year long, per project and for all of them together. Click a day to
see what was done. It has three readings:

- **Work** is the time that went into the project, yours and Claude's together. It is an estimate, worked out from Claude's
  sessions, your messages and your commits: two of them less than 1.5 hours apart count as work in between (coding, trying
  out, testing), unless you were on another project then, and a commit with nothing before it brings one hour along. In a
  shared repo only your own commits count. Hours that leave no trace, such as meetings, can be added from the ⋯ menu.
- **Claude** is only the time Claude was working.
- **Commits** counts them.

Claude's time is measured from the session files Claude Code keeps in `~/.claude/projects`:

- time counts from your message to the end of Claude's answer, its own background jobs included; the time Claude waits
  for you does not;
- each stretch goes to the project whose files Claude was touching, so one session can work on several projects;
- sessions running side by side count once.

Nothing leaves your computer. Only start and end times are kept, in `hours.json` in the plugin's folder, so the grid
survives when Claude Code deletes its old session files (after 30 days by default). Days from before that are
**estimated** from the times of your messages (`history.jsonl`) and commits, scaled by how the same estimate does on the
days that were measured. They are marked as an estimate, and the total gets a "≈". You can turn this off in the settings.

**The block that registers a project:**

```desk
title: Recipe Box v1
subtitle: Ten home cooks save and share recipes every week
repo: ~/code/recipe-box
start: 2026-11-02
end: 2026-12-14
```

Only `title` is needed. `repo` brings the commits and the hours, `end` the target date, `extra` hours you add by hand. A ` ```projects ` block shows all
projects in any note, a home page say. The plugin is desktop only, because it reads git and the session files.

The method started in Turkish, so the plugin also reads Turkish desks: `Masa.md`, `İş Defteri.md`, ` ```pano `,
`Yapılıyor`, `Bitti`, `**Bitti ölçüsü:**`.

**Development:** there is no build step, `main.js` is the source. `node --test` runs the tests.

## Credits

The grill gate's discipline (one question per turn, a recommendation with each, look things up instead of asking, a
written record) comes from Matt Pocock's [grill-me](https://github.com/mattpocock/skills) skill (MIT).

## License

[MIT](LICENSE)
