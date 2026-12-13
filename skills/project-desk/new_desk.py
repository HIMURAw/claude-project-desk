#!/usr/bin/env python3
"""Set up a project desk: a folder of plain Markdown files that Claude keeps up to date.

Files it creates (an existing file is NEVER overwritten; it is skipped and reported):
  Desk.md       the status page, with a ```desk block (the Project Dashboard plugin finds it)
  Kanban.md     an Obsidian Kanban board: Doing · To test · 1..N categories · Done · Later
  Worklog.md    the permanent record of every piece of work (append only)
  Decisions.md  decisions and why
  Later.md      ideas that wait until the current goal is done
  Notes.md      the user's free notes
  Grill.md      the grill gate's record (grill.md); left alone if the grill already created it

Example:
  python3 new_desk.py --name "Example App" --title "Example App v1" \\
    --goal "Five teams use it every day without asking for help" --tag EXAMPLE \\
    --repo ~/code/example-app --start 2026-11-08 --end 2026-12-01 \\
    --category "UI / UX|Every screen works on a phone" --category "Tests|Main flows green in end-to-end tests"

The desk root is --root, else $DESK_ROOT, else ./Desks. Without --category the seven v1 categories are used.
"""
import argparse
import datetime as dt
import os
import sys

# The first goal of any project is not new features: it is that what exists works, the known security list is
# empty and it stays up under load.
DEFAULT_CATEGORIES = [
    ("UI / UX", "Every public screen works on phone and desktop · no promise the product does not keep · 0 broken links"),
    ("Function and tests", "Written flow list per role is complete · main flows green in automated tests"),
    ("Security", "Dependency audit clean · authorization and tenant checks on every endpoint · 0 known holes"),
    ("Data and backups", "Daily backup off the server · 1 restore rehearsal passed"),
    ("Performance and load", "p95 < 500 ms at the target number of concurrent users · error rate < 0.1%"),
    ("Release and monitoring", "One-command release · downtime alert works"),
    ("Docs", "Flows, setup and environment variables written down"),
]

GRILL_BRANCHES = ["Problem", "Users and payers", "One goal", "Scope", "Flow", "Data and access", "Screens and copy",
                  "Tech", "Time and cost", "Pre-mortem", "Tomorrow morning"]
CRITICAL = {1, 2, 3, 4, 5, 9, 11}


def write(path: str, content: str, report: list) -> None:
    if os.path.exists(path):
        report.append(f"  skipped (already there): {os.path.basename(path)}")
        return
    with open(path, "w", encoding="utf-8") as f:
        f.write(content)
    report.append(f"  created: {os.path.basename(path)}")


def main() -> int:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--name", required=True, help="Folder name of the desk")
    p.add_argument("--title", help="Big title on the dashboard, e.g. 'Example App v1' (default: name)")
    p.add_argument("--goal", default="", help="One-sentence goal")
    p.add_argument("--tag", help="Short band label (default: name)")
    p.add_argument("--repo", default="", help="Local git repo (for the commit graph)")
    p.add_argument("--start", default=dt.date.today().isoformat(), help="YYYY-MM-DD (default: today)")
    p.add_argument("--end", default="", help="Target date YYYY-MM-DD (empty: no timeline bar)")
    p.add_argument("--note", default="v1 rule: no new features; what exists works flawlessly first.")
    p.add_argument("--category", action="append", default=[], help="'Name|done when' (repeatable)")
    p.add_argument("--root", default=os.environ.get("DESK_ROOT", "Desks"), help="Desk root (default: $DESK_ROOT or ./Desks)")
    a = p.parse_args()

    for label, value in (("--start", a.start), ("--end", a.end)):
        if value:
            try:
                dt.date.fromisoformat(value)
            except ValueError:
                p.error(f"{label} must be YYYY-MM-DD, got {value!r}")

    folder = os.path.join(os.path.expanduser(a.root), a.name)
    os.makedirs(folder, exist_ok=True)
    title = a.title or a.name
    tag = a.tag or a.name
    repo = a.repo
    today = dt.date.today()
    categories = [tuple((c.split("|", 1) + [""])[:2]) for c in a.category] or DEFAULT_CATEGORIES

    block = "\n".join(line for line in [
        "```desk",
        f"title: {title}",
        f"subtitle: {a.goal}" if a.goal else "",
        f"tag: {tag}",
        f"repo: {repo}" if repo else "",
        f"start: {a.start}",
        f"end: {a.end}" if a.end else "",
        "measure: Status",
        f"note: {a.note}" if a.note else "",
        "```",
    ] if line)
    cat_table = "\n".join(f"| {i} | {name} | {'🟢 open' if i == 1 else '⬜'} |" for i, (name, _) in enumerate(categories, 1))
    n = a.name

    desk = f"""# {title} desk

*Workspace. Opened: {today.isoformat()}.*
*What is here: this page (status) · [[{n}/Kanban|Kanban]] (the work) · [[{n}/Worklog|Worklog]] (every piece of work, append only) · [[{n}/Decisions|Decisions]] · [[{n}/Later|Later]] · [[{n}/Notes|Notes]] · [[{n}/Grill|Grill]] (what was settled before starting) · **Dashboard**: ribbon icon → Projects → {title}.*

{block}

## Goal

{a.goal or "*One sentence: what will \"done\" mean?*"}

**Time:** {a.start}{f" → {a.end}" if a.end else ""} · **Now:** category 1 / {len(categories)}

## Order: categories, one at a time

| # | Category | State |
|---|---|---|
{cat_table}

Each category's *done when* and its items are on the [[{n}/Kanban|Kanban]]. When a category is done, the next one opens.

> Every piece of work stays in the [[{n}/Worklog|Worklog]] (never deleted, only appended).

## Decisions waiting on you

- [ ] *(none)*

## From you

- [ ] *(nothing yet)*

## Status

| Area | Measure | Today | Target |
|---|---|---|---|
| Example | Flows green in automated tests | 0 | all |
"""

    lanes = "\n\n".join(
        f"## {i}. {name}\n\n" + (f"- [ ] **Done when:** {done}\n" if done else "")
        for i, (name, done) in enumerate(categories, 1)
    )
    collapse = ",".join(["false", "false"] + ["false" if i == 1 else "true" for i in range(1, len(categories) + 1)] + ["true", "true"])
    kanban = f"""---

kanban-plugin: board

---

## Doing

- [ ] **First task:** settle the goal and the categories


## To test (by hand, live)



{lanes}

## Done



## Later (not in this goal)



%% kanban:settings
```
{{"kanban-plugin":"board","list-collapse":[{collapse}]}}
```
%%"""

    worklog = f"""# Worklog: {title}

The permanent record of every piece of work. The answer to "what did you do?" is here.

**Rules:**
- **No line in this file is ever deleted or changed.** New entries are only added at the bottom.
- If something is undone or turns out wrong, the old line stays; a new "correction" line goes below it.
- When an item moves to Done on the Kanban, a line lands here too.
- Every entry: what was done, why, how it was verified, the commit, and whether it is live. Plain words.

Related: [[{n}/Kanban|Kanban]] · [[{n}/Decisions|Decisions]] · [[{n}/Desk|Desk]]

---

## {today.isoformat()}

- Desk set up (Desk, Kanban, Worklog, Decisions, Later, Notes); the project is on the Projects dashboard.
"""

    decisions = f"""# Decisions: {title}

Every decision, with its date and reason. A changed decision is not deleted; the new one goes below it.

| Date | Decision | Why | Who |
|---|---|---|---|
| {today.isoformat()} | Desk opened | Plan, work and record in one place | |
"""
    later = f"""# Later: {title}

Ideas that do not go into the code until this goal is done. One line each; after the goal they come as their own release.

-
"""
    notes = f"""# Notes: {title}

*Free notes. Claude reads them; when one becomes work it moves to the Kanban and gets "→ Kanban" next to it.*

"""
    rows = "\n".join(f"| {i}{' ★' if i in CRITICAL else ''} | {b} | | | ⏳ |" for i, b in enumerate(GRILL_BRANCHES, 1))
    grill = f"""# {title} grill

*Started: {today.isoformat()} · Closed: — · Gate: 🔴 closed*
*Method: the project-desk skill's `grill.md`. No code until the ★ branches are closed and the record has been read and called "correct".*

| # | Branch | Decision | Source | State |
|---|---|---|---|---|
{rows}

## Not in v1

## Pre-mortem

## Tomorrow morning

## Gate

- [ ] ★ branches closed
- [ ] the record was read and called "correct"
"""

    report = []
    for fname, content in (("Desk.md", desk), ("Kanban.md", kanban), ("Worklog.md", worklog),
                           ("Decisions.md", decisions), ("Later.md", later), ("Notes.md", notes), ("Grill.md", grill)):
        write(os.path.join(folder, fname), content, report)
    print(f"Desk: {folder}/")
    print("\n".join(report))
    with open(os.path.join(folder, "Desk.md"), encoding="utf-8") as f:
        text = f.read()
    try:        # so that desk.py and the guard know it right away
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
        sys.dont_write_bytecode = True
        import desk
        desk.register(folder)
    except (ImportError, OSError):
        pass
    if "```desk" not in text and "```pano" not in text:
        print("Note: Desk.md was already there without a ```desk block; add it by hand so the dashboard finds it:")
        print(block)
    return 0


if __name__ == "__main__":
    sys.exit(main())
