import { PRIVATE_INVITE_ERROR, roomCrypto } from '../room-crypto';
// The class room over Media over QUIC (MoQ), same stack as Catch the Pass.
//
// The site's Worker hands out a short-lived token (POST /api/games/moq-token) scoped to this
// game's shared room on the MoQ.pro relay (cdn.moq.pro). Each player publishes one broadcast,
// named by its anonymous player id, with two tracks:
//   station  ~5 times a second: pointing error, wheel momentum, torque command and whether the CubeSat is still in the contact limit
//   events   one frame for a notable moment (safe mode, a confirm, a CRC miss)
// Every player subscribes to the other stations in the room, so a class can watch together.
// Without a token (offline, not configured, relay unreachable) the game keeps working alone.
import * as Moq from '@moq/net';
import { connectRelay, renewalDeadline } from '../relay-connect';
import { stationHeartbeat } from '../station-heartbeat';

export const GAME = 'hold-the-point';

export interface StationState {
  cs: string; level: string; errorDeg: number; wheel: number; command: number; inContact: boolean; saturated: boolean
}
export interface ClassEvent { kind: string; text: string }
export type ClassStatus = 'off' | 'connecting' | 'live' | 'offline';

export interface ClassEvents {
  status(status: ClassStatus, detail?: string): void;
  station(id: string, state: StationState): void;
  event(id: string, note: ClassEvent): void;
  leave(id: string): void;
}

interface Token { url: string; player: string; callsign: string; expires: number; now?: number; ticket?: string }

const num = (v: unknown, lo: number, hi: number) =>
  (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : null);
const flag = (v: unknown) => v === true;
const text = (v: unknown, max: number) =>
  (typeof v === 'string' && v.length > 0 && v.length <= max ? v : null);

/** Accepts only well-formed station updates from the relay; anything else is dropped. */
export function cleanStation(raw: unknown): StationState | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const cs = typeof r.cs === 'string' && /^GS-[A-Z]{2}\d$/.test(r.cs) ? r.cs : null;
  if (!cs) return null;
  const level = text(r.level, 40);
  const errorDeg = num(r.errorDeg, -180, 180);
  const wheel = num(r.wheel, -2, 2);
  const command = num(r.command, -1, 1);
  if (!level || errorDeg === null || wheel === null || command === null) return null;
  return { cs, level, errorDeg, wheel, command, inContact: flag(r.inContact), saturated: flag(r.saturated) };
}

export function cleanEvent(raw: unknown): ClassEvent | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const kind = typeof r.kind === 'string' && /^[a-z][a-z0-9-]{0,24}$/.test(r.kind) ? r.kind : null;
  const textValue = text(r.text, 80);
  if (!kind || !textValue) return null;
  return { kind, text: textValue };
}

export class ClassRoom {
  #crypto = roomCrypto();
  #publisher = '';
  #ticket?: string;
  status: ClassStatus = 'off';
  callsign = '';
  player = '';
  clockOffset = 0;
  #events: ClassEvents;
  #endpoint: string;
  #stop = false;
  #connection?: Moq.Connection.Established;
  #origin?: Moq.Origin.Producer;
  #station?: Moq.Track.Producer;
  #eventsTrack?: Moq.Track.Producer;
  #peers = new Map<string, { id: string; close: () => void }>();
  #stationUpdates = stationHeartbeat<Omit<StationState, 'cs'>>(state => {
    if (this.#station && this.status === 'live') {
      this.#crypto.writeLatest(this.#station, { ...state, cs: this.callsign }, this.#publisher, 'station');
    }
  });
  #retry = 0;
  /** Each start() is one attempt; stop() or a newer start() makes older attempts give up. */
  #gen = 0;
  #abort?: AbortController;

  constructor(events: ClassEvents, endpoint = '/api/games/moq-token', private game = GAME) {
    this.#events = events;
    this.#endpoint = endpoint;
  }

  #set(status: ClassStatus, detail?: string) {
    this.status = status;
    this.#events.status(status, detail);
  }

  async start() {
    if (this.#crypto.invalidInvite) {
      this.#set('offline', PRIVATE_INVITE_ERROR);
      return;
    }
    const gen = this.#begin();
    const live = () => !this.#stop && gen === this.#gen;
    while (live()) {
      this.#set('connecting');
      let token: Token;
      try {
        const sentAt = performance.now();
        token = await this.#token();
        this.#crypto.setClock(token.now, sentAt);
      } catch (error) {
        if (!live()) return;
        this.#set('offline', (error as Error).message);
        return;
      }
      if (!live()) return;
      try {
        const renewAt = renewalDeadline(token);
        await this.#session(token, renewAt, live);
        if (!live()) return;
        this.#retry = 0;
      } catch (error) {
        if (!live()) return;
        this.#retry++;
        this.#cleanup();
        if (this.#retry > 2) { this.#set('offline', 'The relay could not be reached.'); return; }
        this.#set('connecting', 'Reconnecting…');
        await new Promise(r => setTimeout(r, 1000 * this.#retry));
        void error;
      }
    }
  }

  #begin() {
    const generation = ++this.#gen;
    this.#abort?.abort();
    this.#cleanup();
    this.#abort = new AbortController();
    this.#retry = 0;
    this.#stop = false;
    return generation;
  }

  stop() {
    this.#stop = true;
    this.#gen++;
    this.#abort?.abort();
    this.#cleanup();
    this.#set('off');
  }

  async #token(): Promise<Token> {
    const sent = Date.now();
    const res = await fetch(this.#endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ game: this.game, crew: new URLSearchParams(location.search).get('crew'), player: this.player || undefined, ticket: this.#ticket }),
      credentials: 'same-origin',
      cache: 'no-store',
      signal: this.#abort?.signal,
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok || typeof body.url !== 'string') throw new Error(body.error ?? 'The class room is not available.');
    const url = new URL(body.url);
    if (url.protocol !== 'https:') throw new Error('The relay must use https.');
    const back = Date.now();
    if (Number.isFinite(body.now) && back - sent < 10_000) {
      const offset = body.now - (sent + back) / 2;
      if (Math.abs(offset) < 86_400_000) this.clockOffset = Math.round(offset);
    }
    return body as Token;
  }

  async #session(token: Token, renewAt: number, live: () => boolean) {
    this.player = token.player;
    this.#ticket = token.ticket;
    this.callsign = token.callsign;
    const origin = new Moq.Origin.Producer();
    const connection = await connectRelay({
      url: new URL(token.url), publish: origin.consume(), consume: origin, signal: this.#abort?.signal,
    }).catch(error => { try { origin.close(); } catch { /* already closed */ } throw error; });
    if (!live()) {
      try { connection.close(); } catch { /* already closed */ }
      try { origin.close(); } catch { /* already closed */ }
      return;
    }
    this.#origin = origin;
    this.#connection = connection;
    const path = token.ticket ? Moq.Path.from(token.player, crypto.randomUUID().slice(0, 8)) : Moq.Path.from(token.player);
    const broadcast = origin.createBroadcast(path);
    this.#publisher = Moq.Path.parts(path).join('/');
    this.#station = broadcast.createTrack('station', { priority: 1 });
    this.#eventsTrack = broadcast.createTrack('events', { priority: 2 });
    if (this.#crypto.privateRoom) this.#crypto.startProof(this.#publisher, broadcast.createTrack('freshness', { priority: 1 }));
    broadcast.announce();
    this.#set('live');
    void this.#discover(origin, token.player);
    let timeout: ReturnType<typeof setTimeout> | undefined;
    const renewal = new Promise<'renew'>(resolve => {
      timeout = setTimeout(() => resolve('renew'), Math.max(0, renewAt - performance.now()));
    });
    let result;
    try {
      result = await Promise.race([connection.closed, renewal]);
    } finally {
      clearTimeout(timeout);
      if (this.#connection === connection) this.#cleanup();
    }
    if (result !== 'renew' && result) throw result;
  }

  async #discover(origin: Moq.Origin.Producer, self: string) {
    const announced = origin.announced();
    for await (const update of announced) {
      if (this.#origin !== origin) return;
      const [id = '', session = '', ...rest] = Moq.Path.parts(update.prefix);
      if (!/^[0-9a-f]{12}$/.test(id) || id === self || rest.length || (session && !/^[0-9a-f]{8}$/.test(session))) continue;
      const key = `${id}/${session}`;
      if (update.kind === 'retracted') {
        this.#peers.get(key)?.close();
        this.#peers.delete(key);
        if (![...this.#peers.values()].some(peer => peer.id === id)) this.#events.leave(id);
        continue;
      }
      if (!this.#peers.has(key)) this.#follow(origin, id, key, update.prefix);
    }
  }

  #follow(origin: Moq.Origin.Producer, id: string, key: string, path: Moq.Path.Valid) {
    const request = origin.request(path);
    const subs: { close(): void }[] = [];
    const stopWatch = request.active.subscribe(broadcast => {
      for (const s of subs.splice(0)) s.close();
      if (!broadcast) return;
      const proof = this.#crypto.privateRoom
        ? this.#crypto.followProof(key.replace(/\/$/, ''), () => broadcast.track('freshness').subscribe({ priority: 1 }).ordered())
        : undefined;
      if (proof) subs.push(proof);
      const station = broadcast.track('station').subscribe({ priority: 1 }).ordered();
      const events = broadcast.track('events').subscribe({ priority: 2 }).ordered();
      subs.push(station, events);
      void (async () => {
        for (;;) {
          const msg = await this.#crypto.read(station, key.replace(/\/$/, ''), 'station', proof).catch(() => undefined);
          if (msg === undefined || this.#origin !== origin || !subs.includes(station)) break;
          const clean = cleanStation(msg);
          if (clean) this.#events.station(id, clean);
        }
      })();
      void (async () => {
        for (;;) {
          const msg = await this.#crypto.read(events, key.replace(/\/$/, ''), 'events', proof).catch(() => undefined);
          if (msg === undefined || this.#origin !== origin || !subs.includes(events)) break;
          const clean = cleanEvent(msg);
          if (clean) this.#events.event(id, clean);
        }
      })();
    });
    this.#peers.set(key, { id, close: () => { stopWatch(); for (const s of subs.splice(0)) s.close(); request.close(); } });
  }

  /** Publishes this station's state, at most five times a second. */
  sendStation(state: Omit<StationState, 'cs'>, force = false) {
    if (!this.#station || this.status !== 'live') return;
    this.#stationUpdates.update(state, force);
  }

  sendEvent(note: ClassEvent) {
    if (this.#eventsTrack && this.status === 'live') this.#crypto.write(this.#eventsTrack, note, this.#publisher, 'events');
  }

  #cleanup() {
    this.#stationUpdates.stop();
    this.#crypto.stopProof();
    for (const { id, close } of this.#peers.values()) { close(); this.#events.leave(id); }
    this.#peers.clear();
    try { this.#station?.close(); this.#eventsTrack?.close(); } catch { /* already closed */ }
    try { this.#connection?.close(); } catch { /* already closed */ }
    try { this.#origin?.close(); } catch { /* already closed */ }
    this.#station = this.#eventsTrack = undefined;
    this.#connection = undefined;
    this.#origin = undefined;
  }
}
