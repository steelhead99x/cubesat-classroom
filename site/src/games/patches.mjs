// Game emblems share a frame and a small palette. Each symbol stays legible in the page header.
const GLYPHS = {
  pass: ['#80e8ed', '<path d="M23 60l32-27a22 22 0 0 1-32 27Z"/><path d="m42 49 12-17m-16 34-8 11h22l-7-11"/><path d="M59 32a11 11 0 0 1 13 9m-10-20a22 22 0 0 1 21 18"/>'],
  rockoon: ['#f8ac76', '<circle cx="64" cy="34" r="15"/><path d="M36 39c-10 0-14 11-9 19l9 10 9-10c5-8 1-19-9-19Zm0 29v8m9-18 22-22"/><path d="m63 34 11-3-3 11m-22 7 3 4"/>'],
  recovery: ['#f8ac76', '<path d="M20 46a28 23 0 0 1 56 0q-7-7-14 0-7-7-14 0-7-7-14 0-7-7-14 0Zm0 0 28 19 28-19M34 46l14 19 14-19"/><path d="M48 65v6m-6 0h12v9H42z"/>'],
  power: ['#f9da89', '<path d="M20 35h49v29H20zm49 9h8v11h-8"/><path d="m46 39-10 13h10l-3 9 11-14H44z" fill="currentColor" stroke="none"/><path d="M26 23v5m9-10v5m9 0v5"/>'],
  point: ['#bdb5ff', '<circle cx="48" cy="48" r="26"/><circle cx="48" cy="48" r="12"/><path d="M48 15v13m0 40v13M15 48h13m40 0h13m-33 0 13-16"/>'],
  link: ['#80e8ed', '<path d="m18 60 13-24 11 15 12-23 12 18h12"/><path d="M21 68h55"/><circle cx="20" cy="61" r="4" fill="#101b36"/><circle cx="78" cy="46" r="4" fill="#101b36"/>'],
  beacon: ['#80e8ed', '<path d="M24 31h48v34H24zm0 7 24 16 24-16"/><path d="m39 66 6 7 13-13" stroke="#fff"/>'],
  orbit: ['#bdb5ff', '<circle cx="48" cy="48" r="21"/><path d="M30 41h36M30 55h36m-18-28c-13 9-13 33 0 42m0-42c13 9 13 33 0 42" opacity=".7"/><ellipse cx="48" cy="48" rx="34" ry="13" transform="rotate(-32 48 48)"/><circle cx="72" cy="30" r="4" fill="currentColor" stroke="none"/>'],
  balloon: ['#f9da89', '<path d="M48 17c-12 0-19 8-19 19 0 12 10 22 19 29 9-7 19-17 19-29 0-11-7-19-19-19Z"/><path d="M48 18c-13 7-13 27 0 47 13-20 13-40 0-47Zm0 47v6m-6 0h12v9H42z"/>'],
  swarm: ['#bdb5ff', '<g transform="translate(48 32)"><path d="m-8-5 16 10m0-10L-8 5"/><circle cx="-9" cy="-6" r="4"/><circle cx="9" cy="-6" r="4"/><circle cx="-9" cy="6" r="4"/><circle cx="9" cy="6" r="4"/><circle r="3" fill="currentColor"/></g><path d="M24 56h12m-6-6v12m30-6h12m-6-6v12M42 70h12m-6-6v12"/>'],
};

export function patch(game, name) {
  const [accent, glyph] = GLYPHS[game] ?? GLYPHS.orbit;
  const label = name.replace(/[&<"']/g, char => ({ '&': '&amp;', '<': '&lt;', '"': '&quot;', "'": '&#39;' })[char]);
  return `<svg class="patch" viewBox="0 0 96 96" role="img" aria-label="${label} emblem">
    <path d="M30 5h36l25 25v36L66 91H30L5 66V30z" fill="#101b36" stroke="${accent}" stroke-width="2"/>
    <path d="M15 35v-3l18-18h5m20 68h5l18-18v-3" fill="none" stroke="${accent}" stroke-width="2" opacity=".45"/>
    <g fill="none" stroke="currentColor" color="${accent}" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round">${glyph}</g>
  </svg>`;
}
