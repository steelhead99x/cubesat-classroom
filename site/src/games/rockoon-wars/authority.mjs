// The room service owns the lobby, clock, and append-only action list. The browser uses
// the same simulation for rendering, but sends only a request for the phase it sees.
import { callsignFor } from '../../games-token.mjs';
import { apply, matchFor } from './room.mjs';
import { MAX_PLAYERS, WEAPON } from './logic.mjs';

export const ROOM_LIFETIME_MS = 3 * 60 * 60_000;
const LOBBY_LEASE_MS = 30_000;
const SHOP_MS = 120_000;
const TURN_MS = 15_000;
const READY_GRACE_MS = 18_000;
const MAX_SEATS = 16;
const randomHex = size => Array.from(crypto.getRandomValues(new Uint8Array(size)), byte => byte.toString(16).padStart(2, '0')).join('');
const knownWeapon = id => typeof id === 'string' && Object.hasOwn(WEAPON, id);
const inRange = (value, hi) => Number.isInteger(value) && value >= 0 && value <= hi;
const error = (status, error) => ({ status, body: { error } });

function newRoom(now, rules) {
  return { expires: now + ROOM_LIFETIME_MS, creator: null, seats: [], host: null, match: null,
    actions: [], picks: {}, rising: null, deadline: null, awaitingReady: false, ...(rules && { rules }) };
}

function addSeat(room, now, ticket = randomHex(24)) {
  let player;
  do { player = randomHex(6); } while (room.seats.some(seat => seat.player === player));
  const seat = { player, ticket, callsign: callsignFor(player), lastSeen: now };
  room.seats.push(seat);
  room.creator ??= player;
  return seat;
}

function commit(room, action, now) {
  apply(room.match, action);
  room.actions.push(action);
  room.rising = null;
  room.picks = {};
  room.awaitingReady = action.kind === 'fire' && room.match.phase === 'play';
  room.deadline = room.match.phase === 'over' ? null
    : now + (room.match.phase === 'shop' ? SHOP_MS : room.awaitingReady ? READY_GRACE_MS : TURN_MS);
}

function advance(room, now) {
  const phase = room.match?.phase;
  if (phase === 'shop') {
    const order = room.host.order;
    if (now >= room.deadline || order.every(player => Object.hasOwn(room.picks, player))) {
      commit(room, { kind: 'shop', buys: order.map(player => room.picks[player] ?? []) }, now);
    }
  }
  if (phase === 'play' && now >= room.deadline) commit(room, { kind: 'skip' }, now);
}

function command(room, seat, input, now) {
  if (input.kind === 'remove' && !room.host && seat.player === room.creator && input.player !== seat.player) {
    room.seats = room.seats.filter(current => current.player !== input.player);
  } else if (input.kind === 'start' && !room.host && seat.player === room.creator) {
    const players = input.players === undefined ? room.seats.slice(0, MAX_PLAYERS).map(s => s.player) : input.players;
    if (!Array.isArray(players) || players.length < 2 || players.length > MAX_PLAYERS ||
        new Set(players).size !== players.length || players[0] !== seat.player ||
        !players.every(id => room.seats.some(current => current.player === id))) return 'The lobby changed. Review the crew list and try Start again.';
    const order = players;
    const names = Object.fromEntries(room.seats.filter(s => order.includes(s.player)).map(s => [s.player, s.callsign]));
    room.host = { seed: crypto.getRandomValues(new Uint32Array(1))[0], order, names, rounds: Math.max(3, order.length),
      ...(room.rules && { rules: room.rules }) };
    room.match = matchFor(room.host);
    room.deadline = now + SHOP_MS;
  } else if (room.match && input.version === room.actions.length) {
    if (input.kind === 'shop' && room.match.phase === 'shop' && room.host.order.includes(seat.player)) {
      if (Array.isArray(input.buys) && input.buys.length <= 40 && input.buys.every(knownWeapon)
          && !Object.hasOwn(room.picks, seat.player)) room.picks[seat.player] = input.buys;
    } else if (room.match.phase === 'play' && room.host.order[room.match.turn] === seat.player) {
      if (room.awaitingReady) {
        if (input.kind === 'ready') {
          room.awaitingReady = false;
          room.deadline = now + TURN_MS;
        }
        return;
      }
      if (input.kind === 'rise') room.rising ??= seat.player;
      const shot = input.shot;
      if (input.kind === 'fire' && room.rising === seat.player && shot && inRange(shot.angle, 180)
          && inRange(shot.power, 100) && knownWeapon(shot.weapon)) {
        commit(room, { kind: 'fire', shot: { angle: shot.angle, power: shot.power, weapon: shot.weapon } }, now);
      }
    }
  }
}

function snapshot(room) {
  const phase = room.match?.phase;
  const waiting = phase === 'over' ? { kind: 'over' } : { kind: 'wait',
    ids: phase === 'shop' ? room.host.order.filter(id => !Object.hasOwn(room.picks, id))
      : phase === 'play' ? [room.host.order[room.match.turn]] : [] };
  return { creator: room.creator, people: room.seats.map(({ player, callsign }) => ({ player, callsign })),
    host: room.host, actions: room.actions, waiting, rising: room.rising, deadline: room.deadline, awaitingReady: !!room.awaitingReady };
}

/** Processes one RPC synchronously. The adapter persists the updated room before returning. */
export function handleRoom(previous, input, now) {
  let room = previous && previous.expires > now ? previous : null;
  if (!room && input.kind !== 'create') return { room, ...error(404, 'That room is closed or does not exist.') };
  if (room && room.rules !== input.rules) return { room, ...error(404, 'That room uses a different ruleset.') };
  if (room && input.kind === 'create' && (!input.ticket || room.seats.find(s => s.player === room.creator)?.ticket !== input.ticket)) return { room, ...error(409, 'That room code is in use. Try creating a room again.') };
  room ??= newRoom(now, input.rules);
  const joining = input.kind === 'join' || input.kind === 'create';
  const existing = room.seats.find(s => s.ticket === input.ticket);
  if (!joining && !existing) return { room, ...error(403, 'This seat could not be found. Join the room again.') };

  if (!room.host) {
    room.seats = room.seats.filter(s => s === existing || now - s.lastSeen < LOBBY_LEASE_MS);
    if (!room.seats.some(s => s.player === room.creator)) room.creator = room.seats[0]?.player ?? null;
  }
  if (!existing && room.seats.length >= MAX_SEATS) return { room, ...error(409, 'This room is full.') };
  const seat = existing ?? addSeat(room, now, input.ticket ?? undefined);
  if (!room.host) seat.lastSeen = now;

  // At an expired deadline the timeout wins, even if the old request is next in the queue.
  advance(room, now);
  const message = command(room, seat, input, now);
  advance(room, now);
  return { room, status: message ? 409 : 200, body: { serverNow: now, state: snapshot(room),
    ...(message && { error: message }), ...(joining && { seat }) } };
}
