import assert from 'node:assert/strict';
import test from 'node:test';
import { Downsampler } from '../shared/resample';

const run = (rate: number, seconds: number, wave: (t: number) => number, block = 128) => {
  const d = new Downsampler(rate, 16000), out: number[] = [];
  for (let at = 0; at < rate * seconds; at += block) out.push(...d.push(Float32Array.from({ length: block }, (_, i) => wave((at + i) / rate))));
  return out;
};
/** How far the tone stands above everything else, in dB. */
const clean = (y: number[], f: number) => {
  let [a, b] = [0, 0];
  const n = y.length - 400, s = (i: number) => Math.sin((2 * Math.PI * f * i) / 16000), c = (i: number) => Math.cos((2 * Math.PI * f * i) / 16000);
  for (let i = 400; i < y.length; i++) { a += (2 / n) * y[i] * s(i); b += (2 / n) * y[i] * c(i); }
  let [signal, rest] = [0, 0];
  for (let i = 400; i < y.length; i++) { const v = a * s(i) + b * c(i); signal += v * v; rest += (y[i] - v) ** 2; }
  return 10 * Math.log10(signal / rest);
};
const loud = (y: number[]) => Math.sqrt(y.slice(400).reduce((s, v) => s + v * v, 0) / (y.length - 400));

test('microphone sound comes out clean, whatever the size of the blocks', () => {
  for (const rate of [48000, 44100, 96000]) for (const block of [128, 441, 1024]) for (const f of [300, 1000, 3000, 6000]) {
    const y = run(rate, 1, (t) => 0.3 * Math.sin(2 * Math.PI * f * t), block);
    assert.ok(clean(y, f) > 55, `${rate} Hz, blocks of ${block}, ${f} Hz: ${clean(y, f).toFixed(1)} dB`);
    assert.ok(Math.abs(loud(y) / ((0.3 * 32767) / Math.SQRT2) - 1) < 0.02, `${f} Hz keeps its loudness`);
  }
});

test('what a 16 kHz recording cannot hold is taken out, not folded into the voice', () => {
  for (const rate of [48000, 44100]) for (const f of [9500, 11000, 15000]) {
    const y = run(rate, 1, (t) => 0.3 * Math.sin(2 * Math.PI * f * t));
    assert.ok(loud(y) < 30, `${f} Hz at ${rate}: ${loud(y).toFixed(0)}`);
  }
});

test('an hour of sound keeps its length; the same rate passes as it is; too loud is cut, not wrapped', () => {
  const y = run(44100, 20, () => 0.1);
  assert.ok(Math.abs(y.length - 20 * 16000) < 40, String(y.length));
  assert.deepEqual([...new Downsampler(16000, 16000).push(Float32Array.from([0, 0.5, -0.5]))], [0, 16384, -16384]);
  assert.ok(run(48000, 0.2, () => 1.5).slice(100).every((v) => v === 32767));
});
