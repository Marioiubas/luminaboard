/**
 * Decides when a classroom connection should ping, give up on a dead socket, or rest.
 *
 * - A free-plan server is put to sleep after 15 minutes without incoming messages, which would cut
 *   a lesson where everyone just listens. A ping every 25 s keeps it awake.
 * - A socket can look open long after the network under it is gone. No answer to a ping within
 *   12 s means it is dead: close it and connect again.
 * - A tab left open in the background overnight should do neither: after 45 quiet minutes hidden
 *   it stops pinging, and connects again when someone looks at it.
 *
 * No timers or browser objects here, so the rules can be tested directly.
 */
export const PING_EVERY_MS = 25_000;
export const PONG_WAIT_MS = 12_000;
export const REST_AFTER_MS = 45 * 60_000;

export type KeepAliveStep = 'none' | 'ping' | 'dead';

export class KeepAlive {
  private lastHeard: number;
  private lastPing = 0;
  private lastUse: number;
  /** Set by the first answer: an older server that doesn't know pings must not look dead. */
  private answers = false;

  constructor(private readonly now: () => number = Date.now) {
    this.lastHeard = this.lastUse = now();
  }

  /** A new socket opened. */
  opened(): void {
    this.lastHeard = this.now();
    this.lastPing = 0;
    this.answers = false;
  }

  heard(type: string): void {
    this.lastHeard = this.now();
    if (type === 'pong') this.answers = true;
    // Something happened in class: the lesson is not idle.
    else this.lastUse = this.lastHeard;
  }

  /** The person did something, or looked at the tab. */
  used(): void {
    this.lastUse = this.now();
  }

  resting(hidden: boolean): boolean {
    return hidden && this.now() - this.lastUse >= REST_AFTER_MS;
  }

  /** What to do now; call every few seconds while the socket is open. */
  step(hidden: boolean): KeepAliveStep {
    const now = this.now();
    if (this.answers && this.lastPing > this.lastHeard && now - this.lastPing >= PONG_WAIT_MS) return 'dead';
    if (this.resting(hidden)) return 'none';
    if (now - this.lastPing < PING_EVERY_MS) return 'none';
    this.lastPing = now;
    return 'ping';
  }
}
