import assert from 'node:assert/strict';
import { test } from 'node:test';
import { action, init, turnActions, view } from '../games/tiles.mjs';
test('Rummi reparte 14 fichas a cada quien y siempre quedan para robar', () => {
  for (let n = 1; n <= 8; n += 1) { const players = Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}` })); const v = view(init(players), 'p0');
    assert.ok(v.players.every((p) => p.handCount === 14)); assert.equal(v.bagCount, (n > 4 ? 212 : 106) - 14 * n); }
});
test('Rummi: el orden de los grupos es el que la gente les da y se deshace', () => {
  const list = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }]; const s = init(list); const act = (id, a) => action(s, id, a, list); const order = () => view(s, 'b').groups.map((group) => group.id); const [t0, t1, t2, t3, t4] = s.hands.a;
  for (const id of [t0, t1, t2]) act('a', { type: 'play', tileIds: [id] }); assert.deepEqual(order(), ['grupo-1', 'grupo-2', 'grupo-3']);
  act('b', { type: 'arrange', groupId: 'grupo-3', index: 0 }); assert.deepEqual(order(), ['grupo-3', 'grupo-1', 'grupo-2']); act('a', { type: 'arrange', groupId: 'grupo-3', index: 2 }); assert.deepEqual(order(), ['grupo-1', 'grupo-2', 'grupo-3']); act('a', { type: 'undo' }); assert.deepEqual(order(), ['grupo-3', 'grupo-1', 'grupo-2']);
  act('a', { type: 'play', tileIds: [t3], index: 1 }); assert.deepEqual(order(), ['grupo-3', 'grupo-4', 'grupo-1', 'grupo-2']); act('a', { type: 'play', tileIds: [t3, t4], groupId: 'grupo-4' }); assert.deepEqual(order(), ['grupo-3', 'grupo-4', 'grupo-1', 'grupo-2']); // crecer no lo mueve
  act('a', { type: 'play', tileIds: [t2, t3], index: 2 }); assert.deepEqual(order(), ['grupo-4', 'grupo-5', 'grupo-1', 'grupo-2']); // grupo-3 se vació: el lugar se cuenta sin él
  const before = JSON.stringify(s); for (const index of [-1, 4, 1.5, '1', null, undefined, NaN]) assert.throws(() => act('a', { type: 'arrange', groupId: 'grupo-1', index }), /lugar/); for (const groupId of ['x', '__proto__', 7, null, undefined]) assert.throws(() => act('a', { type: 'arrange', groupId, index: 0 }));
  for (const index of [-1, 5, 1.5, '1', {}]) assert.throws(() => act('a', { type: 'play', tileIds: [t1], index }), /lugar/); assert.equal(JSON.stringify(s), before); assert.ok(turnActions.includes('arrange'));
});
