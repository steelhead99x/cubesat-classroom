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
      beginner: 'A CubeSat is a tiny satellite, about the size of a box of tissues. Students and scientists build them to test ideas in space. The model you can print on this site is the same size: 10 cm on each side.',
      intermediate: 'A CubeSat is a small satellite built from standard 10 cm cubes called units, or "U". A 1U CubeSat weighs about a kilogram or two. Many carry a sensor, a radio and a battery, and talk to ground stations when they pass overhead.',
      professional: 'A CubeSat follows a standard form factor: 1U is 10 × 10 × 11.35 cm, and larger buses stack units. Most fly in low Earth orbit, deploy from a standard dispenser, and need a mission integrator, frequency coordination and a licensed operator. This project uses 1U as the classroom bench size.',
    },
  },
  {
    id: 'what-is-ground-station',
    question: 'What does a ground station do?',
    answers: {
      beginner: 'A ground station is the satellite\'s friend on Earth. It sends questions up, like "what is your temperature?", and listens for the answers coming back down.',
      intermediate: 'A ground station sends commands to a satellite and receives its data, called telemetry. It can only talk while the satellite is above the horizon, so it has to be ready when the pass begins.',
      professional: 'Here the ground station publishes commands on `classroom/commands`, subscribes to replies on `classroom/payload`, and checks each sample\'s age and request id. A flight station adds pass prediction, antenna pointing, licensed operation and an audit trail.',
    },
  },
  {
    id: 'why-pause',
    question: 'What happens when contact is lost?',
    answers: {
      beginner: 'When contact is lost, nothing new can come down. The station keeps the last reading, marks it as historical, and waits. When contact comes back, you ask again.',
      intermediate: 'Messages already in flight can be lost, so a picture burst may arrive incomplete. The station marks it incomplete instead of pretending it is whole, and old readings become historical after 5 seconds.',
      professional: 'Pausing contact closes the bridge session between the relays. In-flight groups stall and are marked incomplete; commands older than 5 s are rejected and recent request ids are deduplicated, so a delayed command cannot run twice after recovery.',
    },
  },
  {
    id: 'real-or-simulated',
    question: 'How do I know if data is real or simulated?',
    answers: {
      beginner: 'Look for the label. Everything on this site and in the games says "desk simulation", which means a computer made it up to practise with. Real data from a radio says "received RF".',
      intermediate: 'Every reading carries a label: desk simulation, hardware bench, received RF, or a flight type such as balloon flight. Copy the label into your crew log with the number. A simulated number written down as measured is a mistake, even if it looks right.',
      professional: 'Provenance is a field in every snapshot (`provenance` in the `stats` track, `source` in sensor samples), and readers must show it next to the value. The station never upgrades a label: `receiver-sim` always publishes `desk-simulation`, and `receiver-bridge` publishes `received-rf` or `hardware-bench`, whichever the operator sets with `--label`.',
    },
  },
  {
    id: 'what-is-doppler',
    question: 'Why does a satellite\'s frequency change?',
    answers: {
      beginner: 'When something that makes waves moves toward you, the waves bunch up, and when it moves away they spread out. You hear it when a siren goes past. A satellite\'s radio does the same, so you have to keep turning the tuning knob.',
      intermediate: 'It is the Doppler shift. A satellite in low orbit moves at about 7.7 km/s. On 145.8 MHz that moves the signal up to about 3.4 kHz high as it comes toward you and 3.4 kHz low as it leaves. The shift is zero at the highest point of the pass.',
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
