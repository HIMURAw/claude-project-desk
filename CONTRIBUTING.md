# Contributing

Bug reports and ideas are welcome as [issues](https://github.com/HIMURAw/claude-project-desk/issues). For anything bigger than a
small fix, open an issue first so we agree on it before you write it.

**The dashboard** is `obsidian-plugin/project-dashboard/main.js`. There is no build step and there are no dependencies: what
you read is what runs.

```bash
node --test                                  # Node 20 or newer
python3 -m unittest discover test            # the desk tool and its guard
./install.sh --vault ~/a-test-vault          # try it; use a vault you can lose
```

- `manifest.json` in the root is a copy of the one next to `main.js`; Obsidian's plugin directory reads it there. A test keeps them
  equal. A release tag is the version without a `v`, with `main.js`, `manifest.json` and `styles.css` attached.
- Reload Obsidian after copying the files (Ctrl+P → *Reload app without saving*); it keeps the old code in memory.
- Everything that changes a note is text in, text out, sits in the first half of `main.js` and has a test.
- An edit must never lose a line it does not understand. When in doubt it refuses.
- Every text on screen is in `TEXT` in `main.js`, once per language. To correct a translation, change its line there. To add a language, add it to `LANGUAGES` and `TEXT`, and its lane names to `laneKind` and to `Lane` in `desk.py`; a test says what is missing.
- Colors and fonts come from the Obsidian theme.

**The desk tool** is `skills/project-desk/desk.py`: Python 3.9, standard library only. It reads a board exactly like the dashboard
does, and `test/same-board.test.js` holds them to it (`DESKS=<folder>` compares your own boards). A hook must never stop Claude
because of its own mistake: it logs the error and stays quiet.

**The skill** is `skills/project-desk/`. Say in the pull request what Claude did before your change and what it does after.
