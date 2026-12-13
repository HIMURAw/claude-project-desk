---

kanban-plugin: board

---

## Doing

- [ ] **Share link:** a recipe opens without an account, read only. See [[Share Link Plan]]
	Done when a guest on a phone opens the link, sees the recipe and has no way to change it.
	- [x] **Link token:** 128-bit random token per recipe, can be revoked → ✅ `f2d90b4`
	- [ ] **Guest page:** the recipe without the app around it
		- [x] **Layout:** ingredients and steps, phone first → ✅ `0c7be51`
		- [ ] **Hide owner actions:** no edit, no delete, no "my recipes" 🟢 ready #today
		- [ ] **Link preview:** title and photo when the link is pasted in a chat 🟢 ready
	- [ ] **Revoke button:** the owner turns the link off, the old link says why 🟢 ready
	- [ ] **How long does a link live?** forever or 30 days 🟡 question
- [ ] **Empty states:** three screens that are blank today
	- [x] **No recipes yet:** shows the first step → ✅ `b83a1f7`
	- [ ] **No search results:** offers to clear the filter 🟢 ready
	- [ ] **Offline:** says what still works 🟢 ready


## To test (by hand, live)

- [ ] **Photo upload from a phone:** iPhone HEIC photo turns into a JPEG under 1 MB 🔵 yours
- [x] **Sign-in e-mail:** arrives within a minute on Gmail and Outlook → tried by Sam, works (2026-11-20)


## 1. UI / UX

- [ ] **Done when:** Every public screen works on phone and desktop · no promise the product does not keep · 0 broken links
- [x] **Recipe page on a phone:** ingredients and steps without sideways scrolling → ✅ `a41c9e2`
- [x] **Landing copy:** removed "meal plans", which v1 does not have → ✅ `5d07b13`
- [x] **Broken links:** link checker in CI, 3 dead links fixed → ✅ `c3e8f20`
- [ ] **Dark mode contrast:** muted text below 4.5:1 on two screens


## 2. Function and tests

- [ ] **Done when:** Written flow list per role is complete · main flows green in automated tests
- [x] **Flow list:** cook and guest flows written step by step → ✅ `0b9a611`
- [x] **E2E: save a recipe:** sign in, add, edit, delete → ✅ `7e2d4c8`
- [ ] **E2E: share a recipe:** guest opens the link, cannot edit


## 3. Security

- [ ] **Done when:** Dependency audit clean · authorization and tenant checks on every endpoint · 0 known holes
- [ ] **Edit another cook's recipe:** PATCH /recipes/:id does not check the owner #urgent
	- [ ] **Failing test first:** cook B edits cook A's recipe, expects 403 #today
	- [ ] **Owner check:** in the query, not after it
	- [ ] **Same check on DELETE and photo upload**


## 4. Data and backups

- [ ] **Done when:** Daily backup off the server · 1 restore rehearsal passed


## 5. Performance and load

- [ ] **Done when:** p95 < 500 ms at the target number of concurrent users · error rate < 0.1%


## 6. Release and monitoring

- [ ] **Done when:** One-command release · downtime alert works


## 7. Docs

- [ ] **Done when:** Flows, setup and environment variables written down


## Done

- [x] **Grill gate:** 11 branches closed, record called correct → 2026-11-02
- [x] **Desk:** set up → 2026-11-02


## Later (not in this goal)

- [ ] **Meal plans:** a week of recipes and a shopping list
- [ ] **Import from a URL:** paste a recipe page, get the recipe


%% kanban:settings
```
{"kanban-plugin":"board","list-collapse":[false,false,false,true,true,true,true,true,true,true,true]}
```
%%