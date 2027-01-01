import test from 'node:test';
import assert from 'node:assert/strict';
import * as trio from '../games/trio.mjs';
import { action, init, view } from '../games/pairs.mjs';

const solo = [{ id: 'a', name: 'Ana' }];
const setup = { type: 'setup', pairs: 2, theme: 'figuras', layout: 'cuadro' };

test('Memorama individual cuenta cada segundo giro válido y reinicia al repartir', () => {
  const s = init(solo, false);
  const play = (a) => action(s, 'a', a);
  const flip = (index) => play({ type: 'flip', index });
  const attempts = () => view(s, 'a').attempts;
  play(setup);
  const groups = Object.values(Object.groupBy(s.cards, (card) => card.value));
  flip(0);
  assert.throws(() => flip(0));
  assert.equal(attempts(), 0);
  flip(groups[1][0].index);
  assert.equal(attempts(), 1);
  play({ type: 'continue' });
  assert.equal(attempts(), 1);
  for (const group of groups) for (const card of group) flip(card.index);
  assert.equal(s.finished, true);
  assert.equal(attempts(), 3);
  play(setup);
  assert.equal(attempts(), 0);
});

test('Memorama libre y multijugador conservan su puntuación sin contar intentos individuales', () => {
  for (const s of [init(solo), init([...solo, { id: 'b', name: 'Beto' }], false)]) {
    for (const index of [0, 1]) action(s, 'a', { type: 'flip', index });
    assert.equal(s.attempts, 0);
  }
});

test('De una a ocho personas completan Gato y Memorama guiados respetando turnos', () => {
  for (let count = 1; count <= 8; count++) {
    const players = Array.from({ length: count }, (_, i) => ({ id: String(i), name: `Persona ${i + 1}` }));
    const g = trio.init(players, false);
    trio.action(g, '0', { type: 'setup', size: 8, need: 8 });
    for (let col = 0; col < 8 && !g.finished; col++) {
      for (let row = 0; row < count && !g.finished; row++) {
        trio.action(g, String(row), { type: 'place', index: row * 8 + col });
      }
    }
    assert.deepEqual(g.line, [0, 1, 2, 3, 4, 5, 6, 7]);
    assert.equal(g.winner, 'X');

    const s = init(players, false);
    action(s, '0', { ...setup, pairs: 8, layout: 'piramide' });
    const groups = Object.values(Object.groupBy(s.cards, (card) => card.value));
    for (const { id } of players) {
      for (const group of groups.slice(0, 2)) action(s, id, { type: 'flip', index: group[0].index });
      action(s, id, { type: 'continue' });
    }
    for (const group of groups) for (const card of group) action(s, '0', { type: 'flip', index: card.index });
    assert.equal(s.finished, true);
    assert.deepEqual(s.winner, ['0']);
    assert.equal(s.players[0].pairs, 8);
  }
});
