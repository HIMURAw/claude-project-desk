# claude-project-desk

**A plan-first way of working with Claude Code.** Claude grills you before a single line of code, keeps every
project on a desk of plain Markdown files, plans before every task, logs every piece of work, and can work through a
whole list on its own while you are away. An Obsidian plugin turns the desk into a progress dashboard.

[Türkçe](README.tr.md)

![The Project Dashboard for the example desk](docs/dashboard.webp)

## Why

Working with an AI coding agent goes wrong in familiar ways: it starts building before anyone knows what "done"
means, a week later nobody remembers what was changed or why, and "how much did we actually get done?" has no
answer. This skill fixes the process rather than the prompts:

- **Nothing is built until it has been decided.** The grill gate asks one question at a time, each with a
  recommendation, across 11 branches, until a developer who knows nothing about the project could build v1 from the
  written record alone.
- **Every task is planned first,** small fixes and side bugs included: what the code has now → what will change →
  files → done when.
- **Every piece of work is logged** in an append-only worklog: what, why, how it was verified, the commit.
- **Numbers are measured, never estimated.** The work report counts commits, lines and tests from git.
- **"While I'm away" mode:** Claude asks all its questions up front, you say "go" and leave, it works through the
  list without asking and reports when you are back.

I built this for my own projects with Claude Code, where it has run every day since November 2026.

## What is in the repo

| Path | What |
|---|---|
| [`skills/project-desk/SKILL.md`](skills/project-desk/SKILL.md) | The Claude Code skill: the desk, the loop, the "while I'm away" run, the rules |
| [`skills/project-desk/grill.md`](skills/project-desk/grill.md) | The grill gate: rules, the 11-branch decision tree, the detail checklist, the record format |
| [`skills/project-desk/new_desk.py`](skills/project-desk/new_desk.py) | Sets up a desk (Python 3, no dependencies) |
| [`obsidian-plugin/project-dashboard/`](obsidian-plugin/project-dashboard/) | The Obsidian plugin: every project on one screen, and a dashboard per project |
| [`examples/Desks/Recipe Box/`](examples/Desks/Recipe%20Box/) | A filled-in example desk, a few weeks into a project |

## Install

```bash
git clone https://github.com/HIMURAw/claude-project-desk
cd claude-project-desk
./install.sh                          # the skill, for every project (~/.claude/skills)
./install.sh --project ~/code/my-app  # or for one project only
./install.sh --vault ~/Notes          # plus the dashboard plugin in your Obsidian vault
```

For the dashboard, turn on **Project Dashboard** in Obsidian's community plugins, and install the
[Kanban](https://github.com/mgmeyers/obsidian-kanban) plugin for the board. Neither is required: without Obsidian the
desk is plain Markdown and the method works the same.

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
| `Kanban.md` | Doing · To test · numbered categories with a **Done when** · Done · Later |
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
3. build in order: each finished item is ticked on the Kanban with its commit and gets a Worklog entry;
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

The plugin finds every `Desk.md` with a ` ```desk ` block in your vault:

- **Projects:** every project as a card: work done vs. time passed, days left or late, urgent items, days since the
  last commit or worklog entry. Also as a ` ```projects ` block in any note, a home page say.
- **A project's dashboard:** progress, timeline, what is being done now, categories with their *done when*, the commit
  graph and lines changed from the repo, the latest worklog entries, and a box to add a task to the Doing lane.

```desk
title: Recipe Box v1
subtitle: Ten home cooks save and share recipes every week
tag: RECIPES
repo: ~/code/recipe-box
start: 2026-11-02
end: 2026-12-14
measure: Status
note: v1 rule: no new features; what exists works flawlessly first.
```

![A project's dashboard: progress against the schedule, counts, quick add](docs/project.webp)

![Further down: measures, the activity graph and the latest worklog entries](docs/project-activity.webp)

`repo` is optional (no commit graph without it), `end` too (no timeline bar). The plugin is desktop only, because it
reads git.

The method started in Turkish, so the plugin also reads Turkish desks: `Masa.md`, `İş Defteri.md`, ` ```pano `,
`Yapılıyor`, `Bitti`, `**Bitti ölçüsü:**`.

## Credits

The grill gate's discipline (one question per turn, a recommendation with each, look things up instead of asking, a
written record) comes from Matt Pocock's [grill-me](https://github.com/mattpocock/skills) skill (MIT). The dashboard
embeds the Kalam and Bricolage Grotesque fonts (SIL Open Font License).

## License

[MIT](LICENSE)
