// Memorama configurable: temas de las cartas y acomodo en la mesa. Sin DOM: lo usan el servidor y el cliente.
import { EMOJI_CATS } from './emojis.js';
import { MAX_CARDS } from './mazos-guardados.js';
export const FIGURES = [...'ABCDEFGH']; // figuras dibujadas, distinguibles sin color
const HIDDEN = ['symbols', 'hearts']; // se parecen demasiado entre sí
export const THEMES = [{ id: 'figuras', name: 'Figuras', icon: '🔷', values: FIGURES }, ...EMOJI_CATS.filter((cat) => !HIDDEN.includes(cat.id)).map((cat) => ({ id: cat.id, name: cat.name, icon: cat.icon, values: cat.emojis.map(([emoji]) => emoji) }))];
export const LAYOUTS = [{ id: 'cuadro', name: 'Cuadrícula' }, { id: 'circulo', name: 'Círculo' }, { id: 'piramide', name: 'Pirámide' }, { id: 'panal', name: 'Panal' }];
/** Parejas: el máximo real es el tamaño del tema o catálogo elegido. */
export const PAIRS = [2, MAX_CARDS];
/** Centro de cada carta; una carta mide 1 y la mesa width × depth. */
export function places(layout, count) {
  const list = []; const row = (amount, z, shift = 0) => { for (let i = 0; i < amount; i++) list.push([(i - (amount - 1) / 2) * 1.12 + shift, z]); };
  if (layout === 'circulo') {
    list.push([0, 0]); let left = count - 1;
    for (let ring = 1; left > 0; ring++) { const radius = ring * 1.46; const fit = Math.min(left, Math.floor((2 * Math.PI * radius) / 1.46)); for (let i = 0; i < fit; i++) { const turn = (i / fit) * 2 * Math.PI - Math.PI / 2; list.push([Math.cos(turn) * radius, Math.sin(turn) * radius]); } left -= fit; }
  } else if (layout === 'piramide') { let left = count; for (let size = 1, z = 0; left > 0; size++, z += 1.12) { const fit = Math.min(size, left); row(fit, z); left -= fit; }
  } else { const wide = Math.ceil(Math.sqrt(count)); for (let left = count, line = 0; left > 0; left -= wide, line++) row(Math.min(wide, left), line * 1.12, layout === 'panal' ? (line % 2 ? 0.28 : -0.28) : 0); }
  const xs = list.map(([x]) => x); const zs = list.map(([, z]) => z); const middle = (values) => (Math.min(...values) + Math.max(...values)) / 2; const [mx, mz] = [middle(xs), middle(zs)];
  return { spots: list.map(([x, z]) => [x - mx, z - mz]), width: Math.max(...xs) - Math.min(...xs) + 1, depth: Math.max(...zs) - Math.min(...zs) + 1 };
}
