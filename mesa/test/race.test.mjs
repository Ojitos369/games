import assert from 'node:assert/strict';
import { test } from 'node:test';
import { action, init } from '../games/race.mjs';
const people = (n) => Array.from({ length: n }, (_, i) => ({ id: `u${i}`, name: `U${i}` }));
test('el tablero empieza en 4 colores y crece si hay más gente', () => {
  for (const [n, arms] of [[1, 4], [2, 4], [4, 4], [5, 6], [6, 6], [7, 8], [8, 8]]) {
    const s = init(people(n)); assert.equal(s.arms, arms); assert.equal(s.players.length, arms); assert.equal(s.pieces.length, arms);
    assert.equal(new Set(s.players.map((p) => p.arm)).size, arms); assert.equal(new Set(s.players.map((p) => p.id)).size, arms);
  }
});
test('cambiar el tamaño conserva casa, avance, camino final y meta; se deshace y sobrevive al reinicio', () => {
  const s = init(people(2)); s.pieces[0] = [-1, 7, s.ring + 1, s.max]; const before = structuredClone([s.players, s.pieces, s.ring]);
  action(s, 'u0', { type: 'size', arms: 8 }); assert.equal(s.players.length, 8); assert.deepEqual(s.pieces[0], [-1, 7, s.ring + 1, s.max]);
  action(s, 'u1', { type: 'move', player: 7, piece: 0, to: 0 }); assert.equal(s.pieces[7][0], 0);
  assert.equal(init(people(2), true, s).arms, 8);
  action(s, 'u0', { type: 'undo' }); action(s, 'u0', { type: 'undo' }); assert.deepEqual([s.players, s.pieces, s.ring], before);
});
test('achicar deja las fichas dentro del circuito y rechaza tamaños inválidos', () => {
  const s = init(people(5)); action(s, 'u0', { type: 'size', arms: 8 }); s.pieces[0][0] = s.ring - 1; action(s, 'u0', { type: 'size', arms: 6 }); assert.equal(s.pieces[0][0], s.ring - 1);
  for (const arms of [4, 5, 10, '8', null]) assert.throws(() => action(s, 'u0', { type: 'size', arms }));
});
