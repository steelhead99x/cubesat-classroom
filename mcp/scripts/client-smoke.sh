#!/usr/bin/env bash
# Install the shipped client configs into throwaway HOME folders and ask each installed client
# CLI whether it can reach the server. The URL in each config is swapped for MCP_URL (default:
# a local `npm run dev`). Needs the CLIs on PATH: claude, codex, gemini (skips any that are
# missing). Never touches your real HOME.
#   MCP_URL=http://127.0.0.1:8787/mcp bash scripts/client-smoke.sh
set -uo pipefail
URL="${MCP_URL:-http://127.0.0.1:8787/mcp}"
PROD=https://mcp.cubesatclass.org/mcp
here="$(cd "$(dirname "$0")/.." && pwd)"
pass=0; fail=0; skip=0
ok()   { echo "ok    $1"; pass=$((pass+1)); }
bad()  { echo "FAIL  $1"; fail=$((fail+1)); }
miss() { echo "skip  $1 (CLI not installed)"; skip=$((skip+1)); }
home() { local h; h="$(mktemp -d)"; echo "$h"; }
# report <label> <output> <command...>: ok when the command succeeds, else FAIL plus the output
report() { local label="$1" out="$2"; shift 2; if "$@"; then ok "$label"; else bad "$label"; echo "$out"; fi; }
put()  { mkdir -p "$(dirname "$2")"; sed "s#$PROD#$URL#g" "$here/clients/$1" > "$2"; }

if command -v claude >/dev/null; then
  h=$(home); put claude-code-mcp.json "$h/proj/.mcp.json"
  out=$(cd "$h/proj" && HOME=$h claude mcp add --scope user --transport http cubesat-class "$URL" >/dev/null 2>&1; HOME=$h timeout 60 claude mcp list 2>&1)
  report "Claude Code (claude mcp add --transport http)" "$out" grep -q "cubesat-class.*Connected" <<<"$out"
  v=$(HOME=$h claude plugin validate "$here/plugin/cubesat-class" 2>&1)
  report "Claude Code plugin validate" "$v" grep -q "Validation passed" <<<"$v"
  rm -rf "$h"
else miss "Claude Code"; fi

if command -v codex >/dev/null; then
  h=$(home); put codex-config.toml "$h/.codex/config.toml"
  out=$(CODEX_HOME=$h/.codex HOME=$h timeout 60 codex mcp list 2>&1)
  report "Codex CLI (config.toml read by codex mcp list)" "$out" grep -q "cubesat-class.*$URL" <<<"$out"
  rm -rf "$h"
else miss "Codex CLI"; fi

if command -v gemini >/dev/null; then
  h=$(home); put gemini-settings.json "$h/.gemini/settings.json"; mkdir -p "$h/proj"
  # Gemini hides MCP servers in untrusted folders, so trust the throwaway project folder.
  printf '{"%s":"TRUST_FOLDER"}' "$h/proj" > "$h/.gemini/trustedFolders.json"
  out=$(cd "$h/proj" && HOME=$h timeout 90 gemini mcp list 2>&1)
  report "Gemini CLI (httpUrl in settings.json)" "$out" grep -q "cubesat-class.*Connected" <<<"$out"
  rm -rf "$h"
else miss "Gemini CLI"; fi

GROK="${GROK:-$(command -v grok)}"
if [ -n "$GROK" ]; then
  h=$(home); put grok-config.toml "$h/.grok/config.toml"
  out=$(HOME=$h timeout 60 "$GROK" mcp doctor cubesat-class 2>&1)
  report "Grok Build CLI (grok mcp doctor)" "$out" grep -q "1 healthy, 0 failing" <<<"$out"
  v=$(HOME=$h "$GROK" plugin validate "$here/plugin/cubesat-class" 2>&1)
  report "Grok plugin validate" "$v" grep -q "Plugin manifest is valid" <<<"$v"
  rm -rf "$h"
else miss "Grok Build CLI"; fi

echo "$pass passed, $fail failed, $skip skipped"
[ "$fail" -eq 0 ]
