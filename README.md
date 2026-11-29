# CubeSat Classroom

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/cubesat-classroom-wordmark-reversed.svg">
  <img src="docs/assets/cubesat-classroom-wordmark.svg" alt="CubeSat Classroom" width="300">
</picture>

Free lessons and games that show how small satellites work, for anyone 13 and up.

A **CubeSat** is a small satellite built from 10 cm cubes. Schools and clubs around the world build them. Here you can practise talking to one from a web browser. You don't need an account, and there is nothing to install.

> This is a volunteer project and a work in progress. Everything here is a practice simulation or a test on a desk. Nothing has flown to space yet.

## Start here

1. **Students:** open the [lessons](https://cubesatclass.org/quests/) and start with lesson 1, [Make first contact](https://cubesatclass.org/quests/first-contact/). It takes about 5 minutes.
2. **Teachers:** try lesson 1 yourself, then pick lessons for your class. Every lesson has three levels: beginner, intermediate and professional. To run the practice ground station on a classroom computer, follow the [quick start](docs/quick-start.md).
3. **Parents and volunteers:** guide a learner with the [mentor quests](quest/README.md#mentor-quests). Stay for the whole activity, and never share your login with anyone under 13.

## Two ways to learn

- **Click through.** Every lesson on the site has steps to tick off, **Back** and **Next** buttons, and a check at the end. Your progress stays in your own browser. Nothing else needed.
- **With a real-time intelligence tutor.** Add the [CubeSat Class MCP](mcp/README.md#install) to a tool such as Grok, Claude, ChatGPT or Codex. On any lesson, press **With a real-time intelligence tutor** and copy the prompt. The tutor gives you one step at a time, a hint before an answer, and a short quiz at the end.

## What you can do

| | |
| --- | --- |
| [Lessons](https://cubesatclass.org/quests/) | Short lessons in your browser. Ask a practice satellite for a reading, bring back pictures, and see what happens when the signal drops. |
| [Games](https://cubesatclass.org/games/) | Aim an antenna at a passing satellite, keep its battery charged, or launch a rocket from a balloon. |
| [Glossary](https://cubesatclass.org/wiki/) | Space and radio words, explained in plain English. |
| [Hands-on quests](quest/README.md) | Read a real sensor, 3D-print a CubeSat frame, or test a radio receiver. |
| [Mission Control](docs/mission-control.md) | Four people fly a bench CubeSat, or a practice FlatSat, through one pass. Run it with `cargo run --locked -- mission`. |

Three words you will see a lot:

- A **ground station** is the computer and antenna on Earth that talks to a satellite.
- A **pass** is the few minutes when a satellite is above your horizon and you can reach it.
- **Telemetry** is the readings a satellite sends home, like its temperature and battery level.

## Radio and safety

- You never need an account for the lessons, the games or the app.
- Use a team nickname. Don't post your name, school, photos or contact details.
- Nothing in this project sends radio signals on its own. Only a licensed radio operator may transmit on amateur radio bands, and students follow that operator's lead.
- The full radio rules are in the [developer guide](docs/developers.md#radio-and-safety).

## Help build it

Helpers and developers: start with [CONTRIBUTING.md](CONTRIBUTING.md) and the [developer guide](docs/developers.md). It covers running the ground station on your own computer, the Rust tools, the tests, and what works today. Report a security problem privately, as [SECURITY.md](SECURITY.md) explains.

## Credits

CubeSat Classroom is a volunteer project by hi-kd. The printed frame is AMSAT's [CubeSatSim](https://cubesatsim.org) frame by Alan Johnston, KU2Y. Its payload plate is modelled on the [Teachers in Space](https://www.tis.org/) 1U frame's Multiplate. The project is not affiliated with or endorsed by NASA, AMSAT, Teachers in Space or any launch provider.

## License

Original work is dual-licensed under [MIT](LICENSE-MIT) or [Apache 2.0](LICENSE-APACHE), at your option. Third-party material keeps its own license. The AMSAT CubeSatSim frame and the parts made from it in [hardware/amsat-cubesatsim](hardware/amsat-cubesatsim/) are GPL-3.0, and `mobile/LICENSE` covers the Expo template the app started from.
