import assert from 'node:assert/strict';
import { test } from 'node:test';
import { action, init, view } from '../games/colors.mjs';
const players = [{ id: 'a', name: 'ANA' }, { id: 'b', name: 'BETO' }, { id: 'c', name: 'CARLA' }];
const last = (free, card) => { const s = init(players, free); s.hands.a = [{ id: 'x', color: 'rojo', label: 'x', ...card }]; s.color = 'rojo'; action(s, 'a', { type: 'play', cardId: 'x' }, players); return s; };
for (const free of [true, false]) test(`sin cartas gana y termina (${free ? 'libre' : 'guiado'})`, () => {
  for (const card of [{ kind: 'number', value: 3 }, { kind: 'salta' }, { kind: 'cambia', color: null }]) {
    const s = last(free, card); assert.equal(s.winner, 'a'); assert.equal(s.pending, null); assert.deepEqual(view(s, 'b').hands, { a: 0, b: 7, c: 7 });
    for (const type of ['draw', 'pass', 'reshuffle']) assert.throws(() => action(s, 'b', { type }, players), /terminó/);
  }
  const s = last(free, { kind: 'roba2' }); assert.equal(s.winner, null); action(s, 'a', { type: 'effect' }, players); assert.equal(s.winner, 'a'); assert.equal(s.hands.b.length, 9);
});
test('en libre deshacer la última carta reanuda la partida', () => {
  const s = last(true, { kind: 'number', value: 3 }); action(s, 'b', { type: 'undo' }, players); assert.equal(s.winner, null); assert.equal(s.status, 'jugando'); assert.equal(s.hands.a.length, 1); action(s, 'b', { type: 'draw' }, players);
});
