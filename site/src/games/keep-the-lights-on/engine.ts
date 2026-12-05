import { loadGameExports } from '../load-engine';
import { createGame, LOADS, resultMessage } from './logic.mjs';

type Game = ReturnType<typeof createGame>;
type Level = Game['level'];
const loadIds: Record<keyof typeof LOADS, number> = { beacon: 0, radio: 1, camera: 2 };

interface PowerExports extends WebAssembly.Exports {
  power_start(orbits: number, eclipse: number, contacts: number, photos: number,
    beaconRequired: number, contactS: number): void;
  power_window(phase: number, width: number): void;
  power_tick(dt: number): void;
  power_load(id: number, on: number): void;
  power_recover(): void;
  power_read(field: number): number;
}

export async function loadPowerEngine() {
  const engine = await loadGameExports<PowerExports>(['power_start', 'power_window', 'power_tick', 'power_load', 'power_recover', 'power_read']);
  if (!engine) return null;
  const read = engine.power_read;
  function sync(game: Game) {
    game.t = read(0);
    game.phase = read(1);
    game.orbit = read(2);
    game.batteryWh = read(3);
    game.minBattery = read(4);
    game.safeMode = read(5) !== 0;
    game.sunlit = read(6) !== 0;
    game.loads.beacon = read(7) !== 0;
    game.loads.radio = read(8) !== 0;
    game.loads.camera = read(9) !== 0;
    game.radioOnS = read(10);
    game.cameraOnS = read(11);
    game.beaconOnS = read(12);
    game.contacts = read(13);
    game.photos = read(14);
    game.inContactWindow = read(15) !== 0;
    game.ended = read(16) !== 0;
    game.stars = read(17);
    game.won = game.stars > 0;
    if (game.ended) game.message = resultMessage(game);
  }
  return {
    start(level: Level) {
      engine.power_start(level.orbits, level.eclipse, level.contacts, level.photos,
        Number(level.beaconRequired), level.contactS);
      for (const window of level.contactWindows) engine.power_window(window.phase, window.width);
    },
    step(game: Game, dt: number) {
      engine.power_tick(dt);
      sync(game);
    },
    setLoad(game: Game, id: keyof typeof LOADS, on: boolean) {
      engine.power_load(loadIds[id], Number(on));
      sync(game);
    },
    recover(game: Game) {
      engine.power_recover();
      sync(game);
    },
  };
}
