// Seven-day reading order for all three written exams.
// Subelement ids are checked against the imported pools in tests/exam-prep.test.mjs.

export const PLAN = [
  {
    id: '1',
    title: 'Technician rules, operating, and safety',
    level: 'technician',
    subelements: ['T1', 'T2', 'T0', 'T3'],
    note: 'Get an FCC Registration Number (FRN) from CORES. You need it before exam day.',
  },
  {
    id: '2',
    title: 'The rest of Technician',
    level: 'technician',
    subelements: ['T4', 'T5', 'T6', 'T7', 'T8', 'T9'],
    note: 'Station practice, electricity, parts, circuits, signals, and antennas.',
  },
  {
    id: '3',
    title: 'General rules, operating, and safety',
    level: 'general',
    subelements: ['G1', 'G2', 'G3', 'G0'],
    note: 'Privileges, on-air practice, propagation, and safety.',
  },
  {
    id: '4',
    title: 'The rest of General',
    level: 'general',
    subelements: ['G4', 'G5', 'G6', 'G7', 'G8', 'G9'],
    note: 'Practices, electricity, parts, circuits, signals, and antennas.',
  },
  {
    id: '5',
    title: 'Extra rules, operating, and safety',
    level: 'extra',
    subelements: ['E1', 'E2', 'E3', 'E4', 'E0'],
    note: 'Rules, operating, propagation, practices, and safety.',
  },
  {
    id: '6',
    title: 'The rest of Extra',
    level: 'extra',
    subelements: ['E5', 'E6', 'E7', 'E8', 'E9'],
    note: 'Circuits, parts, signals, and antennas. The figures show with the questions.',
  },
  {
    id: '7',
    title: 'Review and practice exams',
    level: null,
    subelements: [],
    note: 'Take a practice exam for each license you will sit. Then study the ones you missed. The pass mark is 74%. A steadier score is 88%.',
  },
];
