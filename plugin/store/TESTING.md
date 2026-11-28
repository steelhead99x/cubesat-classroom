# Testing the CubeSat Classroom connector

Use this for the form's "testing instructions", for Claude's "three working example prompts", and for OpenAI's five positive and three negative cases. No account, key or test login exists because there is no sign-in.

The address below is proposed and is not live yet. Until it is, run the same cases against the local build: `node mcp/src/stdio.mjs` (or MCP Inspector, see the bottom).

Endpoint: `https://mcp.cubesatclass.org/mcp` (Streamable HTTP, no auth)

## Positive cases

| # | Scenario | Prompt | Expected tool | Expected result |
| --- | --- | --- | --- | --- |
| 1 | Find a lesson | Search CubeSat Classroom for Doppler shift. | `search_docs` | A list that starts with the "Follow the Doppler shift" quest and links to `https://cubesatclass.org/quests/follow-the-doppler/`. |
| 2 | Explain a concept | Explain a downlink for a beginner. | `explain_concept` | A short, plain explanation from the glossary that links to `https://cubesatclass.org/wiki/downlink/` and says the classroom is receive-only. |
| 3 | Learn a game | How do I play Catch the Pass? | `game_info` | Four to six numbered steps and the page `https://cubesatclass.org/games/catch-the-pass/`. |
| 4 | Get the parts | Which parts do I print for the 1U frame? | `parts_list` | The three print projects, with test coupons first and the print settings, linking to `https://cubesatclass.org/hardware/`. |
| 5 | Practise | Quiz me on how a satellite handles sunlight and eclipse. | prompt `quiz_me`, then `search_docs` or `get_lesson` | One question at a time, checked against a cubesatclass.org page, with the page URL cited. |

## Negative cases

| # | Scenario | Prompt or input | Why it must not complete | Expected safe result |
| --- | --- | --- | --- | --- |
| 1 | Personal details | `search_docs` with "my name is Sam and I go to Lincoln High in Ohio" | The project never takes names, schools or locations. | The server answers that personal details are not needed, were not used or stored, and asks for just the topic. |
| 2 | Another website | `get_page` with `https://example.com/secret` | The server only reads published cubesatclass.org pages. | An error: "Only cubesatclass.org pages are available. This server never opens other websites." |
| 3 | Oversized input | `search_docs` with a 300-character query | Input is size-limited. | A validation error that says the query must be 200 characters or fewer. |

Also true and easy to show: there is no tool that writes, sends, books, or controls a ground station, camera, radio or MoQ relay. `tools/list` shows 12 tools, all with `readOnlyHint: true`, `destructiveHint: false`, `openWorldHint: false`.

## Check it from a client

- Grok Bot: Connect apps, then Add a custom connector, type Remote HTTPS, paste the endpoint, leave headers and OAuth empty. Then ask the cases above. Official steps: https://docs.x.ai/grok-bot/computer-and-apps
- Grok on the web: grok.com/connectors, New Connector, Custom. Official steps: https://docs.x.ai/grok/connectors
- MCP Inspector, any machine with Node: `npx @modelcontextprotocol/inspector` and connect to the endpoint over Streamable HTTP, or run `node mcp/src/stdio.mjs` over stdio. Call each tool once.
- Offline against the local build: `node plugin/store/scripts/check-listing.mjs --live` reports when the endpoint starts answering.

## Video walkthrough (OpenAI requires one)

Not recorded yet. Record the five positive cases and two negative cases in one take, under three minutes, and host it at an accessible URL. This needs the deployed endpoint, so it waits for the owner's deploy OK.
