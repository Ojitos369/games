import { test } from 'node:test';
import assert from 'node:assert/strict';
import { make } from '../games/uno.mjs';

const mod = make('colors'); const people = ['a', 'b', 'c'].map((id) => ({ id, name: id.toUpperCase() }));
test('uno: elegir quién empieza cuenta la carta inicial aunque alguien ya se haya ido', () => {
  const s = mod.init(people, false); Object.assign(s, { turn: 1, lead: 1, pending: null, chain: null, direction: 1, opener: 0 }); s.hands.a = s.hands.a.slice(0, 7); s.hands.b = s.hands.b.slice(0, 7); s.hands.c = s.hands.c.slice(0, 7); s.hands.a.push({ id: 'x1' }, { id: 'x2' });
  mod.retire(s, 'b', people); mod.first(s, 'c'); assert.equal(s.hands.c.length, 9); assert.equal(s.hands.a.length, 7); assert.equal(people[s.turn].id, 'a');
});
const at = (kind, next) => { const s = mod.init(people, true); Object.assign(s, { direction: 1, pending: null, chain: null, color: 'rojo' }); /* la carta inicial es al azar */ const seat = s.turn; const wild = { id: 'w', claro: null }; wild[s.side] = { kind, color: null }; s.hands[people[seat].id].push(wild); return [s, people[seat].id, people[(seat + 1) % 3].id, next]; };
for (const kind of ['comodin', 'comodin4']) test(`uno: se puede saltar a quien se fue sin elegir color (${kind})`, () => {
  const [s, id, next] = at(kind); mod.action(s, id, { type: 'play', cardId: 'w' }, people); assert.equal(s.pending.by, id);
  mod.skip(s, id, people); assert.equal(s.pending, null); assert.ok(s.color); assert.equal(people[s.turn].id, next);
  if (!s.chain) return; const before = s.hands[next].length; // y a quien se fue debiendo el castigo
  mod.skip(s, next, people); assert.equal(s.chain, null); assert.equal(s.hands[next].length, before + 4); assert.notEqual(people[s.turn].id, next);
});
