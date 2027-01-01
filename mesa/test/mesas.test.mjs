import test from 'node:test';
import assert from 'node:assert/strict';
import * as trio from '../games/trio.mjs';
import { action, init, retire as retirePairs, view } from '../games/pairs.mjs';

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
  assert.equal(s.started, true);
  assert.throws(() => play(setup), /Termina la partida/);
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

test('Memorama multijugador bloquea configurar desde el primer giro hasta terminar', () => {
  const s = init([...solo, { id: 'b', name: 'Beto' }], false);
  play(s, 'a', { type: 'flip', index: 0 });
  assert.equal(s.started, true);
  assert.throws(() => play(s, 'a', setup), /Termina la partida/);
  const groups = Object.values(Object.groupBy(s.cards, (card) => card.value));
  play(s, 'a', { type: 'flip', index: groups.find((group) => group[0].index !== 0)[0].index });
  play(s, 'a', { type: 'continue' });
  assert.throws(() => play(s, 'b', setup), /Termina la partida/);
  for (const group of groups) {
    const first = group.find((card) => !card.found);
    if (!first) continue;
    play(s, s.turn, { type: 'flip', index: first.index });
    const second = group.find((card) => card.index !== first.index && !card.found);
    play(s, s.turn, { type: 'flip', index: second.index });
  }
  assert.equal(s.finished, true);
  play(s, 'a', setup);
  assert.equal(s.started, false);
});

function play(s, id, a) { return action(s, id, a); }

test('Los retiros guiados quedan registrados aunque la partida ya terminó y no alteran el resultado', () => {
  const g = trio.init([{ id: 'a', name: 'Ana' }, { id: 'b', name: 'Beto' }], false);
  trio.action(g, 'a', { type: 'place', index: 0 });
  trio.action(g, 'b', { type: 'place', index: 1 });
  trio.action(g, 'a', { type: 'place', index: 4 });
  trio.action(g, 'b', { type: 'place', index: 2 });
  trio.action(g, 'a', { type: 'place', index: 8 });
  const result = { winner: g.winner, line: [...g.line] };
  trio.retire(g, 'a');
  assert.deepEqual(g.out, ['a']);
  assert.equal(g.winner, result.winner);
  assert.deepEqual(g.line, result.line);
  trio.action(g, 'b', { type: 'setup', size: 3, need: 3 });
  assert.equal(g.turn, 'b');
  assert.deepEqual(g.out, ['a']);
});

test('Memorama al abandonar cierra cartas pendientes, fija ganador y conserva el resultado final', () => {
  const s = init([{ id: 'a', name: 'Ana' }, { id: 'b', name: 'Beto' }], false);
  action(s, 'a', { type: 'flip', index: 0 });
  assert.equal(s.cards[0].open, true);
  retirePairs(s, 'a');
  assert.equal(s.cards[0].open, false);
  assert.equal(s.first, null);
  assert.deepEqual(s.winner, ['b']);
  retirePairs(s, 'b');
  assert.deepEqual(s.out, ['a', 'b']);
  assert.deepEqual(s.winner, ['b']);
});

test('Memorama guiado conserva la jugada pendiente si se retira alguien fuera de turno', () => {
  const players = [{ id: 'a', name: 'Ana' }, { id: 'b', name: 'Beto' }, { id: 'c', name: 'Cata' }];
  const s = init(players, false);
  action(s, 'a', { type: 'flip', index: 0 });
  retirePairs(s, 'c');
  assert.equal(s.turn, 'a');
  assert.equal(s.first, 0);
  assert.equal(s.cards[0].open, true);
  assert.deepEqual(s.mismatch, []);

  const mismatch = init(players, false);
  const second = mismatch.cards.find((card) => card.index !== 0 && card.value !== mismatch.cards[0].value).index;
  action(mismatch, 'a', { type: 'flip', index: 0 });
  action(mismatch, 'a', { type: 'flip', index: second });
  assert.deepEqual(mismatch.mismatch, [0, second]);
  retirePairs(mismatch, 'c');
  assert.equal(mismatch.turn, 'a');
  assert.deepEqual(mismatch.mismatch, [0, second]);
  assert.equal(mismatch.cards[0].open, true);
  assert.equal(mismatch.cards[second].open, true);
  action(mismatch, 'a', { type: 'continue' });
  assert.equal(mismatch.turn, 'b');
  assert.deepEqual(mismatch.mismatch, []);
  assert.equal(mismatch.cards[0].open, false);
  assert.equal(mismatch.cards[second].open, false);
});

test('Ocultar todas ignora retiradas y los índices inválidos no mutan cartas', () => {
  const s = init(solo);
  action(s, 'a', { type: 'flip', index: 0 });
  action(s, 'a', { type: 'remove', index: 1 });
  action(s, 'a', { type: 'hide' });
  assert.equal(s.cards[0].open, false);
  action(s, 'a', { type: 'flip', index: 0 });
  assert.throws(() => action(s, 'a', { type: 'hide', indices: [0, 1] }), /Carta no válida/);
  assert.equal(s.cards[0].open, true);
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
