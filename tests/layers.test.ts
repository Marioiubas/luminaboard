/** An item that comes back goes where it lay. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LayerOrder, placeElement } from '../shared/layers';
import type { BoardElement } from '../shared/types';

const el = (id: string) => ({ id, kind: 'text', x: 0, y: 0, text: id, color: '#000', fontSize: 20, createdAt: 1 }) as BoardElement;
const slide = (...ids: string[]) => ids.map(el);
const ids = (list: BoardElement[]) => list.map((e) => e.id).join('');

test('an item is put above the one it lay on', () => {
  assert.equal(ids(placeElement(slide('a', 'c'), el('b'), 'a')), 'abc');
  assert.equal(ids(placeElement(slide('b', 'c'), el('a'), '')), 'abc');
  assert.equal(ids(placeElement(slide('a', 'b'), el('c'))), 'abc', 'a new one on top');
  assert.equal(ids(placeElement(slide('a', 'b'), el('c'), 'gone')), 'abc');
  assert.equal(ids(placeElement(slide('a', 'b', 'c'), el('b'), '')), 'abc', 'one that is there stays where it is');
});

/** Removes and puts back as the screen does: the slide is seen between the two. */
function back(all: string[], gone: string[], again: string[], left = all.filter((x) => !gone.includes(x)), seen = [all, left]): string {
  const layers = new LayerOrder();
  for (const s of seen) layers.see([{ id: 'p', elements: slide(...s) }]);
  let now = slide(...left);
  for (const id of again) now = placeElement(now, el(id), layers.put('p', id));
  return ids(now);
}

test('undo of a removal restores the order', () => {
  assert.equal(back([...'abcd'], ['b'], ['b']), 'abcd');
  assert.equal(back([...'abcd'], ['a'], ['a']), 'abcd', 'a picture under everything');
  assert.equal(back([...'abcd'], ['d'], ['d']), 'abcd');
  assert.equal(back([...'abcd'], [...'abc'], [...'abc']), 'abcd');
  assert.equal(back([...'abcd'], [...'abc'], [...'cba']), 'abcd', 'in any order');
  assert.equal(back([...'abcd'], [...'abcd'], [...'abcd']), 'abcd', 'the whole slide');
  // One at a time, each seen on its own.
  assert.equal(back([...'abcd'], [...'ab'], [...'ba'], [...'cd'], [[...'abcd'], [...'bcd'], [...'cd']]), 'abcd');
  // Something new was written meanwhile, or the order was changed.
  assert.equal(back([...'abc'], ['a'], ['a'], [...'bcx'], [[...'abc'], [...'bc'], [...'bcx']]), 'abcx');
  assert.equal(back([...'abcd'], ['b'], ['b'], [...'cda'], [[...'abcd'], [...'acd'], [...'cda']]), 'cdab', 'above the one it lay on');
});

test('a new item, or one still there, goes as before', () => {
  const layers = new LayerOrder();
  layers.see([{ id: 'p', elements: slide('a', 'b') }]);
  assert.equal(layers.put('p', 'x'), undefined);
  assert.equal(layers.put('p', 'a'), undefined, 'brought to the front before its removal is seen');
  assert.equal(layers.put('other', 'a'), undefined);
});
