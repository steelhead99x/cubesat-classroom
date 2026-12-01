export const START_CHARGE = 68;
export const RESERVE = 30;
export const BASE_LOAD = 9;
export const SOLAR_CHARGE = 16;
export const CAMERA_LOAD = 14;
export const RADIO_LOAD = 17;

export const SECTORS = [
  { name: 'Daylight approach', sunlight: true },
  { name: 'Coast photo', sunlight: true, photo: true },
  { name: 'Enter shadow', sunlight: false },
  { name: 'Deep shadow', sunlight: false },
  { name: 'Leave shadow', sunlight: false },
  { name: 'Island photo', sunlight: true, photo: true },
  { name: 'Recharge in sunlight', sunlight: true },
  { name: 'Ground station contact', sunlight: true, contact: true },
];

export function startFlight() {
  return { step: 0, battery: START_CHARGE, photos: 0, sent: 0, status: 'flying', note: '' };
}

export function advanceFlight(flight, { camera, radio }) {
  if (flight.status !== 'flying') return flight;

  const sector = SECTORS[flight.step];
  const charge = sector.sunlight ? SOLAR_CHARGE : 0;
  const load = BASE_LOAD + (camera ? CAMERA_LOAD : 0) + (radio ? RADIO_LOAD : 0);
  const battery = Math.max(0, Math.min(100, flight.battery + charge - load));
  const step = flight.step + 1;

  if (battery < RESERVE) {
    return {
      ...flight, step, battery, status: 'failed',
      note: 'Safe mode took over below the 30% reserve. Try keeping both payloads off in shadow.',
    };
  }

  const photos = flight.photos + Number(camera && Boolean(sector.photo));
  const sent = radio && sector.contact ? flight.sent + photos : flight.sent;
  const notes = [];
  if (camera) notes.push(sector.photo ? 'Photo stored.' : 'Camera used power outside a photo window.');
  if (radio) {
    notes.push(sector.contact ? `${sent} photos sent to the ground station.` : 'Radio used power outside contact.');
  }
  if (!notes.length) notes.push(sector.sunlight ? 'Solar power charged the battery.' : 'Only flight systems used the battery.');

  let status = 'flying';
  if (step === SECTORS.length) {
    status = sent === 2 ? 'complete' : 'failed';
    if (sent === 2) notes.push('Mission complete. Both photos reached Earth.');
    else if (photos < 2) notes.push('Try switching the camera on for both photo windows.');
    else notes.push('Switch the radio on during ground station contact to send the photos.');
  }

  return { step, battery, photos, sent, status, note: notes.join(' ') };
}
