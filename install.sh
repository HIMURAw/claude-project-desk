#!/usr/bin/env bash
# Installs the project-desk skill for Claude Code, and optionally the Project Dashboard plugin into an Obsidian vault.
#
#   ./install.sh                         skill for every project (~/.claude/skills/project-desk)
#   ./install.sh --project <dir>         skill for one project only (<dir>/.claude/skills/project-desk)
#   ./install.sh --vault <vault>         also the dashboard plugin (<vault>/.obsidian/plugins/project-dashboard)
#
# Running it again updates both in place.
set -euo pipefail
HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
SKILLS="$HOME/.claude/skills"
VAULT=

while (($#)); do
    case "$1" in
    --project) SKILLS="$(cd "${2:?--project needs a folder}" && pwd)/.claude/skills"; shift 2 ;;
    --vault) VAULT="${2:?--vault needs a folder}"; shift 2 ;;
    -h|--help) sed -n '2,8p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) echo "Unknown option: $1 (see --help)" >&2; exit 1 ;;
    esac
done

mkdir -p "$SKILLS/project-desk"
cp "$HERE"/skills/project-desk/{SKILL.md,grill.md,new_desk.py} "$SKILLS/project-desk/"
chmod +x "$SKILLS/project-desk/new_desk.py"
echo "Skill: $SKILLS/project-desk"

if [[ -n $VAULT ]]; then
    [[ -d "$VAULT/.obsidian" ]] || { echo "$VAULT is not an Obsidian vault (no .obsidian folder)" >&2; exit 1; }
    dest="$VAULT/.obsidian/plugins/project-dashboard"
    mkdir -p "$dest"
    cp "$HERE"/obsidian-plugin/project-dashboard/{main.js,manifest.json,styles.css} "$dest/"
    echo "Plugin: $dest"
    echo "In Obsidian: Settings → Community plugins → turn on \"Project Dashboard\"."
    echo "The Kanban board needs the community plugin \"Kanban\" (by mgmeyers) too."
fi
echo "Done. In Claude Code, say \"grill me\" to start a project, or \"set up a desk\" for one that exists."
