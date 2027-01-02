import { animalIcon, dialog, h, icon, iconButton, mount, playersBar, segmented, status, toolbar } from './ui.js';
import { board3d } from './tres.js';
import { frameOf } from './zoom.js';
import { MARKS, MARK_NAMES, ORDER, SIZES, markName } from './marcas.js';
import { isAnimal } from './fichas.js';
import { animalPicker, s } from './pawboard.js';

const letterHtml = (value) => `<svg class="mark" style="color:var(--p${ORDER.indexOf(value)})" viewBox="0 0 24 24" aria-hidden="true"><path d="${MARKS[value]}"/></svg>`;
/** Marca como nodo: una letra dibujada, o el modelo o emoji elegido. */
const mark = (value) => (isAnimal(value) ? animalIcon(value) : s('svg', { class: 'mark', style: `color:var(--p${ORDER.indexOf(value)})`, viewBox: '0 0 24 24', 'aria-hidden': 'true' }, s('path', { d: MARKS[value] })));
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
/** Elegir marca: la guarda el servidor y la herramienta de la mesa la recuerda. */
function chooseMark(el, ctx, value) { tools.set(el, value); ctx.send({ type: 'mark', value }); }
function markDialog(el, g, ctx) {
  const box = dialog('Tu marca', h('div', { class: 'trio-marks' }, ORDER.map((value) => h('button', { type: 'button', tip: MARK_NAMES[value], 'data-k': `m-${value}`, 'aria-pressed': String(g.symbols[ctx.id] === value), onclick: () => { box.close(); chooseMark(el, ctx, value); } }, mark(value)))),
    animalPicker(g.symbols[ctx.id], (value) => { box.close(); chooseMark(el, ctx, value); }));
}
const tools = new WeakMap();
export function render(el, g, ctx) {
  const tool = (g.free && tools.get(el)) || g.symbols[ctx.id] || 'X';
  const winner = g.players.find((player) => g.symbols[player.id] === g.winner);
  const { size, line } = g;
  const setup = !ctx.watch && (g.free || g.finished || !g.board.some(Boolean));
  const mine = g.turn === ctx.id && !g.finished && !ctx.watch; const free = g.free && !ctx.watch;
  const pick = (index) => ctx.send(g.free && tool === 'clear' ? { type: 'clear', index } : { type: 'place', index, value: tool });
  const figure = iconButton('figure', 'Tu marca', () => markDialog(el, g, ctx));
  if (isAnimal(tool)) figure.replaceChildren(animalIcon(tool)); // la figura elegida queda a la vista
  const board = ctx.tres ? board3d(el, 'trio', { variant: size, size, board: g.board, line, free, mine, pick }, 'Tablero') : h('div', { class: 'trio-board', style: `--size:${size}`, 'aria-label': `${g.need} en línea` }, g.board.map((value, index) => h('button', {
    type: 'button', 'data-k': `c${index}`, 'data-m': `c${index}${value || ''}`, class: `trio-cell${line.includes(index) ? ' win' : ''}`, 'aria-label': `Casilla ${index + 1}${value ? `: ${markName(value)}` : ''}`,
    disabled: !free && (Boolean(value) || !mine), onclick: () => pick(index),
  }, value ? mark(value) : null)));
  const frame = frameOf(el); frame.reset(size); frame.show(board); const zoomers = [...frame.tools().children];
  mount(el,
    playersBar(g.players, { me: ctx.id, turn: g.free || g.finished ? null : g.turn, winner: winner?.id, meta: (player) => mark(g.symbols[player.id]) }),
    frame.node,
    ctx.watch ? toolbar(...zoomers) : toolbar(free ? segmented('Marca', [
      ...ORDER.map((value) => ({ value, html: letterHtml(value), tip: `Poner ${MARK_NAMES[value]}` })),
      { value: 'clear', html: icon('eraser'), tip: 'Borrar casilla' },
    ], tool, (value) => { if (value === 'clear') tools.set(el, value); else chooseMark(el, ctx, value); render(el, g, ctx); }) : null, figure,
    setup ? iconButton('board', 'Configurar tablero', () => configure(g, ctx)) : null, ...zoomers),
    status(g.draw ? 'Empate' : winner ? (winner.id === ctx.id ? 'Ganaste' : `Ganó ${winner.name}`) : ''),
  );
}
