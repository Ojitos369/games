import { h, icon, iconButton, initials, mount, playersBar, status, toast, toolbar } from './ui.js';
import { die } from './pawboard.js';
// Circuito de 9×12 = 38 casillas, en sentido horario desde la esquina superior izquierda: [fila, columna].
const cellAt = (i) => (i < 9 ? [1, i + 1] : i < 20 ? [i - 7, 9] : i < 28 ? [12, 28 - i] : [39 - i, 1]);
const turn = ([row, col], [toRow, toCol]) => (toCol > col ? 0 : toCol < col ? 180 : toRow > row ? 90 : -90);
// Ilustración propia del claro central: ondas alrededor del nido y brotes entre los carriles.
const sprout = (x, y, r) => `<g transform="translate(${x} ${y}) rotate(${r})"><path d="M0 5V-1M0 1C-5 1-6-3-5-6-1-5 0-3 0 1ZM0-1C0-6 3-8 6-8 6-4 4-1 0-1Z"/></g>`;
const LAND = `<svg viewBox="0 0 70 100" preserveAspectRatio="none" aria-hidden="true"><g class="run-waves">${[18, 28, 38, 48, 58].map((r) => `<ellipse cx="35" cy="50" rx="${r * 1.15}" ry="${r}"/>`).join('')}</g><g class="run-sprouts">${[[15, 14, -8], [35, 24, 6], [55, 12, 10], [15, 86, 8], [35, 78, -6], [55, 88, -10]].map((item) => sprout(...item)).join('')}</g></svg>`;
const local = new WeakMap();
export function render(el, g, ctx) {
  const st = local.get(el) || {}; local.set(el, st);
  const { track, lane, max, starts } = g;
  if (st.sel && g.pieces[st.sel.player]?.[st.sel.piece] === undefined) st.sel = null;
  const sel = st.sel; const at = sel ? g.pieces[sel.player][sel.piece] : null; const own = g.players.findIndex((player) => player.id === ctx.id);
  const choose = (next) => { st.sel = next; render(el, g, ctx); };
  const isSel = (piece) => Boolean(sel) && sel.player === piece.player && sel.piece === piece.piece;
  // Cada ficha guarda su avance; spot lo convierte al lugar físico: h casa, c circuito, l carril, g meta.
  const spot = (player, pos) => (pos < 0 ? `h${player}` : pos < track ? `c${(starts[player] + pos) % track}` : pos < max ? `l${player}-${pos - track}` : `g${player}`);
  const spots = new Map();
  g.pieces.forEach((list, player) => list.forEach((pos, piece) => { const key = spot(player, pos); spots.set(key, [...(spots.get(key) || []), { player, piece }]); }));
  const on = (key) => (spots.get(key) || []).sort((a, b) => (b.player === own) - (a.player === own));
  const here = sel ? spot(sel.player, at) : null;
  const move = (to, keep) => { if (!sel || to === at) return; const action = { type: 'move', player: sel.player, piece: sel.piece, to }; if (!keep) st.sel = null; ctx.send(action); };
  // Sin ficha elegida, tocar elige; en su propia casilla pasa a la siguiente; en otra de su ruta, mueve.
  const tap = (key, to, owner) => {
    const pool = on(key);
    if (sel && here !== key) {
      if (to !== null) return move(to);
      if (!pool.length) return toast(`Solo entran las fichas de ${g.players[owner].name}`);
    }
    const next = pool.findIndex(isSel) + 1;
    if (pool.length) choose(next < pool.length ? pool[next] : null);
  };
  const token = (piece) => h('i', { class: `run-pawn${isSel(piece) ? ' selected' : ''}`, style: `--p:var(--p${piece.player % 8})`, 'aria-hidden': 'true' }, [...initials(g.players[piece.player].name)][0]);
  const pile = (list) => { // la elegida siempre queda a la vista, aunque haya muchas apiladas
    const shown = list.length > 4 ? [...list].sort((a, b) => isSel(b) - isSel(a)).slice(0, 3) : list;
    return [...shown.map(token), list.length > 4 ? h('b', { class: 'run-more' }, `+${list.length - 3}`) : null];
  };
  const describe = (list) => (list.length ? `: ${list.map((piece) => `${g.players[piece.player].name} ${piece.piece + 1}`).join(', ')}` : '');
  const target = sel && g.die && at < max ? Math.min(max, at + g.die) : null; const targetKey = target === null ? null : spot(sel.player, target);
  const cell = (key, [row, col], { kind = '', player, deg, number, tip, label, to, owner }) => { const list = on(key);
    return h('button', { type: 'button', 'data-k': key, tip, 'aria-label': `${label}${describe(list)}`, onclick: () => tap(key, to, owner),
      class: `run-cell${kind}${list.length ? ' has' : ''}${list.length > 1 ? ' many' : ''}${targetKey === key ? ' target' : ''}${here === key ? ' here' : ''}`,
      style: `grid-area:${row}/${col}${player === undefined ? '' : `;--p:var(--p${player % 8})`}${deg === undefined ? '' : `;--deg:${deg}deg`}` },
    deg === undefined ? null : h('span', { class: 'run-arrow', html: icon('right') }), h('small', {}, String(number)), ...pile(list)); };

  const cells = Array.from({ length: track }, (_, i) => { const key = `c${i}`; const place = cellAt(i);
    const exit = starts.indexOf(i); const entry = starts.indexOf((i + 1) % track); const player = exit >= 0 ? exit : entry >= 0 ? entry : undefined;
    const tip = player === undefined ? undefined : `${exit >= 0 ? 'Salida' : 'Entrada'} de ${g.players[player].name}`;
    return cell(key, place, { player, tip, number: i + 1, label: `Casilla ${i + 1}${tip ? `, ${tip}` : ''}`, kind: exit >= 0 ? ' start' : entry >= 0 ? ' entry' : '',
      deg: exit >= 0 ? turn(place, cellAt((i + 1) % track)) : entry >= 0 ? (place[0] === 1 ? 90 : -90) : undefined, to: sel ? (i - starts[sel.player] + track) % track : null }); });
  const gates = starts.map((start) => cellAt((start + track - 1) % track)); // casilla de entrada de cada jugador
  const lanes = g.players.flatMap((player, index) => Array.from({ length: lane }, (_, i) => { const [row, col] = gates[index];
    return cell(`l${index}-${i}`, [row === 1 ? 2 + i : 11 - i, col], { kind: ` lane${sel?.player === index ? ' mine' : ''}`, player: index, number: i + 1, owner: index,
      label: `Carril de ${player.name}, ${i + 1} de ${lane}`, to: sel?.player === index ? track + i : null }); }));
  const goal = (index) => { const key = `g${index}`; const list = on(key); const name = g.players[index].name;
    return h('button', { type: 'button', 'data-k': key, tip: `Meta de ${name}`, 'aria-label': `Meta de ${name}, ${list.length} de 4${describe(list)}`, class: `run-goal${targetKey === key ? ' target' : ''}${here === key ? ' here' : ''}`, style: `--p:var(--p${index % 8})`,
      onclick: () => tap(key, sel?.player === index ? max : null, index) }, [0, 1, 2, 3].map((slot) => (list[slot] ? token(list[slot]) : h('span', {})))); };
  const house = (index) => { const list = on(`h${index}`); const { name } = g.players[index]; const back = sel?.player === index && at !== -1;
    return h('div', { class: 'run-house', style: `--p:var(--p${index % 8})`, role: 'group', 'aria-label': `Casa de ${name}`, onclick: () => { if (back) move(-1); } },
      h('span', { class: 'run-roof' }, name),
      h('div', { class: 'run-beds' }, [0, 1, 2, 3].map((piece) => { const item = list.find((candidate) => candidate.piece === piece);
        return item ? h('button', { type: 'button', 'data-k': `h${index}-${piece}`, 'aria-label': `Ficha ${piece + 1} de ${name}`, 'aria-pressed': String(isSel(item)), onclick: (event) => { event.stopPropagation(); if (back) move(-1); else choose(isSel(item) ? null : item); } }, token(item)) : h('span', {}); }))); };
  // Los jugadores rodean el tablero en sentido horario: arriba de izquierda a derecha, abajo al revés.
  const indexes = g.players.map((_, index) => index); const top = indexes.filter((index) => gates[index][0] === 1); const bottom = indexes.filter((index) => gates[index][0] !== 1).reverse();

  const none = !sel; const step = (delta) => move(Math.max(-1, Math.min(max, at + delta)), true);
  const [enterTo, enterTip] = none || at < 0 ? [0, 'Entrar: sacar de casa'] : at < track ? [track, 'Entrar al carril'] : [max, 'Entrar a la meta'];
  const enter = iconButton('enter', enterTip, () => move(enterTo, true), { disabled: none || at >= max, primary: !none && at < max, label: 'Entrar' });
  enter.dataset.k = 'enter'; // conserva el foco aunque cambie su tooltip
  const winner = g.winner === null || g.winner === undefined ? null : g.players[g.winner];
  mount(el,
    playersBar(g.players, { me: ctx.id, winner: winner?.id, meta: (player, index) => `${g.pieces[index].filter((pos) => pos === max).length}/4` }),
    h('div', { class: 'run' },
      h('div', { class: 'run-houses' }, top.map(house)),
      h('div', { class: 'run-board' }, h('div', { class: 'run-land', html: LAND }), cells, lanes,
        h('div', { class: 'run-nest' }, h('div', {}, top.map(goal)), h('div', {}, bottom.map(goal)))),
      bottom.length ? h('div', { class: 'run-houses low' }, bottom.map(house)) : null),
    h('div', { class: 'paw-controls' }, die(g.die, 'Tirar dado', () => ctx.send({ type: 'roll' })),
      toolbar(enter, iconButton('left', 'Retroceder una', () => step(-1), { disabled: none || at < 0 }), iconButton('right', 'Avanzar una', () => step(1), { disabled: none || at >= max }),
        iconButton('send', g.die ? `Avanzar ${g.die}` : 'Avanzar lo que salga', () => move(target), { disabled: target === null, label: target !== null ? String(g.die) : undefined }),
        iconButton('home', 'Regresar a casa', () => move(-1), { disabled: none || at < 0 }), iconButton('undo', 'Deshacer', () => ctx.send({ type: 'undo' }), { disabled: !g.canUndo }))),
    status(winner ? (winner.id === ctx.id ? 'Ganaste' : `Ganó ${winner.name}`) : sel ? `${g.players[sel.player].name}, ficha ${sel.piece + 1}: toca a dónde va` : 'Toca una ficha'),
  );
}
