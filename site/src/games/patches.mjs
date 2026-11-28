// Mission patches for the games: round emblems in the CubeSat Classroom colours (navy field,
// white ring, flag-red and solar-gold accents), with the game's name set around the top like an
// AMSAT or NASA mission patch. Used on the Games page and each game's title card.
const NAVY = '#01017f', DEEP = '#00005c', FLAG = '#ea0303', GOLD = '#ffd23f', SKY = '#a4c9ff';

function frame(id, name, art) {
  return `<svg class="patch" viewBox="0 0 160 160" role="img" aria-label="${name} mission patch">
  <defs>
    <path id="${id}-top" d="M24 80a56 56 0 0 1 112 0"/>
    <path id="${id}-bot" d="M30 80a50 50 0 0 0 100 0"/>
    <clipPath id="${id}-clip"><circle cx="80" cy="80" r="47"/></clipPath>
  </defs>
  <circle cx="80" cy="80" r="77" fill="${NAVY}" stroke="#fff" stroke-width="3"/>
  <circle cx="80" cy="80" r="48.5" fill="${DEEP}" stroke="#fff" stroke-width="1.5"/>
  <g clip-path="url(#${id}-clip)">${art}</g>
  <text fill="#fff" font-family="IBM Plex Mono, ui-monospace, monospace" font-size="11.5" font-weight="600" letter-spacing="2.6"><textPath href="#${id}-top" startOffset="50%" text-anchor="middle">${name.toUpperCase()}</textPath></text>
  <text fill="${SKY}" font-family="IBM Plex Mono, ui-monospace, monospace" font-size="7.5" font-weight="500" letter-spacing="2.2"><textPath href="#${id}-bot" startOffset="50%" text-anchor="middle" dominant-baseline="hanging">CUBESAT CLASSROOM</textPath></text>
  <circle cx="21" cy="80" r="2.2" fill="${FLAG}"/><circle cx="139" cy="80" r="2.2" fill="${FLAG}"/>
</svg>`;
}

const ART = {
  recovery: `<path d="M44 78a36 34 0 0 1 72 0q-9-7-18 0-9-7-18 0-9-7-18 0-9-7-18 0" fill="${GOLD}"/><g fill="none" stroke="#fff" stroke-width="2"><path d="m44 78 34 28m-16-28 16 28m20-28-16 28m34-28-34 28"/></g><rect x="75" y="104" width="10" height="12" rx="2" fill="${FLAG}"/>`,
  balloon: `<ellipse cx="76" cy="66" rx="22" ry="28" fill="${SKY}"/><path d="M70 43q-15 13-11 28" fill="none" stroke="#fff" stroke-width="3"/><path d="m72 92 4 6 4-6m-4 6v8" fill="none" stroke="#fff" stroke-width="2"/><rect x="70" y="105" width="12" height="10" rx="2" fill="${GOLD}"/><path d="M101 83h12m-12 8h8m-8 8h12" stroke="${SKY}" stroke-width="2"/>`,
  swarm: [[80,58],[57,91],[100,95]].map(([x,y]) => `<g transform="translate(${x} ${y})" stroke="#fff" stroke-width="2" fill="none"><path d="m-8-6 16 12m0-12L-8 6"/><ellipse cx="-9" cy="-7" rx="7" ry="3"/><ellipse cx="9" cy="-7" rx="7" ry="3"/><ellipse cx="-9" cy="7" rx="7" ry="3"/><ellipse cx="9" cy="7" rx="7" ry="3"/><rect x="-4" y="-3" width="8" height="6" rx="2" fill="${GOLD}"/></g>`).join(''),
  // A balloon climbing off the hills, its rocket arcing through the gold ring.
  rockoon: `
    <path d="M30 112c14-10 26-7 38-3s24 2 34-6 20-7 30-2v40H30z" fill="#1d2a6b"/>
    <path d="M30 112c14-10 26-7 38-3s24 2 34-6 20-7 30-2" fill="none" stroke="#6fd3a0" stroke-width="2"/>
    <path d="M62 82c8-30 30-42 52-38" fill="none" stroke="${FLAG}" stroke-width="2" stroke-dasharray="1 5" stroke-linecap="round"/>
    <circle cx="104" cy="50" r="10" fill="none" stroke="${GOLD}" stroke-width="3"/>
    <path d="M58 58a9 9 0 0 0-9 9c0 5.6 4.9 10 9 11.4 4.1-1.4 9-5.8 9-11.4a9 9 0 0 0-9-9z" fill="#fff"/>
    <path d="M58 78.4v12M54 90.4h8v5h-8z" fill="none" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M118 40l5-4-1 6.4" fill="#fff"/>
    <path d="M110.5 45.5l9-6.5" stroke="#fff" stroke-width="3" stroke-linecap="round"/>`,
  // A ground station dish tracking a CubeSat along its pass, horizon to horizon.
  pass: `
    <path d="M28 104c18-8 34-10 52-10s34 2 52 10v40H28z" fill="#1d2a6b"/>
    <path d="M36 98C50 58 110 58 124 98" fill="none" stroke="#fff" stroke-width="1.6" stroke-dasharray="2 4" stroke-linecap="round" opacity=".8"/>
    <g transform="translate(92 62) rotate(18)">
      <rect x="-5" y="-6" width="10" height="12" rx="1.5" fill="#fff"/>
      <rect x="-19" y="-4" width="11" height="8" fill="${SKY}" stroke="#fff" stroke-width="1"/>
      <rect x="8" y="-4" width="11" height="8" fill="${SKY}" stroke="#fff" stroke-width="1"/>
    </g>
    <path d="M70 84a10 10 0 0 1 12-6M66 79a17 17 0 0 1 20-10" fill="none" stroke="${GOLD}" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M50 100a12 12 0 0 0 17-17z" fill="#fff"/>
    <path d="M58.5 92 64 86.5M55 98l-4 10h12l-4-10" fill="none" stroke="#fff" stroke-width="2" stroke-linejoin="round"/>
    <path d="M28 104h104" stroke="${FLAG}" stroke-width="2"/>`,
  // A 1U CubeSat in sunlight, with a gold battery and Earth's shadow on the right.
  power: `
    <path d="M28 104c18-8 34-10 52-10s34 2 52 10v40H28z" fill="#1d2a6b"/>
    <path d="M28 104h104" stroke="${FLAG}" stroke-width="2"/>
    <circle cx="48" cy="62" r="14" fill="${GOLD}"/>
    <path d="M92 36v84" stroke="#000" stroke-width="40" opacity=".35"/>
    <g transform="translate(80 70) rotate(-18)">
      <rect x="-7" y="-8" width="14" height="16" rx="1.6" fill="#fff"/>
      <rect x="-22" y="-6" width="13" height="12" fill="${SKY}" stroke="#fff" stroke-width="1"/>
      <rect x="9" y="-6" width="13" height="12" fill="${SKY}" stroke="#fff" stroke-width="1"/>
    </g>
    <rect x="108" y="68" width="18" height="28" rx="3" fill="${GOLD}" stroke="#fff" stroke-width="1.4"/>
    <rect x="113" y="63" width="8" height="5" rx="1" fill="${GOLD}"/>`,
  // A ground dish closing a radio link with a passing 1U CubeSat.
  link: `
    <path d="M28 104c18-8 34-10 52-10s34 2 52 10v40H28z" fill="#1d2a6b"/>
    <path d="M28 104h104" stroke="${FLAG}" stroke-width="2"/>
    <path d="M54 100a16 16 0 0 0 22-22z" fill="#fff"/>
    <path d="M64 90l8-10" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M78 74l18-20" stroke="${GOLD}" stroke-width="2.2" stroke-dasharray="2 5" stroke-linecap="round"/>
    <g transform="translate(108 48) rotate(-24)">
      <rect x="-6" y="-7" width="12" height="14" rx="1.5" fill="#fff"/>
      <rect x="-18" y="-5" width="10" height="10" fill="${SKY}" stroke="#fff" stroke-width="1"/>
      <rect x="8" y="-5" width="10" height="10" fill="${SKY}" stroke="#fff" stroke-width="1"/>
    </g>`,
  // A 1U CubeSat holds its nose on a ground station, with a gold wheel in the body.
  point: `
    <path d="M28 104c18-8 34-10 52-10s34 2 52 10v40H28z" fill="#1d2a6b"/>
    <path d="M28 104h104" stroke="${FLAG}" stroke-width="2"/>
    <path d="M50 100a12 12 0 0 0 16-16z" fill="#fff"/>
    <path d="M80 86V52" stroke="${GOLD}" stroke-width="2.4" stroke-linecap="round"/>
    <g transform="translate(80 58) rotate(-8)">
      <rect x="-7" y="-8" width="14" height="16" rx="1.6" fill="#fff"/>
      <rect x="-20" y="-6" width="11" height="12" fill="${SKY}" stroke="#fff" stroke-width="1"/>
      <rect x="9" y="-6" width="11" height="12" fill="${SKY}" stroke="#fff" stroke-width="1"/>
      <circle cx="0" cy="0" r="3.2" fill="${GOLD}"/>
    </g>`,
  // A ground dish catching a short beacon frame from a passing 1U CubeSat.
  beacon: `
    <path d="M28 104c18-8 34-10 52-10s34 2 52 10v40H28z" fill="#1d2a6b"/>
    <path d="M28 104h104" stroke="${FLAG}" stroke-width="2"/>
    <path d="M48 100a14 14 0 0 0 20-20z" fill="#fff"/>
    <path d="M60 86l22-24" stroke="${GOLD}" stroke-width="2.2" stroke-dasharray="2 5" stroke-linecap="round"/>
    <g transform="translate(104 52) rotate(-20)">
      <rect x="-6" y="-7" width="12" height="14" rx="1.5" fill="#fff"/>
      <rect x="-18" y="-5" width="10" height="10" fill="${SKY}" stroke="#fff" stroke-width="1"/>
      <rect x="8" y="-5" width="10" height="10" fill="${SKY}" stroke="#fff" stroke-width="1"/>
    </g>
    <rect x="70" y="58" width="8" height="8" rx="1" fill="${GOLD}"/>
    <rect x="80" y="58" width="8" height="8" rx="1" fill="#fff"/>
    <rect x="90" y="58" width="8" height="8" rx="1" fill="${GOLD}"/>`,
  // Earth with a tilted circular orbit and a CubeSat on the ring.
  orbit: `
    <circle cx="80" cy="78" r="22" fill="#1d2a6b"/>
    <ellipse cx="80" cy="78" rx="22" ry="8" fill="none" stroke="#6fd3a0" stroke-width="1.6"/>
    <ellipse cx="80" cy="78" rx="46" ry="22" fill="none" stroke="${GOLD}" stroke-width="3" transform="rotate(-28 80 78)"/>
    <g transform="translate(118 66) rotate(-20)">
      <rect x="-5" y="-4" width="10" height="8" rx="1.2" fill="#fff"/>
      <rect x="-14" y="-3" width="8" height="6" fill="${SKY}" stroke="#fff" stroke-width="0.8"/>
      <rect x="6" y="-3" width="8" height="6" fill="${SKY}" stroke="#fff" stroke-width="0.8"/>
    </g>`,
};

/** A game's mission patch as inline SVG. `game` is a key in ART. */
export function patch(game, name, prefix = 'patch') {
  return frame(`${prefix}-${game}`, name, ART[game]);
}
