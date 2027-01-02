// Geometría pura del dominó: la usan la vista 3D, la plana, el motor y las pruebas. Una mitad de ficha mide 1×1.
const GAP = 0.06;
/** Números que se ven al colocar una ficha [a, b] en un extremo; null si no encaja y no es mesa libre. */
export function orient(chain, [a, b], side, free = false, flipped = false) {
  const shown = flipped ? [b, a] : [a, b]; if (!chain.length) return shown;
  if (side === 'left') { const open = chain[0].a; if (b === open) return [a, b]; if (a === open) return [b, a]; } else { const open = chain.at(-1).b; if (a === open) return [a, b]; if (b === open) return [b, a]; }
  return free ? shown : null;
}
/** Pone la siguiente ficha de un brazo: avanza en fila y en la orilla baja (o sube) por la esquina para regresar. */
function put(arm, double, limit) {
  const { s, v } = arm; const long = double ? 1 : 2; const reach = s * arm.x;
  if (arm.edge === null) {
    if (reach + long <= limit || (double && reach <= limit)) { const at = { x: arm.x + (s * long) / 2, y: arm.y, dx: s, dy: 0, cross: double }; arm.x += s * (long + GAP); return at; }
    arm.col = arm.x + s * 0.5; arm.edge = arm.y + v * (1.5 + GAP); return { x: arm.col, y: arm.y + v * 0.5, dx: 0, dy: v, cross: false };
  }
  const at = { x: arm.col, y: arm.edge + (v * long) / 2, dx: 0, dy: v, cross: double }; arm.edge += v * (long + GAP);
  if (!double && Math.abs(arm.edge - arm.y) > 3.4) { arm.y = arm.edge - v * (GAP + 0.5); arm.x = arm.col - s * (0.5 + GAP); arm.s = -s; arm.edge = null; }
  return at;
}
/** Medio ancho y medio alto que ocupa una pieza. */
export const halves = (piece) => (Boolean(piece.dx) === piece.cross ? [0.5, 1] : [1, 0.5]);
function snake(chain, anchor, limit) {
  const first = chain[anchor]; const wide = first.a === first.b ? 0.5 : 1;
  const arm = (s) => ({ x: s * (wide + GAP), y: 0, s, v: s, edge: null, col: 0 }); const arms = { left: arm(-1), right: arm(1) }; const pieces = [];
  pieces[anchor] = { x: 0, y: 0, dx: 1, dy: 0, cross: first.a === first.b };
  for (let i = anchor + 1; i < chain.length; i++) pieces[i] = put(arms.right, chain[i].a === chain[i].b, limit);
  for (let i = anchor - 1; i >= 0; i--) { const piece = put(arms.left, chain[i].a === chain[i].b, limit); piece.dx *= -1; piece.dy *= -1; pieces[i] = piece; }
  const next = (side, double) => { const piece = put({ ...arms[side] }, double, limit); if (side === 'left') { piece.dx *= -1; piece.dy *= -1; } return piece; };
  const slots = { left: [next('left', false), next('left', true)], right: [next('right', false), next('right', true)] };
  const box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const piece of [...pieces, ...slots.left, ...slots.right]) { const [w, t] = halves(piece); box[0] = Math.min(box[0], piece.x - w); box[1] = Math.min(box[1], piece.y - t); box[2] = Math.max(box[2], piece.x + w); box[3] = Math.max(box[3], piece.y + t); }
  return { pieces, slots, box };
}
/**
 * Acomoda la cadena dentro de un área centrada en (cx, cy). Cada pieza: centro, sentido de a hacia b (dx, dy) y cross si va atravesada.
 * slots[lado] = [lugar de la siguiente ficha, lugar si es mula]. scale es lo que mide media ficha.
 * prev ({limit, mx, my}) evita reacomodar toda la cadena cuando el doblez actual todavía cabe bien.
 */
export function layout(chain, anchor, { cx = 0, cy = 0, w, h, max = 1.4 }, prev = null) {
  if (!chain.length) { const flat = { x: cx, y: cy, dx: 1, dy: 0, cross: false }; const cross = { ...flat, cross: true }; return { scale: max, pieces: [], slots: { left: [flat, cross], right: [flat, cross] }, limit: null, mx: 0, my: 0 }; }
  const natural = Math.max(4, Math.min(40, Math.floor(w / (2 * max) - 1)));
  const goal = prev?.limit ?? natural;
  const fit = (limit) => { const found = snake(chain, anchor, limit); const [l, t, r, b] = found.box; return { ...found, limit, scale: Math.min(max, w / (r - l), h / (b - t)) }; };
  let best = null;
  for (let limit = 4; limit <= 40; limit++) {
    const found = fit(limit);
    if (!best || found.scale > best.scale + 1e-6 || (Math.abs(found.scale - best.scale) <= 1e-6 && Math.abs(limit - goal) < Math.abs(best.limit - goal))) best = found;
  }
  const kept = prev?.limit >= 4 && prev?.limit <= 40 ? fit(prev.limit) : null;
  const chosen = kept && kept.scale >= best.scale * 0.9 ? kept : best;
  const { scale, box, limit } = chosen; const [l, t, r, b] = box; const halfW = w / (2 * scale); const halfH = h / (2 * scale);
  const clamp = (value, lo, hi) => (lo <= hi ? Math.max(lo, Math.min(hi, value)) : (lo + hi) / 2);
  const same = Boolean(prev && limit === prev.limit);
  const mx = same ? clamp(prev.mx, r - halfW, l + halfW) : (l + r) / 2;
  const my = same ? clamp(prev.my, b - halfH, t + halfH) : (t + b) / 2;
  const move = (piece) => ({ ...piece, x: cx + (piece.x - mx) * scale, y: cy + (piece.y - my) * scale });
  return { scale, pieces: chosen.pieces.map(move), slots: { left: chosen.slots.left.map(move), right: chosen.slots.right.map(move) }, limit, mx, my };
}
const AROUND = ['', 'T', 'TT', 'RTL', 'RTTL', 'RTTTL', 'RRTTLL', 'RRTTTLL', 'RRTTTTLL'];
const TABLES = { tall: [18, 24, 1.55], wide: [31, 18, 1.55], flat: [36, 13, 1.45] };
/** Tapete de W×H con el lugar de cada rival (el siguiente en turno queda a la derecha), el pozo y el área de la cadena. */
export function table(shape, rivals, pool) {
  const kind = typeof shape === 'string' && TABLES[shape] ? shape : shape ? 'wide' : 'tall';
  const [W, H, max] = TABLES[kind]; const sides = AROUND[rivals]; const seats = [];
  for (let i = 0; i < rivals; i++) {
    const side = sides[i]; const same = [...sides].filter((value) => value === side).length; const rank = i - sides.indexOf(side); const size = side === 'T' ? W - 1 : H - 3.5; const len = size / same; const along = size / 2 - len * (rank + 0.5);
    seats.push(side === 'T' ? { side, x: along, y: -H / 2 + 0.9, ox: 0, oy: -1, len: Math.min(len - 0.6, 9) } : { side, x: (side === 'R' ? 1 : -1) * (W / 2 - 0.9), y: side === 'R' ? along : -along, ox: side === 'R' ? 1 : -1, oy: 0, len: Math.min(len - 0.6, 9) });
  }
  const edge = sides.includes('R') ? 2 : 0.5; const top = rivals ? 2.1 : 0.5; const bottom = pool ? 2.5 : 0.5;
  return { W, H, seats, pool: { x: 0, y: H / 2 - 1.25 }, area: { cx: 0, cy: (top - bottom) / 2, w: W - edge * 2, h: H - top - bottom, max } };
}
/** Montones del pozo: [x, nivel] de cada ficha boca abajo. */
export function piles(count) { const columns = Math.min(7, Math.ceil(count / 2)) || 1; return Array.from({ length: count }, (_, i) => [(i % columns) - (columns - 1) / 2, Math.floor(i / columns)]); }
