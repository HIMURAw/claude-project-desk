# Big work

## A list of work

1. Keep the user's text as they wrote it, at the bottom of a new note `<Topic> Plan.md` in the desk's folder.
2. Read the code. Then write the plan above it: the **decisions** first (a table: question · your recommendation · why), then the
   **order**, then for every item *now → change → files → done when*. Write "unclear" where you do not know.
3. Put every item on the board, its steps as subtasks, with a link to the plan (`[[<Topic> Plan]]`). Split what takes more than half a
   day, or whose parts are checked separately, into three to seven.
4. Ask all decisions at once, the recommended option first. Record the answers (`decide --by user`).
5. Work through it. If the plan turns out wrong, write that into the task (`note`) and go on from there. What you cannot try yourself
   (a phone, a live account, a printer, real e-mail) goes to the lane "To test" with `🔵 yours` at its end. When the user has tried it:
   `done`, with "tried by <user>, works".
6. After a big round look at security: the changes themselves, permissions on every endpoint, identity and infrastructure.
   Confirm each finding in the code before you fix or report it. An important bug (a security hole, silent corruption, one that hid
   itself) is also written down as a principle where the user keeps such notes.
7. Finish with a **work report** at the top of the plan, see [`files.md`](files.md). `desk.py report --since DATE` measures the numbers.

## A new project

A new project, module, platform or release, or a list of work longer than a day, starts with the grill: one question per turn, each with
your recommendation, until a developer who knows nothing about it could build it from the record. No repo, no scaffold and no code before
the user has read the record and said "correct". Read [`grill.md`](grill.md) before the first question.

Then set up the desk (also when the user just says "set up a desk"). Take what you need from the record or the conversation and
use the defaults for the rest; ask only if the goal itself is unclear.

```bash
python3 new_desk.py --name "Recipe Box" --title "Recipe Box v1" --goal "What done means, in one sentence" \
  --repo ~/code/recipe-box --start 2026-11-02 --end 2026-12-14 --root "<desk root>"
```

`new_desk.py` is in the folder of this file. `--repo` matters: without it neither the guard nor the dashboard can follow the code. The desk
root is the `Desk root: <path>` line in a `CLAUDE.md`, else `$DESK_ROOT`, else `Desks/` in the user's Obsidian vault, else `docs/desk/` in
the repo. Say once where you put it.

`Desk.md` is what the user opens first: when a category, the goal or the status table changes, bring it up to date. A project without a
desk: write the short plan to the user first, then do it.
