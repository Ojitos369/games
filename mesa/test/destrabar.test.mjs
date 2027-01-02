import { test } from 'node:test';
import assert from 'node:assert/strict';
import { make } from '../games/uno.mjs';

const mod = make('colors'); const people = ['a', 'b', 'c'].map((id) => ({ id, name: id.toUpperCase() }));
const at = (kind, next) => { const s = mod.init(people, true); const seat = s.turn; const wild = { id: 'w', claro: null }; wild[s.side] = { kind, color: null }; s.hands[people[seat].id].push(wild); return [s, people[seat].id, people[(seat + 1) % 3].id, next]; };
for (const kind of ['comodin', 'comodin4']) test(`uno: se puede saltar a quien se fue sin elegir color (${kind})`, () => {
  const [s, id, next] = at(kind); mod.action(s, id, { type: 'play', cardId: 'w' }, people); assert.equal(s.pending.by, id);
  mod.skip(s, id, people); assert.equal(s.pending, null); assert.ok(s.color); assert.equal(people[s.turn].id, next);
  if (!s.chain) return; const before = s.hands[next].length; // y a quien se fue debiendo el castigo
  mod.skip(s, next, people); assert.equal(s.chain, null); assert.equal(s.hands[next].length, before + 4); assert.notEqual(people[s.turn].id, next);
});
