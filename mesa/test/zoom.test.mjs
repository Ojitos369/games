import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX, blend, fit, toward } from '../public/lente.js';
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≠ ${b}`);
const under = (zoom, [vx, vy]) => [zoom.x + (vx - 0.5) / zoom.k, zoom.y + (vy - 0.5) / zoom.k];
test('el zoom respeta sus límites y nunca deja ver fuera del tablero', () => {
  assert.deepEqual(fit(0.2, 9, -9), { k: 1, x: 0.5, y: 0.5 });
  assert.deepEqual(fit(99, 0, 1), { k: MAX, x: 0.125, y: 0.875 });
});
test('acercar deja quieto el punto bajo el dedo, también a medio camino', () => {
  const from = fit(1.5, 0.45, 0.55); const at = [0.6, 0.35]; const goal = toward(from, 3, at);
  for (const t of [0, 0.3, 0.8, 1]) under(blend(from, goal, t), at).forEach((value, axis) => near(value, under(from, at)[axis]));
});
test('alejar del todo vuelve a la vista completa', () => assert.deepEqual(toward(fit(3, 0.2, 0.8), 0.5, [0.1, 0.9]), { k: 1, x: 0.5, y: 0.5 }));
