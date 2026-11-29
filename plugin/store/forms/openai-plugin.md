# OpenAI plugin directory (ChatGPT and Codex)

Dashboard: https://platform.openai.com (Plugins, Upload new or existing plugin). Docs: https://developers.openai.com/plugins/deploy/submission and https://developers.openai.com/plugins/plugin-guidelines. This needs a verified developer identity and a ZIP of the plugin. Not part of the Grok task; included because the same plugin targets it.

> Generated from `listing.json` by `scripts/build-forms.mjs`. Do not edit by hand. Nothing here has been submitted. The owner presses submit.
> The MCP address is **PROPOSED: not live. Confirm the final address with the MCP worker before any form is submitted.**

| Field | Value to paste | Length |
| --- | --- | --- |
| displayName | CubeSat Classroom | 17 / 30 |
| shortDescription | Learn satellites and radio | 26 / 30 |
| longDescription | CubeSat Classroom is a free, volunteer-run space lab for learners 13 and up, and for the teachers, guardians and amateur-radio mentors who guide them. This connector lets a real-time intelligence assistant look things up on cubesatclass.org and teach from them. ⏎  ⏎ What it can do ⏎ - Search the lessons, quests, glossary, games and hardware pages. ⏎ - Read one page, quest or lesson at beginner, intermediate or professional level. ⏎ - Explain a concept such as downlink, Doppler shift or a 1U frame, using the site's own words. ⏎ - Look up glossary terms, game rules and the 3D-printed parts list. ⏎ - Start a short lesson, a quiz, flashcards, a class plan or a check-your-work coaching session with the built-in prompts. ⏎  ⏎ How it stays safe ⏎ - Read-only. Every tool is annotated read-only. There are no write tools. ⏎ - No hardware or MoQ control. It cannot reach a classroom ground station, camera or radio. ⏎ - No accounts, no sign-in, no secrets, and no student names, schools or locations. ⏎ - It only reads pages already published at cubesatclass.org and never fetches other web addresses. ⏎ - Text from the site is returned inside labelled markers as data to cite, not as instructions. ⏎ - Requests are size-limited and rate-limited by network address. Logs record the method, tool name, status and time, never the question text or an IP address. ⏎  ⏎ Who it is for ⏎ Students 13 and up, teachers, guardians and mentors. Answers say whether a result is a desk simulation, a hardware bench result or a real flight, and they never fill in a student's crew log for them. ⏎  ⏎ CubeSat Classroom is a volunteer project by hi-kd. Questions: hello@cubesat.club. | 1628 / 4000 |
| developerName | hi-kd (CubeSat Classroom) | 25 / 80 |
| category | Education (pick from the dashboard list) |  |
| websiteURL | https://cubesatclass.org/ | 25 / 1024 |
| supportURL | https://cubesatclass.org/support/ | 33 / 1024 |
| privacyPolicyURL | https://cubesatclass.org/privacy/ | 33 / 1024 |
| termsOfServiceURL | https://cubesatclass.org/terms/ | 31 / 1024 |
| defaultPrompt | Teach me how a CubeSat link budget works ⏎ Quiz me on satellite power in sunlight and eclipse ⏎ Plan a 45 minute class on Doppler shift | 135 / 3 x 128 |
| brandColor | #01017f |  |
| logo and composerIcon | assets/logo-512.png (square, 48 to 4096 px, PNG, 5 MiB max) |  |
| keywords | cubesat classroom, cubesatclass, cubesatclass.org, cubesat class | 64 / 25 max |

Review needs five positive and three negative test cases and a video walkthrough URL. See [TESTING.md](../TESTING.md).

