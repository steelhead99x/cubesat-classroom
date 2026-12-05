import engineUrl from './classroom_games.wasm?url';

/** Instantiate per page so game state never leaks between games. */
export async function loadGameExports<T extends WebAssembly.Exports>(
  required: readonly (keyof T)[],
): Promise<T | null> {
  try {
    const response = await fetch(engineUrl);
    if (!response.ok) return null;
    const canStream = typeof WebAssembly.instantiateStreaming === 'function'
      && response.headers.get('content-type') === 'application/wasm';
    const { instance } = canStream
      ? await WebAssembly.instantiateStreaming(response)
      : await WebAssembly.instantiate(await response.arrayBuffer());
    const exports = instance.exports;
    return required.every(name => typeof exports[name as string] === 'function') ? exports as T : null;
  } catch {
    return null;
  }
}
