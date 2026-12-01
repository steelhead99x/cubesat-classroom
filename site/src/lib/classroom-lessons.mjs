export const lessonTopics = [
  {
    id: 'basics',
    name: 'First steps',
    lessons: ['first-contact', 'fresh-or-historical', 'lose-the-signal'],
  },
  {
    id: 'radio',
    name: 'Radio and signals',
    lessons: ['catch-the-pass', 'follow-the-doppler', 'make-the-link', 'read-the-beacon', 'who-may-transmit'],
  },
  {
    id: 'spacecraft',
    name: 'Spacecraft and orbits',
    lessons: ['bring-back-a-picture', 'hold-the-point', 'keep-the-lights-on', 'light-and-shadow', 'pick-the-orbit', 'predict-a-pass'],
  },
  {
    id: 'field',
    name: 'Flight and fieldwork',
    lessons: ['balloon-watch', 'predict-a-rocket', 'recovery-clock', 'rockoon-battle', 'swarm-count'],
  },
];

export function lessonTopic(id) {
  return lessonTopics.find(topic => topic.lessons.includes(id));
}
