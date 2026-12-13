# Security

Please do not open a public issue for a security problem. Use
[Report a vulnerability](https://github.com/HIMURAw/claude-project-desk/security/advisories/new); only the maintainer sees it.

Only the latest release gets fixes.

## What it can touch

- **The skill and its hook** (`desk.py`) run as you, inside Claude Code. They read git, write the notes of your desks and keep their state
  in `~/.claude/project-desk`. The installer adds the hook to `~/.claude/settings.json` and keeps a copy of the file as it was.
- **The dashboard** runs inside Obsidian, reads git and Claude Code's session files, and writes only the notes of your desks and its
  own folder.
- Neither of them opens a network connection. The installer downloads this repository from GitHub.
