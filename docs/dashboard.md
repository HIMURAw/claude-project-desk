# The dashboard

[← Back](../README.md) · [Türkçe](dashboard.tr.md)

The plugin uses your Obsidian theme's own colors and fonts, in the language of Obsidian: English, German, Spanish, French, Portuguese (Brazil), Turkish, Chinese (Simplified) or Japanese. Every `Desk.md` with a ` ```desk `
block in your vault is a project.

## One project

![A project on one screen](project.webp)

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
- **Right-click** for the rest: put it on today's list, mark it as urgent, move, delete, or *Copy for Claude*, which puts
  the task, its details and its files on the clipboard as a message for Claude Code. Double-click edits.
- **Several at once:** Ctrl+click adds a task, Shift+click everything up to it. Then copy them all for Claude, finish them,
  put them on today's list or delete them. One undo takes it all back.
- **Paste a screenshot** while editing a task, or drop a file on it: it is saved in your vault and shown in the details.
- **Copy everything that is ready, for while I'm away** (⋯ menu): one message with every task that can be started and the
  rules of a run without you.
- **The pace.** Next to the progress: when the open work would be done if it goes on like the last two weeks. The label says
  how many tasks were finished and added. No date when open work is not shrinking, or when there is too little history.
- **Ctrl+Z** takes back the last change, as long as nobody else changed the file since.
- Everything works from the keyboard; `?` shows the list.

![A finished task with its commit and its worklog entry](task.webp)

## Every project

One screen again: the hours of all projects, the projects themselves, and two lists across all of them.

- **Today** is what you chose for today, and below it the next task of every project. Right-click a task to put it there. It
  is a `#today` tag on the line in `Kanban.md`, so Claude can read it too; it stays until the task is done.
- **Yours** is everything that waits on you, decisions included.
- Drag projects into the order you want, right-click to change a target date or to put one on the shelf.
- `/` searches the tasks of every project.
- A green dot marks the project Claude is working on right now.
- *Add a task to a project*, *Search every project*, *Report* and the timer are commands too; give them a hotkey.

## Decisions that wait for you

While you are away Claude makes the calls that can be undone and writes them into `Decisions.md` as "Claude's call, for the
user to confirm". The dashboard finds those lines, shows them under **Yours** and lets you approve them one by one. Approving
changes only those words, to "confirmed by the user ✅ 2026-12-13". If you do not agree, press **Reply**: your words
are saved next to the decision, and Claude reads them with your next message and acts on them.

## Report

What was done today, in the last 7 or the last 30 days, for one project or for all: hours, commits, worklog entries, what is
next and what waits on you. Copy it into a message or save it as a note.

![Every project and the hours that went into them](projects.webp)

## The hours

A grid like the one on GitHub, up to a year long, per project and for all of them together. Click a day to
see what was done. It has three readings:

- **Work** is the time that went into the project, yours and Claude's together. It is an estimate, worked out from Claude's
  sessions, your messages and your commits: two of them less than 1.5 hours apart count as work in between (coding, trying
  out, testing), unless you were on another project then, and a commit with nothing before it brings one hour along. In a
  shared repo only your own commits count.
- **The timer** is for work that leaves no trace: testing on a phone, a meeting, paper. Start it next to ⋯ or with `t`; it
  runs in the status bar and is added to the work hours. If it ran for more than three hours it asks how long it really was.
  Hours from before can be added in the ⋯ menu.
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

## Settings of a project

```desk
title: Recipe Box v1
subtitle: Ten home cooks save and share recipes every week
repo: ~/code/recipe-box
start: 2026-11-02
end: 2026-12-14
```

Only `title` is needed. `repo` brings the commits and the hours, `end` the target date, `extra` hours you add by hand. `plan: always` makes Claude plan quick fixes too. A ` ```projects ` block shows all
projects in any note, a home page say. The plugin is desktop only, because it reads git and the session files.

The method started in Turkish, so the plugin also reads Turkish desks: `Masa.md`, `İş Defteri.md`, ` ```pano `,
`Yapılıyor`, `Bitti`, `**Bitti ölçüsü:**`.
