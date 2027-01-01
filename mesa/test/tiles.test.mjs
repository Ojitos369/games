import assert from 'node:assert/strict';
import { test } from 'node:test';
import { init, view } from '../games/tiles.mjs';
test('Rummi reparte 14 fichas a cada quien y siempre quedan para robar', () => {
  for (let n = 1; n <= 8; n += 1) { const players = Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}` })); const v = view(init(players), 'p0');
    assert.ok(v.players.every((p) => p.handCount === 14)); assert.equal(v.bagCount, (n > 4 ? 212 : 106) - 14 * n); }
});
