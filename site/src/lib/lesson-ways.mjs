// The two ways to go through a lesson.
//
// 1. Click through: tick each step, Back and Next, progress saved only in this browser
//    (localStorage). No account, no name, nothing sent anywhere.
// 2. With an SI (Super Intelligence) tutor: copy a prompt into an SI tool that has the
//    CubeSat Class MCP installed. The MCP is read-only and lives in mcp/ (see its README).
//
// Pure functions only, so tests can run them without a browser.

/** Planned public address of the CubeSat Class MCP (Streamable HTTP, read-only, no sign-in). */
export const mcpEndpoint = 'https://mcp.cubesatclass.org/mcp';

/** Setup steps for each SI tool, kept with the MCP code. */
export const mcpSetup = (repo) => `${repo}/tree/main/mcp#install`;

const LEVELS = ['beginner', 'intermediate', 'professional'];

/**
 * The copy-paste prompt for one lesson at one level. It asks the tutor to teach one step at
 * a time, give hints before answers, quiz at the end, and never ask for personal details.
 */
export function tutorPrompt({ id, title, level, url }) {
  if (!LEVELS.includes(level)) throw new Error(`unknown level ${level}`);
  if (!/^[a-z0-9-]+$/.test(id)) throw new Error(`bad lesson id ${id}`);
  return [
    `Use the CubeSat Class MCP to teach me the lesson "${title}" step by step.`,
    `Call get_lesson with quest_id "${id}" and level "${level}".`,
    'Give me one step at a time and wait until I say done. Give a hint before an answer.',
    'At the end, quiz me with 3 short questions, then help me check my own work against the lesson\'s "Check your work" line.',
    `If you cannot use the MCP, read the lesson at ${url} instead.`,
    'Do not ask for my name, school or any other personal details.',
  ].join('\n');
}

/** localStorage key for one lesson at one level. */
export const progressKey = (id, level) => `cubesat.steps.${id}.${level}`;

/**
 * Read saved progress. Anything damaged, out of range or of the wrong type is ignored, so an
 * edited value can never break the page.
 * @returns {{ done: number[], checked: boolean, current: number }}
 */
export function parseProgress(raw, count) {
  let value = null;
  try { value = JSON.parse(raw ?? 'null'); } catch {}
  const done = Array.isArray(value?.done)
    ? [...new Set(value.done.filter(n => Number.isInteger(n) && n >= 0 && n < count))].sort((a, b) => a - b)
    : [];
  const current = Number.isInteger(value?.current) && value.current >= 0 && value.current < count ? value.current : firstOpen(done, count);
  return { done, checked: value?.checked === true, current };
}

/** The first step not yet done, or the last step when all are done. */
export function firstOpen(done, count) {
  for (let i = 0; i < count; i++) if (!done.includes(i)) return i;
  return Math.max(0, count - 1);
}

export function serializeProgress({ done, checked, current }) {
  return JSON.stringify({ done: [...done].sort((a, b) => a - b), checked: !!checked, current });
}
