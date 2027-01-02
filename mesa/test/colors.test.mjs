import assert from 'node:assert/strict';
import { test } from 'node:test';
import { action, init, retire, view } from '../games/colors.mjs';
import { normalize, sizeOf } from '../public/mazos.js';
const P = [{ id: 'a', name: 'ANA' }, { id: 'b', name: 'BETO' }, { id: 'c', name: 'CARLA' }]; let n = 0;
const card = (kind, color = null, value) => ({ id: `t${n++}`, claro: { kind, color, value, label: kind } });
const game = (hands, { free = false, players = P, config = {} } = {}) => { const s = init(players, free, undefined, config); Object.assign(s, { turn: 0, direction: 1, pending: null, chain: null, color: 'rojo', discard: [card('number', 'rojo', 5)] }); s.hands = Object.fromEntries(players.map(({ id }) => [id, [...(hands[id] || []), card('number', 'verde', 1), card('number', 'verde', 2)]])); return s; };
const go = (s, id, a, players = P) => action(s, id, a, players); const put = (s, id, c, players) => go(s, id, { type: 'play', cardId: c.id }, players); const sizes = (s) => P.map(({ id }) => s.hands[id].length);
const all = (s) => [...s.deck, ...s.discard, ...Object.values(s.hands).flat()];

test('por defecto son dos barajas completas de 112', () => {
  const s = init(P); const cards = all(s); assert.equal(cards.length, 224); assert.equal(new Set(cards.map((c) => c.id)).size, 224); const count = (kind, value) => cards.filter((c) => c.claro.kind === kind && (value === undefined || c.claro.value === value)).length;
  assert.deepEqual([count('number', 0), count('number', 7), count('mas2'), count('reversa'), count('salta'), count('comodin'), count('comodin4'), count('comodin2'), count('cambiomano'), count('saltatodos')], [8, 16, 16, 16, 16, 8, 8, 6, 2, 0]);
});
test('el mazo elegido se respeta, se valida y sobrevive al reinicio', () => {
  const config = { decks: 1, chain: false, traps: { claro: { mas2: 0, comodin4: 12, saltatodos: 5, reversa: -3, salta: 'x', comodin: 999 } } }; const s = init(P, true, undefined, config); const count = (kind) => all(s).filter((c) => c.claro.kind === kind).length;
  assert.deepEqual(['mas2', 'comodin4', 'saltatodos', 'reversa', 'salta', 'comodin'].map(count), [0, 12, 5, 8, 8, 4]); assert.equal(all(s).length, sizeOf('colors', normalize('colors', config)));
  assert.deepEqual(init(P, true, s).config, s.config); assert.equal(init(P, true, s, { decks: 3 }).config.decks, 3); for (const bad of [null, 7, 'x', [], { decks: 1e9 }, { traps: { claro: null } }]) assert.equal(init(P, true, undefined, bad).config.decks, 2);
});
test('encadenar +2 con +4 y comer todo junto', () => {
  const a = card('mas2', 'rojo'); const b = card('comodin4'); const c = card('mas2', 'azul'); const s = game({ a: [a], b: [b], c: [c] }); put(s, 'a', a); assert.deepEqual([s.turn, s.chain.n], [1, 2]);
  assert.throws(() => put(s, 'b', s.hands.b.at(-1))); assert.throws(() => go(s, 'b', { type: 'pass' })); assert.deepEqual(view(s, 'b').playable, [b.id]); put(s, 'b', b); go(s, 'b', { type: 'effect', color: 'verde' }); assert.deepEqual([s.turn, s.chain.n, s.chain.dare], [2, 6, null]);
  put(s, 'c', c); assert.deepEqual([s.turn, s.chain.n, s.color], [0, 8, 'azul']); go(s, 'a', { type: 'draw' }); assert.deepEqual([sizes(s), s.turn, s.chain], [[10, 2, 2], 1, null]);
});
test('sin encadenar, el +2 se come al momento', () => { const a = card('mas2', 'rojo'); const s = game({ a: [a], b: [card('mas2', 'rojo')] }, { config: { chain: false } }); put(s, 'a', a); assert.deepEqual([sizes(s), s.turn], [[2, 5, 2], 2]); });
test('comodín +4: retar con razón y sin razón', () => {
  for (const [extra, expected, turn] of [[[], [2, 8, 2], 2], [[card('number', 'rojo', 1)], [7, 2, 2], 1]]) { const w = card('comodin4'); const s = game({ a: [w, ...extra] }); put(s, 'a', w); go(s, 'a', { type: 'effect', color: 'azul' }); assert.equal(JSON.stringify(view(s, 'b')).includes('guilty'), false); assert.throws(() => go(s, 'c', { type: 'challenge' })); go(s, 'b', { type: 'challenge' }); assert.deepEqual([sizes(s), s.turn], [expected, turn]); }
});
test('cambio de mano: se elige con quién y luego el color; entre dos es directo', () => {
  const w = card('cambiomano'); const s = game({ a: [w], c: [card('salta', 'azul')] }); const [mine, theirs] = [s.hands.a.slice(1), s.hands.c]; put(s, 'a', w); assert.throws(() => go(s, 'b', { type: 'swap', playerId: 'c' })); assert.throws(() => go(s, 'a', { type: 'swap', playerId: 'a' }));
  go(s, 'a', { type: 'swap', playerId: 'c' }); assert.deepEqual([s.hands.a, s.hands.c], [theirs, mine]); go(s, 'a', { type: 'effect', color: 'azul' }); assert.deepEqual([s.turn, s.color], [1, 'azul']);
  const two = P.slice(0, 2); const v = card('cambiomano'); const t = game({ a: [v], b: [card('salta', 'azul')] }, { players: two }); put(t, 'a', v, two); assert.equal(t.hands.a.length, 3); assert.equal(t.pending.kind, 'color');
});
for (const free of [true, false]) test(`sin cartas gana y termina (${free ? 'libre' : 'guiado'})`, () => {
  for (const [kind, color, value, eaten] of [['number', 'rojo', 3, 0], ['salta', 'rojo', undefined, 0], ['comodin', null, undefined, 0], ['cambiomano', null, undefined, 0], ['mas2', 'rojo', undefined, 2], ['comodin4', null, undefined, 4]]) {
    const c = card(kind, color, value); const s = game({}, { free }); s.hands.a = [c]; put(s, 'a', c); assert.equal(s.winner, 'a'); assert.deepEqual(sizes(s), [0, 2 + eaten, 2]); for (const type of ['draw', 'pass', 'reshuffle', 'uno']) assert.throws(() => go(s, 'b', { type }), /terminó/);
    if (free) { go(s, 'b', { type: 'undo' }); assert.deepEqual([s.winner, sizes(s)], [null, [1, 2, 2]]); }
  }
});
test('si se va quien iba a comer, la cadena se cae y el turno sigue', () => { const a = card('mas2', 'rojo'); const s = game({ a: [a] }); put(s, 'a', a); retire(s, 'b', P); assert.deepEqual([s.chain, s.turn], [null, 2]); });
test('deshacer o retirarse nunca deja la partida esperando a quien ya no juega', () => {
  let s = game({}, { free: true }); s.pending = { kind: 'color', by: 'a', then: 'stay' }; go(s, 'a', { type: 'effect', color: 'azul' }); retire(s, 'a', P); go(s, 'b', { type: 'undo' }); assert.deepEqual([s.pending, s.turn], [null, 1]); go(s, 'b', { type: 'draw' });
  const w = card('comodin4'); s = game({ a: [w, card('number', 'rojo', 1)] }, { free: true }); put(s, 'a', w); go(s, 'a', { type: 'effect', color: 'azul' }); go(s, 'b', { type: 'draw' }); retire(s, 'a', P); go(s, 'c', { type: 'undo' }); assert.equal(s.chain.dare, null); assert.throws(() => go(s, 'b', { type: 'challenge' })); go(s, 'b', { type: 'draw' });
  const m = card('cambiomano'); s = game({ a: [m] }, { free: true }); put(s, 'a', m); retire(s, 'b', P); retire(s, 'c', P); go(s, 'a', { type: 'effect', color: 'azul' }); assert.deepEqual([s.pending, s.turn], [null, 0]);
});
test('libre: la vista deja pasar solo a quien ya comió; deshacer y «Terminar turno» siguen valiendo', () => {
  const s = game({ b: [card('number', 'rojo', 3)] }, { free: true }); const can = () => P.map(({ id }) => view(s, id).canPass); assert.deepEqual(can(), [false, false, false]);
  go(s, 'a', { type: 'draw' }); assert.deepEqual(can(), [true, false, false]); go(s, 'a', { type: 'undo' }); assert.deepEqual(can(), [false, false, false]);
  go(s, 'a', { type: 'draw' }); go(s, 'a', { type: 'pass' }); assert.deepEqual([can(), s.turn], [[false, false, false], 1]);
  go(s, 'b', { type: 'draw' }); put(s, 'b', s.hands.b[0]); assert.deepEqual([can(), s.turn], [[false, false, false], 2]); go(s, 'c', { type: 'pass' }); assert.equal(s.turn, 0); // el servidor pasa sin comer
  s.chain = { n: 2, hunts: 0, dare: null }; go(s, 'a', { type: 'draw' }); assert.equal(s.turn, 1); assert.deepEqual(can(), [false, false, false]); // comer un castigo ya termina el turno
  s.deck = []; s.discard = s.discard.slice(-1); assert.deepEqual(can(), [true, true, true]); // no hay nada que comer
});
