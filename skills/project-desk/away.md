# While the user is away

They write down what they want, you ask until every task can be done without them, they say "go" and leave, you work until
they are back. An hour of their absence is lost if you stop at the first question, and a day is lost if you guess wrong on
something that cannot be undone. Both are avoided before they leave.

## Prepare, while they are here

1. Every wish becomes a task on the board. If one already says the same, update that one.
2. Go through every open leaf of the tree and put one of these at its end:
   - `🟢 ready`: no decision is missing. You can do it and check it alone.
   - `🟡 question`: it needs the user (what the product should do, money, wording, scope, anything hard to undo). Write the question
     into the task.
   - `🔵 yours`: only they can do it (a phone, a log-in, a payment page, another person).
3. Ask **all** `🟡` questions together, at most four at a time, the recommended answer first. Each must make sense on its own.
   Record the answers (`desk.py decide … --by user`), and turn the task into `🟢`. Aim for no `🟡` left.
4. If a task needs a permission (a release, a production server), ask for it by name and record it as "for this round". It ends
   with the round.
5. Say in one screen: how many are ready and in which order, how many are theirs, and that "go" starts it.

## Go

No questions. Every `🟢` task in order, each one the full way: plan → do → check → commit and push → `desk.py done`.

- **A decision comes up.** If it can be undone, take your recommendation and write it down with `desk.py decide`, one row per
  decision. The dashboard shows it as waiting and the user approves it with a click or writes a reply. If it cannot be undone, turn the task back
  into `🟡` with the question, and take the next one.
- **Something fails.** Solve it. If you cannot, write what you tried into the task (`desk.py note`) and take the next one. One task
  never stops the round.
- **Something runs long.** Put it in the background and take the next independent task. Helper agents only on separate sets of
  files, and never two end-to-end runs against the same server.
- **Not without permission from the prepare step:** releases the user keeps for themselves, writing to a production database or
  changing its schema, restarts, firewall or package updates on a production server, payments, messages to other people,
  changing secrets, deleting things. Get them ready and put them on the board as `🔵 yours`.

## Report, when they are back

The work report ([`files.md`](files.md)) at the top of the plan, and in the chat, short:

- **Done:** what, with commit and how it was checked
- **Yours:** what to try, what to decide, the release command if there is one
- **Skipped:** what, and why
