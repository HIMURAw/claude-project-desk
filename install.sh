#!/usr/bin/env bash
# Installs the project-desk skill for Claude Code and the Project Dashboard plugin for Obsidian.
#
#   ./install.sh                  the skill, then asks which Obsidian vault gets the dashboard
#   ./install.sh --vault <dir>    the skill and the dashboard in that vault, no questions
#   ./install.sh --no-vault       the skill only
#   ./install.sh --project <dir>  the skill for one project (<dir>/.claude/skills) instead of every project
#   ./install.sh --no-guard       without the hook that asks Claude to write down what it changed
#   ./install.sh --uninstall      takes all of it out again; your notes and measured hours stay
#
# Also works without cloning first:
#   curl -fsSL https://raw.githubusercontent.com/HIMURAw/claude-project-desk/main/install.sh | bash
#
# Running it again updates both in place. Your notes, settings and measured hours are never touched.
set -euo pipefail
REPO=https://github.com/HIMURAw/claude-project-desk
SKILLS="$HOME/.claude/skills"
VAULT=
ASK=1
GUARD=1
UNINSTALL=0

while (($#)); do
    case "$1" in
    --project) SKILLS="$(cd "${2:?--project needs a folder}" && pwd)/.claude/skills"; shift 2 ;;
    --vault) VAULT="${2:?--vault needs a folder}"; ASK=0; shift 2 ;;
    --no-vault) ASK=0; shift ;;
    --no-guard) GUARD=0; shift ;;
    --uninstall) UNINSTALL=1; ASK=0; shift ;;
    -h|--help) echo "See the top of install.sh or $REPO#install"; exit 0 ;;
    *) echo "Unknown option: $1 (see --help)" >&2; exit 1 ;;
    esac
done

if ((UNINSTALL)); then
    if [[ -f "$SKILLS/project-desk/desk.py" ]]; then
        python3 "$SKILLS/project-desk/desk.py" guard off >/dev/null || echo "The hooks are still in ~/.claude/settings.json; take out the ones with desk.py by hand." >&2
        for f in SKILL.md projects.md grill.md away.md files.md new_desk.py desk.py; do rm -f "$SKILLS/project-desk/$f"; done
        rm -rf "$SKILLS/project-desk/__pycache__"
        rm -f "${CLAUDE_CONFIG_DIR:-$HOME/.claude}/project-desk/guard-off"      # or a later install as a plugin would stay silent
        rmdir "$SKILLS/project-desk" 2>/dev/null || echo "Left alone, it holds files of yours: $SKILLS/project-desk"
        echo "Removed: the skill and its guard"
    else
        echo "No skill in $SKILLS"
    fi
    if [[ -n $VAULT ]]; then
        dest="$VAULT/.obsidian/plugins/project-dashboard"
        rm -f "$dest"/{main.js,manifest.json,styles.css}
        echo "Removed: the dashboard in $VAULT. Its settings and measured hours are still in $dest."
    else
        echo "The dashboard: in Obsidian, Settings → Community plugins → Project Dashboard → Uninstall."
    fi
    echo "Your desks are plain notes and were not touched."
    exit 0
fi

HERE=$(cd "$(dirname "${BASH_SOURCE[0]:-.}")" && pwd)
if [[ ! -f "$HERE/skills/project-desk/SKILL.md" ]]; then
    HERE=$(mktemp -d)
    trap 'rm -rf "$HERE"' EXIT
    git clone --quiet --depth 1 "$REPO" "$HERE"
fi

mkdir -p "$SKILLS/project-desk"
cp "$HERE"/skills/project-desk/{SKILL.md,projects.md,grill.md,away.md,files.md,new_desk.py,desk.py} "$SKILLS/project-desk/"
chmod +x "$SKILLS/project-desk"/{new_desk,desk}.py
echo "Skill:     $SKILLS/project-desk"
# settings.json is backed up first and nothing else in it is touched; "desk.py guard off" takes it out again
if ((GUARD)); then
    python3 "$SKILLS/project-desk/desk.py" guard on || echo "The guard is not on; the skill works without it."
fi

# The vaults Obsidian knows about, one per line
list_vaults() {
    python3 - <<'PY'
import json, os
home = os.path.expanduser("~")
seen = []
for p in (".config/obsidian", "Library/Application Support/obsidian", ".var/app/md.obsidian.Obsidian/config/obsidian", "snap/obsidian/current/.config/obsidian"):
    try:
        with open(os.path.join(home, p, "obsidian.json"), encoding="utf-8") as f:
            vaults = json.load(f).get("vaults", {})
    except (OSError, ValueError):
        continue
    for v in sorted(vaults.values(), key=lambda v: -v.get("ts", 0)):
        if v.get("path") not in seen and os.path.isdir(os.path.join(v.get("path", ""), ".obsidian")):
            seen.append(v["path"])
print("\n".join(seen))
PY
}

if ((ASK)) && { : </dev/tty; } 2>/dev/null; then
    n=0
    while IFS= read -r v; do
        [[ -n $v ]] || continue
        n=$((n + 1)); eval "v$n=\$v"
        ((n == 1)) && echo && echo "Which Obsidian vault should get the dashboard?"
        echo "  $n) $v"
    done < <(list_vaults)
    if ((n)); then
        read -r -p "Number, or Enter to skip: " pick </dev/tty
        if [[ $pick =~ ^[0-9]+$ ]] && ((pick >= 1 && pick <= n)); then eval "VAULT=\$v$pick"; fi
    else
        echo "No Obsidian vault found. Later: ./install.sh --vault <your vault>"
    fi
fi

if [[ -n $VAULT ]]; then
    [[ -d "$VAULT/.obsidian" ]] || { echo "$VAULT is not an Obsidian vault (no .obsidian folder)" >&2; exit 1; }
    dest="$VAULT/.obsidian/plugins/project-dashboard"
    mkdir -p "$dest"
    cp "$HERE"/obsidian-plugin/project-dashboard/{main.js,manifest.json,styles.css} "$dest/"
    python3 - "$VAULT/.obsidian/community-plugins.json" <<'PY'
import json, os, sys
p = sys.argv[1]
on = json.load(open(p, encoding="utf-8")) if os.path.exists(p) else []
if "project-dashboard" not in on:
    with open(p, "w", encoding="utf-8") as f:
        json.dump(on + ["project-dashboard"], f, indent=2)
PY
    echo "Dashboard: $dest"
    echo "Restart Obsidian. If it asks, turn community plugins on; then click the dashboard icon in the left ribbon."
fi
echo "In Claude Code, say \"grill me\" to start a project, or \"set up a desk\" for one that exists."
