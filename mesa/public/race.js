import { h, icon, iconButton, mount, playersBar, segmented, status, toolbar } from './ui.js';
import { die, press, s } from './pawboard.js';
import { board3d, close3d } from './tres.js';
// Tablero de brazos (4, 6 u 8). Una casilla mide 100 unidades; cada vista gira para dejar tu casa abajo.
const SIZE = { 4: { half: 562, home: 495, scale: 1.25 }, 6: { half: 690, home: 560, scale: 1 }, 8: { half: 790, home: 670, scale: 0.88 } };
const local = new WeakMap();
/** Se avanza hacia la derecha desde la casa de abajo. Centros de las casillas: ring en orden de avance, lanes[brazo] y homes[brazo]. */
export function layout(arms, bottom = 0) {
  const inner = 150 / Math.tan(Math.PI / arms); const { half, home, scale } = SIZE[arms]; const angle = (arm) => Math.PI - ((arm - bottom) * 2 * Math.PI) / arms;
  const at = (turn, side, out) => [out * Math.sin(turn) - side * Math.cos(turn), -side * Math.sin(turn) - out * Math.cos(turn)];
  const all = Array.from({ length: arms }, (_, arm) => angle(arm)); const rows = [50, 150, 250, 350];
  return { half, inner, scale, ring: all.flatMap((turn) => [...rows.map((row) => at(turn, -100, inner + row)), at(turn, 0, inner + 350), ...rows.toReversed().map((row) => at(turn, 100, inner + row))]),
    lanes: all.map((turn) => [250, 150, 50].map((row) => at(turn, 0, inner + row))), goals: all.map((turn) => at(turn, 0, inner - 78)), turns: all,
    homes: all.map((turn) => { const mid = turn - Math.PI / arms; const gap = 50 * scale; return { center: at(mid, 0, home), slots: [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([x, y]) => at(mid, x * gap, home + y * gap)) }; }) };
}
const SPREAD = { 1: [[0, 0]], 2: [[-21, 0], [21, 0]], 3: [[-20, -18], [20, -18], [0, 20]], 4: [[-20, -20], [20, -20], [-20, 20], [20, 20]] };

export function render(el, g, ctx) {
  const st = local.get(el) || {}; local.set(el, st); if (ctx.watch) st.sel = null;
  if (st.arms && st.arms !== g.arms) { st.sel = null; close3d(); } st.arms = g.arms; // otro tablero: la escena 3D se vuelve a armar
  const people = g.players.filter((player) => !player.vacant).length; const sizes = [4, 6, 8].filter((size) => size >= people);
  const own = g.players.findIndex((player) => player.id === ctx.id); const map = layout(g.arms, g.players[own]?.arm);
  const sel = st.sel; const at = sel ? g.pieces[sel.player]?.[sel.piece] : null;
  const choose = (next) => { if (ctx.watch) return; st.sel = next; render(el, g, ctx); };
  const same = (a, b) => a && b && a.player === b.player && a.piece === b.piece;
  const all = g.pieces.flatMap((list, player) => list.map((pos, piece) => ({ player, piece, pos }))).sort((a, b) => (b.player === own) - (a.player === own));
  const first = (player) => g.players[player].arm * (g.ring / g.arms) + 5; // su salida dentro del circuito
  const cellOf = ({ player, pos }) => (pos >= 0 && pos < g.ring ? (first(player) + pos) % g.ring : null);
  const move = (piece, to, keep) => { if (!piece || to === g.pieces[piece.player][piece.piece]) return; if (!keep) st.sel = null; ctx.send({ type: 'move', player: piece.player, piece: piece.piece, to }); };
  const step = (steps) => ctx.send({ type: 'move', player: sel.player, piece: sel.piece, steps }); // relativo: dos toques rápidos suman
  // Sin ficha elegida, tocar elige; en su propia casilla pasa a la siguiente; en otra, mueve.
  const tap = (pool, to) => {
    if (sel && !pool.some((piece) => same(piece, sel))) return to === null ? undefined : move(sel, to);
    const next = pool.findIndex((piece) => same(piece, sel)) + 1; if (pool.length) choose(next < pool.length ? pool[next] : null);
  };
  const pawn = ([x, y], piece, size = 1) => s('g', { 'data-m': `${piece.player}-${piece.piece}` }, s('g', { class: `pawn${same(piece, sel) ? ' selected' : ''}`, style: `--p:var(--p${piece.player % 8})`, transform: `translate(${x} ${y}) scale(${size})` }, s('circle', { r: 36 }), s('circle', { r: 15, class: 'pawn-top' })));
  const text = ([x, y], value, name) => s('text', { x, y, class: name }, String(value));
  const stack = ([x, y], list) => { const shown = list.length > 4 ? list.slice(0, 3) : list; const places = SPREAD[list.length > 4 ? 4 : list.length] || [];
    return [...shown.map((piece, index) => pawn([x + places[index][0], y + places[index][1]], piece, [1, 1, 0.62, 0.56, 0.54][Math.min(4, list.length)])), list.length > 4 ? text([x + 21, y + 22], `+${list.length - 3}`, 'race-more') : null]; };
  const names = (list) => (list.length ? `: ${list.map((piece) => `${g.players[piece.player].name} ${piece.piece + 1}`).join(', ')}` : '');
  const button = (key, name, label, run, ...children) => { const node = s('g', { class: name, role: 'button', tabindex: 0, 'data-k': key, 'aria-label': label }, ...children); press(node, run); return node; };

  const goal = sel ? (at < 0 ? 0 : g.die ? Math.min(g.max, at + g.die) : null) : null; const goalCell = goal === null ? null : cellOf({ player: sel.player, pos: goal });
  const starts = new Map(g.players.map((player, index) => [first(index), index]));
  // Zonas que se tocan, con su texto y su efecto: las mismas para el tablero plano y el 3D.
  const zones = {
    open: g.players.map((player, index) => (sel?.player === index && at !== -1 ? { key: `h${index}`, label: `Casa de ${player.name}`, run: () => move(sel, -1) } : null)),
    homes: all.filter((piece) => piece.pos === -1).map((piece) => ({ key: `h${piece.player}-${piece.piece}`, piece, label: `Ficha ${piece.piece + 1} de ${g.players[piece.player].name}, en casa`, run: () => (zones.open[piece.player] ? move(sel, -1) : choose(same(piece, sel) ? null : piece)) })),
    ring: map.ring.map((place, cell) => { const list = all.filter((piece) => cellOf(piece) === cell); const start = starts.get(cell);
      return { key: `p${cell}`, at: place, list, start, target: goalCell === cell, label: `${start !== undefined ? `Salida de ${g.players[start].name}` : `Casilla ${cell + 1}`}${names(list)}`, run: () => tap(list, sel ? (cell - first(sel.player) + g.ring) % g.ring : null) }; }),
    lanes: g.players.flatMap((player, index) => map.lanes[player.arm].map((place, step) => { const pos = g.ring + step; const list = all.filter((piece) => piece.player === index && piece.pos === pos);
      return { key: `l${index}-${step}`, at: place, list, owner: index, target: sel?.player === index && goal === pos, label: `Camino final ${step + 1} de ${player.name}${names(list)}`, run: () => tap(list, sel?.player === index ? pos : null) }; })),
  };
  const arrived = all.filter((piece) => piece.pos === g.max);
  zones.goal = { key: 'goal', list: arrived, target: goal === g.max, label: `Meta${names(arrived)}`, run: () => tap(arrived, g.max) };
  const flat = () => {
    const board = s('svg', { viewBox: `${-map.half} ${-map.half} ${map.half * 2} ${map.half * 2}`, class: `race-board arms-${g.arms}`, role: 'group', 'aria-label': 'Tablero' },
      s('polygon', { class: 'race-path', points: map.ring.map((point) => point.map(Math.round).join()).join(' ') }));
    g.players.forEach((player, index) => { // casas
      const { center: [cx, cy], slots } = map.homes[player.arm];
      const home = s('g', { class: 'race-home', style: `--p:var(--p${index % 8})` }, s('circle', { cx, cy, r: 118 * map.scale }));
      if (zones.open[index]) { home.setAttribute('class', 'race-home open'); press(home, zones.open[index].run); }
      slots.forEach((slot, piece) => { const item = zones.homes.find((candidate) => candidate.key === `h${index}-${piece}`); home.append(s('circle', { cx: slot[0], cy: slot[1], r: 42, class: 'race-slot' }));
        if (item) home.append(button(item.key, 'race-piece', item.label, item.run, pawn(slot, item.piece))); });
      board.append(home);
    });
    for (const { key, at: [cx, cy], list, start, target, label, run } of zones.ring) {
      const arrow = start !== undefined && !list.length ? s('path', { class: 'race-arrow', d: 'M0 20V-18M-15 -4 0 -19 15 -4', transform: `translate(${cx} ${cy}) rotate(${(map.turns[g.players[start].arm] * 180) / Math.PI + 180})` }) : null;
      const node = button(key, `race-cell${start !== undefined ? ' start' : ''}${target ? ' target' : ''}`, label, run, s('circle', { cx, cy, r: 50, class: 'race-hit' }), s('circle', { cx, cy, r: 44 }), arrow, ...stack([cx, cy], list));
      if (start !== undefined) node.setAttribute('style', `--p:var(--p${start % 8})`);
      board.append(node);
    }
    for (const { key, at: [cx, cy], list, owner, target, label, run } of zones.lanes) { // camino final
      const node = button(key, `race-cell lane${target ? ' target' : ''}`, label, run, s('circle', { cx, cy, r: 50, class: 'race-hit' }), s('circle', { cx, cy, r: 44 }), ...stack([cx, cy], list));
      node.setAttribute('style', `--p:var(--p${owner % 8})`); board.append(node);
    }
    const check = s('g', { class: 'race-check', transform: 'translate(-34 -34) scale(2.85)' }); check.innerHTML = icon('check').replace(/<\/?svg[^>]*>/g, '');
    board.append(button('goal', `race-goal${zones.goal.target ? ' target' : ''}`, zones.goal.label, zones.goal.run, s('circle', { r: map.inner - 22 }), check,
      ...g.players.flatMap((player, index) => { const list = arrived.filter((piece) => piece.player === index); const spot = map.goals[player.arm]; return list.length ? [pawn(spot, list.find((piece) => same(piece, sel)) || list[0], 0.9), text([spot[0], spot[1] + 2], list.length, 'race-count')] : []; })));
    return board;
  };

  // Un solo botón para el siguiente paso importante: salir de casa, entrar al camino final o llegar a la meta.
  const actor = sel || all.find((piece) => piece.player === own && piece.pos === -1); const from = actor ? g.pieces[actor.player][actor.piece] : null;
  const next = from === null || from === g.max ? null : from < 0 ? 0 : from < g.ring ? g.ring : g.max;
  const tipNext = next === g.ring ? 'Entrar a su camino final' : next === g.max ? 'Meter a la meta' : 'Sacar de casa';
  const none = !sel; const winner = g.winner === null || g.winner === undefined ? null : g.players[g.winner];
  mount(el,
    playersBar(g.players, { me: ctx.id, winner: winner?.id, hide: (player, index) => player.vacant && g.pieces[index].every((pos) => pos < 0), meta: (player, index) => `${g.pieces[index].filter((pos) => pos === g.max).length}/4` }),
    ctx.tres ? board3d(el, 'race', { g, map, sel, same, cellOf, zones, tap, choose, move }, 'Tablero') : flat(),
    h('div', { class: 'paw-controls' }, die(g.die, ctx.watch ? 'Dado' : 'Tirar dado', () => ctx.send({ type: 'roll' }), ctx.watch),
      ctx.watch ? null : toolbar(iconButton('enter', tipNext, () => move(actor, next), { disabled: next === null }),
        iconButton('send', g.die ? `Avanzar ${g.die}` : 'Avanzar lo que salga', () => move(sel, goal), { disabled: none || !g.die || at >= g.max, primary: !none && Boolean(g.die), label: !none && g.die ? String(g.die) : undefined }),
        iconButton('left', 'Retroceder una', () => step(-1), { disabled: none || at < 0 }), iconButton('right', 'Avanzar una', () => step(1), { disabled: none || at >= g.max }),
        iconButton('home', 'Regresar a casa', () => move(sel, -1), { disabled: none || at < 0 }), iconButton('undo', 'Deshacer', () => ctx.send({ type: 'undo' }), { disabled: !g.canUndo }))),
    !ctx.watch && sizes.length > 1 ? segmented('Colores del tablero', sizes.map((size) => ({ value: size, label: String(size), html: ' ', tip: `Tablero de ${size} colores` })), g.arms, (size) => ctx.send({ type: 'size', arms: size })) : null,
    status(winner ? (winner.id === ctx.id ? 'Ganaste' : `Ganó ${winner.name}`) : ctx.watch ? '' : sel ? 'Toca a dónde va' : 'Toca una ficha'),
  );
}
