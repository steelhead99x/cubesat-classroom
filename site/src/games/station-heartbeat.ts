// Private peers need a fresh snapshot after their handshake. Keep idle stations visible
// with a heartbeat while limiting active snapshots to the game's existing 5 Hz cadence.
const ACTIVE_INTERVAL_MS = 200;
const HEARTBEAT_INTERVAL_MS = 1_000;

export function stationHeartbeat<T>(publish: (value: T) => void, now = () => performance.now()) {
  let latest: T | undefined;
  let sentAt = -Infinity;
  let timer: ReturnType<typeof setInterval> | undefined;

  function send(state: T) {
    sentAt = now();
    publish(state);
  }

  return {
    update(state: T, force = false) {
      latest = state;
      timer ??= setInterval(() => {
        if (latest !== undefined && now() - sentAt >= HEARTBEAT_INTERVAL_MS) send(latest);
      }, HEARTBEAT_INTERVAL_MS);
      if (force || now() - sentAt >= ACTIVE_INTERVAL_MS) send(state);
    },
    stop() {
      clearInterval(timer);
      timer = undefined;
      sentAt = -Infinity;
      latest = undefined;
    },
  };
}
