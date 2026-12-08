# The grill gate

*Nothing gets built until it has been decided down to the smallest detail.*

The idea: before a project starts, Claude questions the user the way a demanding mentor would, one question at a
time, until there is nothing left to guess. The method comes from three places:

- **[grill-me](https://github.com/mattpocock/skills)** by Matt Pocock (MIT): one question per turn, a recommendation
  with every question, never asking what can be looked up, closing a decision tree branch by branch, and a permanent
  record at the end.
- **A mentor's questions**, which set the tone: "Who asked for this?", "Who uses it, does it make money?", "What is the
  one goal? The rest is a later version.", "The flow is broken.", "Placeholder text, looks like a template.",
  "What will you do today?", "You start a lot and finish little."
- **A detail checklist** (below), which supplies the depth: errors and empty states at every step of the flow, roles,
  data, privacy, payments, notifications, release, tests, cost.

## When

- **New project:** always. Before opening a repo, creating a folder or running a scaffolder.
- **Big work in an existing project:** a new module, a new platform (a mobile app, say), a new release target, a work
  list longer than a day. Not for small fixes, debugging, or a single task the user has described precisely.
- When the user says "grill me", "question this", "interrogate the plan".

## Rules

1. **No code before the gate opens.** No repo, no scaffold, no sample screen, no "quick prototype". During the grill
   you only read: the code, the user's notes, the web.
2. **One question per turn.** No bundles: in a bundle the easy question gets answered and the hard one skipped.
3. **A recommendation and a one-line reason with every question.** Never an empty "what do you think?". Questions with
   clear options go through your question tool with the recommendation first, marked "(Recommended)". Open questions
   ("the names of the first three users") are asked as plain text.
4. **Look before you ask.** An answer that is in the code, the notes or on the web is not asked. Say what you found
   and get it confirmed: "The code does X, does that stay?"
5. **Dependency order.** If B depends on A, ask A first. Do not leave a branch before it is closed.
6. **No vague words.** "Users" → who, by name? "Fast" → how many seconds? "Nice" → like what? "Everyone" → who are the
   first three? "We'll see later" → when, and who looks?
7. **"I don't know" is not an answer, it is a task.** The branch closes as: `unclear` + best guess + how to find out
   (whom to ask, what to try) + a deadline. If a critical branch (★ below) stays `unclear`, the gate does not open.
8. **Tone: direct, hard but not crushing.** No praise, no "great idea", no "interesting approach". If it is wrong:
   "that won't hold, because…"; if it is right: "fine, closed". The more excited the user is, the tighter the grill.
   It ends on support: once the gate opens, "now it will go fast".
9. **No limit on questions, no empty questions.** The grill lasts until the finish test passes, but every question
   must close an open item from the checklist. If you can predict an answer with confidence, do not ask it: write
   your guess down and get a batch of guesses confirmed at once. If it gets long, split it over sessions; the record
   picks up where it stopped.
10. **If the user pushes ("let's just start"):** say how many critical branches are left and ask the two most
    important. Close the non-critical ones as `unclear`. If the user explicitly says "skip the gate", write it into
    `Decisions.md` as a conscious risk: "gate skipped, open branches: …".

## The decision tree (in order)

Each branch: look it up in the code and notes → if not found, ask (with a recommendation) → write the answer to the record.

| # | Branch | Closed when there is | The mentor asks |
|---|---|---|---|
| 1 ★ | **Problem** | Whose problem, which one; how they solve it today; evidence (someone you talked to, a moment you saw) | "Who asked for this?" |
| 2 ★ | **Users and payers** | The first 3 users by name or a concrete description; who pays, how much, when. If there is no money goal, what is gained instead (learning, a portfolio) is written down | "Who uses it, does it make money?" |
| 3 ★ | **One goal** | One sentence; "done" is measurable (a number, a date, a person); beta 0 = what will be in the first real user's hands | "What is the one goal?" |
| 4 ★ | **Scope** | The list of flows and screens in v1; what is left out goes to `Later.md` (written, so scope does not shrink silently) | "The rest is a later version." |
| 5 ★ | **Flow** | For every role, the flow step by step, end to end (from sign-in to result); no broken step; errors and empty states included | "The flow is broken." |
| 6 | **Data and access** | Entities, fields, relations; who sees and changes what; is there personal data (GDPR, KVKK and the like) | "No code before the database is clear." |
| 7 | **Screens and copy** | Each screen's single job; what the first screen makes the user decide; real copy, no placeholder text | "Placeholder text, looks like a template." |
| 8 | **Tech** | Stack, where it runs, monthly cost, external dependencies; parts to reuse from existing repos (look in the code) | |
| 9 ★ | **Time and cost** | Start, target date, hours per week; clashes with the user's other commitments; **which project stops for this one** | "Did you finish what you started yesterday?" |
| 10 | **Pre-mortem** | "Three months from now it failed. Why?" The three likeliest reasons and a countermeasure for each; the cost of going back | |
| 11 ★ | **Tomorrow morning** | One sentence: the first concrete task once the gate opens | "What will you do today?" |

On big work in an existing project, branches 1-2 are usually already written down in the code or the notes: confirm
them and move on. Branches 4-6 are the real work.

## The detail checklist: inside each branch

The mentor's questions set the tone; this list sets the depth. Before a branch counts as closed, every item under it
is either answered or marked `n/a` (why). Items that do not fit the project are **not asked**; mark them `n/a`
yourself (a CLI tool has no payment question). Items that can be looked up are looked up (rule 4).

- **Problem:** What is today's solution and what does it cost (money, hours)? What competitors or alternatives exist,
  and why are they not enough? How often does the problem occur?
- **Users and payers:** Is the user also the payer? Price, how they pay (one-off, subscription, institution), when the
  first payment comes. How will you reach users (where do the first 10 come from)? Who gives support, and through what
  (phone, chat, e-mail)?
- **One goal:** The "done" table: measure · today · target. A failure measure too: which number, if it does not come,
  stops the project?
- **Scope:** Platforms (web / Android / iOS / desktop / CLI). Language(s). Does it need to work offline? Is the
  out-of-v1 list written?
- **Flow:** For every role: first contact → sign-up / sign-in → the main job → the result → coming back. At every step:
  what happens on an error, an empty list, no internet, missing permission, leaving halfway? Notifications (e-mail,
  SMS, push): on which event, to whom? Forgotten password, account deletion, sign-out.
- **Data and access:** Entities and their fields, required / optional, unique. Relations (one-to-many, many-to-many).
  Roles and a see / add / change / delete table per role. Tenant separation if there are several companies. Personal
  data: notice and consent, retention period, deletion. File uploads (type, size, where they are stored). Backups and
  restore. Is existing data migrated?
- **Screens and copy:** The list of screens, each one's single job. What does the first screen make the user decide?
  A "what happens when I press this" note under every button. Who writes the real copy? Visual language: palette and
  a signature element drawn from the subject itself, so it does not look generated. Phone and desktop breakpoints,
  accessibility.
- **Tech:** Stack and why. Where it runs (a platform, a VPS, the desktop), domain, sending e-mail, the payment
  provider, external APIs and their quotas. Monthly cost, line by line. Secrets in `.env`. How it is tested (end-to-end
  / unit, which flows). How it is released (one command), monitoring and alerts. Security: identity, sessions,
  authorization checks, rate limits, input validation. A performance target (concurrent users, p95). Parts taken from
  existing repos.
- **Time and cost:** Hours per week, which days; clashes with other commitments. Checkpoints (a weekly report). Which
  project stops, and until when.
- **Pre-mortem:** Technical, user, money and time risk: the likeliest of each and its countermeasure. Is there a step
  that cannot be undone (a brand, a domain, payments, an app store release, user data)?
- **Tomorrow morning:** The first task, the estimated time, its "done when".

## The finish test

Before opening the gate, read the record from the top and ask: **"Could a developer who knows nothing about this
project build v1 from this record alone, without asking me a single question?"** Wherever that developer would have
to make a choice (which role sees this, what the empty state says, what happens when a payment fails), the branch is
still open and the grill goes on. This test is what "down to the smallest detail" means.

## The record: `<Project>/Grill.md`

The file is created the moment the grill starts and filled in as each branch closes (it does not stay in the chat).
For big work in an existing project it is named `Grill — <Topic>.md`.

```markdown
# <Project> grill

*Started: YYYY-MM-DD · Closed: YYYY-MM-DD · Gate: 🔴 closed / 🟢 open*

| # | Branch | Decision | Source | State |
|---|---|---|---|---|
| 1 | Problem | … | user, date / code path / note | ✅ closed · ⏳ unclear (guess, how to find out, date) |

## Not in v1
## Pre-mortem
## Tomorrow morning
## Gate
- [ ] ★ branches closed · [ ] the user read the record and said "correct"
```

## When the gate opens

1. Show the user a one-message summary of the record: goal, scope, dates, the project that stops, the first task. When
   they confirm, set `Gate: 🟢 open`.
2. Move the decisions to `Decisions.md` (decision · why · who · date) and what was left out to `Later.md`.
3. On a new project the setup comes next (repo → scaffold → desk). `new_desk.py` takes its values from the record
   (title, goal, dates, categories).
4. The first item in the Kanban's Doing lane is the task from branch 11.
