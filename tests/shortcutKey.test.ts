import assert from 'node:assert/strict';
import test from 'node:test';
import { shortcutKey } from '../client/src/utils/keyboardShortcuts';

test('shortcuts work with the keyboard set to Greek', () => {
  for (const [key, code, want] of [['ζ', 'KeyZ', 'z'], ['π', 'KeyP', 'p'], ['Ζ', 'KeyZ', 'z'], ['μ', 'KeyM', 'm'], ['ψ', 'KeyC', 'c'], ['ω', 'KeyV', 'v']]) assert.equal(shortcutKey({ key, code }), want);
});

test('a Latin keyboard with its letters elsewhere keeps its own letters; other keys come as they are', () => {
  assert.equal(shortcutKey({ key: 'z', code: 'KeyY' }), 'z');
  assert.equal(shortcutKey({ key: 'Z', code: 'KeyZ' }), 'z');
  for (const [key, code] of [['[', 'BracketLeft'], ['?', 'Slash'], ['Escape', 'Escape'], [';', 'KeyQ']]) assert.equal(shortcutKey({ key, code }), key.toLowerCase());
});
