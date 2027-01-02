import assert from 'node:assert/strict';
import { test } from 'node:test';
import { action, init } from '../games/race.mjs';
import { TRACKS, layout } from '../public/race-mapa.js';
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
test('en todas las pistas, de 4 a 12 colores, las casillas y las casas no se enciman y todo cabe en el tablero', () => {
  const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  for (const track of Object.keys(TRACKS)) for (let side = 3; side <= 7; side++) for (let arms = 4; arms <= 12; arms++) {
    const map = layout(arms, 1, side, track); const cells = [...map.ring, ...map.lanes.flat()]; const homes = map.homes.map((home) => home.center);
    assert.equal(map.ring.length, arms * (side * 2 + 1)); assert.equal(map.lanes[0].length, side - 1);
    cells.forEach((cell, i) => { for (const other of cells.slice(i + 1)) assert.ok(apart(cell, other) >= 99.9, `casillas encimadas en ${track} con ${arms} y ${side}`); });
    homes.forEach((home, i) => {
      for (const cell of cells) assert.ok(apart(home, cell) >= map.house + 44, `casa sobre una casilla en ${track} con ${arms} y ${side}`);
      for (const other of homes.slice(i + 1)) assert.ok(apart(home, other) >= 2 * map.house, `casas encimadas en ${track} con ${arms} y ${side}`);
    });
    for (const cell of cells) assert.ok(Math.hypot(...cell) >= map.inner + 22, `casilla sobre la meta en ${track} con ${arms} y ${side}`);
    for (const home of homes) assert.ok(Math.hypot(...home) >= map.inner - 22 + map.house, `casa sobre la meta en ${track} con ${arms} y ${side}`);
    const turning = map.ring.reduce((sum, [x, y], i) => { const [nx, ny] = map.ring[(i + 1) % map.ring.length]; return sum + x * ny - nx * y; }, 0); assert.ok(turning < 0, `va hacia la izquierda en ${track}`);
    assert.ok(map.ring[side * 2 + 1 + side + 1][0] > map.lanes[1][0][0] && map.homes[1].center[0] > 0, `la salida y la casa de abajo van a la derecha en ${track} con ${arms} y ${side}`);
    const reach = map.square ? ([x, y]) => Math.max(Math.abs(x), Math.abs(y)) : ([x, y]) => Math.hypot(x, y); // cuadrado o redondo
    for (const cell of cells) assert.ok(reach(cell) + 44 <= map.half, `casilla fuera en ${track} con ${arms} y ${side}`);
    for (const home of homes) assert.ok(reach(home) + map.house <= map.half, `casa fuera en ${track} con ${arms} y ${side}`);
  }
});
test('la ficha elegida la ve toda la sala y se suelta al mover, cambiar el tablero o irse', async () => {
  const { retire, view } = await import('../games/race.mjs'); const s = init(people(2)); const pick = (id, player, piece) => action(s, id, { type: 'pick', player, piece }); const seen = () => view(s, 'u1').picks;
  pick('u0', 2, 1); assert.deepEqual(seen(), { u0: { player: 2, piece: 1 } }); assert.equal(s.history.length, 0);
  action(s, 'u0', { type: 'move', player: 2, piece: 1, steps: 1 }); assert.ok(seen().u0); action(s, 'u0', { type: 'move', player: 2, piece: 1, to: 5 }); assert.deepEqual(seen(), {});
  pick('u0', 0, 0); pick('u0', null); assert.deepEqual(seen(), {}); pick('u0', 0, 0); pick('u1', 1, 0); retire(s, 'u0'); assert.deepEqual(Object.keys(seen()), ['u1']);
  action(s, 'u0', { type: 'size', arms: 9 }); assert.deepEqual(seen(), {}); pick('u0', 8, 0); action(s, 'u0', { type: 'undo' }); assert.deepEqual(seen(), {});
  for (const [player, piece] of [[9, 0], [-1, 0], ['0', 0], ['length', 0], [0, 4], [0, '1'], [undefined, 0]]) assert.throws(() => pick('u0', player, piece));
});
test('color propio en hex: el tuyo y los sin dueño; sobrevive al reinicio', async () => {
  const { view } = await import('../games/race.mjs'); const s = init(people(2)); const put = (player, color, id = 'u0') => action(s, id, { type: 'color', player, color }); const seen = () => view(s, 'u1').players.map((p) => p.color);
  put(0, '#FF00aa'); put(3, '#010203'); assert.deepEqual(seen(), ['#ff00aa', null, null, '#010203']); assert.equal(view(s, 'u0').players[3].name, '#010203'); assert.equal(view(s, 'u0').players[0].name, 'U0');
  assert.throws(() => put(1, '#ffffff'), /tu color/); for (const [player, color] of [[0, 'red'], [0, '#fff'], [0, '#12345g'], [0, 'url(x)'], [0, ['#ffffff']], [0, undefined], [9, '#ffffff'], ['0', '#ffffff'], [-1, '#ffffff']]) assert.throws(() => put(player, color));
  action(s, 'u0', { type: 'size', arms: 9 }); assert.equal(seen()[0], '#ff00aa'); assert.equal(view(init(people(2), true, s), 'u0').players[0].color, '#ff00aa'); put(0, null); assert.equal(seen()[0], null);
});

test('cada quien elige su figura; sobrevive al reinicio y no toca la ajena', async () => {
  const { view } = await import('../games/race.mjs'); const s = init(people(2)); const put = (player, figure, id = 'u0') => action(s, id, { type: 'figure', player, figure }); const seen = (state) => view(state, 'u1').players.map((p) => p.figure);
  assert.deepEqual(seen(s), [null, null, null, null]); put(0, 'casco'); assert.deepEqual(seen(s), ['casco', null, null, null]);
  assert.throws(() => put(1, 'gato'), /tu ficha/); assert.throws(() => put(2, 'compu'), /tu ficha/); assert.throws(() => put(0, 'dragon'), /disponibles/); assert.throws(() => put(99, 'gato'), /tu ficha/);
  assert.deepEqual(seen(init(people(2), true, s)), ['casco', null, null, null]); put(0, null); assert.equal(seen(s)[0], null);
});

test('cambiar de pista conserva todas las fichas, se deshace, sobrevive al reinicio y rechaza nombres raros', async () => {
  const { view } = await import('../games/race.mjs'); const s = init(people(2)); s.pieces[0] = [-1, 7, s.ring + 1, s.max]; const before = structuredClone(s.pieces);
  assert.equal(view(s, 'u0').track, 'cruz'); action(s, 'u1', { type: 'size', track: 'flor' }); assert.deepEqual([view(s, 'u0').track, s.pieces, s.arms, s.side], ['flor', before, 4, 4]);
  assert.equal(init(people(2), true, s).track, 'flor'); action(s, 'u0', { type: 'size', arms: 6 }); assert.equal(s.track, 'flor');
  action(s, 'u0', { type: 'undo' }); action(s, 'u0', { type: 'undo' }); assert.deepEqual([s.track, s.pieces, s.arms], ['cruz', before, 4]);
  for (const track of ['nada', 'toString', null, 1, ['flor']]) assert.throws(() => action(s, 'u0', { type: 'size', track }));
});
