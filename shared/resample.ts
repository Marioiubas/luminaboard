/**
 * Microphone sound (44.1 or 48 kHz) to the 16 kHz a speech recogniser takes.
 *
 * What is above half the new rate is taken out first: otherwise the hiss of «σ», of a fan or of chalk folds
 * down into the voice. The last samples of each block are kept, so blocks join without a seam.
 */
export class Downsampler {
  private readonly step: number;
  private readonly half: number;
  private readonly table: Float32Array;
  /** Samples not used up yet; the first one is number `start` of the whole stream. */
  private kept: Float32Array;
  private start = 0;
  /** Which sample comes out next. Counted, not added up, so nothing drifts in an hour of lesson. */
  private made = 0;
  private static readonly FINE = 64;

  constructor(readonly from: number, readonly to: number) {
    this.step = from / to;
    const cutoff = Math.min(1, to / from) * 0.92;
    // Longer filter for a bigger step: always the same number of ripples.
    this.half = this.step === 1 ? 0 : Math.ceil(16 / Math.min(1, to / from));
    const size = this.half * Downsampler.FINE;
    this.table = new Float32Array(size + 2);
    for (let i = 0; i <= size; i++) {
      const x = i / Downsampler.FINE, a = Math.PI * x * cutoff;
      // Windowed sinc (Blackman).
      const w = 0.42 + 0.5 * Math.cos((Math.PI * x) / (this.half || 1)) + 0.08 * Math.cos((2 * Math.PI * x) / (this.half || 1));
      this.table[i] = (x === 0 ? cutoff : (Math.sin(a) / (Math.PI * x))) * w;
    }
    this.kept = new Float32Array(this.half);
    this.start = -this.half;
  }

  /** The samples that are ready, as 16-bit numbers. */
  push(block: Float32Array): Int16Array {
    const all = new Float32Array(this.kept.length + block.length);
    all.set(this.kept);
    all.set(block, this.kept.length);
    const end = this.start + all.length, out: number[] = [];
    for (;;) {
      const at = this.made * this.step;
      if (at + this.half >= end) break;
      let v = 0;
      if (!this.half) v = all[Math.round(at) - this.start];
      else {
        for (let i = Math.max(this.start, Math.ceil(at - this.half)); i <= at + this.half; i++) {
          const d = Math.abs(i - at) * Downsampler.FINE, k = Math.floor(d), f = d - k;
          v += all[i - this.start] * (this.table[k] * (1 - f) + (this.table[k + 1] ?? 0) * f);
        }
      }
      v = Math.max(-1, Math.min(1, v));
      out.push(Math.round(v < 0 ? v * 0x8000 : v * 0x7fff));
      this.made++;
    }
    const from = Math.max(this.start, Math.min(end, Math.floor(this.made * this.step) - this.half));
    this.kept = all.slice(from - this.start);
    this.start = from;
    return Int16Array.from(out);
  }
}
