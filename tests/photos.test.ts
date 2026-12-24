/** Photographs of written work: what is kept of the file, who sees it, until when, and how it is read. */
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, test } from 'node:test';
import { PHOTO_LIMITS, distance, readingScore } from '../shared/photos';
import { cleanLines, MOST_LINES, readPhoto } from '../server/ai/workReader';
import { setJsonAIForTests } from '../server/ai/providerRunner';
import { ClassExams } from '../server/exam/classStore';
import { local } from './examBackends';
import { makePaper } from '../server/exam/paper';
import { cleanJpeg, jpegFrom } from '../server/jpeg';
import { LocalPhotos } from '../server/photos';

afterEach(() => setJsonAIForTests(null));
const block = (kind: number, data: Buffer) => Buffer.concat([Buffer.from([0xff, kind, (data.length + 2) >> 8, (data.length + 2) & 255]), data]);
const START = Buffer.from([0xff, 0xd8]), END = Buffer.from([0xff, 0xd9]);
const size = (w: number, h: number) => block(0xc0, Buffer.from([8, h >> 8, h & 255, w >> 8, w & 255, 1, 1, 0x11, 0]));
const picture = (w = 1200, h = 1600, extra: Buffer[] = []) => Buffer.concat([START, block(0xe0, Buffer.from('JFIF\0')), ...extra, block(0xdb, Buffer.alloc(65, 1)), size(w, h), block(0xda, Buffer.alloc(6)), Buffer.alloc(200, 7), END]);
const url = (b: Buffer) => `data:image/jpeg;base64,${b.toString('base64')}`;

test('the place and the time a phone writes in a photo are not kept', () => {
  const marks = [block(0xe1, Buffer.from('Exif\0\0GPS 40.6401 22.9444')), block(0xfe, Buffer.from('Maria phone')), block(0xed, Buffer.from('Photoshop'))];
  const out = cleanJpeg(Buffer.concat([picture(1200, 1600, marks), Buffer.from('MotionPhoto clip')]))!;
  assert.deepEqual(out, picture());
  assert.ok(!/GPS|Maria|Photoshop|Motion/.test(out.toString('latin1')));
});

test('what is not a whole photo of a sensible size is refused', () => {
  assert.equal(cleanJpeg(Buffer.from('<svg onload=alert(1)>'.repeat(20))), null);
  assert.equal(cleanJpeg(picture(5000, 100)), null);
  assert.equal(cleanJpeg(picture().subarray(0, -2)), null);
  assert.equal(cleanJpeg(Buffer.concat([START, block(0xda, Buffer.alloc(6)), Buffer.alloc(300), END])), null, 'no size');
  // Cut anywhere, it is refused and never throws.
  for (let n = 0; n < picture().length - 1; n++) assert.equal(cleanJpeg(picture().subarray(0, n)), null);
  assert.equal(jpegFrom('data:image/png;base64,AAAA', 1e6), null);
  assert.equal(jpegFrom({ toString: () => 'x' }, 1e6), null);
  assert.equal(jpegFrom(url(Buffer.alloc(PHOTO_LIMITS.bytes * 2)), PHOTO_LIMITS.bytes), 'big');
  assert.ok(Buffer.isBuffer(jpegFrom(url(picture()), PHOTO_LIMITS.bytes)));
});

test('the store keeps to its room, and forgets by owner and by age', async () => {
  let at = 1000;
  const store = new LocalPhotos(new DatabaseSync(':memory:'), () => at, () => 1000);
  assert.equal(await store.put('a', 'P1', Buffer.alloc(400, 1)), true);
  at = 2000;
  assert.equal(await store.put('b', 'P2', Buffer.alloc(400, 2)), true);
  assert.equal(await store.put('c', 'P2', Buffer.alloc(400, 3)), false, 'full');
  assert.deepEqual(await store.get('b'), Buffer.alloc(400, 2));
  assert.equal(await store.sweep(1500), 1);
  assert.equal(await store.get('a'), null);
  assert.equal(await store.put('c', 'P2', Buffer.alloc(400, 3)), true);
  await store.dropOwners(['P2']);
  assert.equal(await store.get('b'), null);
});

const MIN = 60_000;
async function paper() {
  let at = 1_000_000_000_000;
  const tables = local();
  const store = new ClassExams(() => tables, () => at);
  const id = (await store.create('ROOM1', makePaper('C-2086', 31, 'full')!, { title: 'Οικονομία', timed: true, markers: 2 }))!.id;
  const p = async () => (await store.paper(id))!;
  const items = (await p()) && makePaper('C-2086', 31, 'full')!.view.questions.flatMap((q) => q.items);
  const r = await store.start(await p(), 'Μαρία', 'stu-1');
  assert.ok('sheet' in r);
  return { store, p, items, sheet: async () => (await store.byKey(await p(), r.sheet.id, r.sheet.key, (a, b) => a === b))!, pass: (ms: number) => { at += ms; } };
}

test('photos go with written questions only, a few for each, until ten minutes after the end', async () => {
  const { store, p, items, sheet, pass } = await paper();
  const written = items.find((i) => i.kind === 'written')!, other = items.find((i) => i.kind !== 'written')!;
  assert.equal(store.photoRefused(await p(), await sheet(), other.id), 'none');
  assert.equal(store.photoRefused(await p(), await sheet(), '__proto__'), 'none');
  for (let i = 0; i < PHOTO_LIMITS.item; i++) assert.equal((await store.addPhoto(await p(), (await sheet()).id, written.id, `ph${i}`)).refused, null);
  assert.equal(store.photoRefused(await p(), await sheet(), written.id), 'full');
  await store.dropPhoto(await p(), (await sheet()).id, 'ph0');
  assert.equal(store.photoRefused(await p(), await sheet(), written.id), null);
  assert.equal(store.mine(await p(), await sheet()).photosUntil, undefined, 'not handed in yet');
  await store.handIn(await p(), (await sheet()).id, {});
  const until = store.mine(await p(), await sheet()).photosUntil!;
  assert.equal(until, (await sheet()).handedAt! + PHOTO_LIMITS.minutesAfter * MIN);
  pass(3 * MIN);
  assert.equal((await store.addPhoto(await p(), (await sheet()).id, written.id, 'late')).refused, null);
  assert.equal(store.mine(await p(), await sheet()).photos![written.id].at(-1)!.after, 3, 'the marker is told');
  pass(8 * MIN);
  assert.equal(store.photoRefused(await p(), await sheet(), written.id), 'closed');
  assert.equal((await store.addPhoto(await p(), (await sheet()).id, written.id, 'too-late')).refused, 'closed');
  assert.equal(store.mayDropPhoto(await p(), await sheet(), 'late'), false, 'what is being marked no longer changes');
});

test('the reading is for the marker, and only of this paper', async () => {
  const { store, p, items, sheet } = await paper();
  const written = items.find((i) => i.kind === 'written')!;
  await store.addPhoto(await p(), (await sheet()).id, written.id, 'one');
  assert.equal(await store.photoFor(await p(), 1, (await sheet()).id, 'one'), null, 'not handed in');
  await store.handIn(await p(), (await sheet()).id, {});
  assert.equal((await store.photoFor(await p(), 1, (await sheet()).id, 'one'))?.id, 'one');
  assert.equal(await store.photoFor(await p(), 1, (await sheet()).id, 'two'), null);
  await store.photoRead(await p(), (await sheet()).id, 'one', [{ text: 'E = 3', unsure: true }]);
  assert.deepEqual((await store.desk(await p(), 1)).sheets[0].photos![written.id][0].lines, [{ text: 'E = 3', unsure: true }]);
  assert.ok(!JSON.stringify(store.mine(await p(), await sheet())).includes('E = 3'), 'the student is not shown it');
  assert.deepEqual(await store.forgetPhotos('ROOM1', (await sheet()).handedAt! + 1), ['one']);
  assert.equal((await sheet()).photos, undefined);
});

test('what the reader gives back is tidied, and it is told nothing about the question', async () => {
  assert.deepEqual(cleanLines([{ text: ' x^2\n = 4 ', unsure: true }, 'x = […]', { text: 5 }, null, { text: '  ' }]), [{ text: 'x^2 = 4', unsure: true }, { text: 'x = […]', unsure: true }]);
  assert.equal(cleanLines(Array(500).fill('x')).length, MOST_LINES);
  assert.deepEqual(cleanLines('x'), []);
  let asked = '';
  setJsonAIForTests(async (o) => { asked = `${o.systemPrompt}\n${o.userPrompt}`; return { raw: { lines: [{ text: 'x = 2' }] }, provider: 'test', model: 'test' } as never; });
  assert.deepEqual(await readPhoto(picture(), 'work'), [{ text: 'x = 2' }]);
  assert.match(asked, /Never correct/);
  assert.doesNotMatch(asked, /right answer|criteria/i);
});

test('how well a page was read is counted in letters and lines', () => {
  assert.equal(distance('κρούση', 'κρουση'), 1);
  const truth = ['x^2 = 4', 'x = 2 ή x = -2'];
  assert.deepEqual(readingScore([{ text: 'x² = 4' }, { text: 'x=2 ή x=−2' }], truth), { letters: 0, lines: 2, of: 2, silent: 0 });
  const bad = readingScore([{ text: 'x^2 = 9' }, { text: 'x = 2 ή x = 2', unsure: true }], truth);
  assert.deepEqual([bad.lines, bad.of, bad.silent], [0, 2, 1]);
  assert.ok(bad.letters > 0);
});
