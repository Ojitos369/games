// Gato: tablero a pantalla completa; la marca de cada quien es su marcador.
import { again, animalIcon, confirmAction, dialog, h, iconButton, stepper } from './ui.js';
import { board3d } from './tres.js';
import { frameOf } from './zoom.js';
import { MARKS, MARK_NAMES, ORDER, SIZES } from './marcas.js';
import { isAnimal } from './fichas.js';
import { animalPicker, s } from './pawboard.js';
import { edge, hud, rule } from './marco.js';

/** Marca como nodo: un símbolo dibujado, o el modelo o emoji elegido. */
const mark = (value) => (isAnimal(value) ? animalIcon(value) : s('svg', { class: 'mark', style: `color:var(--p${ORDER.indexOf(value)})`, viewBox: '0 0 24 24', 'aria-hidden': 'true' }, s('path', { d: MARKS[value] })));
/** Elegir marca: la guarda el servidor. */
function markDialog(value, onpick) {
  const pick = (next) => { box.close(); onpick(next); };
  const box = dialog('Tu marca', h('div', { class: 'trio-marks' }, ORDER.map((item) => h('button', { type: 'button', tip: MARK_NAMES[item], 'data-k': `m-${item}`, 'aria-pressed': String(value === item), onclick: () => pick(item) }, mark(item)))), animalPicker(value, pick));
}
const erasing = new WeakSet(); const drafts = new WeakMap(); // tablero que se está eligiendo en las reglas
export function render(el, g, ctx) {
  const mine = g.turn === ctx.id && !g.finished && !ctx.watch; const free = g.free && !ctx.watch; const own = g.symbols[ctx.id]; const clear = free && erasing.has(el);
  const winner = g.players.find((player) => g.symbols[player.id] === g.winner); const setup = !ctx.watch && ctx.host === ctx.id && (g.free || g.finished || !g.board.some(Boolean));
  const redraw = again(el, render, g, ctx); const { size, need } = drafts.get(el) || g; const draft = (next, line) => { drafts.set(el, { size: next, need: Math.min(line, next) }); redraw(); };
  const start = (next, line) => { drafts.delete(el); ctx.send({ type: 'setup', size: next, need: line }); };
  const frame = frameOf(el); frame.reset(g.size);
  frame.show(board3d(el, 'trio', { variant: g.size, size: g.size, board: g.board, line: g.line, free, mine, pick: (index) => ctx.send(clear ? { type: 'clear', index } : { type: 'place', index, value: own }) }, 'Tablero'));
  const figure = ctx.watch ? null : edge('figure', free ? 'Marca que vas a colocar' : 'Tu marca', () => markDialog(own, (value) => { erasing.delete(el); redraw(); ctx.send({ type: 'mark', value }); }));
  figure?.querySelector('.ico').replaceWith(mark(own));
  hud(el, ctx, { frame, players: g.players, turn: g.free ? undefined : g.finished ? null : g.turn, winner: winner?.id,
    note: clear ? 'Borrar' : undefined,
    count: (player) => mark(g.symbols[player.id]), detail: (player) => rule('Marca', mark(g.symbols[player.id])),
    rules: () => (setup ? [rule('Tamaño', stepper('casillas por lado', size, ...SIZES, (value) => draft(value, need))), rule('En línea', stepper('marcas en línea', need, 3, size, (value) => draft(size, value))),
      rule('Tablero vacío', iconButton('check', 'Empezar con el tablero vacío', () => start(size, need), { primary: size !== g.size || need !== g.need, label: 'Empezar' }))] : [rule('Tamaño', `${g.size} × ${g.size}`), rule('En línea', String(g.need))]),
    // El resultado va abajo, fuera del tablero: la línea ganadora queda a la vista.
    call: g.finished ? h('section', { class: 'mesa-over', 'aria-label': 'Resultado' }, winner ? mark(g.winner) : null, h('h2', {}, winner ? (winner.id === ctx.id ? '¡Ganaste!' : `Ganó ${winner.name}`) : g.draw ? 'Empate' : 'Partida terminada'), ctx.room.restart ? iconButton('restart', 'Otra partida', () => ctx.send({ type: 'restart' }), { primary: true, label: 'Otra' }) : null) : null,
    left: figure,
    right: free ? [edge('trash', 'Vaciar el tablero', () => confirmAction('¿Vaciar el tablero?', 'trash', 'Vaciar', () => start(g.size, g.need)), { disabled: !g.board.some(Boolean) }), edge('eraser', 'Borrar casillas', () => { if (clear) erasing.delete(el); else erasing.add(el); redraw(); }, { pressed: clear })] : null });
}
