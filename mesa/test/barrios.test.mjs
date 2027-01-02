import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomInt } from 'node:crypto';
import { init, action, view, retire, reorder, BOARD } from '../games/barrios.mjs';
const people = (n = 3) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}` }));
const pick = (list) => list[randomInt(list.length)];
const deedsOf = (s, id) => s.deeds.flatMap((deed, at) => (deed?.owner === id ? [at] : []));
function sound(s) {
  for (const p of s.players) { assert.ok(Number.isInteger(p.cash) && p.cash >= 0, `dinero ${p.cash}`); if (p.out) assert.equal(deedsOf(s, p.id).length + p.cards.length + p.cash, 0); }
  const houses = s.deeds.reduce((sum, d) => sum + (d && d.houses < 5 ? d.houses : 0), 0); const hotels = s.deeds.filter((d) => d?.houses === 5).length; assert.ok(houses <= 32 && hotels <= 12);
  for (const deck of ['azar', 'vecinos']) { const held = s.players.flatMap((p) => p.cards).filter((c) => c === deck).length; assert.equal(new Set(s.decks[deck]).size, s.decks[deck].length); assert.equal(s.decks[deck].length + held, 16); }
  for (const d of s.deeds) if (d) { assert.ok(!d.owner || s.players.some((p) => p.id === d.owner && !p.out)); if (!d.owner) assert.ok(!d.houses && !d.mortgaged); }
}
const tryTo = (s, id, a) => { try { action(s, id, a); return true; } catch { return false; } };
/** Una jugada al azar de quien la fase espera; falla si nadie puede avanzar. */
function step(s) {
  const turn = s.turn; const p = s.players.find((x) => x.id === turn);
  if (s.phase === 'roll') { if (p.jail && randomInt(2)) tryTo(s, turn, { type: p.cards.length ? 'card' : 'bail' }); else action(s, turn, { type: 'roll' }); }
  else if (s.phase === 'buy') { if (randomInt(5) === 0 || !tryTo(s, turn, { type: 'buy' })) action(s, turn, { type: 'decline' }); }
  else if (s.phase === 'auction') { const q = pick(s.players.filter((x) => !x.out && x.id !== s.auction.by && !s.auction.out.includes(x.id))); if (randomInt(2) || !tryTo(s, q.id, { type: 'bid', amount: s.auction.bid + 10 })) action(s, q.id, { type: 'pass' }); }
  else if (s.phase === 'debt') {
    const id = s.debts[0].from; if (tryTo(s, id, { type: 'settle' })) return;
    for (const at of deedsOf(s, id)) if (tryTo(s, id, { type: 'unbuild', at }) || tryTo(s, id, { type: 'mortgage', at })) return; action(s, id, { type: 'bankrupt' });
  } else if (s.phase === 'end') {
    for (const at of deedsOf(s, turn)) if (p.cash > 300) { tryTo(s, turn, { type: 'build', at }); if (s.deeds[at].mortgaged) tryTo(s, turn, { type: 'lift', at }); }
    const other = s.players.find((x) => !x.out && x.id !== turn); const lands = other ? deedsOf(s, other.id) : [];
    if (lands.length && randomInt(3) === 0 && tryTo(s, turn, { type: 'offer', to: other.id, give: { cash: Math.min(p.cash, 250), deeds: deedsOf(s, turn).slice(0, randomInt(2)) }, want: { deeds: [pick(lands)] } })) tryTo(s, other.id, { type: pick(['accept', 'reject']), id: s.trades.at(-1).id });
    action(s, turn, { type: 'end' });
  } else assert.fail(`fase ${s.phase}`);
}
for (const n of [2, 4, 8]) test(`partida guiada completa con ${n}`, () => {
  let plays = 0; const phases = new Set();
  for (let game = 0; game < 6; game++) { const s = init(people(n), false, undefined, { rounds: [100, 60, 40][game % 3] }); let k = 0; if (!game) Object.assign(s, { phase: 'debt', debts: [{ from: 'p0', to: 'p1', amount: 900, why: 'x' }] }); while (s.phase !== 'finished') { phases.add(s.phase); step(s); sound(s); k++; assert.ok(k < 60000, 'no termina'); } plays += k; assert.ok(s.players.some((p) => p.id === s.winner && !p.out)); }
  assert.ok(plays > 500); for (const phase of ['roll', 'buy', 'auction', 'debt', 'end']) assert.ok(phases.has(phase), phase);
});
test('el tablero tiene 40 casillas con su reparto', () => { const count = (kind) => BOARD.filter((x) => x.kind === kind).length; assert.deepEqual([BOARD.length, count('calle'), count('estacion'), count('servicio'), count('azar'), count('vecinos'), count('impuesto')], [40, 22, 4, 2, 3, 3, 2]); assert.equal(new Set(BOARD.filter((x) => x.kind === 'calle').map((x) => x.group)).size, 8); });
test('alquiler: grupo, casas, estaciones y servicios', () => {
  const s = init(people(2), false); const rent = (at) => view(s, 'p0').deeds[at].rent; s.deeds[6].owner = 'p0'; assert.equal(rent(6), BOARD[6].rent[0]); s.deeds[8].owner = 'p0'; assert.equal(rent(6), BOARD[6].rent[0] * 2); s.deeds[6].houses = 5; assert.equal(rent(6), BOARD[6].rent[5]);
  for (const [i, at] of [5, 15, 25, 35].entries()) { s.deeds[at].owner = 'p0'; assert.equal(rent(5), [25, 50, 100, 200][i]); } s.deeds[13].owner = 'p0'; s.dice = [3, 4]; assert.equal(rent(13), 28); s.deeds[28].owner = 'p0'; assert.equal(rent(13), 70); s.deeds[13].mortgaged = true; assert.equal(rent(13), 0);
});
test('construir parejo, existencias e hipotecas', () => {
  const s = init(people(2), false); action(s, 'p0', { type: 'config', config: { cash: 5000 } }); s.deeds[6].owner = 'p0'; assert.throws(() => action(s, 'p0', { type: 'build', at: 6 }), /grupo/); s.deeds[8].owner = 'p0'; action(s, 'p0', { type: 'build', at: 6 }); assert.throws(() => action(s, 'p0', { type: 'build', at: 6 }), /parejo/); assert.throws(() => action(s, 'p0', { type: 'mortgage', at: 8 }), /casas/);
  action(s, 'p0', { type: 'unbuild', at: 6 }); const { cash } = s.players[0]; action(s, 'p0', { type: 'mortgage', at: 6 }); assert.equal(s.players[0].cash, cash + 55); action(s, 'p0', { type: 'lift', at: 6 }); assert.equal(s.players[0].cash, cash - 6);
  for (const at of [1, 3, 4, 11, 12, 14, 16, 18, 19]) Object.assign(s.deeds[at], { owner: 'p1', houses: at === 19 ? 0 : 4 }); assert.equal(view(s, 'p0').stock.houses, 0); assert.throws(() => action(s, 'p0', { type: 'build', at: 6 }), /No quedan casas/);
});
test('cárcel: tres intentos y fianza', () => {
  for (let game = 0; game < 40; game++) { const s = init(people(2), false); Object.assign(s.players[0], { jail: 3, position: 10 }); action(s, 'p0', { type: 'roll' }); assert.equal(s.dice[0] === s.dice[1] || s.events.some((e) => e.k === 'pay' && e.from === 'p0' && e.amount === 50), true); assert.notEqual(s.events.find((e) => e.k === 'walk'), undefined); }
  const s = init(people(2), false); Object.assign(s.players[0], { jail: 1, position: 10 }); action(s, 'p0', { type: 'bail' }); assert.equal(s.phase, 'roll'); assert.equal(s.players[0].cash, 1450);
});
test('quiebra: lo suyo pasa a quien debía y gana la última persona', () => {
  const s = init(people(2), false); s.deeds[1].owner = 'p0'; s.players[0].cash = 10; s.players[0].cards = ['azar']; s.decks.azar = s.decks.azar.filter((c) => c !== 13); s.debts = [{ from: 'p0', to: 'p1', amount: 900, why: 'x' }]; s.phase = 'debt'; action(s, 'p0', { type: 'bankrupt' }); assert.equal(s.winner, 'p1'); assert.equal(s.deeds[1].owner, 'p1'); assert.equal(s.players[1].cash, 1510); sound(s);
});
test('tratos: aceptar mueve todo y los de otro no se tocan', () => {
  const s = init(people(3), false); s.deeds[1].owner = 'p1'; action(s, 'p0', { type: 'offer', to: 'p1', give: { cash: 100 }, want: { deeds: [1] } }); const { id } = s.trades[0]; assert.throws(() => action(s, 'p2', { type: 'accept', id })); action(s, 'p1', { type: 'accept', id }); assert.equal(s.deeds[1].owner, 'p0'); assert.deepEqual(s.players.map((p) => p.cash), [1400, 1600, 1500]); assert.equal(s.turn, 'p0');
});
test('la vista no muestra mazos ni historial, tampoco a quien mira', () => { const s = init(people(2), false); for (const id of ['p0', 'nadie']) { const v = view(s, id); assert.deepEqual(v.decks, { azar: 16, vecinos: 16 }); assert.equal(v.history, undefined); assert.equal(v.turn, 'p0'); } });
test('entradas maliciosas no cambian nada', () => {
  const bad = [undefined, null, -1, 1.5, NaN, Infinity, 1e9, '1', {}, [], '__proto__', true]; const types = ['roll', 'buy', 'build', 'unbuild', 'mortgage', 'lift', 'bid', 'pay', 'collect', 'move', 'draw', 'release', 'offer', 'accept', 'reject', 'piece', 'config', 'constructor', 'toString', '__proto__', 'hammer', 'settle', 'bankrupt', 'end'];
  for (const free of [true, false]) for (const type of types) for (const x of bad) { const s = init(people(2), free); const before = JSON.stringify(s); try { action(s, 'p1', { type, at: x, to: x, amount: x, price: x, deck: x, id: x, piece: x, config: x, give: x, want: { deeds: [x], cash: x } }); sound(s); } catch { assert.equal(JSON.stringify(s), before); } }
  const s = init(people(2), true); assert.throws(() => action(s, 'x', { type: 'roll' })); assert.throws(() => action(s, 'p0', { type: 'pay', to: null, amount: 1501 }));
});
test('retirarse en cualquier fase nunca atasca', () => {
  const seen = new Set(); const forced = [{}, { phase: 'buy', offer: 1 }, { phase: 'auction', auction: { at: 1, bid: 0, by: null, out: [] } }, { phase: 'debt', debts: [{ from: 'p0', to: 'p1', amount: 900, why: 'x' }] }, { phase: 'end' }]; // cada fase sale al menos una vez, sin depender de los dados
  for (let game = 0; game < 60; game++) { const s = Object.assign(init(people(4), false), structuredClone(forced[game])); for (let k = forced[game] ? 0 : randomInt(400); k > 0 && s.phase !== 'finished'; k--) step(s); while (s.phase !== 'finished') { seen.add(s.phase); retire(s, pick(s.players.filter((p) => !p.out)).id); sound(s); for (let k = 0; k < 20 && s.phase !== 'finished'; k++) step(s); } assert.ok(s.winner); }
  for (const phase of ['roll', 'buy', 'auction', 'debt', 'end']) assert.ok(seen.has(phase), phase);
});
test('reordenar conserva el turno y una persona sola puede practicar', () => { const s = init(people(3), false); reorder(s, ['p2', 'p0', 'p1']); assert.equal(s.turn, 'p0'); assert.equal(s.players[0].id, 'p2'); const solo = init(people(1), false); for (let k = 0; k < 300 && solo.phase !== 'finished'; k++) { step(solo); sound(solo); } });
test('libre: cualquiera mueve, paga, toma, devuelve y deshace', () => {
  const s = init(people(2), true); action(s, 'p1', { type: 'move', to: 39 }); action(s, 'p1', { type: 'buy', at: 39 }); action(s, 'p0', { type: 'buy', at: 1, price: 0 }); action(s, 'p0', { type: 'build', at: 1 }); action(s, 'p0', { type: 'pay', to: 'p1', amount: 40 }); action(s, 'p0', { type: 'collect', amount: 10 }); action(s, 'p0', { type: 'draw', deck: 'azar' }); action(s, 'p0', { type: 'release', at: 1 }); sound(s); assert.equal(s.deeds[1].owner, null); action(s, 'p1', { type: 'undo' }); assert.equal(s.deeds[1].owner, 'p0'); assert.equal(s.deeds[1].houses, 1); assert.equal(view(s, 'p0').turn, null);
});
test('si alguien más se retira, quien iba a tirar conserva su tirada', () => { const s = init(people(3), false); retire(s, 'p2'); assert.equal(s.phase, 'roll'); assert.equal(s.turn, 'p0'); action(s, 'p0', { type: 'roll' }); const t = init(people(3), false); retire(t, 'p0'); assert.deepEqual([t.turn, t.phase], ['p1', 'roll']); });
test('el dinero inicial no llega a quien ya salió', () => { const s = init(people(3), false); retire(s, 'p2'); action(s, 'p0', { type: 'config', config: { cash: 2500 } }); assert.deepEqual(s.players.map((p) => p.cash), [2500, 2500, 0]); sound(s); });
test('tratos con casas en el grupo: en libre solo cuenta la propia calle', () => {
  for (const free of [true, false]) { const s = init(people(2), free); Object.assign(s.deeds[1], { owner: 'p0', houses: 1 }); s.deeds[3].owner = 'p1'; const offer = () => action(s, 'p1', { type: 'offer', to: 'p0', give: { deeds: [3] }, want: { cash: 50 } }); if (free) { offer(); action(s, 'p0', { type: 'accept', id: s.trades[0].id }); assert.equal(s.deeds[3].owner, 'p0'); assert.throws(() => action(s, 'p0', { type: 'offer', to: 'p1', give: { deeds: [1] }, want: {} }), /casas/); } else assert.throws(offer, /casas/); }
});
test('vender un hotel sin casas en el banco baja parejo todo el grupo', () => {
  for (const [taken, left] of [[32, 0], [29, 1]]) { const s = init(people(2), false); for (const at of [6, 8, 9]) if (s.deeds[at]) Object.assign(s.deeds[at], { owner: 'p0', houses: 5 }); let rest = taken; for (const at of [11, 12, 14, 16, 18, 19, 21, 23]) { Object.assign(s.deeds[at], { owner: 'p1', houses: Math.min(4, rest) }); rest -= s.deeds[at].houses; } action(s, 'p0', { type: 'unbuild', at: 6 }); assert.deepEqual([s.deeds[6].houses, s.deeds[8].houses], [left, left]); assert.equal(s.players[0].cash, 1500 + ((10 - left * 2) * BOARD[6].build) / 2); sound(s); }
  const s = init(people(2), true); for (const at of [6, 8]) Object.assign(s.deeds[at], { owner: 'p0', houses: 5 }); for (const at of [11, 12, 14, 16, 18, 19, 21, 23]) Object.assign(s.deeds[at], { owner: 'p1', houses: 4 }); action(s, 'p0', { type: 'unbuild', at: 6 }); assert.deepEqual([s.deeds[6].houses, s.deeds[8].houses], [0, 5]);
});
test('subasta: se puede pujar de uno en uno hasta todo el dinero', () => { const s = init(people(2), false); Object.assign(s, { phase: 'auction', auction: { at: 1, bid: 100, by: 'p0', out: [] } }); s.players[1].cash = 105; assert.throws(() => action(s, 'p1', { type: 'bid', amount: 106 }), /alcanza/); action(s, 'p1', { type: 'bid', amount: 105 }); assert.equal(s.auction.by, 'p1'); });
test('tras una quiebra, la siguiente persona empieza tirando', () => { const s = init(people(3), false); s.players[0].cash = 10; Object.assign(s, { phase: 'debt', debts: [{ from: 'p0', to: 'p1', amount: 900, why: 'x' }] }); action(s, 'p0', { type: 'bankrupt' }); assert.deepEqual([s.turn, s.phase], ['p1', 'roll']); action(s, 'p1', { type: 'roll' }); });
