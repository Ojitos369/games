import { h, icon, mount, playersBar, segmented, status } from './ui.js';
import { board3d } from './tres.js';
const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
const mark = (value) => (value === 'X' ? '<svg class="mark mx" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 5 14 14M19 5 5 19"/></svg>' : '<svg class="mark mo" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8"/></svg>');
const tools = new WeakMap();
export function render(el, g, ctx) {
  const tool = tools.get(el) || g.symbols[ctx.id] || 'X';
  const winner = g.players.find((player) => g.symbols[player.id] === g.winner);
  const line = (g.winner ? LINES.find((cells) => cells.every((cell) => g.board[cell] === g.winner)) : null) || [];
  const mine = g.turn === ctx.id && !g.finished && !ctx.watch; const free = g.free && !ctx.watch;
  const pick = (index) => ctx.send(g.free && tool === 'clear' ? { type: 'clear', index } : { type: 'place', index, value: tool });
  mount(el,
    playersBar(g.players, { me: ctx.id, turn: g.free || g.finished ? null : g.turn, winner: winner?.id, meta: (player) => h('span', { html: mark(g.symbols[player.id]) }) }),
    ctx.tres ? board3d(el, 'trio', { board: g.board, line, winner: g.winner, free, mine, tool, pick }, 'Tablero') : h('div', { class: 'trio-board' }, g.board.map((value, index) => h('button', {
      type: 'button', 'data-k': `c${index}`, 'data-m': `c${index}${value || ''}`, class: `trio-cell${line.includes(index) ? ' win' : ''}`, html: value ? mark(value) : '', 'aria-label': `Casilla ${index + 1}${value ? `: ${value}` : ''}`,
      disabled: !free && (Boolean(value) || !mine), onclick: () => pick(index),
    }))),
    free ? segmented('Marca', [{ value: 'X', html: mark('X'), tip: 'Poner X' }, { value: 'O', html: mark('O'), tip: 'Poner O' }, { value: 'clear', html: icon('eraser'), tip: 'Borrar casilla' }], tool, (value) => { tools.set(el, value); render(el, g, ctx); }) : '',
    status(g.draw ? 'Empate' : winner ? (winner.id === ctx.id ? 'Ganaste' : `Ganó ${winner.name}`) : ''),
  );
}
