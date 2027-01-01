// Tablero Huella: silueta del tablero físico (huella/tablero.png), con los corrales en orden de izquierda a derecha.
import { h, dieFace, icon } from './ui.js';
import { board3d } from './tres.js';
import { ANIMALS, emojiId, emojiOf } from './fichas.js';
import { emojiDialog } from './emojipicker.js';
const animalOf = (id) => emojiOf(id) ? { id, name: emojiOf(id), emoji: emojiOf(id) } : ANIMALS.find((animal) => animal.id === id) || ANIMALS[2];
const PAD = 'M456 388Q550 322 644 388L716 458Q750 492 738 540L712 640Q704 672 674 686L588 716Q550 728 512 716L426 686Q396 672 388 640L362 540Q350 492 384 458Z';
export const FRAME = 'M235 302a118 118 0 0 0 0 236c40 0 78-8 100 30l34 84c10 26 26 40 52 50l96 32q33 10 66 0l96-32c26-10 42-24 52-50l34-84c22-38 60-30 100-30a118 118 0 0 0 0-236c-40 0-58-10-58-48a130 130 0 0 0-257-62 130 130 0 0 0-257 62c0 38-18 48-58 48z';
export const ZONES = {
  1: { shape: '<circle cx="235" cy="420" r="102"/>', slots: [[235, 420]], label: [235, 350] },
  2: { shape: '<circle cx="424" cy="255" r="118"/>', slots: [[373, 268], [475, 268]], label: [424, 192] },
  3: { shape: '<circle cx="677" cy="255" r="118"/>', slots: [[677, 198], [627, 284], [728, 284]], label: [751, 205] },
  4: { shape: '<circle cx="865" cy="420" r="102"/>', slots: [[822, 377], [908, 377], [822, 463], [908, 463]], label: [865, 421] },
  5: { shape: `<path d="${PAD}"/>`, slots: [[415, 516], [451, 617], [550, 661], [649, 617], [685, 516]], label: [550, 400] },
  6: { shape: '<circle class="paw-collar" cx="550" cy="530" r="86"/><circle cx="550" cy="530" r="62"/>', slots: [[550, 530]] }, // hueco sin número, separado del 5 por un aro del marco
};
const NS = 'http://www.w3.org/2000/svg';
export const s = (tag, attrs = {}, ...children) => { const node = document.createElementNS(NS, tag); for (const [key, value] of Object.entries(attrs)) if (value !== undefined) node.setAttribute(key, value); node.append(...children.filter(Boolean)); return node; };
export const press = (node, run) => { node.addEventListener('click', (event) => { event.stopPropagation(); run(); }); node.addEventListener('keydown', (event) => { if (event.target === node && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); event.stopPropagation(); run(); } }); };

function token([x, y], piece, selected, key) {
  const animal = animalOf(piece.animal);
  const body = animal.src ? s('image', { href: animal.src, x: x - 44, y: y - 44, width: 88, height: 88 }) : s('text', { x, y: y + 2, class: 'paw-emoji' }, animal.emoji);
  return s('g', { class: `paw-token${selected ? ' selected' : ''}`, 'data-m': piece.id ?? key, style: `--p:var(--p${piece.owner % 8})` }, s('circle', { cx: x, cy: y, r: 42 }), body);
}
/** pieces: [{id, spot, owner (índice), animal, mine}] · active: zonas que responden · highlight: resaltarlas todas · onPiece opcional · tres: vista 3D dentro de el. */
export function pawBoard({ el, tres, ...model }) {
  if (tres) return board3d(el, 'huella', model, 'Tablero');
  const { pieces, active, onZone, onPiece, selected, players, highlight } = model;
  const board = s('svg', { viewBox: '118 118 864 622', class: 'paw-board', role: 'group', 'aria-label': 'Tablero' });
  board.append(s('path', { class: 'paw-frame', d: FRAME }));
  for (const [key, zone] of Object.entries(ZONES)) {
    const spot = Number(key); const here = pieces.filter((piece) => piece.spot === spot); const on = active.includes(spot);
    const group = s('g', { class: `paw-zone z${spot}${on ? ' on' : ''}${on && (highlight || active.length === 1) ? ' only' : ''}`, role: 'button', tabindex: on ? 0 : -1, 'data-k': `z${spot}`, 'aria-disabled': on ? undefined : 'true', 'aria-label': `${spot === 6 ? 'Salida' : `Corral ${spot}`}: ${here.length}${spot === 6 ? '' : ` de ${spot}`}` });
    const shape = document.createElementNS(NS, 'g'); shape.innerHTML = zone.shape; group.append(shape);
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
