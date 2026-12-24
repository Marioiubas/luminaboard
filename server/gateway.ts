/**
 * Several servers (see server/together.ts): a request goes to the server that owns what it is about.
 *
 * The one that receives it answers itself, or passes it on once, signed, with the visitor's address.
 * The signature is made with a secret that only the servers can read (in Postgres), so nobody else can
 * claim an address or skip the way. Before a request is answered, everything other servers have saved
 * is here, and a change is confirmed when the others can see it. So a teacher who signs in on one
 * server and opens a class on another is known there.
 */
import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import http from 'node:http';
import type { Duplex } from 'node:stream';
import { knownCaller, setCaller } from './security';
import { HOME, roomKey, type Together } from './together';

const HOP = 'x-lumina-hop';
const HOP_MS = 30_000;
const MAX_BODY = 15 * 1024 * 1024;
/** Only about this connection, not to be passed on. */
const OWN_HEADERS = ['connection', 'keep-alive', 'proxy-connection', 'transfer-encoding', 'upgrade', HOP];

const SERVER = 'server:', HOMEWORK = 'homework:';
/** What a request is about. Null: any server can answer it. `body`: the classroom may be named inside. */
export function ownerKeyOf(url: string): string | null | 'body' {
  const { pathname, searchParams } = new URL(url, 'http://x');
  if (pathname === '/ws') return searchParams.get('room') ? roomKey(searchParams.get('room')!.trim().toUpperCase()) : null;
  if (!pathname.startsWith('/api/')) return null;
  // Written straight to Postgres, or about nobody in particular.
  if (/^\/api\/(?:health|server-info|client-errors|rtc|coverage|exams?|tutor|lab)(?:\/|$)/.test(pathname)) return null;
  const room = /^\/api\/rooms\/([^/]+)/.exec(pathname);
  if (room) {
    try {
      return roomKey(decodeURIComponent(room[1]).trim().toUpperCase());
    } catch {
      return null; // unreadable: refused here like anywhere
    }
  }
  const about = /^\/api\/(saved|homework)\/([\w-]+)/.exec(pathname);
  if (about) return (about[1] === 'saved' ? SERVER : HOMEWORK) + about[2];
  return pathname.startsWith('/api/ai/') ? 'body' : HOME;
}
/** Reads other classrooms than its own, as they are now. */
const readsRooms = (path: string): boolean => /^\/api\/(?:rooms\/?(?:\?|$)|rooms\/[^/]+\/(?:learning|groups)|courses|study-spaces\/[^/]+\/(?:import-lesson|pull-exercises)|privacy|orgs|homework)/.test(path);

export interface GatewayOptions {
  together: Together;
  app: http.RequestListener;
  /** Is there such a classroom, as far as this server knows? */
  knows: (code: string) => boolean;
  /** The classroom of a homework. */
  homeworkRoom: (id: string) => string | undefined;
  fresh: () => Promise<void>;
  freshRooms: () => Promise<void>;
  /** Everything changed here can be seen by the others. */
  seen: () => Promise<unknown>;
}
export type Marked = http.IncomingMessage & { _body?: boolean; body?: unknown; nobodyHere?: boolean };

export class Gateway {
  /** What the WebSocket server listens to instead of the real server: only connections for here come through. */
  readonly doorway = new EventEmitter();
  private readonly agent = new http.Agent({ keepAlive: true, maxSockets: 200 });
  /** Until the shared database has been read, nothing can be answered. */
  ready = false;
  constructor(private readonly o: GatewayOptions) {}

  attach(server: http.Server): void {
    server.on('request', (req, res) => void this.request(req, res));
    server.on('upgrade', (req, socket, head) => void this.upgrade(req, socket, head));
    for (const e of ['listening', 'close'] as const) server.on(e, () => this.doorway.emit(e));
  }

  private sign(ip: string): string {
    const said = `${Buffer.from(ip).toString('base64url')}.${Date.now()}`;
    return `${said}.${crypto.createHmac('sha256', this.o.together.secret).update(said).digest('base64url')}`;
  }
  /** The visitor's address when another of our servers passed this on, else null. */
  private hop(req: http.IncomingMessage): string | null {
    const given = req.headers[HOP];
    delete req.headers[HOP];
    if (typeof given !== 'string') return null;
    const [ip, at, mac] = given.split('.');
    const want = crypto.createHmac('sha256', this.o.together.secret).update(`${ip}.${at}`).digest();
    const got = Buffer.from(mac ?? '', 'base64url');
    if (got.length !== want.length || !crypto.timingSafeEqual(got, want) || Math.abs(Date.now() - Number(at)) > HOP_MS) return null;
    return Buffer.from(ip, 'base64url').toString();
  }
  private headers(req: http.IncomingMessage): http.OutgoingHttpHeaders {
    const out: http.OutgoingHttpHeaders = { ...req.headers };
    for (const h of OWN_HEADERS) delete out[h];
    out[HOP] = this.sign(knownCaller(req));
    return out;
  }
  private url(address: string): { host: string; port: number } {
    const i = address.lastIndexOf(':');
    return { host: address.slice(0, i).replace(/^\[|\]$/g, ''), port: Number(address.slice(i + 1)) };
  }

  /** Where it belongs; null: here. A classroom that nobody knows is refused here. */
  private async place(key: string, passedOn: boolean): Promise<string | null> {
    const { together, knows, fresh } = this.o;
    if (key.startsWith(SERVER)) return passedOn ? null : together.addressOf(key.slice(SERVER.length));
    if (key.startsWith(HOMEWORK)) {
      await fresh(); // it is given right after it is made
      const code = this.o.homeworkRoom(key.slice(HOMEWORK.length))?.toUpperCase();
      key = code && knows(code) ? roomKey(code) : HOME;
    }
    if (key !== HOME) {
      const code = key.slice(roomKey('').length);
      if (!knows(code)) await fresh();
      if (!knows(code)) return null;
    }
    if (!passedOn) return together.whereIs(key);
    // Never passed on twice. Whoever sent it here looks again next time.
    if (await together.take(key)) return null;
    throw new Error(`${key} is not here`);
  }

  private async request(req: Marked, res: http.ServerResponse): Promise<void> {
    const url = req.url ?? '/';
    if (!this.ready) {
      delete req.headers[HOP];
      req.nobodyHere = url.startsWith('/api/') && !url.startsWith('/api/health');
      return void this.o.app(req, res);
    }
    try {
      const passed = this.hop(req);
      if (passed !== null) setCaller(req, passed);
      if (passed !== null && req.method === 'POST' && url.startsWith('/internal/give-back/')) {
        await this.o.together.giveBack(decodeURIComponent(url.slice('/internal/give-back/'.length)));
        res.writeHead(204).end();
        return;
      }
      let key = ownerKeyOf(url), body: Buffer | undefined;
      if (key === 'body') {
        body = await this.read(req, res);
        if (!body) return;
        const said = parsed(body) as { roomCode?: unknown } | undefined;
        key = typeof said?.roomCode === 'string' && said.roomCode.trim() ? roomKey(said.roomCode.trim().toUpperCase()) : HOME;
      }
      const address = key === null ? null : await this.place(key, passed !== null);
      if (address !== null) return this.pass(req, res, address, key!, body);
      if (body && /json/.test(String(req.headers['content-type'])) && !req.headers['content-encoding']) {
        // Read already: the app does not read it again. What cannot be read is answered by the app.
        const json = parsed(body);
        if (json !== undefined) Object.assign(req, { body: json, _body: true });
        else req.unshift(body);
      }
      if (url.startsWith('/api/') && !url.startsWith('/api/health')) {
        await (readsRooms(url) ? this.o.freshRooms() : this.o.fresh());
        if (req.method !== 'GET' && req.method !== 'HEAD') this.answerWhenSeen(res);
      }
    } catch (err) {
      console.error('[together] no place for a request:', err instanceof Error ? err.message : err);
      req.nobodyHere = true; // answered by the app, in the reader's language
    }
    this.o.app(req, res);
  }

  /** The answer to a change goes out when the other servers can see the change. */
  private answerWhenSeen(res: http.ServerResponse): void {
    const end = res.end.bind(res) as (...a: unknown[]) => http.ServerResponse;
    res.end = ((...a: unknown[]) => {
      res.end = end as typeof res.end;
      void this.o.seen().catch(() => {}).finally(() => end(...a));
      return res;
    }) as typeof res.end;
  }

  private async read(req: http.IncomingMessage, res: http.ServerResponse): Promise<Buffer | undefined> {
    const parts: Buffer[] = [];
    let size = 0;
    for await (const part of req) {
      size += (part as Buffer).length;
      if (size > MAX_BODY) {
        res.writeHead(413, { 'Content-Type': 'application/json', Connection: 'close' }).end(JSON.stringify({ error: 'This is too large to send.' }));
        return undefined;
      }
      parts.push(part as Buffer);
    }
    return Buffer.concat(parts);
  }

  /**
   * A server can stop without closing anything (a frozen machine still accepts connections). While we
   * wait for its answer we look whether it is still alive. Returns "stop looking".
   */
  private watch(address: string, dead: (err: Error) => void): () => void {
    const timer = setInterval(() => {
      void this.o.together.alive(address).then((ok) => { if (!ok) dead(new Error('it is not alive any more')); }, () => {});
    }, 2000);
    return () => clearInterval(timer);
  }

  private pass(req: Marked, res: http.ServerResponse, address: string, key: string, body?: Buffer): void {
    const onward = http.request({ ...this.url(address), agent: this.agent, method: req.method, path: req.url, headers: this.headers(req) }, (back) => {
      const headers = { ...back.headers };
      for (const h of OWN_HEADERS) delete headers[h];
      stopWatching();
      res.writeHead(back.statusCode ?? 502, headers);
      back.pipe(res);
      back.on('error', () => res.destroy());
    });
    const stopWatching = this.watch(address, (err) => onward.destroy(err));
    onward.on('close', stopWatching);
    onward.on('error', (err) => {
      stopWatching();
      this.o.together.notThere(key);
      if (res.headersSent || res.destroyed) return res.destroy();
      console.warn(`[together] ${key} did not answer at its server: ${err.message}`);
      req.unpipe(onward);
      req.nobodyHere = true;
      Object.assign(req, { body: {}, _body: true });
      this.o.app(req, res);
    });
    res.on('close', () => { if (!res.writableFinished) onward.destroy(); });
    if (body) onward.end(body);
    else req.pipe(onward);
  }

  private async upgrade(req: http.IncomingMessage, socket: Duplex, head: Buffer): Promise<void> {
    socket.on('error', () => socket.destroy());
    if (!this.ready) return void socket.destroy();
    try {
      const passed = this.hop(req);
      if (passed !== null) setCaller(req, passed);
      const key = ownerKeyOf(req.url ?? '/');
      const address = key === null || key === 'body' ? null : await this.place(key, passed !== null);
      if (socket.destroyed) return;
      if (address === null) {
        await this.o.fresh();
        this.doorway.emit('upgrade', req, socket, head);
        return;
      }
      const onward = http.request({ ...this.url(address), method: 'GET', path: req.url, headers: { ...this.headers(req), connection: 'Upgrade', upgrade: 'websocket' } });
      const stopWatching = this.watch(address, (err) => onward.destroy(err));
      onward.on('close', stopWatching);
      onward.on('upgrade', (back, far, farHead) => {
        stopWatching();
        socket.write(`HTTP/1.1 101 Switching Protocols\r\n${lines(back.rawHeaders)}\r\n`);
        if (farHead.length) socket.write(farHead);
        if (head.length) far.write(head);
        socket.pipe(far).pipe(socket);
        far.on('error', () => socket.destroy());
        far.on('close', () => socket.destroy());
        socket.on('close', () => far.destroy());
      });
      onward.on('response', (back) => {
        stopWatching();
        socket.end(`HTTP/1.1 ${back.statusCode} ${back.statusMessage}\r\nConnection: close\r\n\r\n`);
        back.resume();
      });
      onward.on('error', () => {
        stopWatching();
        this.o.together.notThere(key!);
        socket.destroy();
      });
      socket.on('close', () => { stopWatching(); onward.destroy(); });
      onward.end();
    } catch (err) {
      console.error('[together] no place for a connection:', err instanceof Error ? err.message : err);
      socket.destroy(); // the page tries again
    }
  }

  /** Makes a classroom ours for something that is done to it from outside, wherever it is now. */
  async bring(key: string): Promise<boolean> {
    const address = await this.o.together.whereIs(key);
    if (address === null) return true;
    const headers = { [HOP]: this.sign('server') };
    await new Promise<void>((done, failed) => {
      const ask = http.request({ ...this.url(address), method: 'POST', path: `/internal/give-back/${encodeURIComponent(key)}`, headers, timeout: 10_000 }, (r) => {
        r.resume();
        r.on('end', done);
      });
      ask.on('timeout', () => ask.destroy(new Error('no answer')));
      ask.on('error', failed);
      ask.end();
    });
    this.o.together.notThere(key);
    return this.o.together.take(key);
  }
}

const lines = (raw: string[]): string => {
  let out = '';
  for (let i = 0; i < raw.length; i += 2) out += `${raw[i]}: ${raw[i + 1]}\r\n`;
  return out;
};
const parsed = (body: Buffer): unknown => {
  if (!body.length) return {};
  try {
    return JSON.parse(body.toString('utf8')) as unknown;
  } catch {
    return undefined;
  }
};
