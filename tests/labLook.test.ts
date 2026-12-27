import test from 'node:test';
import assert from 'node:assert/strict';
import { LOOK_KEYS, MOST_COPIES, copyNames, copyState, lookOf, slots, writeLess } from '../shared/lab/look';
import { readLabLink, sanitizeSyncState, writeLabLink } from '../shared/lab/widget';
import { BOARD_HEIGHT, BOARD_WIDTH } from '../shared/types';

test('how a teacher arranged an experiment is read from its shared settings, whatever they hold', () => {
  assert.deepEqual(lookOf(undefined), { title: '', bare: false, less: [], free: false });
  assert.deepEqual(lookOf({ _name: '  Βολή Α ', _bare: true, _less: 'Γωνία\n=Βεληνεκές\n', _free: true }), { title: 'Βολή Α', bare: true, less: ['Γωνία', '=Βεληνεκές'], free: true });
  assert.deepEqual(lookOf({ _name: 5, _bare: 'yes', _less: true, _free: 1 }), { title: '', bare: false, less: [], free: false });
  assert.equal(lookOf({ _name: 'α'.repeat(200) }).title.length, 60);
});

test('names left out are kept once each, and never more than fits', () => {
  assert.equal(writeLess(['Γωνία', 'Γωνία', '  Αρχική   ταχύτητα ', '']), 'Γωνία\nΑρχική ταχύτητα');
  assert.equal(writeLess(Array.from({ length: 200 }, (_, i) => `Ρύθμιση με μεγάλο όνομα ${i}`)), null);
});

test('copies stand side by side inside the board, on nothing of each other', () => {
  for (let n = 1; n <= MOST_COPIES; n += 1) {
    const at = slots(n);
    assert.equal(at.length, n);
    for (const a of at) assert.ok(a.x >= 0 && a.y >= 0 && a.x + a.width <= BOARD_WIDTH && a.y + a.height <= BOARD_HEIGHT && a.width >= 360 && a.height >= 260, JSON.stringify(a));
    at.forEach((a, i) => at.slice(i + 1).forEach((b) => assert.ok(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y)));
  }
});

test('copies get names that tell them apart', () => {
  assert.deepEqual(copyNames('Βολή', [''], 'el'), { first: 'Βολή Α', next: 'Βολή Β' });
  assert.equal(copyNames('Βολή', ['Βολή Α', 'Βολή Β'], 'el').next, 'Βολή Γ');
  assert.equal(copyNames('Βολή', ['Βολή Α', 'Βολή Γ'], 'el').next, 'Βολή Β', 'a letter that is free is used again');
  assert.deepEqual(copyNames('Projectile', ['Στη Σελήνη'], 'en'), { first: 'Στη Σελήνη', next: 'Στη Σελήνη B' });
});

test('a copy has the same settings, stands at its beginning and leaves the exercise behind', () => {
  assert.deepEqual(copyState({ angle: 30, playing: true, t: 2.4, _ex: 'shot:1', _how: true, _rows: 'x', _ask: 'Πόσο;', _hide: true, _less: 'Ύψος' }, 'Βολή Β'), { angle: 30, playing: false, t: 0, _less: 'Ύψος', _name: 'Βολή Β' });
  assert.deepEqual(copyState({ a: 1 }, 'Β'), { a: 1, _name: 'Β' }, 'nothing is added to an experiment that does not run');
});

test('the arrangement passes the server and goes with a link; who works it does not', () => {
  const state = { angle: 30, _name: 'Βολή Α', _bare: true, _less: 'Γωνία\n=Βεληνεκές', _free: true };
  assert.deepEqual(sanitizeSyncState(state), state);
  assert.deepEqual(readLabLink(writeLabLink(state)), { angle: 30, _name: 'Βολή Α', _bare: true, _less: 'Γωνία\n=Βεληνεκές' });
  assert.ok(LOOK_KEYS.every((k) => k.startsWith('_')));
});
