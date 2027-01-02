import test from 'node:test';
import assert from 'node:assert/strict';
import { init, action, view, retire, reorder, turnActions } from '../games/islas.mjs';
import { COST, RES, STOCK, islandMap } from '../public/tres/islas-mapa.js';

const people = (n) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `J${i}` }));
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const sum = (cards) => RES.reduce((n, r) => n + cards[r], 0);
const only = (r, n) => ({ [r]: n });
/** Nada se duplica ni se pierde: recursos, cartas, piezas y dueños. */
function sound(s) {
  const big = s.size === 3;
  for (const r of RES) { assert.equal(s.bank[r] + s.players.reduce((n, p) => n + p.cards[r], 0), big ? 38 : 19, r); assert.ok(s.bank[r] >= 0 && s.players.every((p) => p.cards[r] >= 0)); }
  const cards = [...s.deck, ...s.used, ...s.players.flatMap((p) => p.dev.map((c) => c.k))].sort().join(); const kit = { knight: 14, monopoly: 2, plenty: 2, point: 5, roads: 2 };
  assert.equal(cards, Object.entries(kit).flatMap(([k, n]) => Array(big ? n * 2 : n).fill(k)).sort().join());
  for (const p of s.players) { const mine = Object.values(s.nodes).filter((n) => n.p === p.id); assert.ok(mine.filter((n) => n.city).length <= STOCK.city); assert.ok(mine.filter((n) => !n.city).length <= STOCK.town); assert.ok(Object.values(s.edges).filter((e) => e === p.id).length <= STOCK.road); if (p.out) assert.equal(mine.length + sum(p.cards), 0); }
  const map = islandMap(s.size); if (!s.free) for (const at of Object.keys(s.nodes)) assert.ok(map.nodes[at].near.every((other) => !s.nodes[other]), 'distancia');
}
const random = (cards, n) => { const pile = RES.flatMap((r) => Array(cards[r]).fill(r)); const out = {}; for (let i = 0; i < n; i++) { const [r] = pile.splice(Math.floor(Math.random() * pile.length), 1); out[r] = (out[r] || 0) + 1; } return out; };
const able = (cards, cost) => Object.entries(cost).every(([r, n]) => cards[r] >= n);
/** Una jugada razonable al azar de quien debe actuar. */
function step(s) {
  const debtor = Object.keys(s.owed)[0]; const id = debtor || s.turn; const g = view(s, id); const act = (a) => action(s, id, a);
  if (debtor) return act({ type: 'discard', cards: random(g.cards, g.owed[id]) });
  if (g.phase === 'place') { if (g.step === 'road' && Math.random() < 0.1) return act({ type: 'undo' }); return act({ type: 'build', kind: g.step, at: pick(g.spots[g.step]) }); }
  if (g.phase === 'roads') return act({ type: 'build', kind: 'road', at: pick(g.spots.road) });
  if (g.phase === 'robber') return act({ type: 'robber', hex: pick(g.hexes.map((_, i) => i).filter((i) => i !== g.robber)) });
  if (g.phase === 'steal') return act({ type: 'steal', from: pick(g.victims) });
  const card = !g.played && g.phase !== 'special' && g.hand.find((c) => c.k !== 'point' && !c.fresh);
  if (card && Math.random() < 0.6) return act({ type: 'dev', card: card.k, res: pick(RES), cards: random(g.bank, Math.min(2, sum(g.bank))) });
  if (g.phase === 'roll') return act({ type: 'roll' });
  for (const kind of ['city', 'town', 'road']) if (g.spots[kind].length && able(g.cards, COST[kind]) && (kind !== 'road' || g.spots.town.length < 2)) return act({ type: 'build', kind, at: pick(g.spots[kind]) });
  if (g.deck && able(g.cards, COST.dev)) return act({ type: 'buy' });
  if (g.phase === 'main') {
    const give = RES.find((r) => g.cards[r] >= g.rates[r] + 1); const get = RES.filter((r) => r !== give && g.bank[r]).sort((a, b) => g.cards[a] - g.cards[b])[0];
    if (give && get) return act({ type: 'bank', give: only(give, g.rates[give]), get: only(get, 1) });
    if (s.offer) { const yes = Object.entries(s.offer.answers).find(([, v]) => v); return act(yes ? { type: 'deal', with: yes[0] } : { type: 'cancel' }); }
    const plenty = RES.find((r) => g.cards[r] > 1); const lack = RES.find((r) => !g.cards[r]);
    if (s.players.length > 1 && plenty && lack && Math.random() < 0.3) { act({ type: 'offer', give: only(plenty, 1), get: only(lack, 1) }); for (const p of s.players) if (p.id !== id && !p.out) { if (p.cards[lack]) action(s, p.id, { type: 'answer', yes: Math.random() < 0.7 }); if (s.players.length > 4 && Math.random() < 0.5) action(s, p.id, { type: 'reserve', value: true }); } return undefined; }
  }
  return act({ type: 'done' });
}
function play(s, until = () => false, limit = 12000) { let n = 0; while (!s.winner && n < limit && !until(s)) { step(s); sound(s); s.log = s.log.slice(0, 100); n += 1; } return n; }
const placed = (n) => { const s = init(people(n), false); play(s, () => s.phase !== 'place'); return s; };

test('geometría: vértices y aristas compartidos, orilla en orden', () => {
  for (const [n, hexes, nodes, edges, coast] of [[2, 19, 54, 72, 30], [3, 37, 96, 132, 42]]) { const map = islandMap(n); assert.deepEqual([map.hexes.length, map.nodes.length, map.edges.length, map.coast.length], [hexes, nodes, edges, coast]); map.coast.forEach(({ edge }, i) => { const a = map.edges[edge]; const b = map.edges[map.coast[(i + 1) % coast].edge]; assert.ok([b.a, b.b].some((v) => v === a.a || v === a.b)); }); }
});
test('tablero: cantidades, 6 y 8 separados y puertos sin compartir vértices', () => {
  for (const n of [1, 4, 5, 8]) for (let i = 0; i < 60; i++) {
    const s = init(people(n), false); const map = islandMap(s.size); assert.equal(s.hexes.length, n > 4 ? 37 : 19); assert.equal(s.ports.length, n > 4 ? 12 : 9); assert.equal(s.hexes[s.robber].t, 'desierto');
    s.hexes.forEach((hex, at) => { assert.equal(hex.n === null, hex.t === 'desierto'); if ([6, 8].includes(hex.n)) assert.ok(map.hexes[at].near.every((o) => ![6, 8].includes(s.hexes[o].n))); });
    const ends = s.ports.flatMap(({ edge }) => [map.edges[edge].a, map.edges[edge].b]); assert.equal(new Set(ends).size, ends.length); sound(s);
  }
});
for (const n of [2, 4, 8, 1]) test(`partida guiada completa al azar con ${n}`, () => {
  for (let i = 0; i < 6; i++) { const s = init(people(n), false); const moves = play(s); assert.ok(s.winner, `sin ganador tras ${moves}`); assert.ok(moves > 50); assert.equal(s.phase, 'won'); assert.ok(view(s, 'x').players.find((p) => p.id === s.winner).points >= 10); assert.throws(() => action(s, s.winner, { type: 'roll' }), /terminó/); }
});
test('colocación en serpiente: el segundo pueblo cobra y abre la primera persona', () => {
  const s = init(people(3), false); const order = []; while (s.phase === 'place') { if (s.spot === null) order.push(s.turn); step(s); }
  const map = islandMap(2); assert.ok(order.join().includes('p0') && order.at(-1) === 'p0' && s.turn === 'p0' && s.phase === 'roll');
  for (const p of s.players) { assert.equal(Object.values(s.nodes).filter((x) => x.p === p.id).length, 2); assert.ok(sum(p.cards) <= 3); } assert.ok(map);
});
test('tirar, escasez, ladrón, siete y descartes', () => {
  const s = placed(2); const map = islandMap(2); const hex = s.hexes.findIndex((h, i) => h.n && i !== s.robber); const { t, n } = s.hexes[hex]; s.nodes = {}; s.edges = {};
  s.hexes.forEach((h, i) => { if (i !== hex && h.n === n) h.n = n === 2 ? 12 : 2; }); const rollUntil = (want) => { for (;;) { const c = structuredClone(s); c.phase = 'roll'; action(c, c.turn, { type: 'roll' }); if (c.dice[0] + c.dice[1] === want) return c; } };
  s.nodes[map.hexes[hex].nodes[0]] = { p: 'p0', city: true }; s.nodes[map.hexes[hex].nodes[3]] = { p: 'p1', city: false };
  const a = s.players[0].cards[t]; const b = s.players[1].cards[t]; let c = rollUntil(n); assert.equal(c.players[0].cards[t], a + 2); assert.equal(c.players[1].cards[t], b + 1);
  s.bank[t] = 2; c = rollUntil(n); assert.equal(c.players[0].cards[t], a); assert.equal(c.bank[t], 2); // nadie cobra
  delete s.nodes[map.hexes[hex].nodes[3]]; s.bank[t] = 1; c = rollUntil(n); assert.equal(c.players[0].cards[t], a + 1); // solo una persona: lo que haya
  s.bank[t] = 9; s.robber = hex; c = rollUntil(n); assert.equal(c.players[0].cards[t], a);
  s.players[0].cards = { madera: 9, arcilla: 0, lana: 0, trigo: 0, mineral: 0 }; s.players[1].cards = { madera: 0, arcilla: 8, lana: 0, trigo: 0, mineral: 0 }; c = rollUntil(7); assert.deepEqual(c.owed, { p0: 4, p1: 4 });
  assert.throws(() => action(c, 'p0', { type: 'robber', hex: 0 }), /Ahora no/); assert.throws(() => action(c, 'p1', { type: 'discard', cards: { arcilla: 3 } }), /Descarta 4/);
  action(c, 'p1', { type: 'discard', cards: { arcilla: 4 } }); action(c, 'p0', { type: 'discard', cards: { madera: 4 } }); assert.equal(c.phase, 'robber'); assert.throws(() => action(c, 'p0', { type: 'robber', hex: c.robber }), /otro/);
});
test('caminos: más largo, corte rival, empate y mayor ejército', () => {
  const s = placed(2); s.nodes = {}; s.edges = {}; s.phase = 'main'; s.turn = 'p0'; const map = islandMap(2); const ring = map.coast.map((c) => c.edge);
  const meet = (one, two) => [map.edges[one].a, map.edges[one].b].find((v) => [map.edges[two].a, map.edges[two].b].includes(v)); const tick = () => action(s, 'p0', { type: 'offer', give: { madera: 1 }, get: { lana: 1 } });
  s.players[0].cards.madera += 1; s.bank.madera -= 1; for (const e of ring.slice(0, 4)) s.edges[e] = 'p0'; tick(); assert.equal(s.road, null); s.edges[ring[4]] = 'p0'; tick(); assert.equal(s.road, 'p0'); assert.equal(view(s, 'p0').players[0].road, 5);
  for (const e of ring.slice(10, 15)) s.edges[e] = 'p1'; tick(); assert.equal(s.road, 'p0'); // empate: se conserva
  s.nodes[meet(ring[1], ring[2])] = { p: 'p1', city: false }; tick(); assert.equal(view(s, 'p0').players[0].road, 3); assert.equal(s.road, 'p1');
  s.nodes[meet(ring[12], ring[13])] = { p: 'p0', city: false }; tick(); assert.equal(s.road, null);
});
test('comercio, puertos, cartas y turnos', () => {
  const s = placed(2); s.turn = 'p0'; s.phase = 'main'; const map = islandMap(2); s.nodes = {}; s.edges = {}; s.players[0].cards = { madera: 8, arcilla: 2, lana: 2, trigo: 2, mineral: 2 }; s.players[1].cards = { madera: 0, arcilla: 3, lana: 0, trigo: 0, mineral: 0 };
  const act = (a) => action(s, 'p0', a); assert.throws(() => act({ type: 'bank', give: { madera: 3 }, get: { lana: 1 } }), /no acepta/); act({ type: 'bank', give: { madera: 4 }, get: { lana: 1 } });
  s.nodes[map.edges[s.ports.find((p) => p.kind === 'madera').edge].a] = { p: 'p0', city: false }; act({ type: 'bank', give: { madera: 2 }, get: { mineral: 1 } }); assert.equal(s.players[0].cards.mineral, 3);
  act({ type: 'offer', give: { madera: 1 }, get: { arcilla: 2 } }); assert.throws(() => act({ type: 'deal', with: 'p1' }), /no aceptó/); action(s, 'p1', { type: 'answer', yes: true }); act({ type: 'deal', with: 'p1' }); assert.equal(s.players[1].cards.madera, 1); assert.equal(s.players[0].cards.arcilla, 4);
  s.deck.push('knight', 'monopoly'); act({ type: 'buy' }); assert.throws(() => act({ type: 'dev', card: 'monopoly', res: 'madera' }), /nueva/);
  s.players[0].dev = [{ k: 'monopoly', fresh: false }, { k: 'knight', fresh: false }]; act({ type: 'dev', card: 'monopoly', res: 'arcilla' }); assert.equal(s.players[1].cards.arcilla, 0); assert.throws(() => act({ type: 'dev', card: 'knight' }), /una carta/);
  act({ type: 'done' }); assert.equal(s.turn, 'p1'); assert.throws(() => act({ type: 'roll' }), /Le toca a J1/);
  s.players[0].knights = 2; s.turn = 'p0'; s.phase = 'roll'; s.played = false; act({ type: 'dev', card: 'knight' }); assert.equal(s.army, 'p0'); assert.equal(s.phase, 'robber'); act({ type: 'robber', hex: (s.robber + 1) % 19 }); assert.equal(s.phase, 'roll');
});
test('construcción especial con más de cuatro', () => {
  const s = placed(6); s.phase = 'main'; s.turn = 'p0'; for (const p of s.players) for (const r of RES) { s.bank[r] += p.cards[r]; p.cards[r] = 0; }
  for (const id of ['p2', 'p4']) { action(s, id, { type: 'reserve', value: true }); } for (const r of ['lana', 'trigo', 'mineral']) { s.bank[r] -= 1; s.players[4].cards[r] = 1; }
  action(s, 'p0', { type: 'done' }); assert.equal(s.turn, 'p4'); assert.equal(s.phase, 'special'); assert.throws(() => action(s, 'p4', { type: 'bank', give: { lana: 4 }, get: { trigo: 1 } }), /Ahora no/); action(s, 'p4', { type: 'buy' }); action(s, 'p4', { type: 'done' }); assert.equal(s.turn, 'p1'); assert.equal(s.phase, 'roll'); sound(s);
});
test('la vista no enseña manos, cartas ni el mazo', () => {
  const s = placed(3); s.players[1].dev = [{ k: 'point', fresh: false }]; s.players[1].cards.lana = 7; s.events = [{ type: 'steal', from: 'p0', to: 'p1', r: 'lana' }];
  for (const id of ['p0', 'nadie', '__proto__']) { const g = view(s, id); assert.equal(typeof g.deck, 'number'); const other = g.players[1]; assert.ok(!('cards' in other)); assert.equal(other.dev, 1); assert.equal(other.points, 2); assert.ok(!JSON.stringify(g.players).includes('"point"')); if (id !== 'p0') { assert.equal(g.events[0].r, null); assert.equal(g.cards, null); assert.deepEqual(g.hand, []); } }
  assert.equal(view(s, 'p1').players[1].points, 3);
});
test('entradas maliciosas: error y estado intacto, en guiado y en libre', () => {
  const junk = [undefined, null, -1, 1.5, NaN, Infinity, 1e9, '0', '__proto__', 'constructor', [], {}, [0], true, { madera: -1 }, { madera: 1e9 }, { madera: '1' }, { oro: 1 }, { madera: 0.5 }];
  for (const s of [placed(3), placed(6), init(people(2), true)]) {
    if (!s.free) { s.phase = 'main'; for (const r of RES) { s.players[0].cards[r] += 2; s.bank[r] -= 2; } }
    for (const type of ['roll', 'build', 'remove', 'buy', 'dev', 'robber', 'steal', 'take', 'return', 'give', 'bank', 'offer', 'answer', 'deal', 'discard', 'reserve', 'target', 'board', 'cancel', 'done', 'undo', 'constructor', '', 7]) for (const bad of junk) {
      const c = structuredClone(s); const before = JSON.stringify(c); try { action(c, pick(['p0', 'p1']), { type, kind: pick([bad, 'road', 'town']), at: bad, on: pick([bad, 'node', 'edge']), card: pick([bad, 'plenty', 'monopoly', 'knight']), cards: bad, res: bad, hex: bad, from: bad, to: bad, with: bad, give: bad, get: bad, yes: bad, value: bad, pay: bad }); sound(c); } catch (e) { assert.match(e.message, /[a-záéíóú]/); assert.doesNotMatch(e.message, /undefined|Cannot|not a/); assert.equal(JSON.stringify(c), before, type); }
    }
    for (const bad of [null, undefined, 3, 'roll', {}]) assert.throws(() => action(s, 'p0', bad)); assert.throws(() => action(s, 'otro', { type: 'roll' }), /No estás/);
  }
});
test('retirarse en cualquier fase no atasca; quien queda gana', () => {
  const seen = new Set();
  for (let i = 0; i < 250; i++) {
    const s = init(people(pick([3, 5, 8])), false); const stop = Math.floor(Math.random() * 220); let n = 0; play(s, () => n++ >= stop); if (s.winner) continue;
    while (s.players.filter((p) => !p.out).length > 2) { const phase = s.phase; const gone = Math.random() < 0.6 ? s.turn : pick(s.players.filter((p) => !p.out)).id; seen.add(phase); retire(s, gone, s.players); sound(s); assert.ok(!s.players.find((p) => p.id === s.turn).out); assert.ok(Object.keys(s.owed).every((id) => id !== gone)); let m = 0; play(s, () => m++ >= 6); if (s.winner) break; }
    if (s.winner) continue; retire(s, s.turn, s.players); assert.equal(s.winner, s.players.find((p) => !p.out).id);
  }
  for (const phase of ['place', 'roll', 'main']) assert.ok(seen.has(phase));
});
test('cambiar el orden conserva el turno y la partida termina', () => {
  const s = init(people(4), false); reorder(s, ['p3', 'p0', 'p2', 'p1', 'mira']); assert.equal(s.turn, 'p0'); assert.deepEqual(s.queue, ['p0', 'p2', 'p1', 'p3', 'p3', 'p1', 'p2', 'p0']);
  play(s, () => s.phase === 'main'); const { turn } = s; reorder(s, ['p1', 'p2', 'p3', 'p0']); assert.equal(s.turn, turn); play(s); assert.ok(s.winner);
});
test('libre: sin orden ni costo, ajustes y deshacer', () => {
  const s = init(people(2), true); const start = JSON.stringify({ ...s, log: 0, tick: 0, events: 0, history: 0 }); const act = (id, a) => { action(s, id, a); sound(s); };
  act('p1', { type: 'build', kind: 'town', at: 0 }); act('p0', { type: 'build', kind: 'city', at: 1 }); act('p0', { type: 'build', kind: 'road', at: 40 }); assert.throws(() => act('p0', { type: 'build', kind: 'town', at: 0 }), /libre/); assert.throws(() => act('p0', { type: 'remove', on: 'node', at: 0 }), /no es tuya/); act('p0', { type: 'pay', value: true }); assert.throws(() => act('p0', { type: 'build', kind: 'road', at: 41 }), /alcanza/); act('p0', { type: 'pay', value: false });
  act('p0', { type: 'remove', on: 'node', at: 1 }); assert.equal(s.nodes[1].city, false); act('p0', { type: 'take', cards: { madera: 3 } }); act('p0', { type: 'give', to: 'p1', cards: { madera: 2 } }); act('p1', { type: 'return', cards: { madera: 1 } }); act('p0', { type: 'buy' }); act('p0', { type: 'roll' }); act('p1', { type: 'robber', hex: (s.robber + 1) % 19 });
  assert.throws(() => act('p0', { type: 'take', cards: { madera: 30 } }), /banco/); assert.throws(() => act('p0', { type: 'steal', from: 'p1' }), /ladrón/);
  while (view(s, 'p0').canUndo) act('p0', { type: 'undo' }); assert.equal(JSON.stringify({ ...s, log: 0, tick: 0, events: 0, history: 0 }), start);
  retire(s, 'p0', []); sound(s); assert.equal(s.winner, null);
});
test('cosecha con el banco vacío o con una sola carta: se juega con lo que haya', () => {
  for (const have of [0, 1]) for (const free of [false, true]) {
    const s = init(people(2), free); if (!free) { s.phase = 'main'; s.turn = 'p0'; } for (const r of RES) { s.players[1].cards[r] = s.bank[r]; s.bank[r] = 0; } s.bank.madera = have; s.players[1].cards.madera -= have;
    s.players[0].dev = [{ k: 'plenty', fresh: false }]; s.deck.splice(s.deck.indexOf('plenty'), 1); assert.throws(() => action(s, 'p0', { type: 'dev', card: 'plenty', cards: have ? {} : { madera: 1 } }), /dos recursos/);
    action(s, 'p0', { type: 'dev', card: 'plenty', cards: have ? { madera: 1 } : {} }); assert.equal(s.players[0].cards.madera, have); assert.deepEqual(s.players[0].dev, []); sound(s);
  }
});
test('libre: el banco cambia en una sola acción, se deshace de una vez y espera su turno', () => {
  const s = init(people(2), true); action(s, 'p0', { type: 'take', cards: { madera: 2 } }); const before = JSON.stringify([s.players, s.bank]); const steps = s.history.length;
  assert.throws(() => action(s, 'p0', { type: 'bank', give: { madera: 3 }, get: { trigo: 1 } }), /No tienes/); assert.throws(() => action(s, 'p0', { type: 'bank', give: { madera: 1 }, get: { trigo: 20 } }), /banco/); assert.equal(JSON.stringify([s.players, s.bank]), before);
  action(s, 'p0', { type: 'bank', give: { madera: 1 }, get: { trigo: 2 } }); sound(s); assert.equal(s.players[0].cards.madera, 1); assert.equal(s.players[0].cards.trigo, 2); assert.equal(s.history.length, steps + 1);
  action(s, 'p0', { type: 'undo' }); assert.equal(JSON.stringify([s.players, s.bank]), before); assert.ok(turnActions.includes('bank'));
});
test('libre: no se ofrece robar a quien se quedó sin cartas', () => {
  const s = init(people(2), true); const hex = (s.robber + 1) % 19; action(s, 'p1', { type: 'build', kind: 'town', at: islandMap(2).hexes[hex].nodes[0] }); action(s, 'p1', { type: 'take', cards: { lana: 1 } });
  action(s, 'p0', { type: 'robber', hex }); assert.deepEqual(view(s, 'p0').victims, ['p1']); action(s, 'p1', { type: 'return', cards: { lana: 1 } }); assert.deepEqual(view(s, 'p0').victims, []); assert.equal(view(s, 'p0').loot, false); assert.throws(() => action(s, 'p0', { type: 'steal', from: 'p1' }), /ladrón/);
  action(s, 'p1', { type: 'undo' }); assert.deepEqual(view(s, 'p0').victims, ['p1']); action(s, 'p0', { type: 'steal', from: 'p1' }); assert.equal(s.players[0].cards.lana, 1); sound(s);
});
test('cambiar el orden deja al final a quien ya salió de la sala', () => {
  const s = init(people(3), false); retire(s, 'p1'); reorder(s, ['p2', 'p0']); assert.deepEqual(s.players.map((p) => p.id), ['p2', 'p0', 'p1']);
});
test('ajustes: meta y tablero solo del anfitrión y antes de empezar; reiniciar conserva la meta', () => {
  const s = init(people(2), false, undefined, { target: 12 }); assert.equal(s.target, 12); assert.throws(() => action(s, 'p1', { type: 'target', value: 9 }), /anfitriona/); action(s, 'p0', { type: 'target', value: 9 }); const old = JSON.stringify(s.hexes); action(s, 'p0', { type: 'board' }); assert.notEqual(JSON.stringify(s.hexes), old); step(s); if (s.spot === null) step(s);
  assert.throws(() => action(s, 'p0', { type: 'board' }), /piezas/); assert.throws(() => action(s, 'p0', { type: 'target', value: 10 }), /empezó/); assert.equal(init(people(2), false, s).target, 9); assert.equal(init(people(2), false, undefined, { target: 99 }).target, 10);
});
