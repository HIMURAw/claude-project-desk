<h1 align="center">claude-project-desk</h1>

<p align="center"><b>Plan first, then let Claude Code build.</b><br>
A Claude Code skill that works from a written plan, and an Obsidian dashboard that shows where every project stands.</p>

<p align="center">
  <a href="https://github.com/HIMURAw/claude-project-desk/releases/latest"><img alt="Release" src="https://img.shields.io/github/v/release/HIMURAw/claude-project-desk?color=7c5cd6"></a>
  <a href="https://github.com/HIMURAw/claude-project-desk/actions/workflows/test.yml"><img alt="Tests" src="https://github.com/HIMURAw/claude-project-desk/actions/workflows/test.yml/badge.svg"></a>
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-7c5cd6"></a>
</p>

<p align="center"><a href="#install">Install</a> · <a href="docs/dashboard.md">The dashboard</a> · <a href="docs/method.md">The method</a> · <a href="README.tr.md">Türkçe</a></p>

![Opening a project, moving a task and approving a decision](docs/demo.webp)

Claude Code is fast, and a week later nobody knows what was done, why, or what is left. This gives every project a **desk**: a
folder of plain Markdown notes with the plan, the open work, the decisions and a log of everything that was done. Claude keeps it,
you read it.

## Install

```bash
curl -fsSL https://raw.githubusercontent.com/HIMURAw/claude-project-desk/main/install.sh | bash
```

Linux or macOS, with `git` and `python3`. It asks which Obsidian vault gets the dashboard; restart Obsidian after it. The same line
updates. Then, in Claude Code:

| You say | What happens |
|---|---|
| *"set up a desk"* | A project you already have gets its notes and shows up on the dashboard |
| *"grill me"* | A new project starts with questions, one at a time, until the plan is clear |
| *"prepare, I'm leaving soon"*, then *"go"* | All questions first, then Claude works alone until you are back |

<details>
<summary>Other ways to install, and how to remove it</summary>

**Only the skill, as a Claude Code plugin:** `/plugin install project-desk --marketplace HIMURAw/claude-project-desk`

**Only the dashboard, by hand** (Windows too): copy `main.js`, `manifest.json` and `styles.css` from the
[latest release](https://github.com/HIMURAw/claude-project-desk/releases/latest) to
`<your vault>/.obsidian/plugins/project-dashboard/`, then turn on **Project Dashboard** in Settings → Community plugins.

**From a clone:** `./install.sh --vault ~/Notes` (no questions), `--no-vault` (skill only), `--project ~/code/my-app`
(skill for one project), `--no-guard` (without the hook).

**Remove it:** `./install.sh --uninstall --vault ~/Notes`, or without a clone:

```bash
curl -fsSL https://raw.githubusercontent.com/HIMURAw/claude-project-desk/main/install.sh | bash -s -- --uninstall
```

Your notes stay, and so does everything else in Claude Code's settings.

</details>

## What it looks like

You ask for something the way you always do:

> total() counts an item with quantity 0 as one, fix that. also theres a typo in the readme (recieve), and bump the version to 1.2.1

Claude does the work, and this is in the worklog before it answers. From a real run:

- **Fix total() for quantity 0:** a zero quantity item now adds nothing; a missing quantity still counts as one. Checked: 2 tests pass. `c0bd659`
  - Files (2): `src/cart.js`, `test/cart.test.js`
- **Fix readme typo:** "recieve" is now "receive". Checked in the diff. `c0bd659`
  - Files (1): `README.md`
- **Bump version to 1.2.1:** version went from 1.2.0 to 1.2.1. Checked in the diff. `c0bd659`
  - Files (1): `package.json`

Claude writes the sentence; the files and the commit come from git.

## The skill

- **Asks before it builds.** One question at a time, each with a recommendation, until someone who knows nothing about the project
  could build it from the record.
- **Plans in the open.** What the code has now, what will change, when it is done. A quick fix needs no plan, unless you want one
  (`plan: always`).
- **Cannot forget to write it down.** A hook follows what changes in the project. While something is missing, Claude is sent back
  before it can finish its answer. If a session dies halfway, the next one fills the gap.
- **Works while you are away.** It never releases, pays, deletes or messages anyone without your explicit permission.

## The dashboard

![A project on one screen](docs/project.webp)

- **One screen per project:** progress, what is next, what waits on you, what was done lately
- **Work hours,** read from Claude's sessions and your commits, with a timer for the rest
- **Decisions** Claude made while you were away, approved with one click
- **Live:** a task Claude adds shows up in about 0.2 seconds
- **Reports** of today, this week or this month, ready to send

![The task tree with a task open](docs/task.webp)

- **A tree of tasks:** a task stays locked until everything under it is done. Drag to reorder
- **Copy for Claude:** one task, several, or everything that is ready, as one message

Obsidian is optional. Without it the desk is plain Markdown and the method works the same.

## Questions

**Does it cost many tokens?** Little for everyday work. On two small jobs a run took $0.072 with the skill and $0.064 without it (Sonnet
5.5, averages of 6 and 4 runs). A long run on its own costs more, because it also plans, checks and reports.

**Does anything leave my computer?** Not through this. No account, no server, no telemetry. The dashboard reads git and the session files
Claude Code already keeps, and stores only start and end times. The hook keeps the names of changed files, never their contents.

**What does the dashboard read outside my vault?** Three things, all on your own computer, to show work hours, commits and what Claude
is doing now:

- **Claude Code's session files and message list** in `~/.claude`, to see when there was work on a project. Only times are kept. You can
  turn the hours off or choose another folder in the settings.
- **Git history** of the repos you name in a desk, and of the repos next to them, so that work there is not counted twice. It calls your
  own `git` to read and never changes a repo.
- **The state of the skill** in `~/.claude/project-desk`, for the task Claude has started.

It writes only inside your vault and makes no network requests.

**What about projects without a desk?** The hook stays silent there.

**Can I edit the notes myself?** Yes. You, Claude and the Kanban plugin work in the same files.

**Is it only in English?** The dashboard speaks English, German, Spanish, French, Portuguese (Brazil), Turkish, Chinese (Simplified) and Japanese, and follows the language of Obsidian. Apart from English and Turkish the translations have not been read by a native speaker yet: [corrections and new languages are welcome](CONTRIBUTING.md). Your tasks can be in any language; the notes of a new desk are set up in English or Turkish.

## More

[The dashboard](docs/dashboard.md) · [The method](docs/method.md) · [An example desk](examples/Desks/Recipe%20Box/) ·
[Changelog](CHANGELOG.md) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md)

I built this for my own projects and use it every day. If something is unclear or broken,
[open an issue](https://github.com/HIMURAw/claude-project-desk/issues).

The way it asks questions (one per turn, a recommendation with each, look things up instead of asking) comes from Matt Pocock's
[grill-me](https://github.com/mattpocock/skills) (MIT). This project is [MIT](LICENSE) too.
