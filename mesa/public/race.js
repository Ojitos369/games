import { dialog, h, icon, iconButton, mount, playersBar, status, stepper, tint, toast, toolbar } from './ui.js';
import { animalPicker, die, figureArt, press, s } from './pawboard.js';
import { TRACKS, layout } from './race-mapa.js';
import { board3d, close3d, zoom3d } from './tres.js';
import { zoomable, zoomTo } from './zoom.js';
const local = new WeakMap();
const SPREAD = { 1: [[0, 0]], 2: [[-21, 0], [21, 0]], 3: [[-20, -18], [20, -18], [0, 20]], 4: [[-20, -20], [20, -20], [-20, 20], [20, 20]] };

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
  const shape = `${g.arms}-${g.side}-${g.track}`; if (st.arms && st.arms !== shape) { st.sel = null; close3d(); } st.arms = shape; // otro tablero: la escena 3D se vuelve a armar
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
  const pawn = ([x, y], piece, size = 1) => s('g', { 'data-m': `${piece.player}-${piece.piece}` }, s('g', { class: `pawn${same(piece, sel) ? ' selected' : picked(piece) ? ' picked' : ''}`, style: tint(piece.player), transform: `translate(${x} ${y}) scale(${size})` }, s('circle', { r: 36 }), ...(g.players[piece.player].figure ? [s('circle', { r: 28, class: 'pawn-plate' }), figureArt(g.players[piece.player].figure, 56)] : [s('circle', { r: 15, class: 'pawn-top' })])));
  const text = ([x, y], value, name, player) => s('text', { x, y, class: name, style: player === undefined ? undefined : tint(player) }, String(value));
  const stack = ([x, y], list) => { const shown = list.length > 4 ? [...list].sort((a, b) => picked(b) - picked(a)).slice(0, 3) : list; const places = SPREAD[list.length > 4 ? 4 : list.length] || [];
    return [...shown.map((piece, index) => pawn([x + places[index][0], y + places[index][1]], piece, [1, 1, 0.62, 0.56, 0.54][Math.min(4, list.length)])), list.length > 4 ? text([x + 21, y + 22], `+${list.length - 3}`, 'race-more') : null]; };
  const names = (list) => (list.length ? `: ${list.map((piece) => `${g.players[piece.player].name} ${piece.piece + 1}`).join(', ')}` : '');
  const button = (key, name, label, run, ...children) => { const node = s('g', { class: name, role: 'button', tabindex: 0, 'data-k': key, 'aria-label': label }, ...children); press(node, run); return node; };

  const goal = sel ? (at < 0 ? 0 : g.die ? Math.min(g.max, at + g.die) : null) : null;
  const starts = new Map(g.players.map((player, index) => [first(index), index]));
  // Zonas que se tocan, con su texto y su efecto: las mismas para el tablero plano y el 3D.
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
  const ghosts = ([x, y], list) => list.map((aim) => s('circle', { cx: x, cy: y, r: 34, class: 'race-ghost', style: tint(aim.player) }));
  const flat = () => {
    const board = s('svg', { viewBox: `${-map.half} ${-map.half} ${map.half * 2} ${map.half * 2}`, class: `race-board arms-${g.arms}`, role: 'group', 'aria-label': 'Tablero' },
      s('polygon', { class: 'race-path', points: map.ring.map((point) => point.map(Math.round).join()).join(' ') }));
    g.players.forEach((player, index) => { // casas
      const { center: [cx, cy], slots } = map.homes[player.arm];
      const home = s('g', { class: 'race-home', style: tint(index) }, s('circle', { cx, cy, r: map.house }));
      if (zones.open[index]) { home.setAttribute('class', 'race-home open'); press(home, zones.open[index].run); }
      slots.forEach((slot, piece) => { const item = zones.homes.find((candidate) => candidate.key === `h${index}-${piece}`); home.append(s('circle', { cx: slot[0], cy: slot[1], r: map.slot, class: 'race-slot' }));
        if (item) home.append(button(item.key, 'race-piece', item.label, item.run, pawn(slot, item.piece, map.slot / 42))); });
      board.append(home);
    });
    for (const { key, at: [cx, cy], list, start, aims: here, label, run } of zones.ring) {
      const arrow = start !== undefined && !list.length ? s('path', { class: 'race-arrow', d: 'M0 20V-18M-15 -4 0 -19 15 -4', transform: `translate(${cx} ${cy}) rotate(${(map.heads[g.players[start].arm] * 180) / Math.PI})` }) : null;
      const node = button(key, `race-cell${start !== undefined ? ' start' : ''}${here.length ? ' target' : ''}`, label, run, s('circle', { cx, cy, r: 50, class: 'race-hit' }), s('circle', { cx, cy, r: 44 }), arrow, ...ghosts([cx, cy], here), ...stack([cx, cy], list));
      if (start !== undefined) node.setAttribute('style', tint(start));
      board.append(node);
    }
    for (const { key, at: [cx, cy], list, owner, aims: here, label, run } of zones.lanes) { // camino final
      const node = button(key, `race-cell lane${here.length ? ' target' : ''}`, label, run, s('circle', { cx, cy, r: 50, class: 'race-hit' }), s('circle', { cx, cy, r: 44 }), ...ghosts([cx, cy], here), ...stack([cx, cy], list));
      node.setAttribute('style', tint(owner)); board.append(node);
    }
    const check = s('g', { class: 'race-check', transform: 'translate(-34 -34) scale(2.85)' }); check.innerHTML = icon('check').replace(/<\/?svg[^>]*>/g, '');
    board.append(button('goal', `race-goal${zones.goal.target ? ' target' : ''}`, zones.goal.label, zones.goal.run, s('circle', { r: map.inner - 22 }), check,
      ...g.players.flatMap((player, index) => { const list = arrived.filter((piece) => piece.player === index); const spot = map.goals[player.arm]; return list.length ? [pawn(spot, list.find((piece) => same(piece, sel)) || list[0], 0.9), text([spot[0], spot[1] + 2], list.length, 'race-count', index)] : []; })));
    return board;
  };

  // Un solo botón para el siguiente paso importante: salir de casa, entrar al camino final o llegar a la meta.
  const actor = sel || all.find((piece) => piece.player === own && piece.pos === -1); const from = actor ? g.pieces[actor.player][actor.piece] : null;
  const next = from === null || from === g.max ? null : from < 0 ? 0 : from < g.ring ? g.ring : g.max;
  const tipNext = next === g.ring ? 'Entrar a su camino final' : next === g.max ? 'Meter a la meta' : 'Sacar de casa';
  const none = !sel; const winner = g.winner === null || g.winner === undefined ? null : g.players[g.winner];
  // El marco del tablero vive entre dibujos para no cortar un gesto a medias.
  const zoom = st.zoom ||= { k: 1, x: 0.5, y: 0.5 };
  const magnify = () => { const { k, x, y } = zoom; const shown = (st.half * 2) / k; st.frame.classList.toggle('near', k > 1);
    st.frame.querySelector('svg.race-board')?.setAttribute('viewBox', `${(x * 2 - 1) * st.half - shown / 2} ${(y * 2 - 1) * st.half - shown / 2} ${shown} ${shown}`); zoom3d(zoom);
    st.out?.setAttribute('aria-disabled', String(k <= 1)); st.in?.setAttribute('aria-disabled', String(k >= 4)); };
  if (!st.frame) { st.frame = h('div', { class: 'race-view' });
    zoomable(st.frame, zoom, () => { const node = st.frame.firstElementChild; const r = node.getBoundingClientRect(); if (node.localName !== 'svg') return r; const size = Math.min(r.width, r.height); return { left: r.left + (r.width - size) / 2, top: r.top + (r.height - size) / 2, width: size, height: size }; }, () => st.magnify()); }
  st.magnify = magnify; st.half = map.half; const near = (factor) => { zoomTo(zoom, zoom.k * factor); magnify(); };
  st.out = iconButton('zoomout', 'Alejar', () => near(1 / 1.5)); st.in = iconButton('zoomin', 'Acercar', () => near(1.5));
  const board = ctx.tres ? board3d(el, 'race', { g, map, sel, same, picked, cellOf, zones, tap, choose, move }, 'Tablero') : flat();
  if (st.frame.firstElementChild !== board) st.frame.replaceChildren(board); magnify();
  mount(el,
    playersBar(g.players, { me: ctx.id, winner: winner?.id, hide: (player, index) => player.vacant && g.pieces[index].every((pos) => pos < 0), meta: (player, index) => `${g.pieces[index].filter((pos) => pos === g.max).length}/${g.pieces[index].length}` }),
    st.frame,
    h('div', { class: 'paw-controls' }, die(g.die, ctx.watch ? 'Dado' : 'Tirar dado', () => ctx.send({ type: 'roll' }), ctx.watch),
      ctx.watch ? null : toolbar(iconButton('enter', tipNext, () => move(actor, next), { disabled: next === null }),
        iconButton('send', g.die ? `Avanzar ${g.die}` : 'Avanzar lo que salga', () => move(sel, goal), { disabled: none || !g.die || at >= g.max, primary: !none && Boolean(g.die), label: !none && g.die ? String(g.die) : undefined }),
        iconButton('left', 'Retroceder una', () => step(-1), { disabled: none || at < 0 }), iconButton('right', 'Avanzar una', () => step(1), { disabled: none || at >= g.max }),
        iconButton('home', 'Regresar a casa', () => move(sel, -1), { disabled: none || at < 0 }), iconButton('undo', 'Deshacer', () => ctx.send({ type: 'undo' }), { disabled: !g.canUndo }))),
    h('div', { class: 'race-options' }, ctx.watch ? null : h('div', { class: 'deck-row' }, least < 12 ? h('span', { class: 'race-set' }, h('b', {}, 'Colores'), stepper('colores del tablero', g.arms, least, 12, (arms) => ctx.send({ type: 'size', arms }))) : null, h('span', { class: 'race-set' }, h('b', {}, 'Largo'), stepper('casillas por brazo', g.side, 3, 7, (side) => ctx.send({ type: 'size', side }))), h('span', { class: 'race-set' }, iconButton('track', 'Cambiar pista', () => tracksDialog(g, ctx)), iconButton('palette', 'Cambiar colores', () => colorsDialog(g, ctx)), iconButton('figure', 'Elegir fichas', () => figuresDialog(g, ctx)))), toolbar(st.out, st.in)),
    status(winner ? (winner.id === ctx.id ? 'Ganaste' : `Ganó ${winner.name}`) : sel ? 'Toca a dónde va' : aims.length ? aims.map((aim) => `${g.players.find((player) => player.id === aim.by).name} eligió ${aim.by === g.players[aim.player].id ? 'su ficha' : `${g.players[aim.player].name},`} ${aim.piece + 1}`).join(' · ') : ctx.watch ? '' : 'Toca una ficha'),
  );
}
