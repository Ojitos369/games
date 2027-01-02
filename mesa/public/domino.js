// Dominó: la mesa (3D o plana) con los rivales alrededor y tu mano en un atril. El acomodo de la cadena es el mismo en ambas.
import { avatar, dialog, h, iconButton, mount, playersBar, segmented, showHistory, status, stepper, table as sala, tint, toast, toolbar } from './ui.js';
import { board3d } from './tres.js';
import { frameOf } from './zoom.js';
import { layout, orient, piles, table } from './tres/domino-acomodo.js';

const local = new WeakMap();
const KEY = 'sobremesa-domino-color';
const CELLS = [[], [4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8], [0, 2, 3, 4, 5, 6, 8], [0, 1, 2, 3, 5, 6, 7, 8], [0, 1, 2, 3, 4, 5, 6, 7, 8]];
/** Puntos de un número en una mitad de 100×100: [x, y, radio]. También los usa la escena. */
export const pips = (value) => CELLS[value].map((cell) => [22 + (cell % 3) * 28, 22 + Math.floor(cell / 3) * 28, value > 6 ? 9.5 : 11]);
export const INKS = ['#1c1a17', '#1b6fb0', '#15803d', '#c02626', '#7a3e9d', '#b45309', '#1c1a17', '#0f766e', '#a21c58', '#3b4a9c'];
const ICON = {
  flip: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="8" y="3" width="8" height="18" rx="2"/><path d="M8 12h8M4 8v8m-2-2 2 2 2-2M20 16V8m-2 2 2-2 2 2"/></svg>',
  pile: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="9" width="7" height="12" rx="1.8"/><path d="M3 15h7M17 20V8m-4 4 4-4 4 4"/></svg>',
  pass: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 11V5.500a1.500 1.500 0 0 1 3 0V12m0-5a1.500 1.500 0 0 1 3 0v7a6.500 6.500 0 0 1-6.500 6.500c-3 0-4.500-1.500-6-4L4 13.500a1.500 1.500 0 0 1 2.500-1.500L9 14V5.500a1.500 1.500 0 0 1 3 0"/></svg>',
  sum: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 5H6l6 7-6 7h11"/></svg>',
};
const ends = (id) => id.split('-').map(Number);
const spoken = (id) => { const [a, b] = ends(id); return a === b ? `Mula de ${a}` : `${a} y ${b}`; };
const TEAM = ['▲', '●'];

/** Cara de marfil de una ficha de pie, con a arriba. */
function face([a, b], colored) {
  const half = (value, dy) => pips(value).map(([x, y, r]) => `<circle cx="${x}" cy="${y + dy + 1.6}" r="${r + 0.6}" fill="#fff"/><circle cx="${x}" cy="${y + dy}" r="${r}" fill="${colored ? INKS[value] : INKS[0]}"/><path d="M${x - r * 0.72} ${y + dy - r * 0.3}a${r * 0.8} ${r * 0.8} 0 0 1 ${r * 1.44} 0" fill="none" stroke="#000" stroke-opacity=".38" stroke-width="2.4"/>`).join('');
  return `<svg viewBox="0 0 100 200" aria-hidden="true">${half(a, 0)}<path d="M12 100h76" stroke="#8d7f5f" stroke-width="2.6"/><path d="M12 102h76" stroke="#fff" stroke-width="1.6"/>${half(b, 100)}<circle cx="50" cy="100" r="7.500" fill="#9a6c1c"/><circle cx="49" cy="98.800" r="5.600" fill="#e9c15c"/><circle cx="47.500" cy="97" r="2" fill="#fff6d0"/></svg>`;
}
const turned = (piece) => (Math.atan2(piece.dy, piece.dx) * 180) / Math.PI - 90 + (piece.cross ? 90 : 0);

/** Mesa plana: tapete, rivales con sus fichas de espaldas, pozo y cadena. Devuelve también cómo animarla. */
function flat(st, m) {
  const { W, H } = m.mesa; const at = (x, y, more = '') => `left:${((x + W / 2) / W) * 100}%;top:${((y + H / 2) / H) * 100}%;${more}`; const u = m.place.scale;
  const tile = (pair, piece, size, cls = '') => h('div', { class: `dm-at ${cls}`, style: at(piece.x, piece.y, `--s:${size}`) }, h('div', { class: 'dm-tile', style: `transform:rotate(${turned(piece)}deg)`, html: face(pair, m.colored) }));
  const pieces = new Map(m.chain.map((item, i) => [item.id, tile([item.a, item.b], m.place.pieces[i], u)]));
  for (const item of m.backs) { const node = pieces.get(item.id); node.classList.add('mine'); if (item.chosen) node.classList.add('chosen'); node.replaceChildren(h('button', { type: 'button', class: 'dm-hit', 'data-k': `back-${item.id}`, 'aria-label': item.label, onclick: item.run }, node.firstElementChild)); }
  const board = h('div', { class: `dm-table${m.wide ? ' wide' : ''}`, role: 'group', 'aria-label': 'Mesa de dominó', style: `--W:${W};--H:${H}` },
    h('div', { class: 'dm-felt' }),
    m.seats.map((seat) => { const many = Math.max(seat.count, 1); const size = Math.min(0.5, seat.len / many / 1.1); return h('div', { class: `dm-seat ${seat.side}${seat.active ? ' active' : ''}${seat.out ? ' out' : ''}`, style: at(seat.x - seat.ox * 0.1, seat.y - seat.oy * 0.1, `${tint(seat.index)};--s:${size}`), 'aria-label': `${seat.name}: ${seat.count} fichas`, role: 'img' },
      h('span', { class: 'dm-backs' }, Array.from({ length: seat.count }, () => h('i'))), h('b', { class: 'dm-name' }, seat.name), seat.passed ? h('em', { class: 'dm-pass' }, 'Paso') : null); }),
    m.pool ? h('button', { type: 'button', class: `dm-pool${m.urge ? ' on' : ''}`, 'data-k': 'pool', tip: `Pozo: ${m.pool}`, 'aria-disabled': m.draw ? undefined : 'true', style: at(m.mesa.pool.x, m.mesa.pool.y), onclick: () => m.draw?.() }, h('span', { class: 'dm-piles' }, piles(m.pool).map(([x, level]) => h('i', { style: `--x:${x};--l:${level}` }))), h('b', {}, String(m.pool))) : null,
    [...pieces.values()],
    m.marks.map((mark) => h('span', { class: 'dm-end', style: at(mark.x, mark.y), 'aria-hidden': 'true' }, String(mark.value))),
    m.ghosts.map((ghost) => { const node = tile(ghost.pair, ghost, u, 'ghost'); node.replaceChildren(h('button', { type: 'button', class: 'dm-hit', 'data-k': `end-${ghost.side}`, 'aria-label': ghost.label, onclick: ghost.run }, node.firstElementChild)); return node; }),
    m.ownPass ? h('em', { class: 'dm-pass own' }, 'Paso') : null);
  const spots = new Map(m.chain.map((item, i) => [item.id, m.place.pieces[i]])); const old = st.spots; st.spots = spots;
  const animate = () => {
    if (!old || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    for (const [id, node] of pieces) {
      let from = old.get(id); if (!from) { const seat = m.seats.find((item) => item.id === m.chain.find((tile) => tile.id === id).owner); from = seat ? { x: seat.x, y: seat.y } : { x: 0, y: H / 2 + 1 }; }
      const to = spots.get(id); if (Math.hypot(from.x - to.x, from.y - to.y) < 0.02) continue;
      const point = (p) => ({ left: node.style.left && `${((p.x + W / 2) / W) * 100}%`, top: `${((p.y + H / 2) / H) * 100}%` }); node.animate([point(from), point(to)], { duration: old.has(id) ? 380 : 520, easing: 'cubic-bezier(.2,.8,.2,1)' });
    }
  };
  return { board, animate };
}

function settings(st) {
  const { g, ctx } = st; const host = g.host === ctx.id && !ctx.watch; let goal = g.goal; let pairs = g.pairs; const scores = Object.fromEntries(g.players.map((player) => [player.id, player.score])); const body = h('div', { class: 'mesa-options dm-options' }); const box = dialog('Ajustes', body);
  const draw = () => mount(body,
    host ? segmented('Meta', [50, 100, 150, 200].map((value) => ({ value, icon: '', label: String(value), tip: `Partida a ${value} puntos` })), goal, (value) => { goal = value; draw(); }) : null,
    host && g.players.length === 4 && !g.players.some((player) => player.out) ? segmented('Equipos', [{ value: false, icon: 'person', label: 'Individual', tip: 'Cada quien por su cuenta' }, { value: true, icon: 'users', label: 'Parejas', tip: 'Juegas con quien está enfrente; cambiar empieza la partida de nuevo' }], pairs, (value) => { pairs = value; draw(); }) : null,
    segmented('Puntos de las fichas', [{ value: false, icon: 'blank', label: 'Negros', tip: 'Puntos negros' }, { value: true, icon: 'palette', label: 'De color', tip: 'Un color por número' }], st.colored, (value) => { st.colored = value; localStorage.setItem(KEY, value ? '1' : '0'); draw(); paint(st); }),
    ...(g.free && !ctx.watch ? g.players.map((player) => h('label', {}, player.name, stepper(`puntos de ${player.name}`, scores[player.id], 0, 9999, (value) => { scores[player.id] = value; draw(); }, 5))) : []),
    host || (g.free && !ctx.watch) ? h('button', { type: 'button', class: 'btn primary', 'data-k': 'ok', onclick: async () => { box.close(); if (host && (goal !== g.goal || pairs !== g.pairs)) await ctx.send({ type: 'config', goal, pairs }); if (g.free && pairs === g.pairs) for (const player of g.players) if (scores[player.id] !== player.score) await ctx.send({ type: 'score', playerId: player.id, value: scores[player.id] }); } }, 'Listo') : null);
  draw();
}
/** Recuento de la mano: lo que le quedó a cada quien y lo que se anota. */
function recount(st) {
  const { g, ctx } = st; const { result } = g; const over = g.phase === 'finished'; const nameOf = (id) => (id === ctx.id ? 'Tú' : g.players.find((player) => player.id === id)?.name || ''); const who = (ids) => ids.map(nameOf).join(' y ');
  const title = over ? (g.winners.includes(ctx.id) ? (g.winners.length > 1 ? '¡Ganaron la partida!' : '¡Ganaste la partida!') : `${who(g.winners)} ${g.winners.length > 1 ? 'ganan' : 'gana'} la partida`)
    : !result.by ? 'Tranque empatado' : result.reason === 'domino' ? (result.by === ctx.id ? '¡Dominaste!' : `${nameOf(result.by)} dominó`) : `Tranque: ${result.by === ctx.id ? 'ganas la mano' : `gana ${nameOf(result.by)}`}`;
  return h('section', { class: `dm-recount${over ? ' over' : ''}`, 'aria-label': 'Recuento' },
    h('h2', {}, title, result?.by ? h('b', {}, `+${result.points}`) : null),
    result ? h('ul', {}, [...result.rows].sort((a, b) => b.won - a.won || a.sum - b.sum).map((row) => { const index = g.players.findIndex((player) => player.id === row.id); const player = g.players[index];
      return h('li', { class: row.won ? 'won' : '' }, avatar(player, index), h('span', { class: 'dm-who' }, nameOf(row.id)), h('span', { class: 'dm-left' }, row.tiles.length ? row.tiles.map((id) => h('span', { class: 'dm-tile', role: 'img', 'aria-label': spoken(id), html: face(ends(id), st.colored) })) : h('i', {}, 'Sin fichas')), h('span', { class: 'dm-sum', 'data-tip': 'Puntos que le quedaron' }, String(row.sum)), h('b', { 'data-tip': 'Total de la partida' }, String(player.score))); })) : null,
    ctx.watch ? null : over ? (ctx.host === ctx.id ? h('button', { type: 'button', class: 'btn primary', 'data-k': 'next', onclick: () => ctx.send({ type: 'restart' }) }, 'Otra partida') : null) : h('button', { type: 'button', class: 'btn primary', 'data-k': 'next', onclick: () => ctx.send({ type: 'next' }) }, 'Siguiente mano'));
}

function paint(st) {
  const { el, ctx } = st; const waiting = st.g.free && Boolean(sala.turn) && sala.turn !== ctx.id; if (waiting) st.sel = null; // «Por turnos»: lo que no te toca no se ofrece
  const g = waiting ? { ...st.g, playable: {}, canDraw: false, canUndo: false } : st.g; const play = g.phase === 'playing'; const turn = g.turn ?? (play ? sala.turn : null); const redraw = () => paint(st); const own = g.hand; if (!own.includes(st.sel)) st.sel = null; const seatIndex = new Map(g.players.map((player, i) => [player.id, i]));
  const wide = el.clientWidth >= 640; const from = Math.max(0, g.ring.indexOf(ctx.id)); const around = [...g.ring.slice(from), ...g.ring.slice(0, from)].filter((id) => id !== ctx.id); const nameOf = (id) => g.players[seatIndex.get(id)]?.name || '';
  const mesa = table(wide, around.length, g.pool); const place = layout(g.chain, g.anchor, mesa.area); const passing = (id) => g.last?.type === 'pass' && g.last.by === id && g.last.n !== st.shouted; // el aviso sale una sola vez
  const sides = (st.sel && g.playable[st.sel]) || []; const put = (side) => { const tileId = st.sel; st.sel = null; ctx.send({ type: 'play', tileId, side, ...(g.free ? { flipped: Boolean(st.flip[tileId]) } : {}) }); };
  const myTurn = Object.keys(g.playable).length > 0; const slot = (side, double) => place.slots[side][double ? 1 : 0];
  const ghosts = sides.map((side) => { const pair = orient(g.chain, ends(st.sel), side, g.free, Boolean(st.flip[st.sel])); return { ...slot(side, pair[0] === pair[1]), side, pair, label: `Colocar ${spoken(st.sel)} ${!g.chain.length ? 'al centro' : side === 'left' ? `junto al ${g.chain[0].a}, al inicio` : `junto al ${g.chain.at(-1).b}, al final`}`, run: () => put(side) }; });
  const marks = play && g.chain.length ? ['left', 'right'].filter((side) => !sides.includes(side)).map((side) => ({ ...slot(side, false), side, value: side === 'left' ? g.chain[0].a : g.chain.at(-1).b })) : [];
  const backs = g.free && !waiting && play && !ctx.watch && !st.sel ? [...new Set([g.chain[0], g.chain.at(-1)])].filter((tile) => tile?.owner === ctx.id).map((tile) => ({ id: tile.id, chosen: st.back === tile.id, label: `Recuperar ${spoken(tile.id)}`, run: () => { if (st.back === tile.id) { st.back = null; ctx.send({ type: 'recover', tileId: tile.id }); } else { st.back = tile.id; redraw(); } } })) : [];
  if (!backs.some((tile) => tile.id === st.back)) st.back = null;
  const draw = g.canDraw ? () => ctx.send({ type: 'draw' }) : null;
  const model = { variant: `${wide}-${around.length}`, wide, mesa, place, chain: g.chain, colored: st.colored, pool: g.pool, draw, urge: Boolean(draw) && !g.free, ghosts, marks, backs, last: g.last, me: ctx.id, round: g.round, ownPass: passing(ctx.id), myTurn: !g.free && g.turn === ctx.id, hand: own.length, watch: ctx.watch,
    seats: around.map((id, i) => { const player = g.players[seatIndex.get(id)]; return { ...mesa.seats[i], id, name: player.name, index: seatIndex.get(id), count: player.count, out: player.out, active: turn === id, passed: passing(id) }; }) };
  const view = ctx.tres ? { board: board3d(el, 'domino', model, 'Mesa de dominó'), animate() {} } : flat(st, model);
  const frame = frameOf(el, (board, zoom) => { board.style.transform = zoom.k > 1 ? `translate(${(0.5 - zoom.x * zoom.k) * 100}%, ${(0.5 - zoom.y * zoom.k) * 100}%) scale(${zoom.k})` : ''; }); if (frame.node.firstElementChild !== view.board) frame.node.replaceChildren(view.board); frame.reset(g.round); frame.apply();
  const tap = (id) => {
    const at = g.playable[id]; if (!at) { if (myTurn) toast(g.must ? `Se abre con la ${spoken(g.must).toLowerCase()}` : 'Esa ficha no encaja'); else if (g.canDraw) toast('Ninguna encaja: roba del pozo'); return; }
    if (st.sel === id && at.length === 1) { put(at[0]); return; } st.sel = st.sel === id ? null : id; redraw();
  };
  const hand = h('div', { class: `dm-rack${myTurn || g.canDraw || g.canPass ? ' mine' : ''}${own.length > 14 ? ' many' : ''}`, role: 'group', 'aria-label': 'Tu mano' }, own.length ? own.map((id) => { const pair = ends(id); const can = Boolean(g.playable[id]); return h('button', { type: 'button', class: `dm-tile${st.sel === id ? ' sel' : ''}${can && !g.free ? ' can' : ''}${waiting || (!can && !g.free && (myTurn || g.canDraw || g.canPass)) ? ' dim' : ''}`, 'data-k': `h-${id}`, 'data-m': `h-${id}`, 'data-from': '.zoom-view', 'aria-pressed': String(st.sel === id), 'aria-disabled': waiting ? 'true' : undefined, 'aria-label': spoken(id), html: face(st.flip[id] ? pair.reverse() : pair, st.colored), onclick: () => tap(id) }); }) : h('p', {}, 'Sin fichas'));
  const big = (key, label, html, run, primary = true) => h('button', { type: 'button', class: `btn${primary ? ' primary' : ''}`, 'data-k': key, html, onclick: run }, h('span', {}, label));
  const main = !play || ctx.watch ? null : g.free ? toolbar(
    iconButton('draw', `Robar del pozo (${g.pool})`, draw, { html: ICON.pile, disabled: !draw }), iconButton('skip', 'Pasar', () => ctx.send({ type: 'pass' }), { html: ICON.pass, disabled: waiting }),
    iconButton('flip', 'Voltear la ficha elegida', () => { st.flip[st.sel] = !st.flip[st.sel]; redraw(); }, { html: ICON.flip, disabled: !st.sel }), iconButton('undo', 'Deshacer', () => ctx.send({ type: 'undo' }), { disabled: !g.canUndo }),
    iconButton('count', 'Contar la mano', () => ctx.send({ type: 'count' }), { html: ICON.sum, disabled: !g.canCount, primary: g.canCount }), g.host === ctx.id ? iconButton('shuffle', 'Repartir de nuevo', () => ctx.send({ type: 'deal' })) : null)
    : g.canDraw ? big('draw', 'Robar', ICON.pile, draw) : g.canPass ? big('pass', 'Paso', ICON.pass, () => ctx.send({ type: 'pass' })) : null;
  const text = !play ? '' : st.back ? 'Tócala otra vez para recuperarla' : sides.length > 1 ? 'Toca el extremo donde va' : sides.length ? 'Tócala otra vez para ponerla' : g.must ? `Abres con la ${spoken(g.must).toLowerCase()}` : g.canDraw && !g.free ? 'Ninguna encaja' : g.last?.type === 'pass' ? `${g.last.by === ctx.id ? 'Pasaste' : `${nameOf(g.last.by)} pasó`}` : g.last?.type === 'draw' && g.last.by !== ctx.id ? `${nameOf(g.last.by)} robó del pozo` : '';
  const bar = playersBar(g.players, { me: ctx.id, turn: g.turn, winner: g.winners, meta: (player) => h('span', { 'data-tip': `${player.score} de ${g.goal} puntos` }, `${g.pairs ? `${TEAM[player.team]} ` : ''}${player.score}`) }); if (g.players.length > 3) bar.classList.add('crowd');
  const nodes = [bar, h('div', { class: `dm-stage${play ? '' : ' ended'}` }, frame.node), play ? (main && !g.free ? null : status(text)) : recount(st), play && main ? h('div', { class: 'dm-main' }, main) : null, play && !ctx.watch ? hand : null,
    h('div', { class: 'dm-tools' }, frame.tools(), toolbar(iconButton('settings', `Ajustes: a ${g.goal} puntos${g.pairs ? ', en parejas' : ''}`, () => settings(st)), iconButton('history', 'Movimientos', () => showHistory(g.log))))];
  mount(el, ...nodes.filter(Boolean)); view.animate(); st.shouted = g.last?.n;
}
export function render(el, g, ctx) {
  let st = local.get(el); if (!st) { st = { el, sel: null, back: null, flip: {}, spots: null, colored: localStorage.getItem(KEY) === '1' }; local.set(el, st); let wide = el.clientWidth >= 640; new ResizeObserver(() => { const now = el.clientWidth >= 640; if (now !== wide && el.isConnected) { wide = now; st.spots = null; paint(st); } }).observe(el); }
  if (st.g?.round !== g.round) { st.sel = null; st.flip = {}; if (st.g) st.spots = new Map(); } if (ctx.tres) st.spots = null; st.g = g; st.ctx = ctx;
  const only = Object.keys(g.playable); if (g.must && only.length === 1) st.sel = only[0]; // la mula que abre ya sale elegida
  paint(st);
}
