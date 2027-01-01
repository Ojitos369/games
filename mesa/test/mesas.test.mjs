import test from 'node:test';
import assert from 'node:assert/strict';
import { action, init, view } from '../games/pairs.mjs';

const solo = [{ id: 'a', name: 'Ana' }];
const setup = { type: 'setup', pairs: 2, theme: 'figuras', layout: 'cuadro' };

test('Memorama individual cuenta cada segundo giro válido y reinicia al repartir', () => {
  const s = init(solo, false);
  const play = (a) => action(s, 'a', a);
  const flip = (index) => play({ type: 'flip', index });
  const attempts = () => view(s, 'a').attempts;
  play(setup);
  const groups = Object.values(Object.groupBy(s.cards, (card) => card.value));
  flip(0);
  assert.throws(() => flip(0));
  assert.equal(attempts(), 0);
  flip(groups[1][0].index);
  assert.equal(attempts(), 1);
  play({ type: 'continue' });
  assert.equal(attempts(), 1);
  for (const group of groups) for (const card of group) flip(card.index);
  assert.equal(s.finished, true);
  assert.equal(attempts(), 3);
  play(setup);
  assert.equal(attempts(), 0);
});

test('Memorama libre y multijugador conservan su puntuación sin contar intentos individuales', () => {
  for (const s of [init(solo), init([...solo, { id: 'b', name: 'Beto' }], false)]) {
    for (const index of [0, 1]) action(s, 'a', { type: 'flip', index });
    assert.equal(s.attempts, 0);
  }
});
