// Quest guide questions and prewritten answers.
//
// Visitors pick from these questions; there is no free-text box. The demo shows
// the prewritten answers. When the live guide is switched on (see site/README.md),
// src/worker.mjs sends the same fixed question to the model and falls back to these
// answers if anything goes wrong. Keep answers short, on-mission and level-aware.

/** @typedef {'beginner'|'intermediate'|'professional'} Level */

export const general = [
  {
    id: 'what-is-cubesat',
    question: 'What is a CubeSat?',
    answers: {
      beginner: "A CubeSat is a small satellite. Our printed model is 10 cm wide and 10 cm deep. It is a little taller than it is wide. Try drawing its base on paper with a ruler.",
      intermediate: "CubeSats come in standard sizes. One unit, called 1U, measures 10 × 10 × 11.35 cm including the rails. A larger CubeSat can fit more instruments.",
      professional: 'A CubeSat follows a standard form factor: 1U is 10 × 10 × 11.35 cm, and larger buses stack units. Most fly in low Earth orbit, deploy from a standard dispenser, and need a mission integrator, frequency coordination and a licensed operator. This project uses 1U as the classroom bench size.',
    },
  },
  {
    id: 'what-is-ground-station',
    question: 'What does a ground station do?',
    answers: {
      beginner: "A ground station uses a radio and an antenna on Earth to listen to a satellite. In this simulation, you can also ask the satellite for a reading.",
      intermediate: 'A ground station sends commands to a satellite and receives its data, called telemetry. It can only talk while the satellite is above the horizon, so it has to be ready when the pass begins.',
      professional: 'Here the ground station publishes commands on `classroom/commands`, subscribes to replies on `classroom/payload`, and checks each sample\'s age and request id. A flight station adds pass prediction, antenna pointing, licensed operation and an audit trail.',
    },
  },
  {
    id: 'why-pause',
    question: 'What happens when contact is lost?',
    answers: {
      beginner: "When contact stops, the last reading stays on the screen. Historical means it came from earlier. Restore contact and ask again to get a new reading.",
      intermediate: "Pausing contact makes the last reading historical right away. Even with contact, a reading becomes historical after five seconds in this simulator. A picture sequence can stop partway through.",
      professional: 'Pausing contact closes the bridge session between the relays. In-flight groups stall and are marked incomplete; commands older than 5 s are rejected and recent request ids are deduplicated, so a delayed command cannot run twice after recovery.',
    },
  },
  {
    id: 'real-or-simulated',
    question: 'How do I know if data is real or simulated?',
    answers: {
      beginner: "The practice station makes its own numbers and pictures. A reading from a real sensor or radio needs a source label. If you cannot find one, ask before using the number.",
      intermediate: "Look for the source. Desk simulation means a computer made the data. Hardware bench means a device was tested on the ground. Received RF means a radio picked up a signal. Record the source alongside each reading.",
      professional: 'Provenance is a field in every snapshot (`provenance` in the `stats` track, `source` in sensor samples), and readers must show it next to the value. The station never upgrades a label: `receiver-sim` always publishes `desk-simulation`, and `receiver-bridge` publishes `received-rf` or `hardware-bench`, whichever the operator sets with `--label`.',
    },
  },
  {
    id: 'what-is-doppler',
    question: 'Why does a satellite\'s frequency change?',
    answers: {
      beginner: "When a satellite comes closer, its radio waves arrive closer together. When it moves away, they arrive farther apart. The receiver has to follow that change, just as a passing siren changes pitch.",
      intermediate: "The receiver sees a higher frequency as the satellite approaches and a lower one as it moves away. This is the Doppler shift. In the practice pass the shift is zero at closest approach. The satellite is still moving, but its distance from you is briefly neither increasing nor decreasing.",
      professional: 'Δf ≈ −f · (dr/dt) / c, where dr/dt is the range rate. It peaks near rise and set, crosses zero at closest approach, and scales with frequency, so 70 cm shifts about three times more than 2 m. `receiver-sim --track-doppler` retunes each second, which is what a tracking station does from the predicted orbit.',
    },
  },
];

/** Two questions per lesson: a hint and why it matters. */
export const byQuest = {
  'first-contact': {
    hint: {
      beginner: "Copy the unit beside each number.",
      intermediate: "Find “Reply in” in the log.",
      professional: "Open Raw telemetry before asking for the next sample.",
    },
    why: {
      beginner: "A number needs a unit.",
      intermediate: "Response time can vary between requests.",
      professional: "The capture clock and the request timer measure different things.",
    },
  },
  'bring-back-a-picture': {
    hint: {
      beginner: "Read the count under the picture.",
      intermediate: "Count the gaps between frames.",
      professional: "Use the byte total on the complete group line.",
    },
    why: {
      beginner: "Several frames show motion.",
      intermediate: "The gaps set the pace of the video.",
      professional: "Each JPEG can be decoded on its own.",
    },
  },
  'lose-the-signal': {
    hint: {
      beginner: "Wait for the frame count to move before pausing.",
      intermediate: "Compare the last line for each burst.",
      professional: "Look for the ID on each reply.",
    },
    why: {
      beginner: "The station keeps what arrived before the gap.",
      intermediate: "An incomplete clip may still contain a useful frame.",
      professional: "A request ID ties a reply to the right command.",
    },
  },
  'fresh-or-historical': {
    hint: {
      beginner: "Read the label under the numbers.",
      intermediate: "Keep contact on for your first reading.",
      professional: "Compare the displayed age with MAX_AGE_MS in the demo.",
    },
    why: {
      beginner: "The last reading may be out of date.",
      intermediate: "The age limit depends on how the data is used.",
      professional: "Clock disagreement can make a new sample look old.",
    },
  },
  'light-and-shadow': {
    hint: {
      beginner: "Write down when the light reads 0 lx.",
      intermediate: "Plot time along the bottom of your graph.",
      professional: "Check the remainder after dividing the sequence number by 30.",
    },
    why: {
      beginner: "A light sensor goes dark in shadow.",
      intermediate: "Regular readings make a repeating pattern easier to see.",
      professional: "An orbit, a Sun direction and a clock can replace the practice rule.",
    },
  },
  'catch-the-pass': {
    hint: {
      beginner: "Drag the aiming circle onto the satellite.",
      intermediate: "Keep the same antenna for both Low pass runs.",
      professional: "Read minSnr and airtime from the SF table.",
    },
    why: {
      beginner: "The link drops if the antenna points away.",
      intermediate: "Far can hear weaker signals, but it takes longer per packet.",
      professional: "In eclipse, longer packets spend more of the battery.",
    },
  },
  'rockoon-battle': {
    hint: {
      beginner: "Write 501 for each crew. After a shot, subtract its points from the crew’s balance.",
      intermediate: "Balloon hits score 40 or 60. A ground scan near a pad scores 1 to 20.",
      professional: "Check how many points are left before picking a target for the finish.",
    },
    why: {
      beginner: "The first crew to reach exactly zero wins.",
      intermediate: "A shot that would take the score below zero is a bust. The balance stays the same.",
      professional: "A smaller score can set up the next turn when one shot cannot finish the match.",
    },
  },
  'follow-the-doppler': {
    hint: {
      beginner: "Choose 2 m and turn on ENGAGE. Pause the pass if you need time to read the tuning prompt.",
      intermediate: "Tap TUNE step to switch to 1 kHz.",
      professional: "Compare the two percentages in the pass result.",
    },
    why: {
      beginner: "A moving satellite can drift out of the tuned band.",
      intermediate: "Smaller steps let you follow the changing signal more closely.",
      professional: "Decoding needs enough signal above the noise.",
    },
  },
  'predict-a-pass': {
    hint: {
      beginner: "Use a public landmark. Look for the first rise time.",
      intermediate: "Subtract the rise time from the set time.",
      professional: "Compare the same pass before and after refreshing.",
    },
    why: {
      beginner: "A pass prediction tells you when and where to look.",
      intermediate: "The duration tells you how much time you have.",
      professional: "Orbit data can become less accurate as it ages.",
    },
  },
  'who-may-transmit': {
    hint: {
      beginner: "Read the reason under the card.",
      intermediate: "Change only the message encryption switch.",
      professional: "Start with the rule section printed on the card.",
    },
    why: {
      beginner: "Different uses share the same spectrum.",
      intermediate: "The message setting can affect which rule fits.",
      professional: "An unknown measurement can prevent a reliable result.",
    },
  },
  'predict-a-rocket': {
    hint: {
      beginner: "Look for apogee in the sample prediction.",
      intermediate: "Keep every input except payload mass the same.",
      professional: "Label both heights as predictions.",
    },
    why: {
      beginner: "Apogee means the highest point.",
      intermediate: "Changing one input makes its effect easier to see.",
      professional: "A simulation can only model the effects it includes.",
    },
  },
  'keep-the-lights-on': {
    hint: {
      beginner: "Leave Radio and Camera off in Quiet orbit.",
      intermediate: "Watch for the contact indicator before switching on Radio.",
      professional: "In eclipse, set solar input to zero in your calculation.",
    },
    why: {
      beginner: "The battery supplies power in shadow.",
      intermediate: "A radio can drain the battery with no station in view.",
      professional: "Net watts tell you whether the battery is gaining or losing energy.",
    },
  },
  'make-the-link': {
    hint: {
      beginner: "Follow the satellite with the aiming marker.",
      intermediate: "Keep the antenna and bitrate the same on both passes.",
      professional: "Compare the beam widths before playing with each antenna.",
    },
    why: {
      beginner: "Packets stop when the link drops.",
      intermediate: "More transmit power uses more energy.",
      professional: "A tighter beam needs more accurate aiming.",
    },
  },
  'hold-the-point': {
    hint: {
      beginner: "Try short taps and press Coast near the line.",
      intermediate: "Watch the wheel bar during the long hold.",
      professional: "Divide the wheel momentum limit by the torque.",
    },
    why: {
      beginner: "The satellite can keep turning after you stop the command.",
      intermediate: "A full wheel cannot keep pushing in the same direction.",
      professional: "A wheel that already has momentum reaches its limit sooner in that direction.",
    },
  },
  'read-the-beacon': {
    hint: {
      beginner: "Check the CRC before pressing Keep.",
      intermediate: "Use Repeat on a failed frame and check the replacement.",
      professional: "Flip one data bit after encoding the frame.",
    },
    why: {
      beginner: "A bad frame can contain the wrong reading.",
      intermediate: "A repeat uses time you may need later in the pass.",
      professional: "The CRC can signal an error without telling you which bit changed.",
    },
  },
  'pick-the-orbit': {
    hint: {
      beginner: "Tilt the orbit until the ground track reaches the target.",
      intermediate: "Compare the target pass count, not just the overall period.",
      professional: "Convert the period from seconds to minutes to compare with the display.",
    },
    why: {
      beginner: "The tilt affects which latitudes the orbit can reach.",
      intermediate: "A different altitude changes the period and eclipse time.",
      professional: "In this circular model, changing tilt at one altitude leaves the period alone.",
    },
  },
  'recovery-clock': {
    hint: {
      beginner: "Wait for Chute out before pressing Open chute.",
      intermediate: "Keep the same chute in both runs.",
      professional: "Read how chute diameter changes chuteCdA.",
    },
    why: {
      beginner: "An open chute slows the fall.",
      intermediate: "A longer descent gives the wind more time to move the rocket.",
      professional: "The rocket may touch down before it settles at terminal speed.",
    },
  },
  'balloon-watch': {
    hint: {
      beginner: "Lock the prediction before sharing the sample reading.",
      intermediate: "Start by comparing the last two readings in hPa.",
      professional: "Divide Pa by 100, then compare with the rounded reading.",
    },
    why: {
      beginner: "Compare the guess and reading in the same unit.",
      intermediate: "A trend is a starting point for a prediction.",
      professional: "Rounding hides part of the original reading.",
    },
  },
  'swarm-count': {
    hint: {
      beginner: "Keep the counter total hidden until the guess is locked.",
      intermediate: "Use the same ten-second clock for the prediction and count.",
      professional: "Count separately before comparing totals.",
    },
    why: {
      beginner: "A guess and a count answer different questions.",
      intermediate: "Counting at different times can give different answers.",
      professional: "A shared counting rule helps two observations agree.",
    },
  },
};

export const questTopics = [
  { key: 'hint', question: 'Give me a hint' },
  { key: 'why', question: 'Why does this matter?' },
];

const levels = ['beginner', 'intermediate', 'professional'];

/** Look up a prewritten answer. Returns null for unknown ids. */
export function answerFor(quest, questionId, level) {
  if (!levels.includes(level)) return null;
  const g = general.find(q => q.id === questionId);
  if (g) return g.answers[level];
  const q = Object.hasOwn(byQuest, quest) ? byQuest[quest] : null;
  if (q && Object.hasOwn(q, questionId)) return q[questionId][level];
  return null;
}

/** The fixed question text sent to the live model for a valid id. */
export function questionText(quest, questionId) {
  const g = general.find(q => q.id === questionId);
  if (g) return g.question;
  const topic = questTopics.find(t => t.key === questionId);
  return topic && Object.hasOwn(byQuest, quest) ? topic.question : null;
}
