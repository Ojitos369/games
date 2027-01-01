import { h, icon, iconButton, mount, playersBar, status, toolbar } from './ui.js';
import { die } from './pawboard.js';
// Perímetro de 9×9 = 32 casillas. En el centro, el nido rodeado por las casas.
const cellAt = (i) => (i < 8 ? [1, i + 1] : i < 16 ? [i - 7, 9] : i < 24 ? [9, 25 - i] : [33 - i, 1]);
const HOMES = [[1, 1], [1, 3], [3, 3], [3, 1], [1, 2], [2, 3], [3, 2], [2, 1]];
const local = new WeakMap();
export function render(el, g, ctx) {
  const st = local.get(el) || {}; local.set(el, st);
  const sel = st.sel; const at = sel ? g.pieces[sel.player]?.[sel.piece] : null; const own = g.players.findIndex((player) => player.id === ctx.id);
  const choose = (next) => { st.sel = next; render(el, g, ctx); };
  const isSel = (piece) => sel && sel.player === piece.player && sel.piece === piece.piece;
  const all = g.pieces.flatMap((list, player) => list.map((pos, piece) => ({ player, piece, pos })));
  const on = (pos) => all.filter((piece) => piece.pos === pos).sort((a, b) => (b.player === own) - (a.player === own));
  const move = (to, keep) => { if (!sel || to === at) return; const action = { type: 'move', player: sel.player, piece: sel.piece, to }; if (!keep) st.sel = null; ctx.send(action); };
  // Sin ficha elegida, tocar elige; en su propia casilla pasa a la siguiente; en otra, mueve.
  const tap = (pos, pool = on(pos)) => {
    if (sel && at !== pos) return move(pos);
    const next = pool.findIndex(isSel) + 1;
    if (pool.length) choose(next < pool.length ? { player: pool[next].player, piece: pool[next].piece } : null);
  };
  const token = (piece) => h('i', { class: `pawn${isSel(piece) ? ' selected' : ''}`, style: `--p:var(--p${piece.player % 8})` });
  const describe = (list) => (list.length ? `: ${list.map((piece) => `${g.players[piece.player].name} ${piece.piece + 1}`).join(', ')}` : '');
  const target = sel && g.die ? Math.min(g.max, at + g.die) : null;
  const cells = Array.from({ length: g.max }, (_, pos) => { const [row, col] = cellAt(pos); const list = on(pos);
    return h('button', { type: 'button', 'data-k': `p${pos}`, class: `race-cell${pos === 0 ? ' start' : ''}${pos === g.max - 1 ? ' last' : ''}${target === pos ? ' target' : ''}`, style: `grid-area:${row}/${col}`, 'aria-label': `Casilla ${pos + 1}${describe(list)}`, html: !list.length && pos === 0 ? icon('right') : '', onclick: () => tap(pos) },
      list.length > 4 ? [list.slice(0, 3).map(token), h('b', {}, `+${list.length - 3}`)] : list.map(token)); });
  const homes = g.players.map((player, index) => { const list = on(-1).filter((piece) => piece.player === index); const [row, col] = HOMES[index];
    return h('div', { class: 'race-home', style: `grid-area:${row}/${col};--p:var(--p${index % 8})`, role: 'group', 'aria-label': `Casa de ${player.name}`, onclick: () => { if (sel && sel.player === index && at !== -1) move(-1); } },
      [0, 1, 2, 3].map((piece) => { const item = list.find((candidate) => candidate.piece === piece);
        return item ? h('button', { type: 'button', 'data-k': `h${index}-${piece}`, 'aria-label': `Ficha ${piece + 1} de ${player.name}`, onclick: (event) => { event.stopPropagation(); if (sel && sel.player === index && at !== -1) move(-1); else choose(isSel(item) ? null : { player: index, piece }); } }, token(item)) : h('span', {}); })); });
  const nested = on(g.max);
  const nest = h('button', { type: 'button', 'data-k': 'nest', class: `race-nest${target === g.max ? ' target' : ''}`, 'aria-label': `Meta${describe(nested)}`, html: nested.length ? '' : icon('nest'), onclick: () => tap(g.max) }, nested.map(token));
  const step = (delta) => move(Math.max(-1, Math.min(g.max, at + delta)), true); const none = !sel;
  const winner = g.winner === null || g.winner === undefined ? null : g.players[g.winner];
  mount(el,
    playersBar(g.players, { me: ctx.id, winner: winner?.id, meta: (player, index) => `${g.pieces[index].filter((pos) => pos === g.max).length}/4` }),
    h('div', { class: 'race-board' }, cells, h('div', { class: 'race-center' }, homes, nest)),
    h('div', { class: 'paw-controls' }, die(g.die, 'Tirar dado', () => ctx.send({ type: 'roll' })),
      toolbar(iconButton('left', 'Retroceder una', () => step(-1), { disabled: none || at < 0 }), iconButton('right', 'Avanzar una', () => step(1), { disabled: none || at >= g.max }),
        iconButton('send', g.die ? `Avanzar ${g.die}` : 'Avanzar lo que salga', () => move(target), { disabled: none || !g.die || at >= g.max, primary: !none && Boolean(g.die), label: !none && g.die ? String(g.die) : undefined }),
        iconButton('home', 'Regresar a casa', () => move(-1), { disabled: none || at < 0 }), iconButton('undo', 'Deshacer', () => ctx.send({ type: 'undo' }), { disabled: !g.canUndo }))),
    status(winner ? (winner.id === ctx.id ? 'Ganaste' : `Ganó ${winner.name}`) : sel ? 'Toca a dónde va' : 'Toca una ficha'),
  );
}
