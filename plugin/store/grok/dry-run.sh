#!/usr/bin/env bash
# Dry run of the xai-org/plugin-marketplace checks for the CubeSat Classroom entry. Local only:
# it clones the catalog into a temp folder, adds the entry, and runs the same three commands CI runs.
# It never pushes, opens a PR or submits anything.
#
#   bash plugin/store/grok/dry-run.sh            # local-source test of the plugin folder (mcp/plugin/cubesat-class if present, else the drafts here)
#   PLUGIN_DIR=/path/to/plugin bash plugin/store/grok/dry-run.sh   # test a specific plugin folder
#   bash plugin/store/grok/dry-run.sh <sha>      # remote-source test; <sha> must be the #145 merge commit (check-pin.mjs runs first)
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$HERE/../../.." && pwd)"
SHA="${1:-}"
# A remote-source test only counts for the commit we will submit: the exact #145 merge commit.
if [ -n "$SHA" ]; then node "$HERE/../scripts/check-pin.mjs" "$SHA"; fi
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
git clone -q --depth 1 https://github.com/xai-org/plugin-marketplace.git "$WORK/pm"
cd "$WORK/pm"
python3 - "$HERE/marketplace-entry.json" "$SHA" <<'PY'
import json, sys
entry = json.load(open(sys.argv[1]))
sha = sys.argv[2]
if sha:
    entry["source"]["sha"] = sha
else:
    entry["source"] = {"type": "local", "path": "./external_plugins/cubesat-class"}
cat = json.load(open(".grok-plugin/marketplace.json"))
assert all(p["name"] != entry["name"] for p in cat["plugins"]), "name already in catalog"
cat["plugins"].append(entry)
json.dump(cat, open(".grok-plugin/marketplace.json", "w"), indent=2)
open(".grok-plugin/marketplace.json", "a").write("\n")
PY
if [ -z "$SHA" ]; then
  SRC="${PLUGIN_DIR:-$REPO_ROOT/mcp/plugin/cubesat-class}"
  mkdir -p external_plugins/cubesat-class
  if [ -d "$SRC" ]; then
    echo "Testing plugin folder: $SRC"
    cp -R "$SRC/." external_plugins/cubesat-class/
  else
    echo "No plugin folder at $SRC yet; testing the drafts in plugin/store/grok"
    mkdir -p external_plugins/cubesat-class/.grok-plugin external_plugins/cubesat-class/assets
    cp "$HERE/plugin.json" external_plugins/cubesat-class/.grok-plugin/plugin.json
    cp "$HERE/.mcp.json" external_plugins/cubesat-class/.mcp.json
    cp "$HERE/../assets/logo.svg" external_plugins/cubesat-class/assets/logo.svg
    printf '# CubeSat Classroom plugin\n\nSee https://cubesatclass.org/\n' > external_plugins/cubesat-class/README.md
  fi
fi
python3 scripts/generate-plugin-index.py
python3 scripts/validate-catalog.py
python3 scripts/generate-plugin-index.py --check
python3 - <<'PY'
import json
idx = json.load(open(".grok-plugin/plugin-index.json"))
print(json.dumps(idx["plugins"]["cubesat-class"], indent=1)[:1500])
PY
echo "DRY RUN OK"
