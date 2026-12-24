# Contribute what you learned

Setup, tests, the Rust tools and what works today are in the [developer guide](docs/developers.md).

A useful contribution is something another crew can repeat. A wiring note from a radio volunteer, a corrected worksheet from a teacher, a failed test with clear evidence, or a small software change can each be a quest.

1. Pick a task under [quest/](quest/README.md). If you have [Bitprairie Quest](https://github.com/steelhead99x/bitprairie-quest) (`bpq`) installed, run `bpq check` and `bpq unblocked` from the repository root. The Markdown files also work on their own.
2. Run the exercise or inspect the evidence. Keep measurement units, a date, the hardware or simulation source, and enough steps to reproduce your result.
3. Ask a reviewer to repeat the run or explain the evidence back to you. A teacher reviews classroom instructions. A licensed radio volunteer reviews over-the-air and station-operating details. A maintainer reviews the change before it is included.
4. Open one pull request per contribution in the public GitHub repository, or, if you work on GitLab.com or Codeberg, open an issue linking to your branch or attach a patch from `git format-patch`. A maintainer brings it into the main repository with your name kept on the commit. Use the exact Quest branch with `quest start <path>` if you have permission to claim directly. Volunteers using a fork can offer their results or proposed change for maintainer review.

## Accounts

The project is written for learners 13 and up. Use an account on a hosted Git service: GitHub, GitLab.com or Codeberg. You do not need GitHub in particular, but self-hosted Git servers are not supported. Students may use their own account if they are old enough under that host's terms (GitHub requires 13). Teachers, guardians and mentors can use their own accounts to guide a crew: post its results, open issues and review changes on its behalf. Younger learners take part only alongside an adult who stays for the whole activity; the adult posts for them and never shares a login with anyone under 13. Younger learners never create their own account. See the [mentor quests](quest/README.md#mentor-quests).

## Community and review standards

- Welcome every level of learning and experience, from a first question to decades of engineering, teaching or radio work. Beginner questions, failed tests and small fixes count as much as big features. Explain jargon, use constructive review, and have a teacher, guardian or mentor handle public interactions on behalf of younger learners.
- Prefer documented, accessible formats and protocols. Publish data as CSV with units, submit lessons as Markdown, and document the exact MoQ profile and library revision used for each interoperability result.
- Both ways of working are welcome: writing every line yourself, or working with a real-time intelligence assistant. This project and hikd.ai use human-driven coding agents, where people direct the agent, check its work and decide what ships. If one helped materially, say so (for example with an `Assisted-by:` line in the commit) and say what you independently checked. When you contribute to another project, follow its rules: some welcome tool-assisted work and some accept only human-written work. See [Open-source neighbours](https://cubesatclass.org/open-source/). Keep learner information, private hardware details and credentials out of external tools.
- A human contributor explains the change and runs the checks. A human reviewer who did not author it checks the diff and asks for reproducible evidence. For a lesson, a teacher or another crew tries it. For radio or flight claims, use a qualified reviewer and a dated test or review record. Tool output is not experimental evidence.
- Printed parts follow the [hardware design guide](hardware/DESIGN-GUIDE.md): no loose pieces where possible, rocket-launch ready and durable, and easy enough for kids. Include a test coupon for every new joint, and record what printed.
- Discuss changes in public when it is safe to do so. Keep one topic per quest, document material decisions, credit the people who contributed, and retain useful negative results.

## Share a crew log

Use a classroom or team nickname. A mentor may choose to include their own amateur call sign. A call sign is attribution and does not establish operator authority. Remove student names, addresses, coordinates that identify a school, contact details and credentials before sharing. Keep a copy of the raw data, then submit a safe excerpt with a human explanation of what it shows.

Label every result as desk simulation, hardware bench, received RF, balloon flight, or orbital flight, as applicable. Separate measured values from design targets. Keep missing values blank or marked missing instead of estimating them. Explain material mistakes or changes so a later class can follow the record.

## Suggested submission

- Quest and test date
- Setup and procedure
- Observation or failure
- Evidence with units and provenance
- One thing the next crew should check

This is an independent volunteer open-source space education effort.

## License

Original contributions are offered under the project's [MIT](LICENSE-MIT) or [Apache-2.0](LICENSE-APACHE) terms. Submit only material you have permission to share under those terms. Identify third-party material and its license before including it. Public links to external flight datasets do not relicense those datasets.
