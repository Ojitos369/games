// Geometría del tablero de No te enojes, sin DOM: la comparten la mesa 3D, las miniaturas, el servidor (nombres) y las pruebas.
// De 4 a 12 colores. Una casilla mide 100 unidades; cada vista gira para dejar tu casa abajo.
// Todas las pistas tienen las mismas casillas por color, así que cambiar de pista no mueve ninguna ficha de su avance.
export const TRACKS = { cruz: 'Cruz', rueda: 'Rueda', flor: 'Flor', estrella: 'Estrella', molino: 'Molino', serpiente: 'Serpiente' };
export const isTrack = (id) => typeof id === 'string' && Object.hasOwn(TRACKS, id);
/** Fichas por color: cuatro y, desde largo 5, una por casilla de largo. */
export const piecesFor = (side) => Math.max(4, side);
const CELL = 100; const EDGE = 44; // separación entre centros y radio dibujado
const spin = ([x, y], turn) => [x * Math.cos(turn) - y * Math.sin(turn), x * Math.sin(turn) + y * Math.cos(turn)];
const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const span = (from, to, step) => Array.from({ length: Math.floor((to - from) / step + 1e-9) + 1 }, (_, i) => from + i * step);
const houseScale = (arms) => Math.max(0.88, 0.5 + 3 / arms);

/** Reparte `count` casillas a la misma distancia sobre una curva [x, y] = curve(t), con t de 0 a 1. */
function spread(curve, count) {
  const points = span(0, 400, 1).map((i) => curve(i / 400)); const sums = [0]; points.slice(1).forEach((point, i) => sums.push(sums[i] + gap(points[i], point)));
  return Array.from({ length: count }, (_, i) => { const want = ((i + 0.5) / count) * sums.at(-1); const at = sums.findIndex((sum) => sum >= want); const part = (want - sums[at - 1]) / (sums[at] - sums[at - 1]);
    return [0, 1].map((axis) => points[at - 1][axis] + (points[at][axis] - points[at - 1][axis]) * part); });
}
// Contornos cerrados de radio 1, un tramo por color, con el brazo hacia arriba (y negativa).
const outlines = {
  rueda: (arms, wave) => (t) => { const turn = ((t * 2 - 1) * Math.PI) / arms; const r = 1 + wave * Math.cos(turn * arms); return [r * Math.sin(turn), -r * Math.cos(turn)]; },
  estrella: (arms, deep) => { const half = Math.PI / arms; const x = deep * Math.sin(half); const y = deep * Math.cos(half); return (t) => { const side = t * 2 - 1; return [x * side, -1 + (1 - y) * Math.abs(side)]; }; },
};
/** Brazo de tres carriles sobre una línea que se curva: bend(avance de 0 a 1) da su rumbo. */
function curvedArm(side, inner, step, bend) {
  const rows = []; let [x, y] = [0, -inner]; const fine = 20;
  for (let i = 0; i < side * fine; i++) { const turn = bend((i + 0.5) / (side * fine)); x += (Math.sin(turn) * step) / fine; y -= (Math.cos(turn) * step) / fine; if (i % fine === fine / 2 - 1) rows.push([x, y, bend((i + 1) / (side * fine))]); }
  const lane = (off) => rows.map(([cx, cy, turn]) => [cx + off * Math.cos(turn), cy + off * Math.sin(turn)]); const middle = lane(0);
  return { ring: [...lane(-CELL), middle.at(-1), ...lane(CELL).reverse()], lane: middle.slice(0, -1).reverse() };
}
/** Pétalo: un arco casi cerrado de `open` radianes a cada lado, con el camino final saliendo por la abertura. */
function petal(arms, side, open, room, size) {
  const r = CELL / 2 / Math.sin(open / side / 2); const far = Math.max(((r + 50) / Math.sin(Math.PI / arms)) * 0.9, room + 50 + CELL * (side - 1) - r) * size; const step = (far + r - room - 50) / (side - 1);
  return { ring: span(-side, side, 1).map((i) => [r * Math.sin((i * open) / side), -far - r * Math.cos((i * open) / side)]), lane: span(1, side - 1, 1).map((i) => [0, -(far + r - step * i)]) };
}
const BENDS = { molino: (size) => (t) => size * t, serpiente: (size) => (t) => size * Math.sin(t * 2 * Math.PI) };

/** Un tramo de la pista (el brazo de arriba) que no se encima consigo mismo ni con sus vecinos; null si no cabe. */
function fit(arms, side, make) {
  const turns = span(0, arms - 1, 1).map((arm) => (arm * 2 * Math.PI) / arms);
  for (let size = 1; size < 4; size *= 1.02) {
    const made = make(size); const flip = (cells) => cells.map(([x, y]) => [-x, y]); const part = { ring: flip(made.ring), lane: flip(made.lane) }; /* en espejo: se avanza hacia la derecha */ const own = [...part.ring, ...part.lane]; const near = turns.flatMap((turn) => own.map((cell) => spin(cell, turn)));
    if (!own.every((cell, i) => near.every((other, j) => i === j || gap(cell, other) >= CELL - 0.05))) continue;
    const inner = Math.min(...own.map((cell) => Math.hypot(...cell))) - 50; if (inner < 149) continue;
    const house = 118 * houseScale(arms); const base = Math.PI / arms; const reach = Math.max(...own.map((cell) => Math.hypot(...cell))) + EDGE;
    // La casa va a la izquierda del brazo: lo más afuera que quepa sin agrandar el tablero o, si no hay hueco, en el primero de afuera.
    const spots = span(-0.9, 0.9, 0.1).flatMap((tilt) => span(inner + house, reach + house * 2 + 60, 12).map((out) => ({ tilt, out }))).filter(({ out }) => 2 * out * Math.sin(base) >= 2 * house + 8)
      .sort((a, b) => { const [inA, inB] = [a, b].map(({ out }) => out + house <= reach); return inB - inA || (inA ? b.out - a.out : a.out - b.out) + 150 * (Math.abs(a.tilt) - Math.abs(b.tilt)); });
    const place = ({ tilt, out }) => [out * Math.sin(-base * (1 + tilt)), -out * Math.cos(base * (1 + tilt))];
    const found = spots.find((spot) => near.every((cell) => gap(place(spot), cell) >= house + EDGE + 6)); const best = found && { ...found, center: place(found) };
    if (!best) continue;
    return { ...part, inner, house, home: best.center, half: Math.max(best.out + house, ...own.map((cell) => Math.hypot(...cell) + EDGE)) + 18 };
  }
  return null;
}
const smallest = (parts) => parts.filter(Boolean).reduce((best, part) => (!best || part.half < best.half ? part : best), null);
const shapes = new Map(); // calcularla cuesta; no cambia para los mismos colores, largo y pista
function shape(track, arms, side) {
  const key = `${track}-${arms}-${side}`; if (shapes.has(key)) return shapes.get(key);
  const count = side * 2 + 1; const core = 150 / Math.tan(Math.PI / arms); const room = Math.max(150, Math.min(core, 400));
  const outline = (value) => { const curve = outlines[track](arms, value); const cells = spread(curve, count); const first = (CELL * count) / spread(curve, 200).reduce((sum, point, i, all) => sum + (i ? gap(all[i - 1], point) : 0), 0);
    return fit(arms, side, (size) => { const ring = cells.map(([x, y]) => [x * first * size, y * first * size]); const tip = -ring[side][1]; const step = (tip - room - 50) / (side - 1); // el camino final se estira hasta la meta
      return { ring, lane: span(1, side - 1, 1).map((i) => [0, -(tip - step * i)]) }; }); };
  const arm = (size) => smallest([1, 1.15, 1.3, 1.5, 1.7].map((stretch) => fit(arms, side, (grow) => curvedArm(side, core * grow, CELL * stretch, BENDS[track](size)))));
  const options = { rueda: () => (arms * count <= 64 ? [0] : [0.06, 0.1, 0.15]).map(outline), flor: () => [1.8, 2, 2.2, 2.4].map((open) => fit(arms, side, (size) => petal(arms, side, open, room, size))), estrella: () => [0.6, 0.7, 0.8].map((deep) => outline(deep * Math.cos(Math.PI / arms))), molino: () => [arm(0.9)], serpiente: () => [arm(0.42)] };
  const part = smallest(options[track]()); shapes.set(key, part); return part;
}

/** Se avanza hacia la derecha desde la casa de abajo. Centros de las casillas: ring en orden de avance, lanes[brazo] y homes[brazo]. */
export function layout(arms, bottom = 0, side = 4, track = 'cruz') {
  const angle = (arm) => Math.PI - ((arm - bottom) * 2 * Math.PI) / arms; const all = Array.from({ length: arms }, (_, arm) => angle(arm)); const scale = houseScale(arms);
  const at = (turn, side, out) => [out * Math.sin(turn) - side * Math.cos(turn), -side * Math.sin(turn) - out * Math.cos(turn)];
  const count = piecesFor(side); const slot = count > 4 ? Math.min(42, 118 * scale * 0.31) : 42; // radio de cada lugar en la casa
  const around = Math.min(count, 6) - (count === 6 ? 1 : 0); // 5 en corona; 6 y 7, corona con una al centro
  const spots = count === 4 ? [[-1, 1], [1, 1], [-1, -1], [1, -1]].map((spot) => spot.map((v) => v * 50 * scale)) : [...(count > 5 ? [[0, 0]] : []), ...Array.from({ length: around }, (_, i) => [Math.sin((i * 2 * Math.PI) / around), Math.cos((i * 2 * Math.PI) / around)].map((v) => v * 118 * scale * 0.63))];
  const slots = (turn, [x, y]) => spots.map(([dx, dy]) => { const [sx, sy] = at(turn, dx, dy); return [x + sx, y + sy]; });
  const head = (ring) => all.map((_, arm) => { const first = arm * (side * 2 + 1) + side + 1; const [a, b] = [ring[first], ring[first + 1]]; return Math.atan2(b[0] - a[0], a[1] - b[1]); }); // rumbo de cada salida, 0 hacia arriba
  if (track !== 'cruz') {
    const { ring, lane, home, inner, house, half } = shape(track, arms, side); const cells = all.flatMap((turn) => ring.map((cell) => spin(cell, turn))); const last = lane.at(-1); const lean = Math.atan2(last[0], -last[1]);
    return { half, inner, scale, house, slot, square: false, ring: cells, heads: head(cells), lanes: all.map((turn) => lane.map((cell) => spin(cell, turn))), goals: all.map((turn) => at(turn + lean, 0, inner - 78)), turns: all.map((turn) => turn + lean),
      homes: all.map((turn) => { const center = spin(home, turn); return { center, slots: slots(Math.atan2(center[0], -center[1]), center) }; }) };
  }
  const inner = 150 / Math.tan(Math.PI / arms);
  // La casa va entre dos brazos, a la distancia en que su círculo libra los dos; el tablero llega hasta donde haga falta.
  const house = 118 * scale; const home = (150 + house) / Math.sin(Math.PI / arms) + 19200 / arms ** 4;
  const half = arms === 4 ? Math.max(inner + side * 100 + 12, home / Math.SQRT2 + house + 18) : Math.max(home + house, Math.hypot(inner + side * 100 - 6, 144)) + 18; // con 4 el tablero es cuadrado; con más, redondo
  const rows = Array.from({ length: side }, (_, row) => 50 + row * 100);
  const ring = all.flatMap((turn) => [...rows.map((row) => at(turn, -100, inner + row)), at(turn, 0, inner + rows.at(-1)), ...rows.toReversed().map((row) => at(turn, 100, inner + row))]);
  return { half, inner, scale, house, slot, square: arms === 4, ring, heads: head(ring), lanes: all.map((turn) => rows.slice(0, -1).toReversed().map((row) => at(turn, 0, inner + row))), goals: all.map((turn) => at(turn, 0, inner - 78)), turns: all,
    homes: all.map((turn) => { const mid = turn - Math.PI / arms; const center = at(mid, 0, home); return { center, slots: slots(mid, center) }; }) };
}
