import test from 'node:test';
import assert from 'node:assert/strict';
import { randomInt } from 'node:crypto';
import { action, conditionOf, init, makeDeck, reorder, retire, turnActions, view } from '../games/botiquin.mjs';

const people = (count) => Array.from({ length: count }, (_, i) => ({ id: `p${i}`, name: `N${i}` }));
const everything = (s) => [...s.deck, ...s.discard, ...Object.values(s.hands).flat(), ...Object.values(s.bodies).flat().flatMap((organ) => organ.cards)];
const check = (s, total) => { const ids = everything(s).map((card) => card.id); assert.equal(ids.length, total); assert.equal(new Set(ids).size, total); };
let serial = 0;
const card = (kind, color) => ({ id: `x${serial++}`, kind, color });
const organ = (color, ...on) => { const base = card('organo', color); return { id: base.id, cards: [base, ...on] }; };
const virus = (color) => card('virus', color); const medicine = (color) => card('medicina', color); const care = (name) => card('cuidado', name);
/** Mesa preparada: manos y cuerpos a la medida. */
function table(hand, a = [], b = [], count = 2) { const s = init(people(count)); s.hands.p0 = [hand, card('organo', 'cerebro'), card('organo', 'hueso')]; s.bodies.p0 = a; s.bodies.p1 = b; return s; }
const play = (s, extra = {}) => action(s, 'p0', { type: 'play', card: s.hands.p0[0].id, ...extra });
const refuse = (s, extra, match) => { const before = structuredClone(s); assert.throws(() => play(s, extra), match); assert.deepEqual(s, before); };
const pick = (list) => list[randomInt(list.length)];
/** Una jugada posible cualquiera de la persona, a partir de lo que su vista le ofrece. */
function anyMove(s, id) {
  const v = view(s, id); const plays = [];
  for (const [cardId, options] of Object.entries(v.options)) {
    for (const player of options.bodies || []) plays.push({ type: 'play', card: cardId, player });
    for (const target of options.organs || []) plays.push({ type: 'play', card: cardId, organ: target });
    for (const [from, list] of Object.entries(options.pairs || {})) for (const to of list) plays.push({ type: 'play', card: cardId, organ: from, other: to, moves: [[from, to]] });
  }
  if (plays.length && randomInt(10)) return pick(plays);
  return { type: 'discard', cards: v.hand.slice(0, 1 + randomInt(v.hand.length)).map((item) => item.id) };
}

test('mazo: 68 cartas con su reparto', () => {
  const deck = makeDeck(); const count = (kind, color) => deck.filter((item) => item.kind === kind && (!color || item.color === color)).length;
  assert.equal(deck.length, 68); assert.deepEqual(['organo', 'virus', 'medicina', 'cuidado'].map((kind) => count(kind)), [21, 17, 20, 10]);
  assert.deepEqual(['organo', 'virus', 'medicina'].map((kind) => count(kind, 'comodin')), [1, 1, 4]);
  assert.equal(everything(init(people(6))).length, 68); assert.equal(everything(init(people(7))).length, 136);
});
for (const count of [1, 2, 3, 4, 6, 8]) test(`guiado: partidas completas al azar con ${count}`, () => {
  for (let game = 0; game < 15; game++) {
    const s = init(people(count)); const total = everything(s).length; let moves = 0;
    while (!s.winner) {
      assert.ok(moves++ < 20000, 'la partida no termina'); const id = s.turn; assert.ok(s.hands[id].length);
      action(s, id, anyMove(s, id)); check(s, total);
      for (const body of Object.values(s.bodies)) { assert.equal(new Set(body.map((item) => item.cards[0].color)).size, body.length); for (const item of body) assert.ok(item.cards.length <= 3); }
      if (!s.winner) for (const hand of Object.values(s.hands)) assert.ok(hand.length <= 3);
    }
    assert.ok(s.bodies[s.winner].filter((item) => conditionOf(item) !== 'infectado').length >= 4); assert.equal(view(s, 'p0').turn, null);
    assert.throws(() => action(s, 'p0', { type: 'discard', cards: [s.hands.p0[0]?.id] }), /terminó/);
  }
});
test('órganos: uno por color y solo en tu cuerpo', () => {
  let s = table(card('organo', 'corazon'), [organ('corazon')]); refuse(s, { player: 'p0' }, /cuerpo/);
  s = table(card('organo', 'corazon')); refuse(s, { player: 'p1' }, /cuerpo/); play(s, { player: 'p0' }); assert.equal(s.bodies.p0.length, 1); assert.equal(s.hands.p0.length, 3); assert.equal(s.turn, 'p1');
});
test('virus: infecta, extirpa y rompe vacunas; respeta color e inmunidad', () => {
  let target = organ('corazon'); let s = table(virus('corazon'), [], [target]); play(s, { organ: target.id }); assert.equal(conditionOf(target), 'infectado');
  target = organ('corazon', virus('corazon')); s = table(virus('comodin'), [], [target]); play(s, { organ: target.id }); assert.equal(s.bodies.p1.length, 0); assert.equal(s.discard.length, 3);
  target = organ('corazon', medicine('corazon')); s = table(virus('corazon'), [], [target]); play(s, { organ: target.id }); assert.equal(conditionOf(target), 'libre'); assert.equal(s.discard.length, 2);
  target = organ('corazon', medicine('corazon'), medicine('comodin')); s = table(virus('corazon'), [], [target]); refuse(s, { organ: target.id }, /ahí/);
  target = organ('cerebro'); s = table(virus('corazon'), [], [target]); refuse(s, { organ: target.id }, /ahí/);
  target = organ('corazon'); s = table(virus('corazon'), [target]); refuse(s, { organ: target.id }, /ahí/);
  target = organ('comodin'); s = table(virus('cerebro'), [], [target]); play(s, { organ: target.id }); assert.equal(conditionOf(target), 'infectado');
});
test('medicina: cura, vacuna e inmuniza', () => {
  const target = organ('cerebro', virus('cerebro')); const s = table(medicine('cerebro'), [target]);
  for (const expected of ['libre', 'vacunado', 'inmune']) { s.turn = 'p0'; s.hands.p0[0] = medicine('cerebro'); play(s, { organ: target.id }); assert.equal(conditionOf(target), expected); }
  s.turn = 'p0'; s.hands.p0[0] = medicine('cerebro'); refuse(s, { organ: target.id }, /ahí/);
  const wild = organ('comodin', virus('cerebro')); const other = table(medicine('hueso'), [wild]); refuse(other, { organ: wild.id }, /ahí/); // se cura el virus: manda su color
});
test('ladrón y trasplante: ni inmunizados ni repetidos', () => {
  const safe = organ('cerebro', medicine('cerebro'), medicine('cerebro')); const same = organ('corazon'); const good = organ('hueso', virus('hueso'));
  let s = table(care('ladron'), [organ('corazon')], [safe, same, good]); refuse(s, { organ: safe.id }, /ahí/); refuse(s, { organ: same.id }, /ahí/); play(s, { organ: good.id }); assert.equal(s.bodies.p0[1], good);
  const mine = organ('corazon'); s = table(care('trasplante'), [mine, organ('cerebro')], [organ('corazon'), good, safe]);
  refuse(s, { organ: mine.id, other: good.id }, /combinar/); refuse(s, { organ: mine.id, other: safe.id }, /combinar/); // dejaría dos corazones en p1
  s.bodies.p1.shift(); play(s, { organ: mine.id, other: good.id }); assert.equal(s.bodies.p0[0], good); assert.equal(s.bodies.p1[0], mine);
});
test('contagio: solo a órganos libres ajenos, cada virus a uno distinto', () => {
  const a = organ('corazon', virus('corazon')); const b = organ('comodin', virus('comodin')); const free = organ('corazon'); const vaccinated = organ('cerebro', medicine('cerebro'));
  const s = table(care('contagio'), [a, b], [free, vaccinated]); refuse(s, { moves: [[b.id, vaccinated.id]] }, /combinar/); refuse(s, { moves: [[a.id, free.id], [b.id, free.id]] }, /distinto/); refuse(s, { moves: [] }, /virus/);
  play(s, { moves: [[a.id, free.id]] }); assert.equal(conditionOf(a), 'libre'); assert.equal(conditionOf(free), 'infectado');
});
test('guante de látex: los demás tiran la mano y pierden el turno; error médico mueve cuerpos enteros', () => {
  let s = table(care('guante'), [], [], 3); play(s, { player: 'p1' }); assert.equal(s.turn, 'p0'); for (const hand of Object.values(s.hands)) assert.equal(hand.length, 3);
  const safe = organ('cerebro', medicine('cerebro'), medicine('cerebro')); s = table(care('error'), [], [safe]); refuse(s, { player: 'p0' }, /otra/); play(s, { player: 'p1' }); assert.equal(s.bodies.p0[0], safe); assert.equal(s.bodies.p1.length, 0);
});
test('gana quien completa cuatro sanos, también si otra persona se lo da', () => {
  const full = () => [organ('corazon'), organ('cerebro', medicine('cerebro')), organ('comodin')]; let s = table(card('organo', 'hueso'), full()); play(s, { player: 'p0' }); assert.equal(s.winner, 'p0'); assert.equal(s.phase, 'won');
  const sick = organ('hueso', virus('hueso')); s = table(care('trasplante'), [organ('hueso')], [...full(), sick]); play(s, { organ: s.bodies.p0[0].id, other: sick.id }); assert.equal(s.winner, 'p1');
});
test('sin cartas por robar nadie queda atascado', () => {
  const s = init(people(2)); s.bodies.p0 = [{ id: 'all', cards: [s.deck[0]] }]; s.deck = []; s.hands.p1 = []; s.hands.p0 = [card('organo', 'cerebro')]; s.bodies.p0 = [];
  action(s, 'p0', { type: 'play', card: s.hands.p0[0].id, player: 'p0' }); assert.equal(s.winner, 'p0');
});
test('la vista no enseña manos ajenas ni el mazo', () => {
  for (const free of [true, false]) { const s = init(people(3), free); for (const id of ['p0', 'mirón', '__proto__']) { const text = JSON.stringify(view(s, id)); for (const hidden of [...s.deck, ...s.hands.p1, ...s.hands.p2]) assert.ok(!text.includes(`"${hidden.id}"`)); } assert.equal(view(s, 'mirón').hand.length, 0); }
});
test('entradas maliciosas: error y estado intacto', () => {
  const junk = [undefined, null, 0, -1, 1.5, NaN, '', '__proto__', 'constructor', [], {}, [null], [['x']], [{}], true, 'c0'.repeat(999)];
  for (const free of [true, false]) {
    for (const first of [card('organo', 'cerebro'), virus('corazon'), medicine('hueso'), ...['trasplante', 'ladron', 'contagio', 'error'].map(care)]) { // el guante no pide destino
    const s = init(people(2), free); s.hands.p0[0] = first; s.bodies.p0 = [organ('cerebro')]; s.bodies.p1 = [organ('cerebro')]; const before = JSON.stringify({ ...s, event: 0, log: 0 }); const mine = s.hands.p0[0].id;
    for (const type of [...turnActions, '__proto__', 'constructor', 'toString']) for (const bad of junk) for (const a of [{ type, card: bad, cards: bad, count: bad ?? 0, to: bad }, { type, card: mine, organ: bad, other: bad, moves: bad, player: bad, cards: [bad], count: 99 }, { type, cards: [mine, mine], card: s.hands.p1[0].id, count: '1' }]) {
      if (type === 'reshuffle' || type === 'undo') continue; assert.throws(() => action(s, 'p0', a), Error); assert.equal(JSON.stringify({ ...s, event: 0, log: 0 }), before);
    }
    for (const bad of junk) assert.throws(() => action(s, 'p0', bad)); assert.throws(() => action(s, 'otra', { type: 'discard', cards: [mine] }), /partida/); assert.throws(() => action(s, 'p0', { type: 'undo' }));
    }
  }
  const s = init(people(2)); assert.throws(() => action(s, 'p1', { type: 'discard', cards: [s.hands.p1[0].id] }), /toca/); assert.throws(() => action(s, 'p0', { type: 'draw' }), /desconocida/);
});
test('retirarse en cualquier momento no atasca la partida', () => {
  for (let game = 0; game < 60; game++) {
    const s = init(people(5)); const total = 68; const left = people(5).map((p) => p.id);
    while (!s.winner) {
      for (let i = randomInt(12); i > 0 && !s.winner; i--) action(s, s.turn, anyMove(s, s.turn));
      if (s.winner) break; const gone = game % 2 ? s.turn : pick(left); const next = s.players[(s.players.findIndex((p) => p.id === gone) + 1) % s.players.length].id; const mine = s.turn === gone;
      left.splice(left.indexOf(gone), 1); retire(s, gone); check(s, total); assert.equal(view(s, gone).hand.length, 0);
      if (!s.winner) { assert.ok(left.includes(s.turn)); if (mine && s.hands[next].length) assert.equal(s.turn, next); }
    }
    if (left.length === 1) assert.equal(s.winner, left[0]);
  }
  const solo = init(people(1)); retire(solo, 'p0'); assert.equal(solo.turn, null); const won = init(people(2)); retire(won, 'p0'); retire(won, 'p1');
});
test('reordenar conserva el turno', () => {
  const s = init(people(3)); action(s, 'p0', { type: 'discard', cards: [s.hands.p0[0].id] }); reorder(s, ['p2', 'p1', 'otro', 'p0']); assert.equal(s.turn, 'p1'); assert.deepEqual(s.players.map((p) => p.id), ['p2', 'p1', 'p0']);
  action(s, 'p1', { type: 'discard', cards: [s.hands.p1[0].id] }); assert.equal(s.turn, 'p0');
});
test('libre: poner, mover, robar, barajar y deshacer sin orden ni requisitos', () => {
  const s = init(people(2), true); const go = (id, a) => { action(s, id, a); return s; }; const first = JSON.stringify([s.deck, s.discard, s.hands, s.bodies]);
  assert.equal(view(s, 'p1').turn, null); s.hands.p1 = [card('organo', 'cerebro'), card('organo', 'cerebro'), medicine('corazon')]; const [a, b, m] = s.hands.p1.map((item) => item.id); const total = everything(s).length;
  go('p1', { type: 'play', card: a, player: 'p0' }); go('p1', { type: 'play', card: b, player: 'p0' }); assert.equal(s.bodies.p0.length, 2);
  go('p1', { type: 'play', card: m, organ: a }); go('p0', { type: 'move', card: m, to: 'organo', organ: b }); go('p0', { type: 'move', card: b, to: 'cuerpo', player: 'p1' }); assert.equal(s.bodies.p1[0].cards.length, 2);
  go('p0', { type: 'move', card: b, to: 'mano' }); assert.equal(s.hands.p0.length, 5); go('p0', { type: 'draw', count: 3 }); go('p0', { type: 'move', card: a, to: 'descarte' }); check(s, total);
  go('p0', { type: 'reshuffle' }); assert.equal(s.discard.length, 0); check(s, total); while (s.history.length) go('p0', { type: 'undo' }); check(s, total); assert.equal(s.hands.p1.length, 3); assert.ok(first);
  for (let i = 0; i < 400; i++) { const id = pick(['p0', 'p1']); if (s.hands[id].length && (randomInt(4) || !(s.deck.length + s.discard.length))) go(id, anyMove(s, id)); else if (s.deck.length + s.discard.length) go(id, { type: 'draw' }); check(s, total); }
  retire(s, 'p0'); check(s, total); assert.throws(() => action(s, 'p1', { type: 'undo' }));
});
test('terminada la partida, quien se va (incluso quien ganó) no borra el final', () => {
  const s = table(card('organo', 'hueso'), [organ('corazon'), organ('cerebro'), organ('comodin')], [], 3); play(s, { player: 'p0' }); assert.equal(s.winner, 'p0'); const total = everything(s).length;
  for (const id of ['p0', 'p2', 'p1']) { retire(s, id); const v = view(s, 'p1'); assert.equal(v.phase, 'won'); assert.equal(v.winner, 'p0'); assert.equal(v.players.find((player) => player.id === v.winner).body.length, 4); check(s, total); }
  const last = init(people(2)); retire(last, 'p0'); retire(last, 'p1'); assert.ok(view(last, 'p1').players.some((player) => player.id === last.winner));
});
test('libre: el contagio pasa cualquier virus a cualquier otro órgano', () => {
  const sick = organ('corazon', virus('corazon')); const safe = organ('cerebro', medicine('cerebro'), medicine('cerebro')); const clean = organ('hueso'); const s = table(care('contagio'), [clean], [sick, safe]); s.free = true; s.turn = null; const total = everything(s).length;
  refuse(s, { moves: [[clean.id, safe.id]] }, /combinar/); refuse(s, { moves: [[sick.id, sick.id]] }, /combinar/);
  play(s, { moves: [[sick.id, safe.id]] }); assert.equal(sick.cards.length, 1); assert.equal(safe.cards.length, 4); check(s, total);
});
