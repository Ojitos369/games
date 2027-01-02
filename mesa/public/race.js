import { animalIcon, dialog, h, iconButton, stepper, tint, toast } from './ui.js';
import { animalPicker, die, s } from './pawboard.js';
import { edge, hud, rule, tally } from './marco.js';
import { figureButton } from './paw.js';
import { TRACKS, layout } from './race-mapa.js';
import { board3d } from './tres.js';
import { frameOf } from './zoom.js';
const local = new WeakMap();

/** Color libre para el tuyo y los que no tienen dueño: con el selector o escribiendo el hex. */
function colorsDialog(g, ctx) {
  const css = getComputedStyle(document.documentElement);
  const row = (player, index) => { const base = () => css.getPropertyValue(`--p${index % 12}`).trim(); const name = player.id === ctx.id ? 'Tú' : player.name;
    const put = (value) => { const short = value.trim().replace(/^#?/, '#'); const color = /^#[0-9a-f]{3}$/i.test(short) ? short.replace(/[0-9a-f]/gi, '$&$&') : short;
      if (!/^#[0-9a-f]{6}$/i.test(color)) { toast('Escribe un color como #3366FF', true); text.value = pick.value.toUpperCase(); return; }
      pick.value = color; text.value = color.toUpperCase(); ctx.send({ type: 'color', player: index, color }); };
    const pick = h('input', { type: 'color', value: base(), 'data-k': `pick${index}`, 'aria-label': `${name}: elegir`, onchange: () => put(pick.value) });
    const text = h('input', { value: base().toUpperCase(), maxlength: 7, spellcheck: 'false', autocomplete: 'off', 'data-k': `hex${index}`, 'aria-label': `${name}: hex`, onchange: () => put(text.value) });
    return h('li', {}, pick, h('span', {}, name), text, iconButton('restart', 'Color original', () => { ctx.send({ type: 'color', player: index, color: null }); box.close(); })); };
  const box = dialog('Colores', h('ul', { class: 'color-list' }, g.players.map((player, index) => ({ player, index })).filter(({ player }) => player.id === ctx.id || player.vacant).sort((a, b) => (b.player.id === ctx.id) - (a.player.id === ctx.id)).map(({ player, index }) => row(player, index))));
}
/** Modelo de las fichas: el tuyo y los de colores sin dueño. */
function figuresDialog(g, ctx) {
  const box = dialog('Fichas', h('ul', { class: 'race-figures' }, g.players.map((player, index) => ({ player, index })).filter(({ player }) => player.id === ctx.id || player.vacant).sort((a, b) => (b.player.id === ctx.id) - (a.player.id === ctx.id)).map(({ player, index }) =>
    h('li', { style: tint(index), 'data-k': `fig${index}` }, h('b', {}, player.id === ctx.id ? 'Tú' : player.name), animalPicker(player.figure, (figure) => { box.close(); ctx.send({ type: 'figure', player: index, figure }); }, 'Peón')))));
}
/** Pistas disponibles, dibujadas con los colores y el largo de esta mesa. */
function tracksDialog(g, ctx) {
  const box = dialog('Pista', h('div', { class: 'boards' }, Object.entries(TRACKS).map(([track, name]) => { const map = layout(g.arms, 0, g.side, track); const dot = ([cx, cy], r, player) => s('circle', { cx, cy, r, class: player === undefined ? undefined : 'own', style: player === undefined ? undefined : tint(player) });
    return h('button', { type: 'button', 'data-k': `track-${track}`, 'aria-pressed': String(track === g.track), onclick: () => { box.close(); ctx.send({ type: 'size', track }); } },
      s('svg', { viewBox: `${-map.half} ${-map.half} ${map.half * 2} ${map.half * 2}`, class: 'race-mini', 'aria-hidden': 'true' }, ...map.ring.map((cell) => dot(cell, 46)), ...g.players.flatMap((player, index) => [...map.lanes[player.arm].map((cell) => dot(cell, 46, index)), dot(map.homes[player.arm].center, map.house, index)])), h('span', {}, name)); })));
}
export function render(el, g, ctx) {
  const st = local.get(el) || {}; local.set(el, st); if (st.deal !== ctx.deal) { st.deal = ctx.deal; st.sel = g.picks[ctx.id] || null; } if (ctx.watch) st.sel = null;
  const shape = `${g.arms}-${g.side}-${g.track}`; if (st.arms && st.arms !== shape) st.sel = null; st.arms = shape;
  const people = g.players.filter((player) => !player.vacant).length; const least = Math.max(4, people);
  const own = g.players.findIndex((player) => player.id === ctx.id); const map = layout(g.arms, g.players[own]?.arm, g.side, g.track);
  const sel = st.sel; const at = sel ? g.pieces[sel.player]?.[sel.piece] : null;
  const choose = (next) => { if (ctx.watch) return; st.sel = next; render(el, g, ctx); ctx.send({ type: 'pick', player: next ? next.player : null, piece: next?.piece }); };
  const same = (a, b) => a && b && a.player === b.player && a.piece === b.piece;
  // Fichas elegidas por toda la sala y a dónde llegaría cada una: salir de casa o avanzar lo que marca el dado.
  const aims = [...(sel ? [[ctx.id, sel]] : []), ...Object.entries(g.picks).filter(([id]) => id !== ctx.id)].map(([by, { player, piece }]) => { const pos = g.pieces[player][piece];
    return { by, player, piece, pos: pos < 0 ? 0 : g.die && pos < g.max ? Math.min(g.max, pos + g.die) : null }; });
  const picked = (piece) => aims.some((aim) => same(aim, piece));
  const all = g.pieces.flatMap((list, player) => list.map((pos, piece) => ({ player, piece, pos }))).sort((a, b) => (b.player === own) - (a.player === own));
  const first = (player) => g.players[player].arm * (g.ring / g.arms) + g.side + 1; // su salida dentro del circuito
  const cellOf = ({ player, pos }) => (pos >= 0 && pos < g.ring ? (first(player) + pos) % g.ring : null);
  const move = (piece, to, keep) => { if (!piece || to === g.pieces[piece.player][piece.piece]) return; if (!keep) st.sel = null; ctx.send({ type: 'move', player: piece.player, piece: piece.piece, to }); };
  const step = (steps) => ctx.send({ type: 'move', player: sel.player, piece: sel.piece, steps }); // relativo: dos toques rápidos suman
  const pickOne = (pool) => { if (ctx.watch) return;
    const box = dialog('¿Cuál ficha?', h('div', { class: 'access' }, pool.map((piece) => h('button', { type: 'button', class: 'btn', 'data-k': `pick-${piece.player}-${piece.piece}`, 'aria-pressed': String(Boolean(same(piece, st.sel))), onclick: () => { box.close(); choose(same(piece, st.sel) ? null : { player: piece.player, piece: piece.piece }); } },
      h('i', { class: 'race-dot', style: tint(piece.player) }, String(piece.piece + 1)), h('span', {}, piece.player === own ? 'Tuya' : g.players[piece.player].name))))); };
  // Sin ficha elegida, tocar elige (si hay varias, pregunta cuál); con una elegida, tocar otra casilla la mueve.
  const tap = (pool, to) => {
    if (sel && !pool.some((piece) => same(piece, sel))) return to === null ? undefined : move(sel, to);
    if (pool.length > 1) pickOne(pool); else if (pool.length) choose(same(pool[0], sel) ? null : pool[0]);
  };
  const names = (list) => (list.length ? `: ${list.map((piece) => `${g.players[piece.player].name} ${piece.piece + 1}`).join(', ')}` : '');

  const goal = sel ? (at < 0 ? 0 : g.die ? Math.min(g.max, at + g.die) : null) : null;
  const starts = new Map(g.players.map((player, index) => [first(index), index]));
  // Zonas que se tocan, con su texto y su efecto.
  const zones = {
    open: g.players.map((player, index) => (sel?.player === index && at !== -1 ? { key: `h${index}`, label: `Casa de ${player.name}`, run: () => move(sel, -1) } : null)),
    homes: all.filter((piece) => piece.pos === -1).map((piece) => ({ key: `h${piece.player}-${piece.piece}`, piece, label: `Ficha ${piece.piece + 1} de ${g.players[piece.player].name}, en casa`, run: () => (zones.open[piece.player] ? move(sel, -1) : choose(same(piece, sel) ? null : piece)) })),
    ring: map.ring.map((place, cell) => { const list = all.filter((piece) => cellOf(piece) === cell); const start = starts.get(cell);
      return { key: `p${cell}`, at: place, list, start, aims: aims.filter((aim) => aim.pos !== null && cellOf(aim) === cell), label: `${start !== undefined ? `Salida de ${g.players[start].name}` : `Casilla ${cell + 1}`}${names(list)}`, run: () => tap(list, sel ? (cell - first(sel.player) + g.ring) % g.ring : null) }; }),
    lanes: g.players.flatMap((player, index) => map.lanes[player.arm].map((place, step) => { const pos = g.ring + step; const list = all.filter((piece) => piece.player === index && piece.pos === pos);
      return { key: `l${index}-${step}`, at: place, list, owner: index, aims: aims.filter((aim) => aim.player === index && aim.pos === pos), label: `Camino final ${step + 1} de ${player.name}${names(list)}`, run: () => tap(list, sel?.player === index ? pos : null) }; })),
  };
  const arrived = all.filter((piece) => piece.pos === g.max);
  zones.goal = { key: 'goal', list: arrived, target: aims.some((aim) => aim.pos === g.max), label: `Meta${names(arrived)}`, run: () => tap(arrived, g.max) };

  // Un solo botón para el siguiente paso importante: salir de casa, entrar al camino final o llegar a la meta.
  const next = !sel || at === g.max ? null : at < 0 ? 0 : at < g.ring ? g.ring : g.max;
  const tipNext = next === g.ring ? 'Entrar a su camino final' : next === g.max ? 'Meter a la meta' : 'Sacar de casa';
  const frame = frameOf(el); frame.reset(shape); frame.show(board3d(el, 'race', { variant: shape, g, map, sel, same, picked, cellOf, first, zones, drag: ctx.watch ? null : move, busy(ms) { st.until = performance.now() + ms; } }, 'Tablero'));
  // El resultado espera a que la última ficha llegue.
  const winner = g.winner === null ? null : g.players[g.winner]; if (!winner) st.seen = false;
  clearTimeout(st.timer); const wait = winner ? (st.until || 0) - performance.now() : 0; if (wait > 0) st.timer = setTimeout(() => { if (el.isConnected) render(el, g, ctx); }, wait);
  const sums = (index) => { const list = g.pieces[index]; const done = list.filter((pos) => pos === g.max).length; const home = list.filter((pos) => pos < 0).length; return [{ n: home, tone: 'home', tip: 'En casa' }, { n: list.length - home - done, tone: 'board', tip: 'En el tablero' }, { n: done, tone: 'done', tip: 'En la meta' }]; };
  const chosenBy = (player) => { const pick = g.picks[player.id]; return pick ? rule('Ficha elegida', `${pick.piece + 1}${g.players[pick.player].id === player.id ? '' : ` de ${g.players[pick.player].name}`}`) : null; };
  const room = { ...ctx.room, person: (player, close) => (player.vacant ? [] : ctx.room.person(player, close)) }; // un color sin dueño no es una persona
  hud(el, { ...ctx, room }, { frame, players: g.players, winner: winner?.id, chase: true, note: sel ? 'Toca a dónde va' : undefined,
    hide: (player, index) => player.vacant && g.pieces[index].every((pos) => pos < 0),
    count: (player, index) => tally('figure', sums(index)),
    detail: (player, index) => [...sums(index).map(({ n, tone, tip }) => rule(tip, h('span', { class: 'tally' }, h('b', { class: tone }, String(n))))), chosenBy(player)],
    rules: () => (ctx.watch ? [] : [least < 12 ? rule('Colores', stepper('colores del tablero', g.arms, least, 12, (arms) => ctx.send({ type: 'size', arms }))) : null,
      rule('Largo', stepper('casillas por brazo', g.side, 3, 7, (side) => ctx.send({ type: 'size', side }))), rule('Pista', iconButton('track', 'Cambiar pista', () => tracksDialog(g, ctx), { label: TRACKS[g.track] })),
      rule('Color de cada jugador', iconButton('palette', 'Cambiar colores', () => colorsDialog(g, ctx), { label: 'Cambiar' }))]),
    over: winner && !st.seen && wait <= 0 ? [h('h2', {}, winner.id === ctx.id ? '¡Ganaste!' : `Ganó ${winner.name}`), winner.figure ? animalIcon(winner.figure) : h('i', { class: 'race-dot', style: tint(g.winner) }), h('div', { class: 'race-over' }, iconButton('board', 'Ver el tablero', () => { st.seen = true; render(el, g, ctx); }), ctx.room.restart ? iconButton('restart', 'Otra partida', ctx.room.restart, { primary: true, label: 'Otra partida' }) : null)] : null,
    left: ctx.watch ? null : figureButton(g.players[own]?.figure, () => figuresDialog(g, ctx)),
    call: [h('i', { class: 'race-space' }), ...(sel ? [edge('home', 'Regresar a casa', () => move(sel, -1), { disabled: at < 0 }), edge('left', 'Retroceder una', () => step(-1), { disabled: at < 0 }), edge('right', 'Avanzar una', () => step(1), { disabled: at >= g.max }),
      edge('send', g.die ? `Avanzar ${g.die}` : 'Avanzar lo que salga en el dado', () => move(sel, goal), { disabled: !g.die || at >= g.max, primary: Boolean(g.die) && at < g.max, badge: g.die || undefined }), edge('enter', tipNext, () => move(sel, next), { disabled: next === null })] : [])],
    center: die(g.die, ctx.watch ? 'Dado' : 'Tirar dado', () => ctx.send({ type: 'roll' }), ctx.watch),
    right: ctx.watch ? null : edge('undo', 'Deshacer', () => ctx.send({ type: 'undo' }), { disabled: !g.canUndo }) });
}
