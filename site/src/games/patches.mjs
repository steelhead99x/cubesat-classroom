// Flat spot colours and broad shapes keep the same artwork readable on a card or a 36px game header.
const ink = '#17283a';
const paper = '#fff4dc';

// Each nano quad has four guarded rotors, with open centres so the silhouette survives reduction.
function quad(x, y, scale) {
  return `<g transform="translate(${x} ${y}) scale(${scale})">
    <path d="m-12-10 24 20m0-20-24 20" fill="none" stroke="${ink}" stroke-width="6"/>
    <g fill="none" stroke="${ink}" stroke-width="4.5">
      <circle cx="-12" cy="-10" r="8"/><circle cx="12" cy="-10" r="8"/>
      <circle cx="-12" cy="10" r="8"/><circle cx="12" cy="10" r="8"/>
    </g><rect x="-5" y="-8" width="10" height="16" rx="3" fill="${paper}"/>
  </g>`;
}

const marks = {
  // The radio boresight runs from the spacecraft's lower-left face to the dish feed.
  pass: ['#7ecbc3', `
    <g transform="translate(66 28) rotate(45)">
      <path d="M-22-5h13v10h-13zm31 0h13v10H9z"/>
      <rect x="-7" y="-8" width="14" height="16" fill="${paper}" stroke="${ink}" stroke-width="3"/>
      <path d="M-2 9h4v6h-4z"/>
    </g>
    <path d="M47 37q8 1 10 10m-18-4q9 2 12 13" fill="none" stroke="${ink}" stroke-width="3.5"/>
    <path d="M20 51q-2 25 23 25l6-4z"/>
    <path d="m30 62 8-8m-4 19-4 9h21l-8-9" fill="${ink}" stroke="${ink}" stroke-width="3"/>
    <circle cx="39" cy="53" r="4" fill="${paper}"/>`],
  rockoon: ['#ef996f', `
    <path d="M20 34a18 18 0 1 1 36 0c0 11-9 20-16 28h-4c-7-8-16-17-16-28Z"/>
    <path d="M28 32q1-9 9-11" fill="none" stroke="${paper}" stroke-width="4"/>
    <path d="M38 61v9" stroke="${ink}" stroke-width="3"/><rect x="32" y="69" width="12" height="9" rx="2"/>
    <g transform="translate(66 55) rotate(27)">
      <path d="M0-24q8 9 7 22l5 11-8-3h-8l-8 3 5-11Q-8-15 0-24Z" fill="${paper}" stroke="${ink}" stroke-width="3"/>
      <path d="m-3 10 3 14 3-14z"/>
    </g>`],
  power: ['#edc461', `
    <circle cx="32" cy="32" r="12"/>
    <path d="M32 12v5M12 32h5m1-15 4 4m24-4-4 4" fill="none" stroke="${ink}" stroke-width="4"/>
    <g transform="rotate(-13 49 52)">
      <path d="M16 44h22v22H16zm43 0h22v22H59z"/>
      <path d="M27 45v20m-10-10h20m33-10v20m-10-10h20" fill="none" stroke="#edc461" stroke-width="2.5"/>
      <path d="M39 40h18v28H39z" fill="${paper}" stroke="${ink}" stroke-width="3.5"/>
      <path d="m49 44-6 12h5l-2 8 8-13h-6z"/>
    </g>`],
  link: ['#84b7d7', `
    <g transform="translate(41 51) rotate(-35)">
      <path d="M-20 0h47m-37-18v36M2-15v30m12-27v24m11-22v20" fill="none" stroke="${ink}" stroke-width="4.5"/>
    </g>
    <path d="M36 55v21m-10 0h21" fill="none" stroke="${ink}" stroke-width="5"/>
    <path d="m63 23 10 2-1 10m-15-6 9 2-1 9" fill="none" stroke="${paper}" stroke-width="4"/>`],
  point: ['#b2a6cf', `
    <g transform="rotate(-17 48 48)">
      <rect x="27" y="27" width="42" height="42" rx="3"/>
      <circle cx="48" cy="48" r="16" fill="${paper}"/>
      <g stroke="${ink}" stroke-width="5"><path d="M48 47V31m0 16 15 9m-15-9-15 9"/></g>
      <circle cx="48" cy="48" r="5"/>
    </g>
    <path d="M16 46a33 33 0 0 1 24-30m40 34a33 33 0 0 1-24 30" fill="none" stroke="${ink}" stroke-width="3.5"/>
    <path d="m12 39 4 13 8-11m60 16-4-13-8 11"/>`],
  beacon: ['#85c8aa', `
    <rect x="12" y="25" width="72" height="46" rx="8"/>
    <path d="M19 54h9V39h12v15h9V39h20v15h8" fill="none" stroke="${paper}" stroke-width="4"/>
    <path d="M23 64h10m5 0h6m5 0h10" stroke="#85c8aa" stroke-width="3"/>
    <circle cx="73" cy="64" r="2.5" fill="#85c8aa"/>`],
  orbit: ['#9daed8', `
    <ellipse cx="48" cy="48" rx="38" ry="14" transform="rotate(-35 48 48)" fill="none" stroke="${ink}" stroke-width="4"/>
    <circle cx="48" cy="48" r="24"/>
    <path d="M43 25q26 5 23 28-7 12-24 19a24 24 0 0 0 1-47Z" fill="${paper}"/>
    <g transform="rotate(-35 48 48)" fill="none">
      <path d="M22 58.2a38 14 0 0 0 52 0" stroke="#9daed8" stroke-width="7"/>
      <path d="M10 48a38 14 0 0 0 76 0" stroke="${ink}" stroke-width="4"/>
    </g>
    <rect x="70" y="28" width="11" height="11" transform="rotate(-35 75 33)" fill="${paper}" stroke="${ink}" stroke-width="3"/>`],
  recovery: ['#efa28b', `
    <path d="M15 46a33 30 0 0 1 66 0q-8-7-16 0-8-7-17 0-8-7-16 0-8-7-17 0Z"/>
    <path d="M32 44q2-19 16-27-4 12 0 27-8-6-16 0Z" fill="${paper}"/>
    <path d="m17 46 33 20 29-20m-47 0 18 20 15-20" fill="none" stroke="${ink}" stroke-width="2.5"/>
    <g transform="rotate(-18 50 73)"><path d="m50 62 4 7v10l4 4H43l3-5V69z"/></g>`],
  balloon: ['#e6c788', `
    <path d="M20 35a20 20 0 0 1 40 0c0 11-8 21-18 28h-4C28 56 20 46 20 35Z"/>
    <path d="M28 33q1-10 11-13" fill="none" stroke="${paper}" stroke-width="4"/>
    <path d="M40 62v10" stroke="${ink}" stroke-width="3"/><rect x="34" y="71" width="12" height="9" rx="2"/>
    <path d="M65 28h10m-6 9h6m-10 9h10m-6 9h6m-10 9h10" stroke="${ink}" stroke-width="3.5"/>`],
  swarm: ['#aebea1', `${quad(32, 37, 0.82)}${quad(68, 35, 0.64)}${quad(54, 65, 0.78)}`],
};

export function patch(game, name) {
  const [field, drawing] = marks[game] ?? marks.orbit;
  const label = name.replace(/[&<"']/g, char => ({ '&': '&amp;', '<': '&lt;', '"': '&quot;', "'": '&#39;' })[char]);
  return `<svg xmlns="http://www.w3.org/2000/svg" class="patch" viewBox="0 0 96 96" role="img" aria-label="${label} emblem">
    <circle cx="48" cy="48" r="45" fill="${field}" stroke="${ink}" stroke-width="3"/>
    <g fill="${ink}" stroke-linejoin="round" stroke-linecap="round">${drawing}</g>
  </svg>`;
}
