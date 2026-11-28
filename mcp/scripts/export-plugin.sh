#!/usr/bin/env bash
# Copy mcp/plugin/cubesat-class into its own folder, ready to push as a standalone plugin repo
# (Cursor and the Agent Plugins standard read plugin.json at the repo root). Copies only;
# it never creates a repo, pushes or publishes.
#   bash scripts/export-plugin.sh /tmp/cubesat-class-plugin
set -euo pipefail
out="${1:?usage: export-plugin.sh <empty output dir>}"
src="$(cd "$(dirname "$0")/../plugin/cubesat-class" && pwd)"
if [ -e "$out" ] && [ -n "$(ls -A "$out")" ]; then echo "$out is not empty" >&2; exit 1; fi
mkdir -p "$out"
cp -R "$src"/. "$out"/
# Paths in the manifests are relative to the plugin root, so they still resolve.
for f in plugin.json .claude-plugin/plugin.json .cursor-plugin/plugin.json mcp.json .mcp.json; do
  node -e 'JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"))' "$out/$f"
done
echo "exported to $out:"; (cd "$out" && find . -type f | sort)
