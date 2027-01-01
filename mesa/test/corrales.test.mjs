import assert from 'node:assert/strict';
import { test } from 'node:test';
import { action as libre, init as abrirLibre, view as verLibre } from '../games/paw.mjs';
import { action as guiado, init as abrirGuiado, view as verGuiado } from '../games/pigs.mjs';
import { BOARDS } from '../public/corrales.js';
import { TABLEROS, boardOf } from '../public/tableros.js';
const HOLE = 41; const far = ([ax, ay], [bx, by]) => Math.hypot(ax - bx, ay - by);

/** Contorno en puntos de un <circle> o de un trazo con M L Q C A H V Z (absolutos o relativos). */
function points(shape) {
  const round = /cx="([\d.]+)" cy="([\d.]+)" r="([\d.]+)"/.exec(shape);
  if (round) { const [x, y, r] = round.slice(1).map(Number); return Array.from({ length: 180 }, (_, i) => [x + r * Math.cos((i * Math.PI) / 90), y + r * Math.sin((i * Math.PI) / 90)]); }
  const out = []; let at = [0, 0]; const size = { M: 2, L: 2, Q: 4, C: 6, A: 7, H: 1, V: 1 }; const STEPS = 24;
  for (const [, letter, rest] of (/ d="([^"]+)"/.exec(shape)?.[1] ?? shape).matchAll(/([a-z])([^a-z]*)/gi)) {
    const kind = letter.toUpperCase(); if (kind === 'Z') continue; assert.ok(size[kind], `trazo ${letter}`);
    const numbers = (rest.match(/-?[\d.]+/g) || []).map(Number); assert.equal(numbers.length % size[kind], 0);
    for (let i = 0; i < numbers.length; i += size[kind]) {
      const n = numbers.slice(i, i + size[kind]); const [ox, oy] = letter === kind ? [0, 0] : at; const from = at;
      if (kind === 'H') at = [ox + n[0], from[1]]; else if (kind === 'V') at = [from[0], oy + n[0]]; else at = [ox + n.at(-2), oy + n.at(-1)];
      if (kind === 'Q' || kind === 'C') {
        const stops = [from]; for (let j = 0; j < n.length; j += 2) stops.push([ox + n[j], oy + n[j + 1]]);
        for (let j = 1; j <= STEPS; j++) { let line = stops; while (line.length > 1) line = line.slice(1).map(([x, y], k) => [line[k][0] + (x - line[k][0]) * (j / STEPS), line[k][1] + (y - line[k][1]) * (j / STEPS)]); out.push(line[0]); }
      } else if (kind === 'A') {
        const [dx, dy] = [(at[0] - from[0]) / 2, (at[1] - from[1]) / 2]; const half = Math.hypot(dx, dy); const r = Math.max(n[0], half); const lift = (Math.sqrt(r * r - half * half) / half) * (n[3] === n[4] ? -1 : 1);
        const [cx, cy] = [from[0] + dx - dy * lift, from[1] + dy + dx * lift]; const start = Math.atan2(from[1] - cy, from[0] - cx); let sweep = Math.atan2(at[1] - cy, at[0] - cx) - start;
        if (n[4] && sweep < 0) sweep += 2 * Math.PI; if (!n[4] && sweep > 0) sweep -= 2 * Math.PI;
        for (let j = 1; j <= STEPS; j++) out.push([cx + r * Math.cos(start + (sweep * j) / STEPS), cy + r * Math.sin(start + (sweep * j) / STEPS)]);
      } else out.push(at);
    }
  }
  return out;
}
const sides = (shape) => shape.map((p, i) => [p, shape[(i + 1) % shape.length]]);
const inside = ([x, y], shape) => sides(shape).reduce((odd, [[ax, ay], [bx, by]]) => (ay > y) !== (by > y) && x < ax + ((y - ay) * (bx - ax)) / (by - ay) ? !odd : odd, false);
const toEdge = (p, shape) => Math.min(...sides(shape).map(([a, b]) => { const length = far(a, b) ** 2; const k = length ? Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / length)) : 0; return far(p, [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]); }));
/** Separación entre dos contornos ajenos; negativa si uno entra en el otro. */
const gap = (a, b) => (a.some((p) => inside(p, b)) || b.some((p) => inside(p, a)) ? -1 : Math.min(...a.map((p) => toEdge(p, b))));

test('cada tablero elegible tiene disposición propia y uno desconocido cae en la huella', () => {
  assert.deepEqual(Object.keys(TABLEROS), BOARDS.map(({ id }) => id));
  assert.equal(new Set(BOARDS.map(({ id }) => boardOf(id).frame)).size, BOARDS.length);
  for (const id of [undefined, 'otro', 'constructor']) assert.equal(boardOf(id), TABLEROS.huella);
});
for (const { id } of BOARDS) {
  const { frame, zones, view, collar, stones = [] } = boardOf(id); const border = points(frame); const shapes = Object.fromEntries(Object.entries(zones).map(([spot, zone]) => [spot, points(zone.shape)]));
  const pens = [1, 2, 3, 4, 5]; const slots = pens.flatMap((spot) => zones[spot].slots);
  test(`${id}: cada corral tiene sus huecos, dentro y sin encimarse`, () => {
    for (const spot of pens) {
      assert.equal(zones[spot].slots.length, spot);
      for (const slot of zones[spot].slots) { assert.ok(inside(slot, shapes[spot]), `hueco fuera del ${spot}`); assert.ok(toEdge(slot, shapes[spot]) >= HOLE - 0.5, `hueco del ${spot} sale ${toEdge(slot, shapes[spot])}`); }
    }
    slots.forEach((a, i) => slots.slice(i + 1).forEach((b) => assert.ok(far(a, b) >= HOLE * 2, `${a} y ${b}`)));
    for (const slot of slots) assert.ok(!inside(slot, shapes[6]) && toEdge(slot, shapes[6]) >= HOLE, 'hueco sobre el pozo');
  });
  test(`${id}: los corrales no se enciman y caben en el marco, y el marco en el cuadro`, () => {
    const [left, top, width, height] = view.split(' ').map(Number); const over = id === 'huella' ? 28 : 0; // los dedos de la huella siempre han asomado del cuadro
    for (const [x, y] of border) assert.ok(x >= left - over && x <= left + width + over && y >= top - over && y <= top + height + over, `marco en ${x},${y}`);
    for (const a of [1, 2, 3, 4, 5, 6]) {
      for (const p of shapes[a]) assert.ok(inside(p, border), `el ${a} sale del marco en ${p}`);
      for (let b = a + 1; b <= 6; b++) if (!(collar && a === 5 && b === 6)) assert.ok(gap(shapes[a], shapes[b]) > 0, `${a} y ${b} se enciman`);
    }
    if (collar) assert.ok(shapes[6].every((p) => inside(p, shapes[5])), 'el pozo va dentro del 5');
    assert.ok(points(zones[6].pit).every((p) => inside(p, shapes[6]))); assert.equal(zones[6].label, undefined);
    for (const stone of stones) assert.ok(inside(stone, border) && Object.values(shapes).every((shape) => !inside(stone, shape) && toEdge(stone, shape) >= 9), `piedra en ${stone}`);
  });
  test(`${id}: ninguna ficha tapa los números`, () => {
    for (const spot of pens) {
      const half = spot === 4 && id === 'huella' ? 9 : 13;
      for (const slot of slots) { assert.ok(far(zones[spot].label, slot) >= HOLE + half, `número ${spot}: ${far(zones[spot].label, slot)}`); assert.ok(far(zones[spot].badge, slot) >= 70, `placa ${spot}: ${far(zones[spot].badge, slot)}`); } // en 3D: base de 35 y placa de 35
    }
  });
}
test('cualquiera cambia el tablero en libre y guiado, también antes de empezar, y el reinicio lo conserva', () => {
  const people = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }];
  for (const [init, action, view] of [[abrirLibre, libre, verLibre], [abrirGuiado, guiado, verGuiado]]) {
    const state = init(people); assert.equal(view(state, 'a').board, 'huella');
    for (const { id } of BOARDS) { action(state, 'b', { type: 'board', board: id }, people); assert.equal(view(state, 'a').board, id); }
    assert.throws(() => action(state, 'a', { type: 'board', board: 'luna' }, people)); assert.equal(init(people, true, state).board, 'sendero');
  }
});
