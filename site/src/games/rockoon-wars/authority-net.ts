// Same-origin link to the room's authoritative history. Each tab serializes its own requests,
// keeping a command queued until the Worker replies. The room checks the phase of every retry.
import { RoomLink as RelayLink } from './net';
import { AUTHORITY_NOTICE_NAMESPACE, CHECKOUT_RULES, ROOM_PROTOCOL } from './room.mjs';
import type { NextAction } from './room.mjs';

export type LinkStatus = 'off' | 'connecting' | 'live' | 'offline';
export interface RoomState {
  creator: string;
  people: { player: string; callsign: string }[];
  host: { order: string[]; names: Record<string, string>; rounds: number; seed: number; rules?: typeof CHECKOUT_RULES } | null;
  actions: Extract<NextAction, { kind: 'fire' | 'skip' | 'shop' }>[];
  waiting: Extract<NextAction, { kind: 'wait' | 'over' }>;
  rising: string | null;
  deadline: number | null;
  awaitingReady: boolean;
}

type Command =
  | { kind: 'start'; players: string[] }
  | { kind: 'remove'; player: string }
  | { kind: 'ready' | 'rise'; version: number }
  | { kind: 'fire'; version: number; shot: { angle: number; power: number; weapon: string } }
  | { kind: 'shop'; version: number; buys: string[] };

type Seat = { player: string; ticket: string; callsign: string };
type Reply = { serverNow: number; state: RoomState; seat?: Seat; error?: string };
type Events = { status(status: LinkStatus, detail?: string): void; state(state: RoomState, notice?: string): void };
const POLL_MS = 2_500;

export class RoomLink {
  status: LinkStatus = 'off';
  player = '';
  callsign = '';
  ticket = '';
  readonly room: string;
  #events: Events;
  #abort = new AbortController();
  #timer?: ReturnType<typeof setTimeout>;
  #queue: Command[] = [];
  #busy = false;
  #relay?: RelayLink;
  #notice = 0;
  #seen = new Map<string, number>();
  #remoteUpdate = false;
  #deadline: number | null = null;
  #clockOffset = 0;
  #retryDelay = 0;
  #retryAfter = 0;

  now() {
    return performance.now() + this.#clockOffset;
  }

  #openRelay() {
    const relay = new RelayLink(this.room, {
      status: () => {},
      peer: (id, snapshot) => {
        const notice = snapshot.notice ?? 0;
        if (notice <= (this.#seen.get(id) ?? 0)) return;
        this.#seen.set(id, notice);
        this.#remoteUpdate = true;
        if (!this.#busy && !this.#retryDelay) this.#schedule();
      },
      leave: id => { this.#seen.delete(id); },
    }, undefined, undefined, AUTHORITY_NOTICE_NAMESPACE);
    this.#relay = relay;
    void relay.start();
  }

  #announce() {
    const relay = this.#relay;
    if (!relay) return;
    relay.publish({ p: ROOM_PROTOCOL, cs: this.callsign, joined: 0,
      turns: {}, shops: {}, notice: ++this.#notice });
  }

  constructor(room: string, events: Events, private readonly rules: typeof CHECKOUT_RULES = CHECKOUT_RULES) {
    this.room = room;
    this.#events = events;
  }

  #set(status: LinkStatus, detail?: string) {
    if (this.status === status) return;
    this.status = status;
    this.#events.status(status, detail);
  }

  async #request(input: Command | { kind: 'create' | 'join' | 'sync' }): Promise<Reply> {
    const sentAt = performance.now();
    const response = await fetch('/api/games/rockoon-room', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...input, kind: `${this.rules}:${input.kind}`, room: this.room, ticket: this.ticket }),
      credentials: 'same-origin', cache: 'no-store',
      signal: AbortSignal.any([this.#abort.signal, AbortSignal.timeout(8_000)]),
    });
    const body = await response.json().catch(() => null);
    if ((!response.ok && !(input.kind === 'start' && response.status === 409)) || !body?.state) {
      const retryAfter = response.headers.get('retry-after');
      const seconds = retryAfter === null ? NaN : Number(retryAfter);
      const delay = Number.isFinite(seconds) ? seconds * 1_000 : Date.parse(retryAfter ?? '') - Date.now();
      this.#retryAfter = Number.isFinite(delay) ? Math.min(2_147_483_647, Math.max(0, delay)) : 0;
      const error = new Error(body?.error ?? 'We could not reach the game server.');
      if (response.status === 403 || response.status === 404 || response.status === 405) error.name = 'RoomClosed';
      throw error;
    }
    if (!Number.isFinite(body.serverNow)) throw new Error('The game server did not provide a clock.');
    this.#retryDelay = this.#retryAfter = 0;
    this.#clockOffset = body.serverNow - (sentAt + performance.now()) / 2;
    return body;
  }

  async start(create: boolean, ticket = '') {
    this.ticket = ticket;
    if (new URLSearchParams(location.hash.slice(1)).has('key')) {
      this.#set('offline', 'Private invites require the encrypted Rockoon game.');
      return null;
    }
    this.#set('connecting');
    try {
      const { seat, state } = await this.#request({ kind: create ? 'create' : 'join' });
      if (!seat) throw new Error('The game server did not provide a seat.');
      if (this.#abort.signal.aborted) return null;
      this.player = seat.player;
      this.ticket = seat.ticket;
      this.callsign = seat.callsign;
      this.#set('live');
      this.#deadline = state.deadline;
      this.#openRelay();
      this.#schedule();
      return state;
    } catch (error) {
      if (!this.#abort.signal.aborted) this.#set('offline', (error as Error).message);
      return null;
    }
  }

  stop() {
    this.#abort.abort();
    this.#relay?.stop();
    this.#relay = undefined;
    clearTimeout(this.#timer);
  }

  send(command: Command) {
    if (this.status !== 'live' || this.#abort.signal.aborted) return;
    if (!this.#queue.some(queued => queued.kind === command.kind && JSON.stringify(queued) === JSON.stringify(command))) {
      this.#queue.push(command);
    }
    void this.#tick();
  }

  pending(kind: Command['kind'], version: number) {
    return this.#queue.some(command => command.kind === kind && 'version' in command && command.version === version);
  }

  #schedule() {
    clearTimeout(this.#timer);
    if (this.#retryDelay) {
      this.#timer = setTimeout(() => void this.#tick(), Math.max(this.#retryDelay, this.#retryAfter));
      return;
    }
    const interval = this.#relay?.status === 'live' ? 12_000 : POLL_MS;
    const untilDeadline = this.#deadline === null ? Infinity : Math.max(250, this.#deadline - this.now());
    this.#timer = setTimeout(() => void this.#tick(), this.#remoteUpdate ? 250 : Math.min(interval, untilDeadline));
  }

  async #tick() {
    if (this.#busy || this.#abort.signal.aborted) return;
    clearTimeout(this.#timer);
    this.#busy = true;
    this.#remoteUpdate = false;
    let retry = true;
    try {
      do {
        const command = this.#queue[0];
        const { state, error } = await this.#request(command ?? { kind: 'sync' });
        if (this.#abort.signal.aborted) return;
        this.#deadline = state.deadline;
        if (command) {
          this.#queue.shift();
          this.#announce();
        }
        this.#set('live');
        this.#events.state(state, error);
      } while (this.#queue.length && !this.#abort.signal.aborted);
    } catch (error) {
      if (this.#abort.signal.aborted) return;
      retry = (error as Error).name !== 'RoomClosed';
      this.#retryDelay = Math.min(30_000, this.#retryDelay * 2 || POLL_MS);
      this.#set(retry ? 'connecting' : 'offline', retry ? 'Reconnecting…' : (error as Error).message);
    } finally {
      this.#busy = false;
      if (retry && !this.#abort.signal.aborted) this.#schedule();
    }
  }
}
