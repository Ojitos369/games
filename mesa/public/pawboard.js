// Tablero plano de Cerditos y piezas comunes de sus fichas. La disposición de cada tablero vive en tableros.js.
import { dialog, h, dieFace, icon } from './ui.js';
import { board3d } from './tres.js';
import { ANIMALS, emojiId, emojiOf } from './fichas.js';
import { emojiDialog } from './emojipicker.js';
import { BOARDS } from './corrales.js';
import { boardOf } from './tableros.js';
const animalOf = (id) => emojiOf(id) ? { id, name: emojiOf(id), emoji: emojiOf(id) } : ANIMALS.find((animal) => animal.id === id) || ANIMALS[2];
const NS = 'http://www.w3.org/2000/svg';
export const s = (tag, attrs = {}, ...children) => { const node = document.createElementNS(NS, tag); for (const [key, value] of Object.entries(attrs)) if (value !== undefined) node.setAttribute(key, value); node.append(...children.filter(Boolean)); return node; };
export const press = (node, run) => { node.addEventListener('click', (event) => { event.stopPropagation(); run(); }); node.addEventListener('keydown', (event) => { if (event.target === node && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); event.stopPropagation(); run(); } }); };

function token([x, y], piece, selected, key) {
  const animal = animalOf(piece.animal);
  const body = animal.src ? s('image', { href: animal.src, x: x - 44, y: y - 44, width: 88, height: 88 }) : s('text', { x, y: y + 2, class: 'paw-emoji' }, animal.emoji);
  return s('g', { class: `paw-token${selected ? ' selected' : ''}`, 'data-m': piece.id ?? key, style: `--p:var(--p${piece.owner % 8})` }, s('circle', { cx: x, cy: y, r: 42 }), body);
}
/** Marco, adornos y forma de cada corral: lo que comparten el tablero y su miniatura. */
const frameArt = ({ frame, stones = [] }) => [s('path', { class: 'paw-frame', d: frame }), ...stones.map(([cx, cy]) => s('circle', { class: 'paw-stone', cx, cy, r: 9 }))];
const shapeArt = ({ shape, pit }) => { const group = s('g'); group.innerHTML = pit ? shape + pit : shape; if (pit) group.firstChild.setAttribute('class', 'paw-collar'); return group; };
const mini = (id) => { const board = boardOf(id); return s('svg', { viewBox: board.view, class: 'paw-board mini', 'aria-hidden': 'true' }, ...frameArt(board), ...Object.entries(board.zones).map(([spot, zone]) => s('g', { class: `paw-zone z${spot}` }, shapeArt(zone), ...(zone.pit ? [] : zone.slots.map(([cx, cy]) => s('circle', { cx, cy, r: 41, class: 'paw-slot' })))))); };
/** Elegir el tablero de la mesa: lo cambia para todos. */
export function boardDialog(current, onpick) {
  const box = dialog('Tablero', h('div', { class: 'boards' }, BOARDS.map(({ id, name }) => h('button', { type: 'button', tip: name, 'data-k': `board-${id}`, 'aria-pressed': String(id === current), onclick: () => { box.close(); if (id !== current) onpick(id); } }, mini(id)))));
}
/** variant: id del tablero · pieces: [{id, spot, owner (índice), animal, mine}] · active: zonas que responden · highlight: resaltarlas todas · onPiece opcional · tres: vista 3D dentro de el. */
export function pawBoard({ el, tres, ...model }) {
  if (tres) return board3d(el, 'huella', model, 'Tablero');
  const layout = boardOf(model.variant); const { pieces, active, onZone, onPiece, selected, players, highlight } = model;
  const board = s('svg', { viewBox: layout.view, class: `paw-board board-${model.variant}`, role: 'group', 'aria-label': 'Tablero' });
  board.append(...frameArt(layout));
  for (const [key, zone] of Object.entries(layout.zones)) {
    const spot = Number(key); const here = pieces.filter((piece) => piece.spot === spot); const on = active.includes(spot);
    const group = s('g', { class: `paw-zone z${spot}${on ? ' on' : ''}${on && (highlight || active.length === 1) ? ' only' : ''}`, role: 'button', tabindex: on ? 0 : -1, 'data-k': `z${spot}`, 'aria-disabled': on ? undefined : 'true', 'aria-label': `${spot === 6 ? 'Salida' : `Corral ${spot}`}: ${here.length}${spot === 6 ? '' : ` de ${spot}`}` });
    group.append(shapeArt(zone));
    if (on) press(group, () => onZone(spot));
    if (spot !== 6) {
      zone.slots.forEach(([cx, cy]) => group.append(s('circle', { cx, cy, r: 41, class: 'paw-slot' })));
      group.append(s('text', { x: zone.label[0], y: zone.label[1], class: `paw-number n${spot}` }, String(spot)));
      here.slice(0, spot).forEach((piece, index) => {
        const node = token(zone.slots[index], piece, piece.id === selected, `z${spot}-${index}-${piece.owner}`);
        node.append(s('title', {}, `${players[piece.owner]?.name || ''} · ${animalOf(piece.animal).name}`));
        if (onPiece && piece.mine) { node.setAttribute('role', 'button'); node.setAttribute('tabindex', '0'); node.setAttribute('data-k', piece.id); node.setAttribute('aria-label', `Tu ficha en el corral ${spot}`); press(node, () => onPiece(piece)); }
        group.append(node);
      });
      if (here.length > spot) group.append(s('g', { class: 'paw-more' }, s('circle', { cx: zone.slots.at(-1)[0] + 34, cy: zone.slots.at(-1)[1] - 34, r: 27 }), s('text', { x: zone.slots.at(-1)[0] + 34, y: zone.slots.at(-1)[1] - 33 }, `+${here.length - spot}`)));
    }
    board.append(group);
  }
  return board;
}
export const die = (value, tip, onclick, disabled) => h('button', { type: 'button', class: `die${value ? '' : ' idle'}`, 'data-k': 'die', tip, 'aria-label': value ? `${tip}. Salió ${value}` : tip, html: dieFace(value), 'aria-disabled': disabled ? 'true' : undefined, onclick: disabled ? undefined : onclick });
export const animalIcon = (id) => { const animal = animalOf(id); return animal.src ? h('img', { class: 'animal', src: animal.src, alt: animal.name }) : h('span', { class: 'animal', role: 'img', 'aria-label': animal.name }, animal.emoji); };
/** plain: agrega el peón clásico (null) al principio. */
export const animalPicker = (value, onpick, plain = false) => h('div', { class: 'animals', role: 'group', 'aria-label': 'Tu ficha' }, [...(plain ? [{ id: null, name: 'Peón' }] : []), ...ANIMALS, ...(emojiOf(value) ? [animalOf(value)] : [])].map((animal) => h('button', { type: 'button', tip: animal.name, 'data-k': animal.id || 'peon', 'aria-pressed': String((value ?? null) === animal.id), onclick: () => onpick(animal.id) }, animal.id ? animalIcon(animal.id) : h('i', { class: 'race-dot' }))),
  h('button', { type: 'button', tip: 'Elegir un emoji', 'data-k': 'emoji', class: 'more-emoji', onclick: () => emojiDialog((emoji) => onpick(emojiId(emoji))) }, '😀', h('i', { html: icon('plus') })));
/** Dibujo de la figura centrado en (0,0), para un tablero plano. */
export const figureArt = (id, size) => { const animal = animalOf(id); return animal.src ? s('image', { href: animal.src, x: -size / 2, y: -size / 2, width: size, height: size }) : s('text', { y: size * 0.04, class: 'figure-emoji', style: `font-size:${size * 0.78}px` }, animal.emoji); };
