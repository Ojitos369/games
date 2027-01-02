// Dominó: mesa 3D a pantalla completa, controles en las orillas y mano ordenable con arrastre a la mesa.
import { avatar, h, iconButton, segmented, stepper, toast } from './ui.js';
import { board3d, under3d } from './tres.js';
import { frameOf } from './zoom.js';
import { organizer } from './mano.js';
import { edge, hud, rule, tally, toggle } from './marco.js';
import { layout, orient, table } from './tres/domino-acomodo.js';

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
const shapeOf = (el) => { const w = el.clientWidth || innerWidth; const t = el.clientHeight || innerHeight; return w <= t ? 'tall' : t <= 480 || w / t > 1.85 ? 'flat' : 'wide'; };

/** Cara de marfil de una ficha de pie, con a arriba. */
function face([a, b], colored) {
  const half = (value, dy) => pips(value).map(([x, y, r]) => `<circle cx="${x}" cy="${y + dy + 1.6}" r="${r + 0.6}" fill="#fff"/><circle cx="${x}" cy="${y + dy}" r="${r}" fill="${colored ? INKS[value] : INKS[0]}"/><path d="M${x - r * 0.72} ${y + dy - r * 0.3}a${r * 0.8} ${r * 0.8} 0 0 1 ${r * 1.44} 0" fill="none" stroke="#000" stroke-opacity=".38" stroke-width="2.4"/>`).join('');
  return `<svg viewBox="0 0 100 200" aria-hidden="true">${half(a, 0)}<path d="M12 100h76" stroke="#8d7f5f" stroke-width="2.6"/><path d="M12 102h76" stroke="#fff" stroke-width="1.6"/>${half(b, 100)}<circle cx="50" cy="100" r="7.500" fill="#9a6c1c"/><circle cx="49" cy="98.800" r="5.600" fill="#e9c15c"/><circle cx="47.500" cy="97" r="2" fill="#fff6d0"/></svg>`;
}

/** Recuento de fin de mano o de partida dentro de over. */
function recount(st) {
  const { g, ctx } = st; const { result } = g; const over = g.phase === 'finished';
  const nameOf = (id) => (id === ctx.id ? 'Tú' : g.players.find((player) => player.id === id)?.name || '');
  const who = (ids) => ids.map(nameOf).join(' y ');
  const title = over
    ? (g.winners.includes(ctx.id) ? (g.winners.length > 1 ? '¡Ganaron la partida!' : '¡Ganaste la partida!') : `${who(g.winners)} ${g.winners.length > 1 ? 'ganan' : 'gana'} la partida`)
    : !result.by ? 'Tranque empatado' : result.reason === 'domino' ? (result.by === ctx.id ? '¡Dominaste!' : `${nameOf(result.by)} dominó`) : `Tranque: ${result.by === ctx.id ? 'ganas la mano' : `gana ${nameOf(result.by)}`}`;
  return [
    h('h2', { class: 'dm-over-title' }, title, result?.by ? h('b', {}, `+${result.points}`) : null),
    result ? h('ul', { class: 'dm-recount' }, [...result.rows].sort((a, b) => b.won - a.won || a.sum - b.sum).map((row) => {
      const index = g.players.findIndex((player) => player.id === row.id); const player = g.players[index];
      return h('li', { class: row.won ? 'won' : '' },
        avatar(player, index),
        h('span', { class: 'dm-who' }, g.pairs ? `${TEAM[player.team]} ${nameOf(row.id)}` : nameOf(row.id)),
        h('span', { class: 'dm-left' }, row.tiles.length ? row.tiles.map((id) => h('span', { class: 'dm-tile', role: 'img', 'aria-label': spoken(id), html: face(ends(id), st.colored) })) : h('i', {}, 'Sin fichas')),
        h('span', { class: 'dm-sum', 'data-tip': 'Puntos que le quedaron' }, String(row.sum)),
        h('b', { 'data-tip': 'Total de la partida' }, String(player.score)));
    })) : null,
    ctx.watch ? null : over
      ? (ctx.room.restart ? iconButton('restart', 'Otra partida', () => ctx.send({ type: 'restart' }), { primary: true, label: 'Otra partida' }) : null)
      : h('button', { type: 'button', class: 'btn primary', 'data-k': 'next', onclick: () => ctx.send({ type: 'next' }) }, 'Siguiente mano'),
  ];
}

function paint(st) {
  const { el, ctx } = st;
  const waiting = st.g.free && ctx.turns && Boolean(ctx.turn) && ctx.turn !== ctx.id;
  if (waiting) st.sel = null;
  const g = waiting ? { ...st.g, playable: {}, canDraw: false, canPass: false, canUndo: false, canCount: false } : st.g;
  const play = g.phase === 'playing'; const host = g.host === ctx.id && !ctx.watch;
  const redraw = () => paint(st); const own = g.hand;
  if (!own.includes(st.sel) || (!g.free && st.sel && !g.playable[st.sel])) st.sel = null;
  const seatIndex = new Map(g.players.map((player, i) => [player.id, i]));
  const shape = shapeOf(el); const from = Math.max(0, g.ring.indexOf(ctx.id));
  const around = [...g.ring.slice(from), ...g.ring.slice(0, from)].filter((id) => id !== ctx.id);
  const mesa = table(shape, around.length, g.pool);
  const layKey = `${g.round}|${shape}|${g.pool > 0}|${g.chain[g.anchor]?.id ?? ''}`;
  const place = layout(g.chain, g.anchor, mesa.area, st.lay?.key === layKey ? st.lay : null);
  st.lay = { key: layKey, limit: place.limit, mx: place.mx, my: place.my };

  const activeTurn = play ? (g.free ? (ctx.turns ? ctx.turn : null) : g.turn) : null;
  const put = (tileId, side) => { st.sel = null; ctx.send({ type: 'play', tileId, side, ...(g.free ? { flipped: Boolean(st.flip[tileId]) } : {}) }); };
  const myTurn = Object.keys(g.playable).length > 0;
  const slot = (side, double) => place.slots[side][double ? 1 : 0];
  const backs = g.free && !waiting && play && !ctx.watch && !st.sel
    ? [...new Set([g.chain[0], g.chain.at(-1)])].filter((tile) => tile?.owner === ctx.id).map((tile) => ({
      id: tile.id, chosen: st.back === tile.id, label: `Recuperar ${spoken(tile.id)}`,
      run: () => { if (st.back === tile.id) { st.back = null; ctx.send({ type: 'recover', tileId: tile.id }); } else { st.back = tile.id; redraw(); } },
    })) : [];
  if (!backs.some((tile) => tile.id === st.back)) st.back = null;
  const draw = g.canDraw ? () => ctx.send({ type: 'draw' }) : null;

  const buildModel = (activeTile, hotSide) => {
    const sides = (activeTile && g.playable[activeTile]) || [];
    const ghosts = sides.map((side) => {
      const pair = orient(g.chain, ends(activeTile), side, g.free, Boolean(st.flip[activeTile]));
      return {
        ...slot(side, pair[0] === pair[1]), side, pair, hot: side === hotSide,
        label: `Colocar ${spoken(activeTile)} ${!g.chain.length ? 'al centro' : side === 'left' ? `junto al ${g.chain[0].a}, al inicio` : `junto al ${g.chain.at(-1).b}, al final`}`,
        run: () => put(activeTile, side),
      };
    });
    const marks = play && g.chain.length ? ['left', 'right'].filter((side) => !sides.includes(side)).map((side) => ({ ...slot(side, false), side, value: side === 'left' ? g.chain[0].a : g.chain.at(-1).b })) : [];
    return {
      variant: `${shape}-${around.length}`, shape, mesa, place, chain: g.chain, colored: st.colored, pool: g.pool, draw,
      urge: Boolean(draw) && !g.free, ghosts, marks, backs, last: g.last, me: ctx.id, round: g.round, watch: ctx.watch,
      seats: around.map((id, i) => {
        const player = g.players[seatIndex.get(id)];
        return { ...mesa.seats[i], id, name: player.name, tag: g.pairs ? TEAM[player.team] : '', index: seatIndex.get(id), count: player.count, out: player.out, active: activeTurn === id };
      }),
    };
  };

  const nearestSide = (tileId, x, y) => {
    const sides = g.playable[tileId] || []; if (!sides.length) return null;
    const hit = under3d(x, y); if (!hit) return null;
    if (hit.key === 'end-left' && sides.includes('left')) return 'left';
    if (hit.key === 'end-right' && sides.includes('right')) return 'right';
    if (!hit.point) return null;
    if (Math.abs(hit.point.x) > mesa.W / 2 + 0.5 || Math.abs(hit.point.z) > mesa.H / 2 + 0.5) return null;
    if (sides.length === 1) return sides[0];
    const [a, b] = ends(tileId); const dbl = a === b;
    return sides.reduce((best, side) => {
      const at = slot(side, dbl); const dist = Math.hypot(hit.point.x - at.x, hit.point.z - at.y);
      return !best || dist < best.dist ? { side, dist } : best;
    }, null)?.side ?? null;
  };

  const frame = frameOf(el); frame.reset(g.round);
  frame.show(board3d(el, 'domino', buildModel(st.sel, null), 'Mesa de dominó'));

  const cantPlay = () => { if (myTurn) toast(g.must ? `Se abre con la ${spoken(g.must).toLowerCase()}` : 'Esa ficha no encaja'); else if (g.canDraw) toast('Ninguna encaja: roba del pozo'); };
  const tap = (id) => {
    const at = g.playable[id]; if (!at) { cantPlay(); return; }
    if (st.sel === id && at.length === 1) { put(id, at[0]); return; }
    st.sel = st.sel === id ? null : id; redraw();
  };

  const clearDrag = () => {
    if (st.dragActive !== null || st.dragSide !== null) {
      st.dragActive = null; st.dragSide = null;
      board3d(el, 'domino', buildModel(st.sel, null), 'Mesa de dominó');
    }
  };
  const items = own.map((id) => { const [a, b] = ends(id); return { id, a, b }; });
  const mine = play && !ctx.watch ? organizer(el, {
    key: `${ctx.id}-${ctx.deal}-${g.round}`, items,
    suit: (item) => item.b, rank: (item) => item.a, redraw,
    className: `dm-rack${myTurn || g.canDraw || g.canPass ? ' mine' : ''}${own.length > 10 ? ' many' : ''}`,
    over: (x, y) => {
      if (x === null || !st.dragId || waiting || st.editing) { clearDrag(); return; }
      const tileId = st.dragId; const sides = g.playable[tileId] || [];
      const side = sides.length ? nearestSide(tileId, x, y) : null;
      const nextActive = sides.length ? tileId : null;
      if (st.dragActive !== nextActive || st.dragSide !== side) {
        st.dragActive = nextActive; st.dragSide = side;
        board3d(el, 'domino', buildModel(nextActive ?? st.sel, side), 'Mesa de dominó');
      }
    },
    out: (item, x, y) => {
      st.dragId = null; st.dragActive = null; st.dragSide = null;
      if (waiting || st.editing) { board3d(el, 'domino', buildModel(st.sel, null), 'Mesa de dominó'); return; }
      if (!g.playable[item.id]) { board3d(el, 'domino', buildModel(st.sel, null), 'Mesa de dominó'); cantPlay(); return; }
      const side = nearestSide(item.id, x, y);
      if (side) put(item.id, side);
      else board3d(el, 'domino', buildModel(st.sel, null), 'Mesa de dominó');
    },
    card: (item, edit) => {
      const { id } = item; const pair = [item.a, item.b]; const can = Boolean(g.playable[id]);
      const selected = edit ? edit.pressed : st.sel === id;
      const dim = !edit && (waiting || (!can && !g.free && (myTurn || g.canDraw || g.canPass)));
      return h('button', {
        type: 'button',
        class: `dm-tile${selected ? ' sel' : ''}${!edit && can && !g.free ? ' can' : ''}${dim ? ' dim' : ''}`,
        'data-k': `h-${id}`, 'data-m': `h-${id}`, 'data-from': '.zoom-view',
        'aria-pressed': String(selected), 'aria-disabled': !edit && waiting ? 'true' : undefined,
        'aria-label': spoken(id), html: face(st.flip[id] ? [pair[1], pair[0]] : pair, st.colored),
        onpointerdown: () => { st.dragId = edit ? null : id; },
        onclick: edit ? edit.onclick : () => tap(id),
      });
    },
  }) : null;
  st.editing = Boolean(mine?.editing);

  const sides = (st.sel && g.playable[st.sel]) || [];
  const note = !play ? '' : st.back ? 'Tócala otra vez para recuperarla' : sides.length > 1 ? 'Elige el extremo' : g.must ? `Abres con ${g.must.replace('-', '|')}` : g.canDraw && !g.free ? 'Roba del pozo' : g.canPass && !g.free ? 'Pasa turno' : undefined;
  const drawBtn = edge('draw', g.pool ? `Robar del pozo (${g.pool})` : 'Pozo vacío', draw, { html: ICON.pile, badge: g.pool, disabled: !draw, primary: Boolean(draw) && !g.free });
  const passBtn = edge('pass', 'Pasar', () => ctx.send({ type: 'pass' }), { html: ICON.pass, disabled: !g.canPass, primary: !g.free && g.canPass });
  const freeTop = g.canCount
    ? edge('count', 'Contar la mano', () => ctx.send({ type: 'count' }), { html: ICON.sum, primary: true })
    : edge('undo', 'Deshacer', () => ctx.send({ type: 'undo' }), { disabled: !g.canUndo });
  const ownPass = !g.free || !ctx.turns;

  hud(el, ctx, {
    frame, players: g.players,
    turn: play ? undefined : null,
    winner: g.winners,
    note,
    handName: 'fichas',
    hand: play && !ctx.watch && own.length ? mine.hand : null,
    call: !play || ctx.watch ? null : mine?.editing ? mine.bar : g.free && !waiting && st.sel ? edge('flip', 'Voltear la ficha elegida', () => { st.flip[st.sel] = !st.flip[st.sel]; redraw(); }, { html: ICON.flip }) : null,
    left: play && !ctx.watch ? [mine.order, drawBtn] : null,
    right: !play || ctx.watch ? null : g.free ? [freeTop, ownPass ? passBtn : null] : [passBtn],
    pass: ownPass ? false : undefined,
    over: play ? null : recount(st),
    count: (player) => tally('pieces', player.count),
    badge: (player) => h('span', { class: `dm-pts${g.pairs ? ` team-${player.team}` : ''}`, title: `${player.score} de ${g.goal} puntos` }, g.pairs ? `${TEAM[player.team]} ${player.score}` : String(player.score)),
    detail: (player) => {
      const partner = g.pairs ? g.players.find((other) => other.id !== player.id && other.team === player.team) : null;
      return [
        rule('Fichas en la mano', String(player.count)),
        g.pairs && partner ? rule('Pareja', `${TEAM[player.team]} ${partner.id === ctx.id ? 'Tú' : partner.name}`) : null,
        rule('Puntos', g.free && !ctx.watch ? stepper(`puntos de ${player.name}`, player.score, 0, 9999, (value) => ctx.send({ type: 'score', playerId: player.id, value }), 5) : `${player.score} de ${g.goal}`),
      ];
    },
    rules: () => [
      rule('Meta', host ? segmented('Meta', [50, 100, 150, 200].map((value) => ({ value, icon: '', label: String(value), tip: `Partida a ${value} puntos` })), g.goal, (value) => value !== g.goal && ctx.send({ type: 'config', goal: value })) : `${g.goal} puntos`),
      host && g.players.length === 4 && !g.players.some((player) => player.out)
        ? rule('Equipos', segmented('Equipos', [{ value: false, icon: 'person', label: 'Individual', tip: 'Cada quien por su cuenta' }, { value: true, icon: 'users', label: 'Parejas', tip: 'Juegas con quien está enfrente; cambiar empieza la partida de nuevo' }], g.pairs, (value) => value !== g.pairs && ctx.send({ type: 'config', pairs: value })))
        : g.pairs ? rule('Equipos', 'Parejas') : null,
      toggle('Puntos de color', st.colored, (value) => { st.colored = value; localStorage.setItem(KEY, value ? '1' : '0'); redraw(); }, 'color'),
      g.free && host && play ? rule('Reparto', iconButton('shuffle', 'Repartir de nuevo', () => ctx.send({ type: 'deal' }), { label: 'Repartir de nuevo' })) : null,
    ],
    history: () => g.log,
  });
}

export function render(el, g, ctx) {
  let st = local.get(el);
  if (!st) {
    st = { el, sel: null, back: null, flip: {}, lay: null, dragId: null, dragActive: null, dragSide: null, editing: false, colored: localStorage.getItem(KEY) === '1' };
    local.set(el, st);
    let shape = shapeOf(el);
    new ResizeObserver(() => {
      const now = shapeOf(el);
      if (now !== shape && el.isConnected) { shape = now; st.lay = null; paint(st); }
    }).observe(el);
  }
  if (st.g?.round !== g.round) { st.sel = null; st.back = null; st.flip = {}; st.lay = null; st.dragId = null; st.dragActive = null; st.dragSide = null; }
  st.g = g; st.ctx = ctx;
  const only = Object.keys(g.playable);
  if (g.must && only.length === 1) st.sel = only[0];
  paint(st);
}
