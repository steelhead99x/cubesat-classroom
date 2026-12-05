import engineUrl from './classroom_games.wasm?url';
import { createGame, resultMessage } from './logic.mjs';

type Game = ReturnType<typeof createGame>;
type Level = Game['level'];

interface PointingExports extends WebAssembly.Exports {
  pointing_start(duration: number, disturbance: number, period: number, contactStart: number,
    contactEnd: number, goal: number, angle: number, rate: number): void;
  pointing_tick(command: number, dt: number): void;
  pointing_read(field: number): number;
}

export async function loadPointingEngine() {
  try {
    const response = await fetch(engineUrl);
    if (!response.ok) return null;
    const { instance } = await WebAssembly.instantiate(await response.arrayBuffer());
    const engine = instance.exports as PointingExports;
    return {
      start(level: Level) {
        engine.pointing_start(level.duration, level.distNm, level.distPeriod, level.contactStart,
          level.contactEnd, level.holdS, level.startDeg, level.startRate);
      },
      step(game: Game, dt: number) {
        engine.pointing_tick(game.command, dt);
        const read = engine.pointing_read;
        game.t = read(0);
        game.thetaDeg = read(1);
        game.omegaDegS = read(2);
        game.h = read(3);
        game.saturated = read(4) !== 0;
        game.inContact = read(5) !== 0;
        game.holdS = read(6);
        game.peakAbs = read(7);
        game.ended = read(8) !== 0;
        game.stars = read(9);
        game.won = game.stars > 0;
        if (game.ended) {
          game.command = 0;
          game.message = resultMessage(game);
        }
      },
    };
  } catch {
    return null;
  }
}
