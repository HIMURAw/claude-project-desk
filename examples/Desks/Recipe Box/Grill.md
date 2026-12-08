# Recipe Box v1 grill

*Started: 2026-10-30 · Closed: 2026-11-02 · Gate: 🟢 open*
*Method: the project-desk skill's `grill.md`. No code until the ★ branches are closed and the record has been read and called "correct".*

| # | Branch | Decision | Source | State |
|---|---|---|---|---|
| 1 ★ | Problem | Recipes live in screenshots, notes and group chats; finding one takes minutes | talked to 4 cooks, 2026-10-30 | ✅ closed |
| 2 ★ | Users and payers | First users: Sam, Priya, Jo (cooking club). Free in v1; the goal is learning, a paid plan is in Later | the user, 2026-11-01 | ✅ closed |
| 3 ★ | One goal | Ten home cooks save and share recipes every week without asking for help, by 2026-12-14 | the user | ✅ closed |
| 4 ★ | Scope | Web only (phone first). Save, edit, search, share link. Meal plans and URL import → Later.md | the user | ✅ closed |
| 5 ★ | Flow | Cook: e-mail link → empty state with one button → add recipe → share. Guest: link → read only. Errors and offline written per step | flow list, `docs/flows.md` | ✅ closed |
| 6 | Data and access | Cook, Recipe, Photo. A cook sees and changes only their own recipes; guests read through a share token | schema draft | ✅ closed |
| 7 | Screens and copy | 5 screens; the first one asks only "What did you cook last?"; real copy by the user | the user | ✅ closed |
| 8 | Tech | Next.js + SQLite on one small VPS, about 6/month; e-mail through a transactional provider | the user | ✅ closed |
| 9 ★ | Time and cost | 6 hours a week, weekends; the side project X pauses until 2026-12-14 | the user | ✅ closed |
| 10 | Pre-mortem | Nobody comes back after week one → weekly "cooked this week?" e-mail; photos fill the disk → JPEG under 1 MB | grill | ✅ closed |
| 11 ★ | Tomorrow morning | Recipe page that fits a 360 px phone, 2 hours, done when screenshots at 360/768/1280 look right | grill | ✅ closed |

## Not in v1

- Meal plans, import from a URL, comments, a mobile app.

## Pre-mortem

- Cooks stop after week one → a weekly reminder e-mail, measured from week 2.
- Photos fill the disk → resize to JPEG under 1 MB on upload.
- Scope creeps into meal plans → Later.md, not before 2026-12-14.

## Tomorrow morning

- The recipe page on a 360 px phone.

## Gate

- [x] ★ branches closed
- [x] the record was read and called "correct"
