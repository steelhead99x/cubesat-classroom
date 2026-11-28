# cubesat-class MCP: tools, resources and prompts

All tools are read-only (`readOnlyHint: true`, `openWorldHint: false`). Text comes from a build-time copy of https://cubesatclass.org/.

| Tool | Use it for | Arguments |
| --- | --- | --- |
| `search_docs` | Find pages across the site | `query` (≤ 200 characters), `kind` (all, quest, glossary, game, hub, page, home, workbook), `limit` 1–10 |
| `get_page` | Read one page as text | `path` (like `/wiki/lora/`, or a cubesatclass.org URL), `part` for long pages |
| `list_quests` | The browser quests in teaching order | none |
| `get_quest` | One quest's summary, tool and level outline | `id` |
| `list_lessons` | Every quest's lesson at one level | `level` |
| `get_lesson` | Steps, check, talk-it-over, hint and why | `quest_id`, `level` |
| `explain_concept` | A level-aware explanation with citations | `concept`, `level` |
| `glossary` | One term, or the whole list by category | `term` (optional) |
| `game_info` | One game's how-to-play, or the list | `game` (optional) |
| `parts_list` | Print files and parts from /hardware/ | `kit` (optional) |
| `search` / `fetch` | The same search and page read, in the JSON shape that ChatGPT connectors expect | `query` / `id` |

Resources: every published page (`https://cubesatclass.org/...`), `cubesat://about`, and the templates `cubesat://quest/{id}/{level}` and `cubesat://glossary/{slug}`.

Prompts: `teach_me(topic, level)`, `quiz_me(topic, level, questions)`, `check_my_work(quest_id, level)`, `plan_a_class(minutes, level)`, `flashcards(category)`.

Levels: `beginner`, `intermediate`, `professional`.
