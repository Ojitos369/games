import assert from 'node:assert/strict';
import { test } from 'node:test';
import { action, init, retire, view } from '../games/flip.mjs';
import * as colors from '../games/colors.mjs';
const P = [{ id: 'a', name: 'ANA' }, { id: 'b', name: 'BETO' }, { id: 'c', name: 'CARLA' }]; let n = 0;
const face = (kind, color = null, value) => ({ kind, color, value, label: kind }); const dark = face('number', 'rosa', 1);
const card = (claro, oscuro = dark) => ({ id: `t${n++}`, claro, oscuro }); const num = (color, value) => face('number', color, value);
/** Partida guiada con mesa 5 rojo; ANA recibe estas cartas más un 9 azul de relleno. */
const game = (mine, { players = P, free = false, side = 'claro', fill = true } = {}) => { const s = init(players, free, undefined, { decks: 1, chain: false }); const all = [...s.deck, ...s.discard, ...Object.values(s.hands).flat()]; const pool = all.slice(0, 60);
  Object.assign(s, { side, turn: 0, direction: 1, pending: null, drawn: null, discard: [card(num('rojo', 5), num('rosa', 5))], color: side === 'claro' ? 'rojo' : 'rosa', deck: pool });
  s.hands = Object.fromEntries(players.map(({ id }) => [id, [card(num('verde', 2), num('morado', 2)), card(num('verde', 3), num('morado', 3))]])); s.hands.a = [...mine, ...(fill ? [card(num('azul', 9), num('morado', 9))] : [])]; return s; };
const go = (s, id, a, players = P) => action(s, id, a, players); const put = (s, id, c, players) => go(s, id, { type: 'play', cardId: c.id }, players);
const total = (s) => s.deck.length + s.discard.length + Object.values(s.hands).flat().length;

test('mazo oficial: 112 cartas con los conteos de cada lado', () => {
  const s = init(P, true, undefined, { decks: 1, traps: { claro: { cambiomano: 0 }, oscuro: { cambiomano: 0 } } }); const all = [...s.deck, ...s.discard, ...Object.values(s.hands).flat()]; assert.equal(all.length, 112); assert.equal(new Set(all.map((c) => c.id)).size, 112);
  const count = (side, kind) => all.filter((c) => c[side].kind === kind).length;
  for (const [side, kinds] of [['claro', { number: 72, mas1: 8, reversa: 8, salta: 8, flip: 8, comodin: 4, comodin2: 4 }], ['oscuro', { number: 72, mas5: 8, reversa: 8, saltatodos: 8, flip: 8, comodin: 4, tomacolor: 4 }]]) for (const [kind, n] of Object.entries(kinds)) assert.equal(count(side, kind), n, `${side} ${kind}`);
});
test('primera carta: cada acción arranca como dice la hoja', () => {
  const seen = new Set(); for (let i = 0; i < 3000 && seen.size < 7; i++) { const s = init(P); const first = s.discard[0].claro.kind; seen.add(first); const sizes = P.map(({ id }) => s.hands[id].length).join();
    assert.ok(!['comodin2', 'comodin4', 'cambiomano'].includes(first));
    if (first === 'number') assert.deepEqual([s.turn, sizes], [0, '7,7,7']); if (first === 'mas1') assert.deepEqual([s.turn, sizes], [1, '8,7,7']); if (first === 'salta') assert.equal(s.turn, 1);
    if (first === 'reversa') assert.deepEqual([s.turn, s.direction], [2, -1]); if (first === 'comodin') assert.deepEqual([s.pending.by, s.turn], ['a', 0]); if (first === 'flip') { assert.equal(s.side, 'oscuro'); assert.equal(Boolean(s.pending), !s.discard[0].oscuro.color); } }
  assert.equal(seen.size, 6);
});
test('acciones: toma 1, toma 5, salta, salta a todos y reversa', () => {
  let c = card(face('mas1', 'rojo')); let s = game([c]); put(s, 'a', c); assert.deepEqual([s.turn, s.hands.b.length], [2, 3]);
  c = card(num('rojo', 1), face('mas5', 'rosa')); s = game([c], { side: 'oscuro' }); put(s, 'a', c); assert.deepEqual([s.turn, s.hands.b.length], [2, 7]);
  c = card(face('salta', 'rojo')); s = game([c]); put(s, 'a', c); assert.equal(s.turn, 2);
  c = card(num('rojo', 1), face('saltatodos', 'rosa')); s = game([c], { side: 'oscuro' }); put(s, 'a', c); assert.equal(s.turn, 0);
  c = card(face('reversa', 'rojo')); s = game([c]); put(s, 'a', c); assert.deepEqual([s.turn, s.direction], [2, -1]);
  const two = P.slice(0, 2); c = card(face('reversa', 'rojo')); s = game([c], { players: two }); put(s, 'a', c, two); assert.equal(s.turn, 0);
});
test('flip voltea todo, entierra la carta jugada y no ejecuta la acción que aparece', () => {
  const c = card(face('flip', 'rojo'), num('morado', 8)); const s = game([c]); s.discard.unshift(card(num('azul', 1), face('mas5', 'naranja'))); const bottom = s.deck[0].id; put(s, 'a', c);
  assert.deepEqual([s.side, s.color, s.discard[0].id, s.deck.at(-1).id, s.turn, s.hands.b.length], ['oscuro', 'naranja', c.id, bottom, 1, 2]);
  const w = card(face('flip', 'rojo')); const t = game([w]); t.discard[0].oscuro = face('comodin'); put(t, 'a', w); assert.equal(t.pending.by, 'a'); go(t, 'a', { type: 'effect', color: 'turquesa' }); assert.deepEqual([t.color, t.turn], ['turquesa', 1]);
});
test('solo se juega lo que coincide en color, número o símbolo', () => {
  const ok = [card(num('rojo', 1)), card(num('azul', 5)), card(face('comodin'))]; const no = card(num('azul', 4)); const s = game([...ok, no]); assert.deepEqual(view(s, 'a', P).playable, ok.map((c) => c.id)); assert.throws(() => put(s, 'a', no)); assert.throws(() => put(s, 'b', s.hands.b[0]), /turno/);
  s.discard.push(card(face('salta', 'verde'))); s.color = 'verde'; s.hands.a.push(card(face('salta', 'azul')), card(face('mas1', 'azul'))); assert.equal(view(s, 'a', P).playable.length, 2);
});
test('robar: una por turno; si sirve se juega esa o se pasa', () => {
  const s = game([card(num('rojo', 1))]); const good = card(num('rojo', 7)); s.deck.push(good); assert.throws(() => go(s, 'a', { type: 'pass' })); go(s, 'a', { type: 'draw' }); assert.deepEqual(view(s, 'a', P).playable, [good.id]);
  assert.throws(() => go(s, 'a', { type: 'draw' })); go(s, 'a', { type: 'pass' }); assert.equal(s.turn, 1); s.deck.push(card(num('azul', 7))); go(s, 'b', { type: 'draw' }); assert.equal(s.turn, 2);
});
test('comodín toma 2: aceptar, retar con razón y retar sin razón', () => {
  const start = (extra) => { const c = card(face('comodin2')); const s = game([c, ...extra]); put(s, 'a', c); assert.throws(() => put(s, 'b', s.hands.b[0])); go(s, 'a', { type: 'effect', color: 'verde' }); assert.deepEqual([s.turn, view(s, 'b', P).chain.from], [1, 'a']); assert.equal(JSON.stringify(view(s, 'b', P)).includes('guilty'), false); return s; };
  let s = start([]); go(s, 'b', { type: 'draw' }); assert.deepEqual([s.hands.b.length, s.turn], [4, 2]);
  s = start([]); assert.throws(() => go(s, 'c', { type: 'challenge' })); go(s, 'b', { type: 'challenge' }); assert.deepEqual([s.hands.b.length, s.turn], [6, 2]);
  s = start([card(num('rojo', 1))]); const mine = s.hands.a.length; go(s, 'b', { type: 'challenge' }); assert.deepEqual([s.hands.a.length, s.hands.b.length, s.turn], [mine + 2, 2, 1]);
});
test('comodín toma un color: roba hasta que sale; retar sin razón suma dos', () => {
  for (const [doubt, count] of [[false, 3], [true, 5]]) { const c = card(num('rojo', 1), face('tomacolor')); const s = game([c], { side: 'oscuro' }); s.deck = [...Array.from({ length: 9 }, () => card(num('rojo', 1), num('rosa', 1))), card(num('rojo', 1), num('turquesa', 1)), card(num('rojo', 1), num('rosa', 1)), card(num('rojo', 1), num('rosa', 1))];
    put(s, 'a', c); go(s, 'a', { type: 'effect', color: 'turquesa' }); go(s, 'b', { type: doubt ? 'challenge' : 'draw' }); assert.equal(s.hands.b.length, 2 + count); }
});
test('terminar: castigo de la última carta, puntos del lado en juego y total entre rondas', () => {
  const c = card(face('mas1', 'rojo')); const s = game([c], { fill: false }); s.deck.push(card(face('comodin2'))); put(s, 'a', c); assert.deepEqual([s.winner, s.gain, s.scores.a], ['a', 60, 60]); assert.throws(() => put(s, 'b', s.hands.b[0]), /terminó/);
  assert.equal(init(P, false, s).scores.a, 60); s.scores.a = 510; assert.equal(init(P, false, s).scores.a, 0);
  const f = card(face('flip', 'rojo')); const t = game([f], { fill: false }); t.hands.b = [card(num('rojo', 1), face('tomacolor'))]; put(t, 'a', f); assert.deepEqual([t.winner, t.gain], ['a', 65]);
  const w = card(num('rojo', 1), face('tomacolor')); const u = game([w], { fill: false, side: 'oscuro' }); put(u, 'a', w); assert.equal(u.winner, null); go(u, 'a', { type: 'effect', color: 'morado' }); assert.equal(u.winner, 'a'); assert.ok(u.hands.b.length > 2);
});
test('libre: deshacer devuelve lado, puntos y mano; salir con algo pendiente no atora', () => {
  const f = card(face('flip', 'rojo')); const s = game([f], { free: true, fill: false }); const before = JSON.stringify([s.side, s.deck, s.discard, s.hands, s.scores]); put(s, 'a', f); assert.equal(s.winner, 'a'); go(s, 'b', { type: 'undo' }); assert.equal(JSON.stringify([s.side, s.deck, s.discard, s.hands, s.scores]), before); assert.equal(s.winner, null);
  const c = card(face('comodin2')); const t = game([c]); put(t, 'a', c); retire(t, 'a', P); assert.deepEqual([t.pending, t.turn], [null, 1]); go(t, 'b', { type: 'draw' }); retire(t, 'b', P); assert.equal(t.winner, 'c');
});
for (const [name, game] of [['Uno', colors], ['Uno Flip', { init, action, view }]]) test(`${name}: partidas guiadas al azar terminan sin perder cartas ni atorarse`, () => {
  const pick = (list) => list[Math.floor(Math.random() * list.length)]; const swaps = new Set();
  for (let round = 0; round < 120; round++) { const players = [...P, { id: 'd', name: 'D' }].slice(0, 2 + (round % 3)); const s = game.init(players, false, undefined, { decks: 1 + (round % 2), chain: round % 4 !== 0 }); const size = total(s); let moves = 0;
    while (!s.winner && moves++ < 6000) { const id = s.pending?.by || players[s.turn].id; const v = game.view(s, id); const act = (a) => game.action(s, id, a, players);
      if (v.pending?.kind === 'color') act({ type: 'effect', color: pick(v.colors) }); else if (v.pending) { swaps.add(name); act({ type: 'swap', playerId: pick(players.filter((p) => p.id !== id)).id }); }
      else if (v.playable.length && Math.random() < 0.9) act({ type: 'play', cardId: pick(v.playable) }); else if (v.chain?.from && Math.random() < 0.5) act({ type: 'challenge' }); else act({ type: v.canDraw ? 'draw' : 'pass' });
      assert.equal(total(s), size); s.history.length = 0; s.undo.length = 0; }
    assert.ok(s.winner, 'terminó'); }
  assert.equal(swaps.size, 1);
});
