import test from 'node:test';
import assert from 'node:assert/strict';
import { action, init, view } from '../games/pairs.mjs';
import { ORIGINALS } from '../public/mazos-guardados.js';
import { LAYOUTS, THEMES, places } from '../public/memorama.js';

const people = [{ id: 'a', name: 'Ana' }, { id: 'b', name: 'Beto' }];
const names = (n) => Array.from({ length: n }, (_, i) => ({ name: `Persona ${i + 1}`, image: '' }));
const base = { name: 'Originales', cards: ORIGINALS.map(([name, image]) => ({ name, image })) };
const pick = (s, extra) => action(s, 'a', { type: 'setup', pairs: 2, theme: 'mazo', layout: 'cuadro', ...extra });
/** Voltea parejas hasta terminar; el turno sigue a quien acierta. */
function solve(s) {
  for (let guard = 0; !s.finished && guard < 100; guard++) {
    const groups = {};
    for (const card of s.cards) if (!card.found) (groups[card.value] ||= []).push(card.index);
    const [first, second] = Object.values(groups)[0]; const id = s.turn;
    action(s, id, { type: 'flip', index: first }); action(s, id, { type: 'flip', index: second });
  }
}

test('catálogo base: reparte cartas del catálogo y no de los temas', () => {
  const s = init(people, false); pick(s, { deck: base, pairs: 8 });
  assert.equal(s.catalog.name, 'Originales'); assert.equal(s.deck.length, 8); assert.equal(s.cards.length, 16);
  assert.deepEqual(new Set(s.cards.map((card) => card.value)), new Set(s.deck.map((_, i) => `#${i}`)));
  assert.ok(s.deck.every((card) => ORIGINALS.some(([name]) => name === card.name)));
});

test('catálogo de solo nombres: cartas sin imagen', () => {
  const s = init(people, false); pick(s, { deck: { name: 'Amigos', cards: names(5) }, pairs: 5 });
  assert.equal(s.deck.length, 5); assert.ok(s.deck.every((card) => card.image === ''));
});

test('view no revela cartas tapadas ni el catálogo completo', () => {
  const s = init(people, false); pick(s, { deck: { name: 'Amigos', cards: names(6) }, pairs: 3 });
  action(s, 'a', { type: 'flip', index: 0 });
  const v = view(s, 'b'); const text = JSON.stringify(v);
  assert.ok(v.cards.filter((card) => !card.open && !card.found).every((card) => card.value === null));
  assert.equal(v.cards[0].value, s.cards[0].value);
  assert.deepEqual(v.catalog, { name: 'Amigos', size: 6 });
  assert.equal(v.deck.length, 3);
  const unused = names(6).filter((card) => !v.deck.some((inPlay) => inPlay.name === card.name));
  assert.equal(unused.length, 3);
  for (const card of unused) assert.equal(text.includes(card.name), false, `filtra ${card.name}`);
});

test('la mesa crece con el catálogo: de 2 parejas al catálogo o tema completo', () => {
  const s = init(people, false);
  assert.throws(() => pick(s, { deck: { name: 'Amigos', cards: names(6) }, pairs: 1 }), /no es válido/);
  assert.throws(() => pick(s, { deck: { name: 'Amigos', cards: names(6) }, pairs: 7 }), /no es válido/);
  assert.throws(() => pick(s, { deck: { name: 'Grande', cards: names(65) }, pairs: 64 }), /entre 2 y 64/);
  pick(s, { deck: { name: 'Grande', cards: names(64) }, pairs: 64 }); assert.equal(s.cards.length, 128);
  assert.throws(() => pick(s, { pairs: 65 }), /no es válido/);
  for (const theme of THEMES) { const pairs = theme.values.length; action(s, 'a', { type: 'setup', pairs, theme: theme.id, layout: 'cuadro' }); assert.equal(new Set(s.cards.map((card) => card.value)).size, pairs); }
});

test('reinicio conserva el catálogo', () => {
  const s = init(people, false); pick(s, { deck: { name: 'Amigos', cards: names(6) }, pairs: 4 });
  const again = init(people, false, s);
  assert.equal(again.catalog.name, 'Amigos'); assert.equal(again.theme, 'mazo'); assert.equal(again.pairs, 4); assert.equal(again.deck.length, 4);
});

test('catálogo inválido se rechaza sin alterar el estado', () => {
  const s = init(people, false); action(s, 'a', { type: 'setup', pairs: 2, theme: 'figuras', layout: 'cuadro' });
  const before = JSON.stringify(s);
  const bad = [
    { name: '   ', cards: names(4) },
    { name: 'Repetido', cards: [{ name: 'Ana', image: '' }, { name: 'ana', image: '' }] },
    { name: 'Foto', cards: [{ name: 'F1', image: 'data:image/png;base64,AAA' }, { name: 'F2', image: '' }] },
    { name: 'Corto', cards: [{ name: 'Solo', image: '' }] },
    { name: 'Roto', cards: 'no es lista' },
  ];
  for (const deck of bad) assert.throws(() => pick(s, { deck, pairs: 2 }));
  assert.throws(() => pick(init(people, false), { pairs: 2 }), /no es válido/);
  assert.equal(JSON.stringify(s), before);
});

test('cambio de catálogo a tema normal y de vuelta', () => {
  const s = init(people, false); pick(s, { deck: { name: 'Amigos', cards: names(4) }, pairs: 4 });
  action(s, 'a', { type: 'setup', pairs: 4, theme: 'figuras', layout: 'panal' });
  assert.equal(s.catalog, null); assert.equal(s.deck, null);
  assert.ok(s.cards.every((card) => /^[A-H]$/.test(card.value)));
  assert.throws(() => pick(s, { pairs: 2 }), /no es válido/);
  pick(s, { deck: { name: 'Otros', cards: names(3) }, pairs: 3 });
  assert.equal(s.catalog.name, 'Otros'); assert.equal(s.cards.length, 6);
});

test('partida guiada completa con catálogo', () => {
  const s = init(people, false); pick(s, { deck: { name: 'Amigos', cards: names(3) }, pairs: 3 });
  solve(s);
  assert.equal(s.finished, true); assert.deepEqual(s.winner, ['a']);
  assert.equal(s.players.reduce((sum, p) => sum + p.pairs, 0), 3);
  assert.equal(view(s, 'b').deck.length, 3);
});

test('el acomodo sigue la proporción de la pantalla sin perder ni encimar cartas', () => {
  const tall = places('cuadro', 16, 0.5); const wide = places('cuadro', 16, 2);
  assert.ok(tall.depth > tall.width); assert.ok(wide.width > wide.depth);
  for (const { id } of LAYOUTS) for (const ratio of [0.3, 0.55, 1, 1.5, 2.2]) for (let count = 4; count <= 128; count += 2) {
    const { spots } = places(id, count, ratio); assert.equal(spots.length, count);
    spots.forEach(([x, z], i) => spots.slice(i + 1).forEach(([u, v]) => assert.ok(Math.abs(x - u) >= 0.999 || Math.abs(z - v) >= 0.999 || id === 'circulo', `${id} ${count} ${ratio}`)));
  }
});
