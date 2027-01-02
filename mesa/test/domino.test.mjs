import assert from 'node:assert/strict';
import { test } from 'node:test';
import { action, init, reorder, retire, view } from '../games/domino.mjs';
import { halves, layout, table } from '../public/tres/domino-acomodo.js';

const people = (n) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}` }));
const pick = (list) => list[Math.floor(Math.random() * list.length)];
/** Cada ficha está una sola vez y la cadena casa (en guiado). */
function sound(s) {
  const all = [...Object.values(s.hands).flat(), ...s.boneyard, ...s.chain.map((tile) => tile.id)]; const size = s.top === 9 ? 55 : 28;
  assert.equal(all.length, size); assert.equal(new Set(all).size, size); assert.ok(!s.chain.length || (s.anchor >= 0 && s.anchor < s.chain.length));
  for (const tile of s.chain) assert.equal([tile.a, tile.b].sort().join('-'), tile.id);
  if (!s.free) s.chain.slice(1).forEach((tile, i) => assert.equal(tile.a, s.chain[i].b));
}
function step(s) {
  if (s.phase === 'count') { action(s, s.players.find((p) => !s.out.includes(p.id)).id, { type: 'next' }); return; }
  const v = view(s, s.turn); const moves = Object.entries(v.playable);
  if (moves.length) { assert.ok(!v.canDraw && !v.canPass); const [tileId, sides] = pick(moves); action(s, s.turn, { type: 'play', tileId, side: pick(sides) }); }
  else action(s, s.turn, { type: v.canDraw ? 'draw' : 'pass' });
}
function finishGame(s, each = () => {}) { let n = 0; while (!s.winner) { step(s); sound(s); each(); assert.ok(++n < 6000, 'atascada'); } return n; }

test('reparto: doble 6 hasta cuatro y doble 9 de cinco a ocho', () => {
  for (let n = 1; n <= 8; n++) { const s = init(people(n), false); sound(s); assert.equal(s.top, n > 4 ? 9 : 6); for (const hand of Object.values(s.hands)) assert.equal(hand.length, n > 4 ? 6 : 7); }
});
test('partidas guiadas completas al azar con 2 a 8, individual y parejas', () => {
  for (const n of [2, 3, 4, 4, 5, 8]) for (let round = 0; round < 12; round++) {
    const s = init(people(n), false, undefined, { pairs: n === 4 && round % 2 === 0, goal: 200 }); const steps = finishGame(s);
    assert.ok(steps > 20); assert.ok(s.scores[s.winner] >= 200); assert.equal(s.turn, null); assert.equal(s.winners.length, s.pairs ? 2 : 1); assert.throws(() => action(s, 'p0', { type: 'next' }));
  }
});
test('abre la mula más alta y solo con ella; después abre quien ganó', () => {
  for (let i = 0; i < 40; i++) {
    const s = init(people(3), false); const doubles = Object.values(s.hands).flat().filter((id) => id[0] === id[2]).sort(); if (!doubles.length) continue;
    assert.equal(s.must, doubles.at(-1)); assert.ok(s.hands[s.turn].includes(s.must)); assert.deepEqual(Object.keys(view(s, s.turn).playable), [s.must]);
    const other = s.hands[s.turn].find((id) => id !== s.must); assert.throws(() => action(s, s.turn, { type: 'play', tileId: other, side: 'right' }), /Se abre con/);
    while (s.phase === 'playing') step(s); if (s.phase !== 'count') continue; const { by } = s.result; const before = s.opener; action(s, 'p0', { type: 'next' }); assert.equal(s.turn, by ?? before); assert.equal(s.must, null);
  }
});
/** Mesa preparada: manos, pozo y cadena exactos; el resto de las fichas va a la cadena como relleno solo si hace falta. */
function rig(n, hands, boneyard, chain, more) { const s = init(people(n), false, undefined, more); Object.assign(s, { hands: Object.fromEntries(hands.map((hand, i) => [`p${i}`, hand])), boneyard, chain: chain.map(([a, b]) => ({ id: [a, b].sort().join('-'), a, b, owner: 'p0' })), anchor: 0, turn: 'p0', must: null }); return s; }
test('no se roba ni se pasa pudiendo jugar; se roba hasta poder y sin pozo se pasa', () => {
  const s = rig(2, [['1-2', '3-4'], ['0-6', '5-5']], ['0-0'], [[6, 6]]); s.hands.p0 = ['1-2'];
  assert.throws(() => action(s, 'p0', { type: 'pass' }), /roba/); action(s, 'p0', { type: 'draw' }); assert.equal(s.turn, 'p0'); assert.throws(() => action(s, 'p0', { type: 'draw' }), /vacío/);
  assert.throws(() => action(s, 'p0', { type: 'play', tileId: '1-2', side: 'left' }), /encaja/); action(s, 'p0', { type: 'pass' }); assert.equal(s.turn, 'p1'); assert.deepEqual(s.passes, ['p0']);
  assert.throws(() => action(s, 'p1', { type: 'pass' }), /Puedes jugar/); assert.throws(() => action(s, 'p0', { type: 'play', tileId: '0-0', side: 'left' }), /Le toca/);
  action(s, 'p1', { type: 'play', tileId: '0-6', side: 'left' }); assert.equal(s.chain[0].a, 0); assert.equal(s.anchor, 1);
});
test('dominar suma los puntos ajenos; en parejas no cuenta la compañía', () => {
  let s = rig(3, [['6-6'], ['1-2'], ['3-4', '0-1']], [], [[6, 5]]); s.chain = [{ id: '5-6', a: 6, b: 5, owner: 'p1' }]; action(s, 'p0', { type: 'play', tileId: '6-6', side: 'left' });
  assert.equal(s.result.reason, 'domino'); assert.equal(s.result.by, 'p0'); assert.equal(s.scores.p0, 11); assert.equal(s.phase, 'count');
  s = rig(4, [['6-6'], ['1-2'], ['4-4'], ['0-5']], [], [[6, 5]], { pairs: true }); action(s, 'p0', { type: 'play', tileId: '6-6', side: 'left' }); assert.deepEqual(s.scores, { p0: 8, p1: 0, p2: 8, p3: 0 });
});
test('tranque: gana la suma menor; el empate no anota y repite quien abrió', () => {
  const closed = [[6, 1], [1, 2], [2, 6]]; // los demás seis quedan en la cadena de relleno
  const make = (a, b) => { const s = rig(2, [['6-6', ...a], b], [], closed); s.opener = 'p1'; return s; };
  let s = make(['0-1'], ['3-4']); action(s, 'p0', { type: 'play', tileId: '6-6', side: 'left' }); assert.equal(s.result.reason, 'tranque'); assert.equal(s.result.by, 'p0'); assert.equal(s.scores.p0, 7); assert.equal(s.opener, 'p0');
  s = make(['3-4'], ['2-5']); action(s, 'p0', { type: 'play', tileId: '6-6', side: 'left' }); assert.equal(s.result.by, null); assert.deepEqual(s.scores, { p0: 0, p1: 0 }); action(s, 'p0', { type: 'next' }); assert.equal(s.turn, 'p1');
});
test('la vista no revela manos ajenas ni el pozo', () => {
  for (const free of [true, false]) { const s = init(people(4), free); s.boneyard = s.hands.p3.splice(0, 3);
    for (const id of ['p0', 'mira']) { const text = JSON.stringify(view(s, id)); const own = new Set(s.hands[id] || []); for (const tile of [...Object.values(s.hands).flat(), ...s.boneyard]) if (!own.has(tile)) assert.ok(!text.includes(`"${tile}"`), tile); } }
});
test('entradas maliciosas: error sin tocar el estado', () => {
  for (const free of [true, false]) {
    const s = init(people(2), free); const other = s.hands[s.turn === 'p1' ? 'p0' : 'p1'][0]; const who = s.turn ?? 'p0'; const frozen = JSON.stringify(s);
    const bad = [null, {}, { type: 7 }, { type: 'toString' }, { type: 'play' }, { type: 'play', tileId: '__proto__', side: 'left' }, { type: 'play', tileId: other, side: 'left' }, { type: 'play', tileId: s.hands[who][0], side: 'up' }, { type: 'play', tileId: ['0-0'], side: 'left' }, { type: 'play', tileId: s.must ?? s.hands[who][0], side: 'left', flipped: 'x' },
      { type: 'recover', tileId: other }, { type: 'recover' }, { type: 'next' }, { type: 'count' }, { type: 'undo' }, { type: 'score', playerId: '__proto__', value: 1 }, { type: 'score', playerId: 'p0', value: 1.5 }, { type: 'score', playerId: 'p0', value: -1 }, { type: 'config', goal: 7 }, { type: 'config', goal: '100' }, { type: 'config', pairs: true }, { type: 'config', pairs: 1 }];
    for (const a of bad) { assert.throws(() => action(s, a?.type === 'config' ? 'p0' : who, a), Error, JSON.stringify(a)); assert.equal(JSON.stringify(s), frozen, JSON.stringify(a)); }
    for (const id of ['__proto__', 'constructor', 'x', undefined]) assert.throws(() => action(s, id, { type: 'draw' })); assert.throws(() => action(s, 'p1', { type: 'config', goal: 50 }), /anfitriona/);
  }
});
test('retirarse en cualquier momento nunca atasca la partida', () => {
  for (let round = 0; round < 150; round++) {
    const n = pick([2, 3, 4, 4, 6, 8]); const s = init(people(n), false, undefined, { pairs: n === 4 && round % 2 === 0 }); let wait = pick([0, 0, 1, 5, 20, 60]);
    finishGame(s, () => { if (s.winner || wait-- > 0) return; wait = pick([0, 3, 30]); const left = s.players.filter((p) => !s.out.includes(p.id)); if (left.length < 2) return; const gone = pick([s.turn ?? left[0].id, pick(left).id]); retire(s, gone); sound(s); assert.equal(s.hands[gone].length, 0); assert.ok(s.winner || s.phase === 'count' || (s.turn && !s.out.includes(s.turn))); });
  }
  const s = init(people(3), false); retire(s, s.turn); assert.ok(s.hands[s.turn].includes(s.must)); const two = init(people(2), false); retire(two, 'p0'); assert.equal(two.winner, 'p1');
  const pair = init(people(4), false, undefined, { pairs: true }); retire(pair, 'p0'); assert.equal(pair.winner, null); retire(pair, 'p2'); assert.deepEqual(pair.winners, ['p1', 'p3']);
});
test('reordenar conserva el turno, las manos y las parejas alternadas', () => {
  const s = init(people(4), false, undefined, { pairs: true }); const ids = ['p1', 'p0', 'p2', 'p3', 'otro']; reorder(s, ids); assert.equal(s.teams.p1, s.teams.p2); assert.notEqual(s.teams.p0, s.teams.p1);
  step(s); const { turn } = s; const teams = { ...s.teams }; reorder(s, ['p1', 'p2', 'p0', 'p3']); assert.equal(s.turn, turn); assert.deepEqual(s.teams, teams); const { ring } = view(s, 'p0'); ring.forEach((id, i) => assert.notEqual(s.teams[id], s.teams[ring[(i + 1) % 4]])); finishGame(s);
});
test('ajustes: meta y parejas; reiniciar los conserva', () => {
  const s = init(people(4), false); action(s, 'p0', { type: 'config', goal: 50, pairs: true }); assert.equal(s.pairs, true); sound(s); const again = init(people(4), false, s); assert.equal(again.goal, 50); assert.equal(again.pairs, true); assert.equal(init(people(3), false, s).pairs, false);
  s.scores.p0 = 60; s.goal = 100; assert.throws(() => action(s, 'p0', { type: 'config', goal: 50 }), /llegó/);
});
test('ajustes en parejas: la meta cambia aunque alguien se haya retirado', () => {
  const s = init(people(4), false, undefined, { pairs: true, goal: 100 }); retire(s, 'p3'); action(s, 'p0', { type: 'config', goal: 150, pairs: true }); assert.equal(s.goal, 150); assert.equal(s.pairs, true); action(s, 'p0', { type: 'config', goal: 200 }); assert.equal(s.goal, 200);
  action(s, 'p0', { type: 'config', pairs: false }); assert.throws(() => action(s, 'p0', { type: 'config', pairs: true }), /cuatro/);
});
test('cada reparto se distingue del anterior aunque vuelva a ser la mano 1', () => {
  const s = init(people(4), true); const round = () => view(s, 'p0').round; const first = round(); action(s, 'p0', { type: 'play', tileId: s.hands.p0[0], side: 'right' }); action(s, 'p0', { type: 'undo' }); assert.equal(round(), first);
  action(s, 'p0', { type: 'config', pairs: true }); assert.equal(s.hand, 1); const second = round(); assert.notEqual(second, first); assert.notEqual(view(init(people(4), true, s), 'p0').round, second);
});
test('una sola persona puede practicar manos completas', () => { const s = init(people(1), false); for (let i = 0; i < 400; i++) { step(s); sound(s); } assert.ok(s.hand > 3); });
test('libre: cualquiera coloca, recupera, roba, pasa, deshace, ajusta y cuenta sin duplicar', () => {
  const s = init(people(3), true); assert.equal(view(s, 'p0').turn, null); const start = JSON.stringify(s.hands);
  for (let i = 0; i < 1500; i++) {
    const id = pick(['p0', 'p1', 'p2']); const type = pick(['play', 'play', 'play', 'draw', 'pass', 'recover', 'undo', 'count', 'next', 'score']); const mine = s.chain.filter((tile) => tile.owner === id);
    try { action(s, id, { type, tileId: type === 'recover' ? pick(mine)?.id : pick(s.hands[id]), side: pick(['left', 'right']), flipped: pick([true, false]), playerId: 'p1', value: i }); } catch (reason) { assert.ok(reason.message && !/undefined|TypeError/.test(reason.message) && reason.constructor === Error, String(reason)); } sound(s);
  }
  const u = init(people(3), true); const before = JSON.stringify(u.hands); action(u, 'p1', { type: 'play', tileId: u.hands.p1[0], side: 'left' }); action(u, 'p0', { type: 'draw' }); action(u, 'p2', { type: 'undo' }); action(u, 'p2', { type: 'undo' }); assert.equal(JSON.stringify(u.hands), before); assert.ok(start);
  retire(u, 'p1'); sound(u); assert.equal(view(u, 'p0').canUndo, false);
});
test('acomodo: ninguna ficha se encima ni se sale, con 55 fichas y cualquier reparto de brazos', () => {
  const overlap = (a, b) => { const [w, t] = halves(a); const [u, v] = halves(b); return Math.abs(a.x - b.x) < w + u - 0.01 && Math.abs(a.y - b.y) < t + v - 0.01; };
  for (let round = 0; round < 400; round++) {
    const size = round < 60 ? 55 : 1 + Math.floor(Math.random() * 55); const rate = pick([0, 0.18, 0.18, 0.5, 1]); const chain = Array.from({ length: size }, () => { const a = Math.floor(Math.random() * 10); return { a, b: Math.random() < rate ? a : (a + 1) % 10 }; }); const anchor = pick([0, size - 1, Math.floor(Math.random() * size)]);
    for (const wide of [true, false, 'flat']) {
      const mesa = table(wide, pick([0, 1, 3, 7, 8]), pick([0, 9])); const { area } = mesa; const { pieces, slots, scale } = layout(chain, anchor, area); assert.equal(pieces.length, size); assert.ok(scale > 0.4, `escala ${scale}`);
      const unit = (piece) => ({ ...piece, x: piece.x / scale, y: piece.y / scale }); const list = pieces.map(unit);
      for (const piece of [...pieces, ...slots.left, ...slots.right]) { const [w, t] = halves(piece); assert.ok(Math.abs(piece.x - area.cx) + w * scale <= area.w / 2 + 1e-6 && Math.abs(piece.y - area.cy) + t * scale <= area.h / 2 + 1e-6, 'se sale'); }
      for (let i = 0; i < size; i++) for (let j = i + 1; j < size; j++) assert.ok(!overlap(list[i], list[j]), `${i} y ${j} se enciman`);
      for (const slot of [...slots.left, ...slots.right].map(unit)) for (const piece of list) assert.ok(!overlap(slot, piece), 'el fantasma se encima');
      // Cada ficha toca a la siguiente por el número que comparten.
      for (let i = 1; i < size; i++) { const [p, q] = [list[i - 1], list[i]]; const out = p.cross ? [p.x, p.y] : [p.x + p.dx / 2, p.y + p.dy / 2]; const into = q.cross ? [q.x, q.y] : [q.x - q.dx / 2, q.y - q.dy / 2]; assert.ok(Math.hypot(out[0] - into[0], out[1] - into[1]) < 1.2, `${i - 1} y ${i} no se tocan`); }
    }
  }
});
test('acomodo estable: agregar fichas no mueve ni reacomoda las anteriores mientras quepan', () => {
  for (const shape of ['tall', 'wide', 'flat']) {
    const { area } = table(shape, 3, 7); let prev = null; let anchor = 0; const chain = [{ a: 6, b: 6 }];
    prev = layout(chain, anchor, area, prev); const firstAt = { x: prev.pieces[0].x, y: prev.pieces[0].y };
    chain.push({ a: 6, b: 4 }); prev = layout(chain, anchor, area, prev);
    assert.ok(Math.hypot(prev.pieces[0].x - firstAt.x, prev.pieces[0].y - firstAt.y) < 1e-6);
    chain.unshift({ a: 2, b: 6 }); anchor++; prev = layout(chain, anchor, area, prev);
    assert.ok(Math.hypot(prev.pieces[1].x - firstAt.x, prev.pieces[1].y - firstAt.y) < 1e-6);
    let switches = 0;
    for (let i = 0; i < 20; i++) {
      const before = prev.limit;
      if (i % 2) chain.push({ a: i % 6, b: (i + 1) % 6 }); else { chain.unshift({ a: (i + 2) % 6, b: i % 6 }); anchor++; }
      prev = layout(chain, anchor, area, prev);
      if (prev.limit !== before) switches++;
      for (const piece of [...prev.pieces, ...prev.slots.left, ...prev.slots.right]) { const [w, t] = halves(piece); assert.ok(Math.abs(piece.x - area.cx) + w * prev.scale <= area.w / 2 + 1e-6 && Math.abs(piece.y - area.cy) + t * prev.scale <= area.h / 2 + 1e-6); }
    }
    assert.ok(switches <= 2, `${shape}: demasiados reacomodos (${switches})`);
  }
});
