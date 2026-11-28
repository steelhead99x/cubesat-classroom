#!/usr/bin/env bash
# Dry run of the xai-org/plugin-marketplace checks for the CubeSat Classroom entry. Local only:
# it clones the catalog into a temp folder, adds the entry, and runs the same three commands CI runs.
# It never pushes, opens a PR or submits anything.
#
#   bash plugin/store/grok/dry-run.sh            # local-source test using plugin/ in this repo
#   bash plugin/store/grok/dry-run.sh <sha>      # remote-source test; <sha> must already be pushed to GitHub
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$HERE/../../.." && pwd)"
SHA="${1:-}"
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
    entry["source"] = {"type": "local", "path": "./external_plugins/cubesat-classroom"}
cat = json.load(open(".grok-plugin/marketplace.json"))
assert all(p["name"] != entry["name"] for p in cat["plugins"]), "name already in catalog"
cat["plugins"].append(entry)
json.dump(cat, open(".grok-plugin/marketplace.json", "w"), indent=2)
open(".grok-plugin/marketplace.json", "a").write("\n")
PY
if [ -z "$SHA" ]; then
  mkdir -p external_plugins/cubesat-classroom
  cp -R "$REPO_ROOT/plugin/." external_plugins/cubesat-classroom/
  rm -rf external_plugins/cubesat-classroom/store
  mkdir -p external_plugins/cubesat-classroom/.grok-plugin external_plugins/cubesat-classroom/assets
  [ -f external_plugins/cubesat-classroom/.grok-plugin/plugin.json ] || cp "$HERE/plugin.json" external_plugins/cubesat-classroom/.grok-plugin/plugin.json
  [ -f external_plugins/cubesat-classroom/.mcp.json ] || cp "$HERE/.mcp.json" external_plugins/cubesat-classroom/.mcp.json
  [ -f external_plugins/cubesat-classroom/assets/logo.svg ] || cp "$HERE/../assets/logo.svg" external_plugins/cubesat-classroom/assets/logo.svg
  [ -f external_plugins/cubesat-classroom/README.md ] || printf '# CubeSat Classroom plugin\n\nSee https://cubesatclass.org/\n' > external_plugins/cubesat-classroom/README.md
fi
python3 scripts/generate-plugin-index.py
python3 scripts/validate-catalog.py
python3 scripts/generate-plugin-index.py --check
python3 - <<'PY'
import json
idx = json.load(open(".grok-plugin/plugin-index.json"))
print(json.dumps(idx["plugins"]["cubesat-classroom"], indent=1)[:1500])
PY
echo "DRY RUN OK"
