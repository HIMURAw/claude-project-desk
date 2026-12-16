"""python3 -m unittest discover test   (no dependencies; needs git)"""
import datetime as dt
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
SKILL = os.path.join(HERE, "..", "skills", "project-desk")
DESK = os.path.join(SKILL, "desk.py")
TODAY = dt.date.today().isoformat()


def read(path):
    with open(path, encoding="utf-8") as f:
        return f.read()


class Base(unittest.TestCase):
    turkish = False

    def setUp(self):
        self.home = os.path.realpath(tempfile.mkdtemp(prefix="desk-test-"))
        self.addCleanup(shutil.rmtree, self.home, True)
        self.env = {**os.environ, "HOME": self.home, "USERPROFILE": self.home, "CLAUDE_CONFIG_DIR": self.home + "/.claude", "CLAUDE_CODE_SESSION_ID": "s1",
                    "GIT_AUTHOR_NAME": "Sam", "GIT_AUTHOR_EMAIL": "sam@example.com", "GIT_COMMITTER_NAME": "Sam", "GIT_COMMITTER_EMAIL": "sam@example.com"}
        self.env.pop("DESK_ROOT", None)
        self.repo = self.home + "/code/reçipe box"
        self.vault = self.home + "/Notes"
        os.makedirs(self.repo)
        os.makedirs(self.vault + "/.obsidian")
        os.makedirs(self.home + "/.claude")
        with open(self.home + "/.claude/CLAUDE.md", "w") as f:
            f.write("# Me\n\nDesk root: ~/Notes\n")
        self.git("init", "-q")
        self.git("config", "user.email", "sam@example.com")
        self.code("a.txt", "one\n")
        self.git("add", "-A")
        self.git("commit", "-qm", "start")
        subprocess.run([sys.executable, os.path.join(SKILL, "new_desk.py"), "--name", "Recipe Box", "--goal", "It works", "--repo", self.repo,
                        "--root", self.vault + "/Desks"], env=self.env, check=True, capture_output=True)
        self.desk = self.vault + "/Desks/Recipe Box"
        if self.turkish:
            for a, b in (("Desk.md", "Masa.md"), ("Worklog.md", "İş Defteri.md"), ("Decisions.md", "Kararlar.md"), ("Later.md", "Sonrası.md")):
                os.rename(f"{self.desk}/{a}", f"{self.desk}/{b}")
            self.sub("Masa.md", "```desk", "```pano")
            self.sub("Kanban.md", "## Doing", "## Yapılıyor")

    def git(self, *a, cwd=None):
        return subprocess.run(["git", "-C", cwd or self.repo, *a], env=self.env, check=True, capture_output=True, text=True).stdout.strip()

    def code(self, name, text, root=None):
        path = os.path.join(root or self.repo, name)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "w") as f:
            f.write(text)
        return path

    def note(self, name):
        with open(f"{self.desk}/{name}", encoding="utf-8", newline="") as f:
            return f.read()

    def write(self, name, text):
        with open(f"{self.desk}/{name}", "w", encoding="utf-8", newline="") as f:
            f.write(text)

    def sub(self, name, a, b):
        text = self.note(name)
        self.assertIn(a, text)
        self.write(name, text.replace(a, b))

    def run_desk(self, *args, text="", ok=True, cwd=None, sid="s1"):
        r = subprocess.run([sys.executable, DESK, *args], input=text, text=True, encoding="utf-8", capture_output=True, cwd=cwd or self.repo, env={**self.env, "CLAUDE_CODE_SESSION_ID": sid})
        self.assertEqual(r.returncode == 0, ok, r.stdout + r.stderr)
        self.assertNotIn("Traceback", r.stderr)
        return r.stdout + r.stderr

    def hook(self, event, cwd=None, sid="s1", **more):
        data = {"hook_event_name": event, "session_id": sid, "cwd": cwd or self.repo, **more}
        r = subprocess.run([sys.executable, DESK, "hook"], input=json.dumps(data), text=True, capture_output=True, env=self.env, cwd=self.home)
        self.assertEqual((r.returncode, r.stderr), (0, ""))
        log = self.home + "/.claude/project-desk/errors.log"
        if os.path.exists(log):
            self.fail(open(log).read())
        return json.loads(r.stdout) if r.stdout else {}

    def edit(self, name, text, **kw):
        """Claude's Edit tool: the file changes, then the hook runs."""
        path = self.code(name, text, kw.pop("root", None))
        return self.hook("PostToolUse", tool_name="Edit", tool_input={"file_path": path}, **kw)

    def bash(self, command, **kw):
        subprocess.run(["bash", "-c", command], cwd=kw.get("cwd") or self.repo, env=self.env, check=True, capture_output=True)
        return self.hook("PostToolUse", tool_name="Bash", tool_input={"command": command}, **kw)

    def begin(self, **kw):
        out = self.hook("SessionStart", source="startup", **kw)
        self.hook("UserPromptSubmit", prompt="go", **kw)
        return out


class Board(Base):
    def test_add_plan_start_done(self):
        out = self.run_desk("add", "--start", text="- Share link: a recipe opens without an account\n  Done when a guest sees it.\n  - Token: random\n  - Guest page\n")
        self.assertIn("Added 3 tasks", out)
        board = self.note("Kanban.md")
        self.assertIn("- [ ] **Share link:** a recipe opens without an account\n\tDone when a guest sees it.\n\t- [ ] **Token:** random\n\t- [ ] Guest page\n", board)
        self.assertLess(board.index("Share link"), board.index("## To test"))
        self.assertIn('stays open: 2 open under it', self.run_desk("done", "share link", text="x", ok=False))
        self.assertEqual(board, self.note("Kanban.md"))
        self.run_desk("done", "token", text="Random token. Checked: 3 tests.")
        out = self.run_desk("done", "Share link > Guest", text="Page done; checked by hand.")
        self.assertIn('Everything under "Share link" is done', out)
        self.run_desk("done", text="All of it. Checked as a guest.")      # the started task
        board, log = self.note("Kanban.md"), self.note("Worklog.md")
        self.assertIn(f"- [x] **Share link:** a recipe opens without an account → ✅ {TODAY}", board)
        self.assertIn("- **Token:** Random token. Checked: 3 tests.\n- **Guest page:** Page done; checked by hand.\n- **Share link:** All of it.", log)
        self.assertEqual(log.count(f"## {TODAY}"), 1)
        self.run_desk("check")

    def test_done_needs_words_and_an_open_task(self):
        before = self.note("Kanban.md"), self.note("Worklog.md")
        self.assertIn("how it was checked", self.run_desk("done", "First task", ok=False))
        self.assertIn('No task "nothing like it"', self.run_desk("done", "nothing like it", text="x", ok=False))
        self.assertEqual(before, (self.note("Kanban.md"), self.note("Worklog.md")))
        self.run_desk("done", "First task", text="ok")
        self.assertIn("already done", self.run_desk("done", "First task", text="ok", ok=False))

    def test_missing_worklog_changes_nothing(self):
        os.unlink(self.desk + "/Worklog.md")
        before = self.note("Kanban.md")
        for args in (["done", "First task"], ["did", "Typo"]):
            self.assertIn("no Worklog.md", self.run_desk(*args, text="x", ok=False))
        self.assertEqual(before, self.note("Kanban.md"))

    def test_same_title_twice(self):
        self.run_desk("add", text="- A\n  - Tests\n- B\n  - Tests\n")
        self.assertIn("fits 2 tasks", self.run_desk("done", "Tests", text="x", ok=False))
        self.run_desk("done", "B > Tests", text="x")
        self.assertIn("- [ ] A\n\t- [ ] Tests\n- [ ] B\n\t- [x] Tests", self.note("Kanban.md"))

    def test_reopen_and_new_work_open_everything_above(self):
        self.run_desk("add", text="- A\n  - B\n")
        self.run_desk("done", "B", text="x")
        self.run_desk("done", "A", text="x")
        self.run_desk("add", "C", "--under", "A")
        self.assertIn("- [ ] A\n\t- [x] B → ✅ " + TODAY + "\n\t- [ ] C", self.note("Kanban.md"))
        self.run_desk("reopen", "B")
        self.assertIn("\t- [ ] B\n", self.note("Kanban.md"))

    def test_did_note_log_later_decide(self):
        self.run_desk("did", "Typo on the landing page", text="Fixed 'recieve'. Checked by reading it.")
        self.assertIn(f"- [x] **Typo on the landing page:** Fixed 'recieve'. → ✅ {TODAY}", self.note("Kanban.md"))
        self.run_desk("note", "First task", text="Now: nothing.\n- [ ] not a task\nDone when it works.")
        self.assertIn("\tNow: nothing.\n\t- not a task\n\tDone when it works.\n", self.note("Kanban.md"))
        self.run_desk("log", text="Looked at `x` | \"quotes\" $HOME")
        self.assertIn("- Looked at `x` | \"quotes\" $HOME\n", self.note("Worklog.md"))
        self.run_desk("later", "Meal plans")
        self.assertTrue(self.note("Later.md").endswith("\n\n- Meal plans\n"))
        self.run_desk("decide", "Tokens never expire", text="Simple | safe enough")
        self.run_desk("decide", "Dark only", "--by", "user", text="They said so")
        tail = self.note("Decisions.md").strip().split("\n")[-2:]
        self.assertEqual(tail, [f"| {TODAY} | Tokens never expire | Simple \\| safe enough | Claude's call, for the user to confirm |",
                                f"| {TODAY} | Dark only | They said so | the user |"])
        self.assertIn("1 decision(s) wait", self.run_desk("status"))

    def test_lanes(self):
        self.run_desk("add", "Check every form", "--lane", "security")
        board = self.note("Kanban.md")
        part = board[board.index("## 3. Security"):board.index("## 4.")]
        self.assertIn("0 known holes\n- [ ] Check every form\n\n", part)
        self.run_desk("add", "Try it on a phone", "--lane", "To test")
        self.assertIn("## To test (by hand, live)\n\n- [ ] Try it on a phone\n", self.note("Kanban.md"))
        self.assertIn('No lane "nope"', self.run_desk("add", "x", "--lane", "nope", ok=False))

    def test_windows_line_ends_and_unknown_lines_survive(self):
        self.write("Kanban.md", (self.note("Kanban.md") + "\nsomething of mine\n").replace("\n", "\r\n"))
        self.run_desk("add", "X")
        text = self.note("Kanban.md")
        self.assertEqual(text.count("\n"), text.count("\r\n"))
        self.assertIn("something of mine", text)
        self.assertIn("kanban:settings", text)

    def test_status_order(self):
        self.run_desk("add", text="- Later on\n- Ask them 🔵 yours\n- Now #today\n")
        out = self.run_desk("status")
        self.assertLess(out.index("Now"), out.index("Later on"))
        self.assertIn("Waits for the user:\n  Ask them", out)

    def test_check_finds_mistakes(self):
        self.run_desk("add", text="- A\n  - B\n")
        self.sub("Kanban.md", "- [ ] A", "- [x] A")
        self.code("b.txt", "x")
        self.git("add", "-A")
        self.git("commit", "-qm", "quiet change")
        out = self.run_desk("check", ok=False)
        self.assertIn('ticked while work under it is open: "A"', out)
        self.assertIn("is nowhere on the desk: quiet change", out)

    def test_old_log_order(self):
        self.write("Worklog.md", "# Log\n\n## 2026-02-02\n\n- b\n\n## 2026-01-01\n\n- a\n")
        self.run_desk("log", text="new")
        self.run_desk("log", text="newer")
        self.assertEqual(self.note("Worklog.md"), f"# Log\n\n## {TODAY}\n\n- new\n- newer\n\n## 2026-02-02\n\n- b\n\n## 2026-01-01\n\n- a\n")

    def test_many_at_once(self):
        jobs = [subprocess.Popen([sys.executable, DESK, "log", f"entry {i}"], cwd=self.repo, env={**self.env, "CLAUDE_CODE_SESSION_ID": f"p{i}"}, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL) for i in range(8)]
        self.assertEqual([j.wait() for j in jobs], [0] * 8)
        log = self.note("Worklog.md")
        self.assertTrue(all(log.count(f"- **entry {i}**\n") == 1 for i in range(8)), log)

    def test_report(self):
        self.run_desk("did", "Small", text="done")
        out = self.run_desk("report")
        self.assertIn("| Commits | 1 |", out)
        self.assertIn("- **Small:** done", out)


class Guard(Base):
    def stop(self, **kw):
        return self.hook("Stop", stop_hook_active=False, **kw)

    def test_nothing_changed_nothing_said(self):
        self.assertIn('Project desk "Recipe Box"', self.begin()["hookSpecificOutput"]["additionalContext"])
        self.assertEqual(self.bash("ls; git status"), {})
        self.assertEqual(self.stop(), {})

    def test_silent_without_a_desk(self):
        other = self.home + "/other"
        os.makedirs(other)
        self.assertEqual(self.begin(cwd=other), {})
        self.assertEqual(self.edit("x.txt", "x", root=other, cwd=other), {})
        self.assertEqual(self.stop(cwd=other), {})

    def test_a_list_in_one_go(self):
        self.begin()
        self.run_desk("add", text="- Guest page: opens without an account\n- Other: x\n")
        self.edit("a.txt", "two\n")
        self.edit("docs/b.txt", "two\n")
        self.assertIn("which files belong to which", self.run_desk("did", text="- One: x\n- Two: y\n", ok=False))
        self.assertIn("no text after its title", self.run_desk("did", text="- One\n", ok=False))
        self.run_desk("did", text="- Guest page (a.txt): opens now. Checked: 3 tests.\n- **Typo (the small one):** gone.\n  Checked in the diff.\n")
        board, log = self.note("Kanban.md"), self.note("Worklog.md")
        self.assertIn(f"- [x] **Guest page:** opens without an account → ✅ {TODAY}", board)
        self.assertIn("- [x] **Typo (the small one):** gone.", board)
        self.assertIn("- **Guest page:** opens now. Checked: 3 tests.\n\t- Files (1): `a.txt`\n- **Typo (the small one):** gone. Checked in the diff.\n\t- Files (1): `docs/b.txt`\n", log)
        self.assertEqual(self.hook("Stop"), {})

    def test_done_when_is_not_part_of_the_title(self):
        self.run_desk("add", text="- Count zero in total(). Done when: it adds nothing\n- Codes: x. Done when: y\n")
        self.assertIn("- [ ] **Count zero in total():** Done when: it adds nothing\n- [ ] **Codes:** x. Done when: y\n", self.note("Kanban.md"))

    def test_a_parent_closes_as_the_last_line(self):
        self.begin()
        self.run_desk("add", "--start", text="- Codes: x\n  - Function\n  - Tests\n")
        self.edit("a.txt", "two\n")
        self.edit("docs/b.txt", "two\n")
        self.run_desk("did", text="- Function (a.txt): works.\n- Tests (docs/b.txt): 3 pass.\n- Codes: done when holds.\n")
        self.assertIn(f"- [x] **Codes:** x → ✅ {TODAY}", self.note("Kanban.md"))
        self.assertEqual(self.note("Kanban.md").count("Codes"), 1)
        self.assertEqual(self.hook("Stop"), {})

    def test_a_quick_fix_needs_no_plan(self):
        self.assertIn("A quick fix needs no plan", self.begin()["hookSpecificOutput"]["additionalContext"])
        for i in range(4):
            self.assertEqual(self.edit(f"n{i}.txt", "x\n"), {})
        self.assertIn("more than a quick fix", self.edit("n4.txt", "x\n")["hookSpecificOutput"]["additionalContext"])
        self.assertEqual(self.edit("n5.txt", "x\n"), {})

    def test_plan_always(self):
        self.sub("Desk.md", "```desk\n", "```desk\nplan: always\n")
        self.assertNotIn("quick fix", self.begin()["hookSpecificOutput"]["additionalContext"])
        self.assertIn("without a started task", self.edit("a.txt", "two\n")["hookSpecificOutput"]["additionalContext"])

    def test_edit_must_be_written_down(self):
        self.begin()
        self.edit("a.txt", "two\n")
        self.edit("b.txt", "two\n")
        out = self.stop()
        self.assertEqual(out["decision"], "block")
        self.assertIn("a.txt", out["reason"])
        self.run_desk("did", "Two files", text="Changed both. Checked by reading.")
        self.assertIn("- **Two files:** Changed both. Checked by reading.\n\t- Files (2): `a.txt`, `b.txt`\n", self.note("Worklog.md"))
        self.assertEqual(self.stop(), {})

    def test_shell_changes_count_too(self):
        self.begin()
        self.run_desk("add", "Sed job", "--start")
        self.assertEqual(self.bash("echo two > a.txt; mkdir -p 'yeni klasör'; echo x > 'yeni klasör/ğ.txt'"), {})
        self.assertIn("yeni klasör/ğ.txt", self.stop()["reason"])
        self.run_desk("done", text="ok")
        self.assertIn("\t- Files (2): `a.txt`, `yeni klasör/ğ.txt`", self.note("Worklog.md"))
        self.assertEqual(self.stop(), {})

    def test_commit_before_the_entry(self):
        self.begin()
        self.run_desk("add", "Feature", "--start")
        self.edit("a.txt", "two\n")
        self.bash("git commit -qam 'Feature one'")
        h = self.git("rev-parse", "--short", "HEAD")
        self.run_desk("done", text="It works.")
        self.assertIn(f"- [x] Feature → ✅ `{h}`", self.note("Kanban.md"))
        self.assertIn(f"- **Feature:** It works. `{h}`\n\t- Files (1): `a.txt`\n", self.note("Worklog.md"))
        self.assertEqual(self.stop(), {})

    def test_commit_after_the_entry_links_itself(self):
        self.begin()
        self.run_desk("add", "Feature", "--start")
        self.edit("a.txt", "two\n")
        self.run_desk("done", text="It works.")
        self.bash("git commit -qam 'Feature one'")
        h = self.git("rev-parse", "--short", "HEAD")
        self.assertEqual(self.stop(), {})
        self.assertIn(f"\t- Files (1): `a.txt`\n\t- Commit: `{h}` Feature one\n", self.note("Worklog.md"))
        self.assertIn(f"- [x] Feature → ✅ `{h}`", self.note("Kanban.md"))
        self.run_desk("check")

    def test_all_in_one_command(self):
        self.begin()
        self.bash(f"echo 2 > a.txt && git commit -qam 'Quick fix' && echo why | CLAUDE_CODE_SESSION_ID=s1 '{sys.executable}' '{DESK}' did 'Quick fix'")
        self.assertEqual(self.stop(), {})
        self.assertIn("- **Quick fix:** why `", self.note("Worklog.md"))

    def test_second_piece_on_the_same_file_in_one_command(self):
        self.begin()
        self.edit("a.txt", "two\n")
        self.bash("git commit -qam one")
        self.run_desk("did", "One", text="x")
        self.bash("echo three > a.txt; git commit -qam two")
        h = self.git("rev-parse", "--short", "HEAD")
        self.assertIn(h, self.stop()["reason"])
        self.run_desk("did", "Two", text="y")
        log = self.note("Worklog.md")
        self.assertIn(f"- **Two:** y `{h}`\n", log)
        self.assertNotIn("- Commit:", log)
        self.assertEqual(self.stop(), {})

    def test_silent_open_pipe_does_not_hang(self):
        self.begin()
        self.edit("a.txt", "two\n")
        rd, wr = os.pipe()
        try:
            r = subprocess.run([sys.executable, DESK, "did", "X"], stdin=rd, capture_output=True, text=True, timeout=20, cwd=self.repo, env=self.env)
        finally:
            os.close(rd)
            os.close(wr)
        self.assertNotEqual(r.returncode, 0)
        self.assertIn("nothing was written", r.stderr + r.stdout)

    def test_work_after_the_entry_is_asked_for_again(self):
        self.begin()
        self.edit("a.txt", "two\n")
        self.run_desk("did", "One", text="x")
        self.edit("a.txt", "three\n")
        self.assertEqual(self.stop()["decision"], "block")

    def test_gives_up_by_writing_it_itself(self):
        self.begin()
        self.edit("a.txt", "two\n")
        self.assertEqual([self.stop().get("decision") for _ in range(2)], ["block", "block"])
        self.assertIn("systemMessage", self.stop())
        self.assertIn("- **Written by the desk itself:** Claude did not describe this work.", self.note("Worklog.md"))
        self.assertIn("\t- Files (1): `a.txt`", self.note("Worklog.md"))
        self.assertEqual(self.stop(), {})

    def test_files_of_each_piece(self):
        self.begin()
        self.edit("a.txt", "two\n")
        self.edit("docs/b.txt", "two\n")
        self.bash("git add -A; git commit -qm both")
        h = self.git("rev-parse", "--short", "HEAD")
        self.assertIn("fits none", self.run_desk("did", "A", "--files", "zzz", text="x", ok=False))
        self.assertIn("Still to write down: docs/b.txt", self.run_desk("did", "A", "--files", "a.txt", text="x"))
        self.assertEqual(self.stop()["decision"], "block")
        self.run_desk("did", "B", "--files", "./docs", text="y")
        self.assertIn(f"- **A:** x `{h}`\n\t- Files (1): `a.txt`\n- **B:** y `{h}`\n\t- Files (1): `docs/b.txt`\n", self.note("Worklog.md"))
        self.run_desk("did", "C", "--files", "a.txt", text="z")       # the same file again
        self.assertIn(f"- **C:** z `{h}`\n\t- Files (1): `a.txt`\n", self.note("Worklog.md"))
        self.assertEqual(self.stop(), {})

    def test_entry_by_hand_counts(self):
        self.begin()
        self.edit("a.txt", "two\n")
        self.write("Worklog.md", self.note("Worklog.md") + "- by hand\n")
        self.hook("PostToolUse", tool_name="Edit", tool_input={"file_path": self.desk + "/Worklog.md"})
        self.assertEqual(self.stop(), {})

    def test_made_and_taken_back(self):
        self.begin()
        self.bash("echo x > tmp.txt")
        self.bash("rm tmp.txt")
        self.bash("echo x >> a.txt")
        self.bash("git checkout -q a.txt")
        self.assertEqual(self.stop(), {})

    def test_the_users_own_changes_do_not_count(self):
        self.begin()
        self.code("mine.txt", "x")
        self.hook("UserPromptSubmit", prompt="next")
        self.bash("ls")
        self.assertEqual(self.stop(), {})

    def test_pulled_commits_do_not_count(self):
        clone = self.home + "/clone"
        subprocess.run(["git", "clone", "-q", self.repo, clone], check=True, env=self.env)
        self.code("theirs.txt", "x", clone)
        self.git("add", "-A", cwd=clone)
        old = {**self.env, "GIT_COMMITTER_DATE": "2026-01-01T10:00", "GIT_AUTHOR_DATE": "2026-01-01T10:00"}
        subprocess.run(["git", "-C", clone, "commit", "-qm", "theirs"], check=True, env=old)
        self.begin()
        self.bash(f"git pull -q '{clone}' HEAD")
        self.assertEqual(self.stop(), {})

    def test_works_from_another_folder(self):
        self.begin(cwd=self.vault)
        self.bash(f"echo 5 > '{self.repo}/a.txt'", cwd=self.vault)
        self.assertEqual(self.stop(cwd=self.vault)["decision"], "block")
        self.run_desk("did", "From the vault", text="x", cwd=self.vault)
        self.assertEqual(self.stop(cwd=self.vault), {})

    def test_worktree(self):
        tree = self.home + "/tree"
        self.git("worktree", "add", "-q", tree)
        self.begin()
        self.edit("a.txt", "in the tree\n", root=tree)
        self.assertIn("tree:a.txt", self.stop()["reason"])
        self.run_desk("did", "Tree", text="x", cwd=tree)
        self.bash("git commit -qam 'In the tree'", cwd=tree)
        self.assertEqual(self.stop(), {})
        self.assertIn("In the tree", self.note("Worklog.md"))

    def test_waits_for_background_work(self):
        self.begin()
        self.edit("a.txt", "two\n")
        self.assertEqual(self.stop(background_tasks=[{"id": "1", "status": "running"}]), {})
        self.code("made-by-background.txt", "x")
        self.hook("UserPromptSubmit", prompt="it finished")
        self.assertIn("made-by-background.txt", self.stop()["reason"])

    def test_a_session_that_ends_or_dies(self):
        self.begin()
        self.edit("a.txt", "two\n")
        self.hook("SessionEnd", reason="exit")
        self.assertIn("The session ended before this was written down.", self.note("Worklog.md"))
        self.begin(sid="s2")
        self.edit("b.txt", "two\n", sid="s2")
        f = self.home + "/.claude/project-desk/sessions/s2.json"
        os.utime(f, (time.time() - 90000,) * 2)
        self.begin(sid="s3")
        log = self.note("Worklog.md")
        self.assertEqual(log.count("A Claude session ended before it wrote this down."), 1)
        self.begin(sid="s4")
        self.assertEqual(log, self.note("Worklog.md"))

    def test_two_sessions_do_not_mix(self):
        self.begin()
        self.begin(sid="s2")
        self.edit("a.txt", "two\n")
        self.assertEqual(self.stop(sid="s2"), {})
        self.assertEqual(self.stop()["decision"], "block")

    def test_two_sessions_in_one_project(self):
        self.begin()
        self.begin(sid="s2")
        self.edit("mine2.txt", "x", sid="s2")
        self.edit("a.txt", "two\n")
        self.bash("git add a.txt; git commit -qm one")
        self.bash("echo y > other.txt", sid="s2")
        reason = self.stop()["reason"]
        self.assertIn("a.txt", reason)
        self.assertNotIn("mine2.txt", reason)
        reason = self.stop(sid="s2")["reason"]
        self.assertIn("mine2.txt", reason)
        self.assertIn("other.txt", reason)
        self.assertNotIn("a.txt", reason)
        self.assertNotIn("commit", reason.split("Write it down")[0])

    def test_broken_state_and_garbage(self):
        self.begin()
        with open(self.home + "/.claude/project-desk/sessions/s1.json", "w") as f:
            f.write("{half")
        self.edit("a.txt", "two\n")
        self.assertEqual(self.stop()["decision"], "block")
        for junk in ("", "[]", "nope", '{"hook_event_name":"Stop"}'):
            r = subprocess.run([sys.executable, DESK, "hook"], input=junk, text=True, capture_output=True, env=self.env, cwd=self.home)
            self.assertEqual((r.returncode, r.stderr), (0, ""))

    def test_desk_inside_the_repo(self):
        shutil.move(self.desk, self.repo + "/docs/desk")
        self.desk = self.repo + "/docs/desk"
        self.git("add", "-A")
        self.git("commit", "-qm", "desk")
        self.begin()
        self.edit("a.txt", "two\n")
        self.run_desk("did", "Inside", text="x")
        self.bash("git add -A; git commit -qm 'with the desk'")
        self.assertEqual(self.stop(), {})


    def test_guard_switch(self):
        path = self.home + "/.claude/settings.json"
        mine = {"model": "opus", "hooks": {"Stop": [{"hooks": [{"type": "command", "command": "say done"}]}]}}
        with open(path, "w") as f:
            json.dump(mine, f)
        self.run_desk("guard", "on")
        self.run_desk("guard", "on")
        now = json.loads(read(path))
        self.assertEqual([len(now["hooks"][e]) for e in ("SessionStart", "Stop", "PostToolUse")], [1, 2, 1])
        self.assertEqual(now["model"], "opus")
        command = now["hooks"]["SessionStart"][0]["hooks"][0]["command"]
        r = subprocess.run(command, shell=True, input=json.dumps({"hook_event_name": "SessionStart", "session_id": "x", "cwd": self.repo}), text=True, capture_output=True, env=self.env)
        self.assertIn("Recipe Box", r.stdout)
        self.assertIn("is off", self.run_desk("guard", "off"))
        self.assertEqual(json.loads(read(path)), mine)
        self.begin()
        self.edit("a.txt", "two\n")
        self.assertEqual(self.stop(), {})
        with open(path, "w") as f:
            f.write("{ // a comment\n}")
        self.assertIn("left alone", self.run_desk("guard", "on", ok=False))
        self.assertEqual(read(path), "{ // a comment\n}")


    def test_earlier_work_counts(self):
        folder = os.path.join(self.home, "n")
        os.makedirs(folder)
        for name, text in (("Desk.md", "# N\n\n```desk\ntitle: N\n```\n"), ("Kanban.md", "## To do\n\n- [x] a\n- [ ] b\n- [ ] c\n"),
                           ("Earlier Work.md", "# E\n\n- not under a day\n\n## 2026-05-18\n\n- **One**\n- **Two**\n\n## 2026-05-20\n\n- **Three**\n"),
                           ("Worklog.md", "# W\n\n## 2026-05-20\n\n- same day as the last earlier one\n\n## 2026-05-21\n\n- **Four**\n")):
            with open(os.path.join(folder, name), "w", encoding="utf-8") as f:
                f.write(text)
        out = subprocess.run([sys.executable, DESK, "status", "--desk", folder], env=self.env, cwd=self.home, capture_output=True, text=True).stdout
        self.assertIn("4 of 6 tasks done", out)

    def test_long_title_is_pointed_out(self):
        long = "Password reset by e-mail with a token that lives for an hour and one more thing"
        self.assertIn("Too long", self.run_desk("add", text=f"- **{long}:** x\n"))
        self.assertNotIn("Too long", self.run_desk("add", text=f"- **Password reset by e-mail:** {long}\n"))
        self.assertIn("at a glance", self.run_desk("log", "Short", text="word " * 100))


class Turkish(Base):
    turkish = True

    def test_turkish_desk(self):
        self.sub("Masa.md", "```pano\n", "```pano\nassistant: Ada\nuser: Deniz\n")
        self.sub("İş Defteri.md", f"## {TODAY}", "## 3 Kasım 2026")
        self.begin()
        self.run_desk("add", "--start", text="- İş ağacı: kilitli\n")
        self.edit("a.txt", "iki\n")
        self.run_desk("done", "iş ağacı", text="Oldu. Denendi.")
        d = dt.date.today()
        months = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"]
        self.assertIn(f"## {d.day} {months[d.month - 1]} {d.year}\n\n- **İş ağacı:** Oldu. Denendi.\n\t- Dosyalar (1): `a.txt`\n", self.note("İş Defteri.md"))
        self.run_desk("decide", "Koyu tema", text="Göz yormaz")
        self.assertIn("Ada kararı, Deniz onaylayacak |", self.note("Kararlar.md"))
        self.assertEqual(self.hook("Stop"), {})
        self.sub("Kararlar.md", "Deniz onaylayacak |", "Deniz cevap yazdı 💬 2026-12-16: Açık olsun, Deniz onaylayacak |")
        self.assertIn("Açık olsun", self.run_desk("status"))
        self.assertIn("Açık olsun", json.dumps(self.hook("UserPromptSubmit"), ensure_ascii=False))
        self.assertEqual(self.hook("UserPromptSubmit"), {})
        self.run_desk("answered", "koyu tema")
        self.assertIn("Deniz cevap yazdı ✅ 2026-12-16: Açık olsun", self.note("Kararlar.md"))
        self.assertNotIn("Açık olsun", self.run_desk("status"))
        self.write("Kararlar.md", "# Kararlar\n\n| Tarih | Karar | Kim | Not |\n|---|---|---|---|\n| 2026-11-04 | a | b | c |\n")
        self.run_desk("decide", "Küçük yazı", text="Sığmıyor")
        self.assertTrue(self.note("Kararlar.md").endswith(f"| {TODAY} | Küçük yazı | Ada kararı, Deniz onaylayacak | Sığmıyor |\n"))


if __name__ == "__main__":
    unittest.main()
