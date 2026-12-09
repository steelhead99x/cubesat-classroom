// Drawings from the NCVEC public-release pool files.
// Each release page puts that question pool in the public domain, and the
// release file includes the graphics the questions use. Blank margins are
// cropped for the page. The lines are the NCVEC drawings.

export const FIGURE_FILES = {
  'T-1': 'T-1.jpg',
  'T-2': 'T-2.jpg',
  'T-3': 'T-3.jpg',
  'G7-1': 'G7-1.png',
  'E5-1': 'E5-1.png',
  'E6-1': 'E6-1.png',
  'E6-2': 'E6-2.png',
  'E6-3': 'E6-3.png',
  'E7-1': 'E7-1.png',
  'E7-2': 'E7-2.png',
  'E7-3': 'E7-3.png',
  'E9-1': 'E9-1.png',
  'E9-2': 'E9-2.png',
  'E9-3': 'E9-3.png',
};

/** Pixel size of the cropped file, so the page can reserve the right box. */
export const FIGURE_SIZE = {
  'T-1': [849, 706],
  'T-2': [1444, 646],
  'T-3': [799, 965],
  'G7-1': [1516, 1044],
  'E5-1': [800, 806],
  'E6-1': [835, 577],
  'E6-2': [750, 500],
  'E6-3': [787, 525],
  'E7-1': [737, 670],
  'E7-2': [769, 651],
  'E7-3': [648, 607],
  'E9-1': [730, 645],
  'E9-2': [751, 532],
  'E9-3': [361, 379],
};

/** Order of the drawings in each public-release Word file. */
export const FIGURE_ORDER = {
  technician: ['T-1', 'T-2', 'T-3'],
  general: ['G7-1'],
  extra: ['E5-1', 'E6-1', 'E6-2', 'E6-3', 'E7-1', 'E7-2', 'E7-3', 'E9-1', 'E9-2', 'E9-3'],
};

export function figureUrl(base, id) {
  const file = FIGURE_FILES[id];
  if (!file) return '';
  const root = String(base ?? '').replace(/\/$/, '');
  return `${root}/exam-prep/figures/${file}`;
}

/** Two Extra questions print E73 and E92. The drawings are E7-3 and E9-2. */
export function figureCaption(figure, prompt = '') {
  if (!figure) return '';
  const raw = String(prompt).match(/\b(?:figure|diagram)\s+(E73|E92)\b/i);
  if (raw) return `Figure ${figure}. The question says ${raw[1].toUpperCase()}.`;
  return `Figure ${figure}`;
}
