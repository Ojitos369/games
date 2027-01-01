import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as trio from '../games/trio.mjs';
import * as pairs from '../games/pairs.mjs';
import * as paw from '../games/paw.mjs';
import * as pigs from '../games/pigs.mjs';
import * as race from '../games/race.mjs';
import { findLine } from '../public/marcas.js';
import { LAYOUTS, THEMES, places } from '../public/memorama.js';
import { emojiId, isAnimal } from '../public/fichas.js';
import { EMOJI_CATS } from '../public/emojis.js';
const people = (n) => Array.from({ length: n }, (_, i) => ({ id: `u${i}`, name: `U${i}` }));

test('emojis: todo el catálogo vale como ficha; texto, código o dos emojis no', () => {
  for (const [emoji] of EMOJI_CATS.flatMap((cat) => cat.emojis)) assert.ok(isAnimal(emojiId(emoji)), emoji);
  for (const emoji of ['👩🏽‍🚀', '🇲🇽', '🏴‍☠️', '1️⃣']) assert.ok(isAnimal(emojiId(emoji)), emoji);
  for (const bad of ['', 'a', '<b>', '🐶🐱', '🐶 ', '1', '🐶'.repeat(50)]) assert.equal(isAnimal(emojiId(bad)), false, bad); for (const bad of ['🐶', null, 7, {}]) assert.equal(isAnimal(bad), false);
  const list = people(2); const s = paw.init(list); paw.action(s, 'u0', { type: 'select_animal', animal: 'emoji:🦊' }, list); paw.action(s, 'u0', { type: 'place', spot: 2 }, list); assert.equal(s.pieces.find((p) => p.spot === 2).animal, 'emoji:🦊'); assert.equal(paw.init(list, true, s).selected.u0, 'emoji:🦊');
  const g = pigs.init(list); for (const p of list) pigs.action(g, p.id, { type: 'character', character: 'emoji:🐸' }, list); assert.equal(g.players[1].character, 'emoji:🐸');
  const r = race.init(list); race.action(r, 'u0', { type: 'figure', player: 0, figure: 'emoji:🚀' }); assert.equal(race.view(r, 'u1').players[0].figure, 'emoji:🚀');
});
test('gato: líneas en las cuatro direcciones sin dar la vuelta al borde', () => {
  const at = (size, cells) => { const board = Array(size * size).fill(null); for (const cell of cells) board[cell] = 'X'; return board; };
  for (const cells of [[6, 7, 8, 9], [1, 6, 11, 16], [0, 6, 12, 18], [4, 8, 12, 16]]) assert.deepEqual(findLine(at(5, cells), 5, 4), cells);
  for (const cells of [[3, 4, 5, 6], [13, 14, 15, 16], [3, 9, 15, 21]]) assert.equal(findLine(at(5, cells), 5, 4), null);
});
test('gato: de 1 a 8 personas, tablero a gusto y guiado con varias', () => {
  for (let n = 1; n <= 8; n++) { const s = trio.init(people(n), false); assert.equal(new Set(Object.values(s.symbols)).size, n); }
  const s = trio.init(people(3), false); trio.action(s, 'u0', { type: 'setup', size: 4, need: 3 }); for (const [id, index] of [['u0', 0], ['u1', 4], ['u2', 8], ['u0', 1], ['u1', 5], ['u2', 9], ['u0', 2]]) trio.action(s, id, { type: 'place', index });
  assert.equal(s.winner, 'X'); assert.deepEqual(s.line, [0, 1, 2]); assert.throws(() => trio.action(s, 'u1', { type: 'place', index: 3 })); trio.action(s, 'u1', { type: 'setup', size: 3, need: 3 }); trio.action(s, 'u0', { type: 'place', index: 0 }); assert.throws(() => trio.action(s, 'u1', { type: 'setup', size: 5, need: 3 }), /Termina/);
  for (const bad of [[2, 3], [9, 3], [4, 5], [4, 2], ['4', 3]]) assert.throws(() => trio.action(trio.init(people(1)), 'u0', { type: 'setup', size: bad[0], need: bad[1] }));
});
test('memorama: todos los temas y acomodos caben sin encimarse; no revela cartas cerradas', () => {
  for (const { id } of LAYOUTS) for (let count = 4; count <= 48; count += 2) { const { spots, width, depth } = places(id, count); assert.equal(spots.length, count);
    spots.forEach(([x, z], i) => { assert.ok(Math.abs(x) + 0.5 <= width / 2 + 1e-9 && Math.abs(z) + 0.5 <= depth / 2 + 1e-9); for (const [u, v] of spots.slice(i + 1)) assert.ok(Math.max(Math.abs(x - u), Math.abs(z - v)) >= 1 - 1e-9, `${id} ${count}`); }); }
  const s = pairs.init(people(3), false); for (const theme of THEMES) { const max = Math.min(24, theme.values.length); pairs.action(s, 'u0', { type: 'setup', pairs: max, theme: theme.id, layout: 'panal' }); assert.equal(s.cards.length, max * 2); assert.equal(new Set(s.cards.map((c) => c.value)).size, max); }
  assert.ok(pairs.view(s, 'u0').cards.every((card) => card.value === null)); assert.throws(() => pairs.action(s, 'u0', { type: 'setup', pairs: 9, theme: 'figuras', layout: 'cuadro' }));
  const again = pairs.init(people(1), true, s); assert.deepEqual([again.pairs, again.layout], [s.pairs, 'panal']);
});
test('memorama guiado con tres: quien se retira a media jugada no deja cartas abiertas', () => {
  const s = pairs.init(people(3), false); pairs.action(s, 'u0', { type: 'flip', index: 0 }); pairs.retire(s, 'u0'); assert.equal(s.turn, 'u1'); assert.equal(s.cards[0].open, false); assert.equal(s.first, null); pairs.action(s, 'u1', { type: 'flip', index: 0 }); pairs.retire(s, 'u2'); assert.deepEqual(s.winner, ['u1']);
});
test('no te enojes: brazos cortos y largos conservan casa y meta, y se deshacen', () => {
  const s = race.init(people(2)); s.pieces[0] = [-1, 7, s.ring + 2, s.max]; const before = structuredClone([s.side, s.ring, s.max, s.pieces]);
  for (const side of [3, 7, 5]) { race.action(s, 'u0', { type: 'size', side }); assert.equal(s.ring, 4 * (side * 2 + 1)); assert.equal(s.pieces[0][0], -1); assert.ok(s.pieces[0][2] >= s.ring && s.pieces[0][2] < s.max); assert.equal(s.pieces[0][3], s.max); }
  assert.equal(race.init(people(2), true, s).side, 5); for (let i = 0; i < 3; i++) race.action(s, 'u1', { type: 'undo' }); assert.deepEqual([s.side, s.ring, s.max, s.pieces[0][3]], [before[0], before[1], before[2], before[2]]); assert.deepEqual(s.pieces, before[3]); assert.throws(() => race.action(s, 'u0', { type: 'size', side: 8 }));
});
test('cerditos: cualquiera de los tableros, en libre y guiado', () => {
  const list = people(2); const free = paw.init(list); paw.action(free, 'u1', { type: 'board', board: 'flor' }, list); assert.equal(paw.view(free, 'u0').board, 'flor'); assert.equal(paw.init(list, true, free).board, 'flor');
  const guided = pigs.init(list); pigs.action(guided, 'u1', { type: 'board', board: 'granja' }, list); assert.equal(pigs.view(guided, 'u0').board, 'granja'); assert.throws(() => pigs.action(guided, 'u0', { type: 'board', board: 'x' }, list));
});
test('gato guiado: reabrir el tablero no deja el turno en quien se retiró', () => {
  const s = trio.init(people(3), false); trio.action(s, 'u0', { type: 'setup', size: 3, need: 3 }); for (const [id, index] of [['u0', 0], ['u1', 3], ['u2', 6], ['u0', 1], ['u1', 4], ['u2', 8], ['u0', 2]]) trio.action(s, id, { type: 'place', index });
  trio.retire(s, 'u0'); trio.action(s, 'u1', { type: 'setup', size: 4, need: 3 }); ['u1', 'u2', 'u1'].forEach((id, index) => trio.action(s, id, { type: 'place', index }));
  const two = trio.init(people(2), false); trio.retire(two, 'u0'); trio.action(two, 'u1', { type: 'setup', size: 4, need: 3 }); trio.action(two, 'u1', { type: 'place', index: 0 });
});
test('cerditos libre: deshacer una jugada respeta el tablero elegido después', () => {
  const list = people(2); const s = paw.init(list); paw.action(s, 'u0', { type: 'place', spot: 2 }, list); paw.action(s, 'u1', { type: 'board', board: 'flor' }, list); paw.action(s, 'u0', { type: 'undo' }, list); assert.equal(s.board, 'flor'); assert.ok(s.pieces.every((p) => p.spot !== 2));
});
test('memorama guiado: retirarse no gana, no traba la mesa siguiente ni deja barajar a media partida', () => {
  const flip = (s, id, value) => { for (const card of s.cards.filter((c) => c.value === value)) pairs.action(s, id, { type: 'flip', index: card.index }); };
  const s = pairs.init(people(3), false); pairs.action(s, 'u0', { type: 'setup', pairs: 4, theme: 'figuras', layout: 'cuadro' }); const values = [...new Set(s.cards.map((c) => c.value))];
  flip(s, 'u0', values[0]); flip(s, 'u0', values[1]); pairs.retire(s, 'u0'); flip(s, 'u1', values[2]); flip(s, 'u1', values[3]); assert.deepEqual(s.winner, ['u1']);
  pairs.retire(s, 'u1'); pairs.action(s, 'u2', { type: 'setup', pairs: 4, theme: 'figuras', layout: 'cuadro' }); assert.equal(s.turn, 'u2');
  const t = pairs.init(people(2), false); const other = t.cards.find((c) => c.value !== t.cards[0].value).index; pairs.action(t, 'u0', { type: 'flip', index: 0 }); pairs.action(t, 'u0', { type: 'flip', index: other }); pairs.action(t, 'u0', { type: 'continue' });
  assert.throws(() => pairs.action(t, 'u1', { type: 'setup', pairs: 4, theme: 'figuras', layout: 'cuadro' }), /Termina/); pairs.retire(t, 'u0'); pairs.action(t, 'u1', { type: 'setup', pairs: 4, theme: 'figuras', layout: 'cuadro' }); assert.equal(t.turn, 'u1');
});
<<<<<<< HEAD
test('no te enojes: más largo, más fichas; al acortar salen las menos avanzadas y se puede deshacer', () => {
  const s = race.init(people(2)); const sizes = () => [...new Set(s.pieces.map((list) => list.length))];
  for (const [side, count] of [[3, 4], [4, 4], [5, 5], [6, 6], [7, 7]]) { race.action(s, 'u0', { type: 'size', side }); assert.deepEqual(sizes(), [count]); assert.ok(race.view(s, 'u0').players.length === 4); }
  race.action(s, 'u0', { type: 'move', player: 0, piece: 6, to: 10 }); race.action(s, 'u0', { type: 'pick', player: 0, piece: 6 }); assert.throws(() => race.action(s, 'u0', { type: 'move', player: 0, piece: 7, to: 1 }));
  race.action(s, 'u1', { type: 'size', side: 4 }); assert.deepEqual(sizes(), [4]); assert.equal(s.pieces[0].filter((pos) => pos >= 0).length, 1); for (const pick of Object.values(race.view(s, 'u0').picks)) assert.ok(s.pieces[pick.player][pick.piece] !== undefined);
  race.action(s, 'u0', { type: 'undo' }); assert.deepEqual(sizes(), [7]); assert.equal(s.pieces[0][6], 10); assert.deepEqual(race.init(people(2), true, s).pieces[0], Array(7).fill(-1));
=======
test('gato: marca con emoji o modelo; guiado rechaza repetidas, también de quien se retiró', () => {
  const list = people(3); const s = trio.init(list, false);
  trio.action(s, 'u0', { type: 'mark', value: emojiId('🦊') }); trio.action(s, 'u1', { type: 'mark', value: 'gato' }); assert.deepEqual([s.symbols.u0, s.symbols.u1], [emojiId('🦊'), 'gato']);
  assert.throws(() => trio.action(s, 'u2', { type: 'mark', value: emojiId('🦊') }), /ya la usa/); trio.retire(s, 'u1'); assert.throws(() => trio.action(s, 'u2', { type: 'mark', value: 'gato' }), /ya la usa/);
});
test('gato guiado: cambiar la marca a media partida conserva línea y ganador', () => {
  const list = people(2); const s = trio.init(list, false); trio.action(s, 'u0', { type: 'setup', size: 3, need: 3 });
  for (const [id, index] of [['u0', 0], ['u1', 3], ['u0', 1], ['u1', 4], ['u0', 2]]) trio.action(s, id, { type: 'place', index });
  assert.equal(s.winner, 'X'); trio.action(s, 'u0', { type: 'mark', value: 'V' }); assert.equal(s.symbols.u0, 'V'); assert.equal(s.winner, 'V'); assert.deepEqual(s.line, [0, 1, 2]); assert.deepEqual(s.board.slice(0, 3), ['V', 'V', 'V']);
});
test('gato libre: la marca no toca el tablero, acepta repetidas y coloca modelos o emojis', () => {
  const list = people(2); const s = trio.init(list, true); trio.action(s, 'u0', { type: 'place', index: 0, value: 'X' });
  trio.action(s, 'u1', { type: 'mark', value: 'gato' }); trio.action(s, 'u0', { type: 'mark', value: 'gato' }); assert.deepEqual([s.symbols.u0, s.symbols.u1], ['gato', 'gato']); assert.equal(s.board[0], 'X');
  trio.action(s, 'u1', { type: 'place', index: 4, value: emojiId('🦊') }); assert.equal(s.board[4], emojiId('🦊'));
});
test('gato: reinicio conserva la marca sin duplicados aunque cambien las personas', () => {
  const s = trio.init(people(3), false); trio.action(s, 'u0', { type: 'mark', value: 'perro' });
  const t = trio.init([{ id: 'u0', name: 'U0' }, { id: 'x', name: 'X' }], false, s); assert.equal(t.symbols.u0, 'perro'); assert.notEqual(t.symbols.x, 'perro');
  const u = trio.init([{ id: 'x', name: 'X' }, { id: 'u0', name: 'U0' }], false, { symbols: { u0: 'X', x: 'X' } }); assert.notEqual(u.symbols.x, u.symbols.u0);
  for (let n = 1; n <= 8; n++) assert.equal(new Set(Object.values(trio.init(people(n), false, s).symbols)).size, n);
});
test('gato: valores inválidos de marca se rechazan', () => {
  const s = trio.init(people(1), false);
  for (const bad of ['toString', '__proto__', '', null, {}, 'hola', 'emoji:', 'emoji:🐶🐱']) assert.throws(() => trio.action(s, 'u0', { type: 'mark', value: bad }), undefined, String(bad));
  const f = trio.init(people(1), true); for (const bad of ['toString', '', null, {}, 'hola']) assert.throws(() => trio.action(f, 'u0', { type: 'place', index: 0, value: bad }), undefined, String(bad));
>>>>>>> cambio/gato
});
