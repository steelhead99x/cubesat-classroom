// Private peers need a fresh snapshot after their handshake. Keep idle stations visible
// with a heartbeat while limiting active snapshots to the game's existing 5 Hz cadence.
const ACTIVE_INTERVAL_MS = 200;
const HEARTBEAT_INTERVAL_MS = 1_000;

export function stationHeartbeat<T>(publish: (value: T) => void, now = () => performance.now()) {
  let latest: T | undefined;
  let sentAt = -Infinity;
  let timer: ReturnType<typeof setInterval> | undefined;

  let trailing: ReturnType<typeof setTimeout> | undefined;

  function clearTrailing() {
    clearTimeout(trailing);
    trailing = undefined;
  }

  function send(state: T) {
    clearTrailing();
    sentAt = now();
    publish(state);
  }

  return {
    update(state: T, force = false) {
      latest = state;
      timer ??= setInterval(() => {
        if (latest !== undefined && now() - sentAt >= HEARTBEAT_INTERVAL_MS) send(latest);
      }, HEARTBEAT_INTERVAL_MS);
      const wait = ACTIVE_INTERVAL_MS - (now() - sentAt);
      if (force || wait <= 0) send(state);
      else trailing ??= setTimeout(() => {
        if (latest !== undefined) send(latest);
      }, wait);
    },
    stop() {
      clearTrailing();
      clearInterval(timer);
      timer = undefined;
      sentAt = -Infinity;
      latest = undefined;
    },
  };
}
