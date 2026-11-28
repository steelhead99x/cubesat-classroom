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
      beginner: 'Press "Ask for a reading" and watch the three boxes fill in. Copy each number and the letters right after it. Those letters are the unit.',
      intermediate: 'Look at the log line that starts with "Reply in". It shows how long the round trip took. Take three readings and compare the times.',
      professional: 'Open "Raw telemetry". Note `sequence` and `captured_unix_ms`, and compare the reply id with the id in the PUB line. Compute the mean and spread of three round-trip times.',
    },
    why: {
      beginner: 'A number without a unit is a mystery. 20 could be 20 degrees, 20 volts or 20 of anything. Units let the next crew understand you.',
      intermediate: 'Real missions log units, time and source with every value. Without them, data from two teams cannot be compared.',
      professional: 'Units, capture time, source and sequence number let someone else check your value later. Without them nobody can tell a stale or duplicated sample from a good one. The station rejects samples with impossible timestamps for the same reason.',
    },
  },
  'bring-back-a-picture': {
    hint: {
      beginner: 'Press "Take pictures" and count out loud as each picture appears. Watch where the white square goes.',
      intermediate: 'Pictures arrive every half second. Time the burst from the first frame to the last, then divide by the 7 gaps between the 8 frames to check.',
      professional: 'When the group completes, the log lists an estimated size for each JPEG frame. Add them up and divide by the burst time to get the bit rate.',
    },
    why: {
      beginner: 'Sending many small pictures means that if one gets lost, the others still make it down.',
      intermediate: 'Radio links lose data. Small, separate frames limit how much one loss can spoil.',
      professional: 'Each frame is independently decodable, so loss is bounded to that frame. With inter-frame video such as H.264, a lost reference frame stalls the group until the next keyframe, which is how moq-subghz handles it.',
    },
  },
  'lose-the-signal': {
    hint: {
      beginner: 'Start the pictures, wait until a few arrive, then press "Pause contact". Then press "Restore contact" and ask again.',
      intermediate: 'Pause during the burst, then read the log. It tells you how many frames arrived and how the burst was marked.',
      professional: 'Pause mid-group and note the stall point. After restoring, check that the next reply carries a new request id.',
    },
    why: {
      beginner: 'A real satellite flies out of sight after a few minutes. Ground crews practice what to do when the signal goes away.',
      intermediate: 'Every pass ends with loss of signal. Planning what to ask for first, when the next pass starts, saves precious minutes.',
      professional: 'Short commanding windows make idempotency and expiry essential. A command that arrives late must not run twice or run stale.',
    },
  },
  'fresh-or-historical': {
    hint: {
      beginner: 'Ask for a reading, then just watch the line under the numbers. Count the seconds until it changes from Fresh to Historical.',
      intermediate: 'Note the age when the label flips. Then pause contact and see whether a reading can still be fresh.',
      professional: 'Compare `captured_unix_ms` with the moment the label flips, and find `MAX_AGE` in `src/main.rs`.',
    },
    why: {
      beginner: 'Old news can trick you. If you think a reading is new but it is old, you might make the wrong choice.',
      intermediate: 'Decisions based on stale data can be worse than no data. A clear age limit stops the crew from being fooled.',
      professional: 'A fixed age limit means the station never has to guess whether a value is current. An age worked out from two different clocks is only as good as their agreement, so a real system would also record how far apart the clocks might be.',
    },
  },
  'light-and-shadow': {
    hint: {
      beginner: 'Make a two-column table: time and light. Ask for a reading every 10 seconds and write each one down.',
      intermediate: 'Record a reading every 5 seconds for a minute, then look for how long the light stays on and off.',
      professional: 'Sample once per second and record `sequence`. Test the rule "lit when sequence mod 30 is below 20" against your data.',
    },
    why: {
      beginner: 'Satellites go around the Earth. Part of the time they are in the Earth\'s shadow, where it is dark.',
      intermediate: 'Eclipse matters for power and temperature. Solar panels stop charging and parts cool down in the shadow.',
      professional: 'Eclipse fraction drives the power budget, battery depth of discharge and thermal design. A real model computes it from the orbit and the sun vector.',
    },
  },
  'catch-the-pass': {
    hint: {
      beginner: 'Keep the circle right on top of the satellite. When it is low and far away, press Far. When it is high, press Fast.',
      intermediate: 'Run the same level twice with only one change, such as the radio setting. Otherwise you cannot tell which change made the difference.',
      professional: 'Margin is the difference in `minSnr` between two settings. Energy per packet is `drain × airtime`. Work both out before you play, then check them in the game.',
    },
    why: {
      beginner: 'Real ground stations have to point their antenna at the satellite the whole time it goes over. Miss it and the data is gone.',
      intermediate: 'Every satellite radio trades speed against range. Slow settings reach weak signals but use more battery for each packet.',
      professional: 'Choosing a data rate per pass is a real operations decision: low passes need margin, high passes can move more data, and a battery in eclipse limits both.',
    },
  },
  'rockoon-battle': {
    hint: {
      beginner: 'If the wind arrow points right, your rocket will drift right. Aim a little to the left of the ring.',
      intermediate: 'Change one thing at a time: keep the power the same and change only the angle, then compare.',
      professional: '`releasePoint` gives the balloon\'s drift before release. Add that to the rocket\'s own drift to predict the miss.',
    },
    why: {
      beginner: 'Wind pushes on balloons and rockets. Real launch teams always check the wind first.',
      intermediate: 'A rockoon is a rocket carried up by a balloon. It drifts with the wind on the way up, so the launch point is not where it started.',
      professional: 'Launching from altitude avoids most of the dense air, but adds drift before release. Real rockoon flights need low winds and a recovery area that allows for both.',
    },
  },
  'follow-the-doppler': {
    hint: {
      beginner: 'When the readout says "outside the passband", turn TUNE. If you turned the wrong way, it gets worse, so turn the other way.',
      intermediate: 'Tap the TUNE knob to change to 1 kHz steps. Near rise the signal is about 3 kHz high; near set it is about 3 kHz low.',
      professional: 'Find where `heard` and `decoded` are set in `pass.mjs`. Decoding also needs enough SNR and no clipping, so gain matters as well as tuning.',
    },
    why: {
      beginner: 'A satellite is moving very fast, so its radio signal slides up and down in frequency. You have to follow it to keep hearing it.',
      intermediate: 'Every satellite operator corrects for Doppler shift. On some bands the shift is bigger than the receiver\'s passband, so without tuning you lose the signal.',
      professional: 'Doppler correction is computed from the predicted orbit, so a bad orbit prediction shows up as a tuning error. The same model feeds `receiver-sim`, so you can check it against the station.',
    },
  },
  'predict-a-pass': {
    hint: {
      beginner: 'Use a town or landmark near you, not your home. Two decimal places is enough.',
      intermediate: 'Passes with a high highest angle last longer. Look at the duration column for the pattern.',
      professional: 'Orbit data gets less accurate as it ages. Note its age and refresh it before comparing with the station\'s `passes` command.',
    },
    why: {
      beginner: 'You can only talk to a satellite when it is above your horizon. Knowing when it comes lets you be ready.',
      intermediate: 'Ground stations plan around passes: what to ask for, in what order, before the satellite sets.',
      professional: 'Every contact plan starts from a pass prediction. Its error budget (orbit data age, model, station position) sets how early you start listening.',
    },
  },
  'who-may-transmit': {
    hint: {
      beginner: 'Read the reasons under each card. They tell you exactly what would need to change.',
      intermediate: 'Try changing one switch at a time and watch which cards change from Fits to Does not fit.',
      professional: 'Each card cites a rule section. Open it and check the finder\'s reasoning against the text yourself.',
    },
    why: {
      beginner: 'Radio waves are shared. Rules stop one radio from drowning out another one, including radios used for emergencies.',
      intermediate: 'Students can always listen. To transmit on amateur bands, a licensed operator must be in charge, and messages must be open.',
      professional: 'A ground station that uses several bands has to fit a different rule on each. Mixing them up is how well-meaning projects end up transmitting where they should not.',
    },
  },
  'predict-a-rocket': {
    hint: {
      beginner: 'Look for the word "apogee". That is the highest point. Copy the number and the "m" after it.',
      intermediate: 'Change one number at a time and write down the apogee each time, so you can see what each change does.',
      professional: 'The workbook says what its model includes. Anything not on that list is something the real flight can do that the prediction cannot.',
    },
    why: {
      beginner: 'Guessing first and then measuring shows how good your guess was. That is how engineers get better.',
      intermediate: 'Clubs check stability and rail exit speed before they let a rocket fly. The workbook helps you bring those numbers to the safety officer.',
      professional: 'Comparing prediction with measurement is how you find what the model gets wrong. A flight that matches a made-up motor curve has proved nothing.',
    },
  },
  'keep-the-lights-on': {
    hint: {
      beginner: 'Leave the beacon on and the radio off for Quiet orbit. Watch the battery fall only when the CubeSat is in eclipse.',
      intermediate: 'Change one thing at a time. On Long night, compare a run with the radio left on to a run where you switch it off in eclipse.',
      professional: 'Net watts in eclipse are minus the loads. Multiply by the eclipse time (eclipse fraction times 90 minutes) to estimate watt-hours used in one shadow pass.',
    },
    why: {
      beginner: 'Solar panels only make power in sunlight. In Earth’s shadow the CubeSat lives on what it stored in the battery.',
      intermediate: 'A power budget is a plan for how much you generate, how much you use, and how much you must keep in reserve so the computer never dies.',
      professional: 'Eclipse fraction and load timing set battery depth of discharge. Safe mode exists so a short drain cannot take the spacecraft below the voltage where it cannot recover.',
    },
  },
  'make-the-link': {
    hint: {
      beginner: 'Start on Slow and 100 mW. If the link stays open when the CubeSat is low, switch to 1 W until it climbs, then drop the power again.',
      intermediate: 'Run the same low pass twice. Change only one thing: power on one run, bitrate on the other. Write down packets caught each time.',
      professional: 'Compute free-space path loss at closest and farthest range, then received power and SNR for your chosen power, antenna and rate. Compare the two ends of the pass with what the game shows.',
    },
    why: {
      beginner: 'A radio link gets weaker as the satellite gets farther away. Power, antenna gain and a slower bitrate are the usual ways to keep it closed.',
      intermediate: 'Every pass is a trade. More power and a slower rate reach farther, but they use battery and move less data while the satellite is close.',
      professional: 'A link budget is a running total of gains and losses. If the margin at the horizon is negative, you either lower the rate, add antenna gain, or wait for a higher pass.',
    },
  },
  'hold-the-point': {
    hint: {
      beginner: 'If the nose is to the right of the line, press Left until the error is near zero, then press Coast. A little rate left over will carry you past, so pulse the other way.',
      intermediate: 'On A nudge, do not hold Left or Right down the whole time. Short pulses leave room in the wheel and keep the rate from growing.',
      professional: 'The body equation is I alpha = −wheel torque + disturbance. When the wheel is at plus or minus h_max, that torque is ignored. Estimate how long a full-torque pulse can run before the wheel fills.',
    },
    why: {
      beginner: 'A CubeSat has to point its antenna or camera at the ground. A spinning wheel inside is a common way to turn it.',
      intermediate: 'A reaction wheel stores momentum. If it fills up, it cannot add more torque that way until you dump some of that momentum.',
      professional: 'Attitude control is a budget of torque and stored momentum against disturbances. Saturation during a contact is a real failure mode, which is why operators leave margin and plan unload time.',
    },
  },
  'read-the-beacon': {
    hint: {
      beginner: 'On Clean copy every frame should pass the CRC. Read the temperature and voltage, then press Accept. Do not press Accept if the CRC says Fail.',
      intermediate: 'When the CRC fails, try Retransmit first. If you have no retransmits left, select the nibble that looks wrong and try new hex digits until the CRC passes.',
      professional: 'The CRC is computed over the first six bytes with the SMBUS polynomial 0x07. Work one flipped-bit example by hand, then confirm that only the matching nibble repair makes the CRC pass.',
    },
    why: {
      beginner: 'A number from a satellite is only useful if you know it arrived intact. A checksum is a quick way to notice a flipped bit.',
      intermediate: 'Asking the CubeSat to send the frame again uses time and power. Repairing a nibble on the ground saves a retransmit, but only if you can find the mistake.',
      professional: 'A CRC detects errors. It does not, by itself, tell you which bit flipped, and a clever enough set of flips can still pass. That is why real links also use coding, sequence numbers and timeouts.',
    },
  },
  'pick-the-orbit': {
    hint: {
      beginner: 'On Frequent contact, lower the altitude until passes per day is at least 15, then press Confirm. A 400 km orbit is a good first try.',
      intermediate: 'Raising the altitude shrinks the eclipse fraction but also cuts how many passes you get in a day. Inclination sets the highest latitude you fly over, and it does not change the period.',
      professional: 'Period is 2π√(a³/μ) with a = Re + altitude. The eclipse fraction in the game is acos(√(1 − (Re/a)²))/π, for the sun in the orbit plane. Work one example by hand, then compare it with the readout.',
    },
    why: {
      beginner: 'How high you fly changes how often a ground station can talk to you, and how long you spend in the dark.',
      intermediate: 'A polar orbit can photograph the poles, but it will miss a mid-latitude station unless you also keep enough passes and a short enough eclipse.',
      professional: 'Real mission design also includes launch inclination, lighting, debris risk and licensing. The circular, beta-zero model is a first cut, not a flight design.',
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
