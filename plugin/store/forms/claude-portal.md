# Claude connectors directory

Portal: https://claude.ai/directory/manage (any paid Claude plan). Guide: https://claude.com/docs/connectors/building/submission. Policy: https://support.claude.com/en/articles/13145358-anthropic-software-directory-policy.

> Generated from `listing.json` by `scripts/build-forms.mjs`. Do not edit by hand. Nothing here has been submitted. The owner presses submit.
> The MCP address is **PROPOSED: not live. Confirm the final address with the MCP worker before any form is submitted.**

| Portal step | What to enter |
| --- | --- |
| 1 Connection | https://mcp.cubesatclass.org/mcp |
| 2 Tools | Syncs from the server. All 12 tools carry a title and readOnlyHint true, destructiveHint false. |
| 3 Listing: name (100) | CubeSat Classroom |
| 3 Listing: one-liner (200) | Search and cite CubeSat Classroom lessons, quests, the glossary, games and parts lists. Read-only, free, no sign-in, for learners 13 and up. (140) |
| 3 Listing: description (2000) | See below (1628) |
| 3 Listing: categories (1 to 5) | Education, Reference (confirm exact titles in the portal) |
| 3 Listing: documentation URL | https://github.com/steelhead99x/cubesat-classroom/tree/main/mcp/plugin/cubesat-class |
| 3 Listing: privacy policy URL | https://cubesatclass.org/privacy/ |
| 3 Listing: support contact | hello@cubesat.club |
| 3 Listing: icon | `assets/logo-512.png` |
| 4 Use cases | Look up a lesson, quest, glossary term, game or parts list on cubesatclass.org. Reads only. No account needed. |
| 5 Company | CubeSat Classroom, https://cubesatclass.org/. Contact: hello@cubesat.club |
| 6 Authentication | None. Public read-only data. |
| 7 Data handling | Own content, published on cubesatclass.org. No personal health data. No sponsored content. |
| 8 Test and launch | Run every tool in MCP Inspector or as a custom connector. Do not put credentials in the portal (there are none). |
| 9 Compliance | Seven acknowledgments. Prompt injection: tool text is data in labelled markers. Conversation data: none collected. |

Policy item 3.E asks for at least three working example prompts: see [TESTING.md](../TESTING.md). Item 3.D asks for a test account: none is needed because there is no sign-in.

Description to paste:

```
CubeSat Classroom is a free, volunteer-run space lab for learners 13 and up, and for the teachers, guardians and amateur-radio mentors who guide them. This connector lets a real-time intelligence assistant look things up on cubesatclass.org and teach from them.

What it can do
- Search the lessons, quests, glossary, games and hardware pages.
- Read one page, quest or lesson at beginner, intermediate or professional level.
- Explain a concept such as downlink, Doppler shift or a 1U frame, using the site's own words.
- Look up glossary terms, game rules and the 3D-printed parts list.
- Start a short lesson, a quiz, flashcards, a class plan or a check-your-work coaching session with the built-in prompts.

How it stays safe
- Read-only. Every tool is annotated read-only. There are no write tools.
- No hardware or MoQ control. It cannot reach a classroom ground station, camera or radio.
- No accounts, no sign-in, no secrets, and no student names, schools or locations.
- It only reads pages already published at cubesatclass.org and never fetches other web addresses.
- Text from the site is returned inside labelled markers as data to cite, not as instructions.
- Requests are size-limited and rate-limited by network address. Logs record the method, tool name, status and time, never the question text or an IP address.

Who it is for
Students 13 and up, teachers, guardians and mentors. Answers say whether a result is a desk simulation, a hardware bench result or a real flight, and they never fill in a student's crew log for them.

CubeSat Classroom is a volunteer project by hi-kd. Questions: hello@cubesat.club.
```

Escalations: mcp-review@anthropic.com.

