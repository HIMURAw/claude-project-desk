# Worklog: Recipe Box v1

The permanent record of every piece of work. The answer to "what did you do?" is here.

**Rules:**
- **No line in this file is ever deleted or changed.** New entries are only added at the bottom.
- If something is undone or turns out wrong, the old line stays; a new "correction" line goes below it.
- When an item moves to Done on the Kanban, a line lands here too.
- Every entry: what was done, why, how it was verified, the commit, and whether it is live. Plain words.

Related: [[Recipe Box/Kanban|Kanban]] · [[Recipe Box/Decisions|Decisions]] · [[Recipe Box/Desk|Desk]]

---

## 2026-11-02

- Grill gate closed: 11 branches, goal "ten home cooks every week", meal plans and URL import moved to Later.
- Desk set up (Desk, Kanban, Worklog, Decisions, Later, Notes); the project is on the Projects dashboard.

## 2026-11-09

**UI / UX**
- Recipe page fits a 360 px phone: ingredients and steps stack, no sideways scrolling. Checked with screenshots at 360, 768 and 1280 px (`a41c9e2`).
- Landing page no longer promises meal plans, which v1 does not have (`5d07b13`).

## 2026-11-16

- Link checker added to CI; three dead links in the footer and help page fixed. CI green (`c3e8f20`).
- Flow list written for both roles, cook and guest, with errors and empty states at every step (`0b9a611`).

## 2026-11-23

**Function and tests**
- End-to-end test for saving a recipe: sign in, add, edit, delete. 4 tests, all green, 38 s (`7e2d4c8`).
- Found on the way: PATCH /recipes/:id does not check the owner. Opened as an urgent item under Security, not fixed in this commit.
