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

## What you get

**The skill** changes how Claude Code works with you:

- **It asks before it builds.** One question at a time, each with a recommendation, until a developer who knows nothing
  about the project could build it from the written record.
- **It plans every task,** as small as the work: what the code has now, what will change, when it is done. A quick fix is only
  written down, unless you want a plan for that too (`plan: always`).
- **It writes everything down,** a typo included: what was done, why, how it was checked, which files, which commit.
- **It cannot forget to.** A hook follows what changes in the project. While something is not written down, Claude is sent back
  before it can finish its answer; and if a session dies halfway, the next one fills the gap.
- **It works while you are away.** All questions up front, then you say "go" and leave. It never releases, pays, deletes
  or messages anyone without your explicit permission.

**The dashboard** shows it, in Obsidian:

| | |
|---|---|
| **One screen per project** | Progress, hours, what is next, what waits on you, what was done lately. Nothing to scroll. |
| **A tree of tasks** | Subtasks at any depth. A task stays locked until everything under it is done. Drag to reorder. |
| **Work hours** | A year grid like the one on GitHub, read from Claude's sessions and your commits. A timer for the rest. |
| **Today and Yours** | Today's list and everything that waits on you, across all projects. |
| **Decisions** | The calls Claude made while you were away, approved with one click. |
| **Copy for Claude** | One task, several, or everything that is ready, as a message with all the details. |
| **Reports** | What was done today, this week or this month, ready to send. |
| **Plain Markdown** | Everything is a note in your vault. You, Claude and the Kanban plugin edit the same files. |

![A project on one screen](docs/project.webp)

## Install

```bash
curl -fsSL https://raw.githubusercontent.com/HIMURAw/claude-project-desk/main/install.sh | bash
```

It installs the skill and its guard for Claude Code, lists your Obsidian vaults and puts the dashboard in the one you pick. Restart
Obsidian, and click the dashboard icon in the left ribbon. Run the same line again to update. It needs `git` and
`python3`, on Linux or macOS.

Then either say *"grill me"* in Claude Code, or press **New project** in the dashboard.

<details>
<summary>Other ways to install</summary>

**Only the skill and its guard, as a Claude Code plugin:**

```
/plugin install project-desk --marketplace HIMURAw/claude-project-desk
```

**Only the dashboard, by hand** (Windows too): copy `main.js`, `manifest.json` and `styles.css` from
[`obsidian-plugin/project-dashboard/`](obsidian-plugin/project-dashboard/) to
`<your vault>/.obsidian/plugins/project-dashboard/`, then turn on **Project Dashboard** in Settings → Community plugins.

**From a clone:** `./install.sh --vault ~/Notes` (no questions), `--no-vault` (skill only), `--project ~/code/my-app`
(skill for one project), `--no-guard` (without the hook; `desk.py guard off` switches it off later).

</details>

Obsidian is optional: without it the desk is plain Markdown and the method works the same.

## Privacy

Nothing leaves your computer. The dashboard reads git and the session files Claude Code already keeps, and stores only start
and end times. The guard keeps the names of changed files in `~/.claude/project-desk`, never their contents; it is silent in
projects without a desk. There is no account, no server and no telemetry.

## What it costs

Little, by design. A session in a project with a desk starts with about 300 words that cover everyday work, and the skill itself is only
loaded for big things. Measured with Sonnet 5.5 on two small jobs, as an average: $0.072 with the skill (6 runs), $0.064 without it
(4 runs). Before 3.3 it was $0.095. A long run on its own costs more, because it also plans, checks and reports. In projects
without a desk the guard says nothing; only the short description of the skill is there, as with any skill.

## More

- [The dashboard](docs/dashboard.md): every feature, the keyboard, how the hours are counted
- [The method](docs/method.md): the grill gate, the desk, the guard, the loop, the "while I'm away" run
- [An example desk](examples/Desks/Recipe%20Box/), a few weeks into a project
- [Changelog](CHANGELOG.md) · [Contributing](CONTRIBUTING.md)

I built this for my own projects and use it every day. If something is unclear or broken,
[open an issue](https://github.com/HIMURAw/claude-project-desk/issues).

## Credits

The grill gate's discipline (one question per turn, a recommendation with each, look things up instead of asking, a
written record) comes from Matt Pocock's [grill-me](https://github.com/mattpocock/skills) skill (MIT).

## License

[MIT](LICENSE)
