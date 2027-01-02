import assert from 'node:assert/strict';
import { test } from 'node:test';
import { action, init, retire, view } from '../games/faces.mjs';
const P = [{ id: 'a', name: 'ANA' }, { id: 'b', name: 'BETO' }];
const JPEG = 'data:image/jpeg;base64,/9j/AAAA';
const deck = (s, cards) => action(s, 'a', { type: 'deck', cards }, P);
const pair = (image) => [{ name: 'Uno', image }, { name: 'Dos' }];

test('sin imagen, emoji o JPEG', () => {
  for (const image of [undefined, '', '🍳', '⭐', '🗝️', '👨‍👩‍👧‍👦', '🇲🇽', '👍🏽', JPEG]) {
    const s = deck(init(P), pair(image));
    assert.deepEqual(s.deck.map((card) => card.image), [image ?? '', '']);
  }
});
test('rechaza texto, HTML, URL y otros formatos como imagen', () => {
  for (const image of ['hola', 'A', '123', '<img src=x>', 'https://x.test/a.jpg', 'javascript:alert(1)', 'data:image/png;base64,iVBOR', 'data:image/svg+xml,<svg/>', '🍳x', ' ', '🍳'.repeat(9), 7, {}, `${JPEG}${'A'.repeat(80_000)}`]) {
    assert.throws(() => deck(init(P), pair(image)), /emoji o una foto/, String(image).slice(0, 30));
  }
});
test('de 2 a 64 cartas con nombres distintos', () => {
  const many = (n) => Array.from({ length: n }, (_, i) => ({ name: `Carta ${i}` }));
  assert.equal(deck(init(P), many(64)).deck.length, 64);
  for (const bad of [many(1), many(65), null, [{ name: 'Olla' }, { name: ' olla ' }], [{ name: 'Olla' }, { name: '  ' }]]) assert.throws(() => deck(init(P), bad));
  assert.equal(deck(init(P), [{ name: 'x'.repeat(60) }, { name: 'y' }]).deck[0].name.length, 40);
  const heavy = many(40).map((card) => ({ ...card, image: `data:image/jpeg;base64,/9j/${'A'.repeat(60_000)}` })); assert.throws(() => deck(init(P), heavy), /pesan demasiado/);
  assert.throws(() => action(init(P), 'b', { type: 'deck', cards: many(2) }, P), /Solo quien creó/);
});
test('una ronda completa con un mazo de solo nombres', () => {
  const s = deck(init(P, false), [{ name: 'Cuchara' }, { name: 'Sartén' }, { name: 'Colador' }]);
  action(s, 'a', { type: 'begin' }, P);
  const target = view(s, 'b').secret; assert.ok(target);
  action(s, 'a', { type: 'ask', text: '¿Es de metal?' }, P);
  action(s, 'b', { type: 'answer', questionId: view(s, 'b').question.id, answer: 'Sí' }, P);
  action(s, 'b', { type: 'guess', cardId: s.deck.find((card) => card.id !== s.secret.a).id }, P);
  action(s, 'a', { type: 'guess', cardId: target }, P);
  assert.equal(s.phase, 'won'); assert.equal(s.winner.id, 'a'); assert.equal(s.winner.card.image, '');
});
test('reiniciar conserva el mazo elegido y los mazos iniciales son válidos', async () => {
  const { DECKS } = await import('../public/temas.js'); const { checkDeck } = await import('../public/mazos-guardados.js'); assert.equal(DECKS.length, 4);
  const people = [{ id: 'a', name: 'ANA' }, { id: 'b', name: 'BETO' }];
  for (const { cards } of DECKS) { const deck = checkDeck(cards.map(([name, image]) => ({ name, image }))); assert.equal(deck.length, 24); const s = init(people, true); action(s, 'a', { type: 'deck', cards: deck }, people); assert.equal(init(people, true, s).deck[0].name, cards[0][0]); }
});
test('cada rival tiene su propio descarte', () => {
  const T = [...P, { id: 'z', name: 'Zoe' }]; const s = init(T, true); action(s, T[0].id, { type: 'begin' }, T); const [me, one, two] = T.map(({ id }) => id); const [x, y] = s.deck.map(({ id }) => id);
  const drop = (rivalId, cardId) => action(s, me, { type: 'discard', rivalId, cardId }, T); drop(one, x); drop(one, y); drop(two, y); assert.deepEqual(view(s, me).discarded, { [one]: [x, y], [two]: [y] }); assert.deepEqual(view(s, one).discarded, {});
  drop(one, y); assert.deepEqual(view(s, me).discarded, { [one]: [x], [two]: [y] }); for (const bad of [me, 'nadie', '__proto__', undefined]) assert.throws(() => drop(bad, x), /Elige un rival/);
  const g = init(T, false); action(g, me, { type: 'begin' }, T); action(g, me, { type: 'discard', cardId: x }, T); assert.deepEqual(view(g, me).discarded, { [one]: [x] });
});
test('levantar todo el tablero de un rival y recuperarlo', () => {
  const s = init(P, true); action(s, 'a', { type: 'begin' }, P); const [x, y] = s.deck.map(({ id }) => id); const put = (cards, rivalId = 'b') => action(s, 'a', { type: 'discards', rivalId, cards }, P);
  put([x, y, x]); assert.deepEqual(view(s, 'a').discarded, { b: [x, y] }); put([]); assert.deepEqual(view(s, 'a').discarded, { b: [] });
  for (const bad of [null, 'x', ['nadie'], Array(99).fill(x)]) assert.throws(() => put(bad), /no existe/); assert.throws(() => put([x], 'a'), /Elige un rival/);
});
test('queda a la vista lo último que se preguntó o arriesgó sobre cada quien', () => {
  const s = init(P, true); action(s, 'a', { type: 'begin' }, P); const said = () => { const { at, ...rest } = view(s, 'a').said.b; return rest; };
  action(s, 'a', { type: 'ask', rivalId: 'b', text: '¿Tiene gorra?' }, P); assert.deepEqual(said(), { by: 'a', text: '¿Tiene gorra?', answer: null });
  action(s, 'b', { type: 'answer', questionId: view(s, 'b').question.id, answer: 'No sé' }, P); assert.deepEqual(said(), { by: 'a', text: '¿Tiene gorra?', answer: 'No sé' });
  action(s, 'b', { type: 'choose-secret', cardId: s.deck[1].id }, P); action(s, 'a', { type: 'guess', rivalId: 'b', cardId: s.deck[1].id }, P); assert.equal(said().correct, true); assert.equal(said().card.name, s.deck[1].name);
  retire(s, 'b'); assert.deepEqual(view(s, 'a').said, {});
});
