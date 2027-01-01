import assert from 'node:assert/strict';
import { test } from 'node:test';
import { action, init, view } from '../games/domino.mjs';

const people = (n) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}` }));

test('domino reparte doble seis para 1 a 8 y oculta manos ajenas', () => {
  for (let n = 1; n <= 8; n += 1) {
    const s = init(people(n)); const v = view(s, 'p0'); const size = Math.min(7, Math.floor(28 / n));
    assert.equal(v.hand.length, size); assert.equal(v.boneyardCount, 28 - size * n);
    assert.ok(v.players.every((player) => player.handCount === size)); assert.equal(v.hand.some((item) => item.owner === 'p1'), false);
  }
});

test('permite voltear, iniciar, extender ambos extremos y recuperar', () => {
  const s = init(people(2)); const first = s.hands.p0[0].id;
  action(s, 'p0', { type: 'flip', tileId: first }, people(2)); assert.equal(s.hands.p0[0].flipped, true);
  action(s, 'p0', { type: 'play', tileId: first, side: 'right' }, people(2)); assert.equal(s.chain.length, 1);
  let next = s.hands.p0.find((item) => { const t = s.tiles.find((x) => x.id === item.id); return t.a === s.chain[0].b || t.b === s.chain[0].b; });
  while (!next && s.boneyard.length) { action(s, 'p0', { type: 'draw' }, people(2)); next = s.hands.p0.find((item) => { const t = s.tiles.find((x) => x.id === item.id); return t.a === s.chain[0].b || t.b === s.chain[0].b; }); }
  assert.ok(next); action(s, 'p0', { type: 'play', tileId: next.id, side: 'right' }, people(2));
  action(s, 'p0', { type: 'recover', tileId: first }, people(2)); assert.equal(s.hands.p0.some((item) => item.id === first), true);
});

test('valida extremo, propiedad y pasar/robar', () => {
  const ps = people(2); const s = init(ps); const first = s.hands.p0[0].id;
  assert.throws(() => action(s, 'p0', { type: 'play', tileId: first, side: 'middle' }, ps));
  assert.throws(() => action(s, 'p1', { type: 'recover', tileId: first }, ps));
  const before = s.boneyard.length; action(s, 'p0', { type: 'draw' }, ps); assert.equal(s.boneyard.length, before - 1);
  action(s, 'p1', { type: 'pass' }, ps); assert.deepEqual(view(s, 'p0').passes, ['p1']);
});
