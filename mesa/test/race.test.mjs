import assert from 'node:assert/strict';
import { test } from 'node:test';
import { action, init } from '../games/race.mjs';
import { layout } from '../public/race-mapa.js';
const people = (n) => Array.from({ length: n }, (_, i) => ({ id: `u${i}`, name: `U${i}` }));
test('el tablero empieza en 4 colores y crece si hay más gente', () => {
  for (const [n, arms] of Array.from({ length: 12 }, (_, i) => [i + 1, Math.max(4, i + 1)])) {
    const s = init(people(n)); assert.equal(s.arms, arms); assert.equal(s.players.length, arms); assert.equal(s.pieces.length, arms);
    assert.equal(new Set(s.players.map((p) => p.arm)).size, arms); assert.equal(new Set(s.players.map((p) => p.id)).size, arms); assert.equal(new Set(s.players.map((p) => p.name)).size, arms);
  }
  assert.throws(() => init(people(13)));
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
  for (const arms of [3, 4, 13, 4.5, '8', null]) assert.throws(() => action(s, 'u0', { type: 'size', arms })); // 4: son cinco personas
  const solo = init(people(1)); for (const arms of [3, 13, 4.5, '8', null]) assert.throws(() => action(solo, 'u0', { type: 'size', arms }));
});
test('todos los tamaños de 4 a 12 conservan el avance y el reinicio crece si hay más gente', () => {
  const s = init(people(2)); s.pieces[0] = [-1, 7, s.ring + 1, s.max];
  for (const arms of [5, 6, 7, 8, 9, 10, 11, 12, 4]) {
    action(s, 'u0', { type: 'size', arms }); assert.equal(s.players.length, arms); assert.equal(s.ring, arms * 9); assert.deepEqual(s.pieces[0], [-1, 7, s.ring + 1, s.max]);
  }
  action(s, 'u0', { type: 'size', arms: 7 }); assert.equal(init(people(2), true, s).arms, 7); assert.equal(init(people(9), true, s).arms, 9);
});
test('de 4 a 12 colores las casillas y las casas no se enciman y todo cabe en el tablero', () => {
  const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  for (let arms = 4; arms <= 12; arms++) {
    const map = layout(arms, 1); const cells = [...map.ring, ...map.lanes.flat()]; const homes = map.homes.map((home) => home.center);
    assert.equal(map.ring.length, arms * 9);
    cells.forEach((cell, i) => { for (const other of cells.slice(i + 1)) assert.ok(apart(cell, other) >= 99.9, `casillas encimadas con ${arms}`); });
    homes.forEach((home, i) => {
      for (const cell of cells) assert.ok(apart(home, cell) >= map.house + 44, `casa sobre una casilla con ${arms}`);
      for (const other of homes.slice(i + 1)) assert.ok(apart(home, other) >= 2 * map.house, `casas encimadas con ${arms}`);
    });
    const reach = arms === 4 ? ([x, y]) => Math.max(Math.abs(x), Math.abs(y)) : ([x, y]) => Math.hypot(x, y); // cuadrado o redondo
    for (const cell of cells) assert.ok(reach(cell) + 44 <= map.half, `casilla fuera con ${arms}`);
    for (const home of homes) assert.ok(reach(home) + map.house <= map.half, `casa fuera con ${arms}`);
  }
});
