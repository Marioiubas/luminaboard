/**
 * Phase 21: audio backpressure.
 *
 * Live audio is only useful when it is fresh. When a link is slow (a weak school Wi-Fi, a busy
 * server), sending every frame just builds a queue: Lumina then hears the teacher seconds late and
 * answers late. So every hop drops audio instead of queueing it once too much is already waiting,
 * and counts what it dropped so it shows up in the session's numbers.
 *
 * 16 kHz 16-bit mono is 32 KB/s raw, ~43 KB/s as base64 inside JSON. 24 kHz output is ~64 KB/s.
 */
export const MIC_MAX_BUFFERED_BYTES = 96 * 1024; // ~2 s of microphone audio waiting in the browser
export const UPSTREAM_MAX_BUFFERED_BYTES = 128 * 1024; // ~3 s waiting on the server → Gemini link
export const DOWNSTREAM_MAX_BUFFERED_BYTES = 256 * 1024; // ~4 s of Lumina's voice waiting to reach the browser
/** Lumina's voice queued for playback beyond this is not scheduled (the teacher can't wait that long). */
export const PLAYBACK_MAX_AHEAD_S = 20;

export interface AudioGateStats {
  sent: number;
  dropped: number;
  /** Frames dropped in a row right now (a stall is still going on). */
  droppingFor: number;
}

/**
 * Decides, frame by frame, whether to send. `buffered` is what is already waiting on the link
 * (WebSocket.bufferedAmount). Once over the limit, frames are dropped until the link drains below
 * half of it (hysteresis), so the stream does not stutter on and off at the edge.
 */
export class AudioGate {
  private stats: AudioGateStats = { sent: 0, dropped: 0, droppingFor: 0 };
  private dropping = false;

  constructor(private maxBuffered: number) {}

  allow(buffered: number): boolean {
    if (this.dropping && buffered <= this.maxBuffered / 2) this.dropping = false;
    else if (!this.dropping && buffered > this.maxBuffered) this.dropping = true;
    if (this.dropping) {
      this.stats.dropped++;
      this.stats.droppingFor++;
      return false;
    }
    this.stats.sent++;
    this.stats.droppingFor = 0;
    return true;
  }

  get snapshot(): AudioGateStats {
    return { ...this.stats };
  }
}

/** Latency numbers for one realtime session: small, bounded, and cheap to keep. */
export class LatencyTrace {
  private samples = new Map<string, number[]>();

  constructor(private keep = 200) {}

  add(name: string, ms: number): void {
    if (!Number.isFinite(ms) || ms < 0) return;
    const list = this.samples.get(name) || [];
    list.push(Math.round(ms));
    if (list.length > this.keep) list.shift();
    this.samples.set(name, list);
  }

  /** p50 / p95 / count per measured span. */
  summary(): Record<string, { p50: number; p95: number; n: number }> {
    const out: Record<string, { p50: number; p95: number; n: number }> = {};
    for (const [name, list] of this.samples) {
      if (!list.length) continue;
      const sorted = [...list].sort((a, b) => a - b);
      const at = (q: number) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];
      out[name] = { p50: at(0.5), p95: at(0.95), n: sorted.length };
    }
    return out;
  }
}
