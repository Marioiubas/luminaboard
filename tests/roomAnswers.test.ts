import assert from 'node:assert/strict';
import test from 'node:test';
import { roomAnswer } from '../server/ai/roomAnswers';
import { instantAction } from '../server/ai/voiceCommandEngine';
import type { RoomState } from '../shared/types';
import { stressRoom } from './benchmarks/stressIntents';

const room = (language: 'el' | 'en', more: Partial<RoomState> = {}) => Object.assign(stressRoom(), { language }, more);
const ask = (text: string, more: Partial<RoomState> = {}) => instantAction(text, room(/[α-ω]/i.test(text) ? 'el' : 'en', more), {}).action;

test('the time, as it is in Greece', () => {
  const at = new Date('2026-07-01T09:05:00Z');
  assert.equal(roomAnswer('τι ωρα ειναι', room('el'), at)?.reply, 'Η ώρα είναι 12:05.');
  assert.equal(roomAnswer('what time is it', room('en'), at)?.reply, 'It is 12:05.');
  assert.equal(ask('τι ώρα είναι το διαγώνισμα')?.reply?.includes('Η ώρα είναι') ?? false, false);
});

test('who is in the class', () => {
  const students = [{ name: 'Μαρία', online: true, pulse: 'lost' }, { name: 'Νίκος', online: true, pulse: 'following' }, { name: 'Άννα', online: false, pulse: 'lost' }] as never;
  assert.equal(ask('πόσοι μαθητές είναι μέσα', { students })?.reply, 'Είναι μέσα 2 μαθητές.');
  assert.equal(ask("who's here", { students })?.reply, '2 students are here: Μαρία, Νίκος.');
  assert.equal(ask('ποιος έχει μπερδευτεί', { students })?.reply, 'Πάτησαν ότι χάθηκαν: Μαρία.');
  assert.equal(ask('how many students are here', { students: [] })?.reply, 'Nobody has joined yet.');
});

test('some slides back or forward, never past the ends', () => {
  const r = room('el'), last = r.pages.length;
  assert.deepEqual(roomAnswer('γυρνα πισω 2 διαφανειεσ', { ...r, currentPageId: r.pages[last - 1].id }), { kind: 'go_to_slide', slideNumber: last - 2 });
  assert.deepEqual(roomAnswer('go forward 9 slides', { ...r, currentPageId: r.pages[0].id }), { kind: 'go_to_slide', slideNumber: last });
});

test('the background taken off, only when it is there', () => {
  const r = room('el'), page = r.pages.find((p) => p.id === r.currentPageId)!;
  page.background = 'grid';
  assert.equal(instantAction('βγάλε το πλέγμα', r, {}).action?.background, 'white');
  page.background = 'white';
  assert.equal(instantAction('βγάλε το πλέγμα', r, {}).action, null);
  assert.equal(ask('make the background dark')?.background, 'chalkboard');
});
