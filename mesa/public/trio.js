import { dialog, h, icon, iconButton, mount, playersBar, segmented, status, toolbar } from './ui.js';
import { board3d } from './tres.js';
import { MARKS, MARK_NAMES, ORDER, SIZES } from './marcas.js';

const mark = (value) => `<svg class="mark" style="color:var(--p${ORDER.indexOf(value)})" viewBox="0 0 24 24" aria-hidden="true"><path d="${MARKS[value]}"/></svg>`;
function configure(g, ctx) {
  const size = h('select');
  const need = h('select');
  for (let n = SIZES[0]; n <= SIZES[1]; n++) size.add(new Option(`${n} × ${n}`, n));
  size.value = g.size;
  function limits() {
    const selected = Math.min(Number(size.value), Number(need.value) || g.need);
    need.replaceChildren();
    for (let n = 3; n <= Number(size.value); n++) need.add(new Option(n, n));
    need.value = selected;
  }
  limits();
  size.addEventListener('change', limits);
  const box = dialog('Tablero', h('div', { class: 'mesa-options' },
    h('label', {}, 'Tamaño', size), h('label', {}, 'En línea', need),
    iconButton('check', 'Empezar con tablero vacío', () => {
      box.close(); ctx.send({ type: 'setup', size: Number(size.value), need: Number(need.value) });
    }, { primary: true })));
}
const tools = new WeakMap();
export function render(el, g, ctx) {
  const tool = tools.get(el) || g.symbols[ctx.id] || 'X';
  const winner = g.players.find((player) => g.symbols[player.id] === g.winner);
  const { size, line } = g;
  const setup = !ctx.watch && (g.free || g.finished || !g.board.some(Boolean));
  const mine = g.turn === ctx.id && !g.finished && !ctx.watch; const free = g.free && !ctx.watch;
  const pick = (index) => ctx.send(g.free && tool === 'clear' ? { type: 'clear', index } : { type: 'place', index, value: tool });
  mount(el,
    playersBar(g.players, { me: ctx.id, turn: g.free || g.finished ? null : g.turn, winner: winner?.id, meta: (player) => h('span', { html: mark(g.symbols[player.id]) }) }),
    ctx.tres ? board3d(el, 'trio', { variant: size, size, board: g.board, line, free, mine, pick }, 'Tablero') : h('div', { class: 'trio-board', style: `--size:${size}`, 'aria-label': `${g.need} en línea` }, g.board.map((value, index) => h('button', {
      type: 'button', 'data-k': `c${index}`, 'data-m': `c${index}${value || ''}`, class: `trio-cell${line.includes(index) ? ' win' : ''}`, html: value ? mark(value) : '', 'aria-label': `Casilla ${index + 1}${value ? `: ${MARK_NAMES[value]}` : ''}`,
      disabled: !free && (Boolean(value) || !mine), onclick: () => pick(index),
    }))),
    setup ? toolbar(free ? segmented('Marca', [
      ...ORDER.map((value) => ({ value, html: mark(value), tip: `Poner ${MARK_NAMES[value]}` })),
      { value: 'clear', html: icon('eraser'), tip: 'Borrar casilla' },
    ], tool, (value) => { tools.set(el, value); render(el, g, ctx); }) : null,
    iconButton('board', 'Configurar tablero', () => configure(g, ctx))) : null,
    status(g.draw ? 'Empate' : winner ? (winner.id === ctx.id ? 'Ganaste' : `Ganó ${winner.name}`) : ''),
  );
}
