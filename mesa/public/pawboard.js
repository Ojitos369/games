// Tablero de Cerditos y piezas comunes de sus fichas. La disposición de cada tablero vive en tableros.js.
import { animalIcon, animalOf, dialog, h, dieFace, icon } from './ui.js';
import { board3d } from './tres.js';
import { frameOf } from './zoom.js';
import { ANIMALS, emojiId, emojiOf } from './fichas.js';
import { emojiDialog } from './emojipicker.js';
import { BOARDS } from './corrales.js';
import { boardOf } from './tableros.js';
const NS = 'http://www.w3.org/2000/svg';
export const s = (tag, attrs = {}, ...children) => { const node = document.createElementNS(NS, tag); for (const [key, value] of Object.entries(attrs)) if (value !== undefined) node.setAttribute(key, value); node.append(...children.filter(Boolean)); return node; };
const press = (node, run) => { node.addEventListener('click', (event) => { event.stopPropagation(); run(); }); node.addEventListener('keydown', (event) => { if (event.target === node && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); event.stopPropagation(); run(); } }); };

/** Marco, adornos y forma de cada corral de la miniatura. */
const frameArt = ({ frame, stones = [] }) => [s('path', { class: 'paw-frame', d: frame }), ...stones.map(([cx, cy]) => s('circle', { class: 'paw-stone', cx, cy, r: 9 }))];
const shapeArt = ({ shape, pit }) => { const group = s('g'); group.innerHTML = pit ? shape + pit : shape; if (pit) group.firstChild.setAttribute('class', 'paw-collar'); return group; };
const mini = (id) => { const board = boardOf(id); return s('svg', { viewBox: board.view, class: 'paw-board mini', 'aria-hidden': 'true' }, ...frameArt(board), ...Object.entries(board.zones).map(([spot, zone]) => s('g', { class: `paw-zone z${spot}` }, shapeArt(zone), ...(zone.pit ? [] : zone.slots.map(([cx, cy]) => s('circle', { cx, cy, r: 41, class: 'paw-slot' })))))); };
export const boardName = (id) => BOARDS.find((board) => board.id === id)?.name || id;
/** Elegir el tablero de la mesa: lo cambia para todos. */
export function boardDialog(current, onpick) {
  const box = dialog('Tablero', h('div', { class: 'boards' }, BOARDS.map(({ id, name }) => h('button', { type: 'button', tip: name, 'data-k': `board-${id}`, 'aria-pressed': String(id === current), onclick: () => { box.close(); if (id !== current) onpick(id); } }, mini(id)))));
}
/** variant: id del tablero · pieces: [{id, spot, owner (índice), animal, mine}] · active: zonas que responden · highlight: resaltarlas todas · onPiece y onDrop(pieza, lugar o 'hand') opcionales. */
export function pawBoard({ el, ...model }) { const frame = frameOf(el); frame.reset(model.variant); return frame.show(board3d(el, 'huella', model, 'Tablero')); }
export const die = (value, tip, onclick, disabled) => h('button', { type: 'button', class: `die${value ? '' : ' idle'}`, 'data-k': 'die', tip, 'aria-label': value ? `${tip}. Salió ${value}` : tip, html: dieFace(value), 'aria-disabled': disabled ? 'true' : undefined, onclick: disabled ? undefined : onclick });
/** plain: nombre de la opción sin figura (null), que va al principio; blank: su dibujo. */
const groupOf = id => emojiOf(id) ? 'Emojis' : ['eevee', 'gengar', 'squirtle'].includes(id) ? 'Pokes' :
  ['casco', 'compu', 'moto', 'carrito'].includes(id) ? 'Ítems' : 'Animales';
export function animalPicker(value, onpick, plain, blank = h('i', { class: 'race-dot' })) {
  const tabs = h('div', { class: 'piece-groups', role: 'group', 'aria-label': 'Tipo de ficha' });
  const grid = h('div', { class: 'animals', role: 'group', 'aria-label': 'Tu ficha' });
  const select = group => {
    for (const button of tabs.children) button.setAttribute('aria-pressed', String(button.textContent === group));
    const items = ANIMALS.filter(item => groupOf(item.id) === group);
    if (group === 'Animales' && plain) items.unshift({ id: null, name: plain });
    if (group === 'Emojis') {
      const recent = new Set([emojiOf(value), '😀', '😎', '🤩', '👻', '👾', '🔥', '❤️', '🌈']);
      for (const emoji of recent) if (emoji) items.push(animalOf(emojiId(emoji)));
    }
    grid.replaceChildren(...items.map(item => h('button', { type: 'button', tip: item.name, 'data-k': item.id || 'peon',
      'aria-pressed': String((value ?? null) === item.id), onclick: () => onpick(item.id) }, item.id ? animalIcon(item.id) : blank)));
    if (group === 'Emojis') grid.append(h('button', { type: 'button', tip: 'Elegir un emoji', 'data-k': 'emoji', class: 'more-emoji',
      onclick: () => emojiDialog(emoji => onpick(emojiId(emoji))) }, '😀', h('i', { html: icon('plus') })));
  };
  for (const label of ['Animales', 'Pokes', 'Ítems', 'Emojis']) tabs.append(h('button', { type: 'button', onclick: () => select(label) }, label));
  select(groupOf(value));
  return h('div', { class: 'piece-picker' }, tabs, grid);
}
/** Diálogo para elegir la ficha propia: modelos y emojis. */
export function figureDialog(value, onpick, plain, blank) { const box = dialog('Elige tu ficha', animalPicker(value, (id) => { box.close(); onpick(id); }, plain, blank)); }
