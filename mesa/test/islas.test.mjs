import test from 'node:test';
import assert from 'node:assert/strict';
import { init, action, view } from '../games/islas.mjs';

const people = [{ id: 'a', name: 'Ana' }, { id: 'b', name: 'Beto' }];
test('inicia Islas entre 1 y 8 y oculta recursos ajenos', () => {
  const s = init(people, true); const mine = view(s, 'a');
  assert.equal(s.islands.length, 7); assert.equal(mine.players[0].resources.grano, 1); assert.equal(mine.players[1].resources, null); assert.equal(mine.players[1].resourceCount, 4);
});
test('dados producen en islas propias y construir puntúa', () => {
  const s = init(people, true); s.islands[0].owner = 'a'; s.islands[0].level = 1; s.players[0].resources.metal = 2; s.players[0].resources.madera = 2;
  const random = Math.random; Math.random = () => 0.05;
  try { action(s, 'b', { type: 'roll' }); } finally { Math.random = random; }
  assert.equal(s.dice, 1); assert.equal(s.players[0].resources.grano, 3);
  action(s, 'a', { type: 'build', kind: 'island', island: 1 }); assert.equal(s.islands[1].owner, 'a'); assert.equal(s.players[0].points, 2);
});
test('rutas requieren isla propia, mercado y transferencia validan', () => {
  const s = init(people, true); assert.throws(() => action(s, 'a', { type: 'build', kind: 'route', route: 0 }), /junto/);
  s.islands[0].owner = 'a'; s.players[0].resources.grano = 4; s.players[0].resources.madera = 4; s.players[0].resources.metal = 2; action(s, 'a', { type: 'build', kind: 'route', route: 0 }); assert.equal(s.routes[0].owner, 'a'); assert.throws(() => action(s, 'a', { type: 'build', kind: 'route', route: 0 }), /due/);
  action(s, 'a', { type: 'trade', give: 'grano', get: 'metal', amount: 3 }); assert.equal(s.players[0].resources.metal, 3);
  action(s, 'a', { type: 'transfer', to: 'b', resource: 'madera', amount: 1 }); assert.equal(s.players[1].resources.madera, 2); assert.throws(() => action(s, 'a', { type: 'transfer', to: 'a', resource: 'madera', amount: 1 }), /no válida/);
});
