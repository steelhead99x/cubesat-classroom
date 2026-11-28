#!/usr/bin/env bash
# Runs MCP Inspector's CLI against every tool, resource and prompt, over stdio and over HTTP.
#   bash scripts/inspector-smoke.sh                       # stdio, plus HTTP at http://127.0.0.1:8787/mcp if it answers
#   MCP_URL=https://mcp.cubesatclass.org/mcp bash scripts/inspector-smoke.sh
set -euo pipefail
cd "$(dirname "$0")/.."
INSPECTOR=${INSPECTOR:-"npx -y @modelcontextprotocol/inspector@2.17.0"}
MCP_URL=${MCP_URL:-http://127.0.0.1:8787/mcp}
pass=0

run() { # target method [args...]
  local target=$1; shift
  local out
  if [ "$target" = stdio ]; then
    out=$($INSPECTOR --cli node src/stdio.mjs "$@" 2>/dev/null)
  else
    out=$($INSPECTOR --cli "$target" --transport http "$@" 2>/dev/null)
  fi
  if ! grep -q '"' <<<"$out" || grep -q '"isError": true' <<<"$out"; then
    echo "FAIL $target $*" >&2; echo "$out" >&2; exit 1
  fi
  pass=$((pass + 1))
}

suite() {
  local t=$1
  echo "== $t"
  run "$t" --method tools/list
  run "$t" --method tools/call --tool-name search_docs --tool-arg query=doppler
  run "$t" --method tools/call --tool-name get_page --tool-arg path=/wiki/cubesat/
  run "$t" --method tools/call --tool-name list_quests
  run "$t" --method tools/call --tool-name get_quest --tool-arg id=first-contact
  run "$t" --method tools/call --tool-name list_lessons --tool-arg level=beginner
  run "$t" --method tools/call --tool-name get_lesson --tool-arg quest_id=light-and-shadow --tool-arg level=intermediate
  run "$t" --method tools/call --tool-name explain_concept --tool-arg concept="ground station" --tool-arg level=beginner
  run "$t" --method tools/call --tool-name glossary --tool-arg term=LoRa
  run "$t" --method tools/call --tool-name game_info --tool-arg game=catch-the-pass
  run "$t" --method tools/call --tool-name parts_list
  run "$t" --method tools/call --tool-name search --tool-arg query="1U frame"
  run "$t" --method tools/call --tool-name fetch --tool-arg id=/hardware/
  run "$t" --method resources/list
  run "$t" --method resources/templates/list
  run "$t" --method resources/read --uri cubesat://about
  run "$t" --method resources/read --uri https://cubesatclass.org/wiki/lora/
  run "$t" --method resources/read --uri cubesat://quest/first-contact/beginner
  run "$t" --method resources/read --uri cubesat://glossary/1u
  run "$t" --method prompts/list
  run "$t" --method prompts/get --prompt-name teach_me --prompt-args topic=orbits level=beginner
  run "$t" --method prompts/get --prompt-name quiz_me --prompt-args topic=LoRa level=intermediate questions=3
  run "$t" --method prompts/get --prompt-name check_my_work --prompt-args quest_id=first-contact level=beginner
  run "$t" --method prompts/get --prompt-name plan_a_class --prompt-args minutes=45 level=beginner
  run "$t" --method prompts/get --prompt-name flashcards --prompt-args category=Radio
}

suite stdio
if curl -fsS -o /dev/null "${MCP_URL%/mcp}/healthz" 2>/dev/null; then suite "$MCP_URL"; else echo "== $MCP_URL not answering; skipped HTTP (start it with npm run dev)"; fi
echo "$pass Inspector checks passed"
