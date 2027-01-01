// Colores de las cartas de Uno y las fichas de Rummi. Son de este dispositivo: cada quien ajusta los que distingue, sin cambiar los de los demás.
import { dialog, h, iconButton, inkOn, toast } from './ui.js';
const KEY = 'sobremesa-colores';
const BASE = { amarillo: '#ffcf24', rojo: '#d92e3d', verde: '#078449', azul: '#1764d7', rosa: '#d92b86', turquesa: '#047f8c', naranja: '#ff8a1f', morado: '#7437cf' };
export const COLORS = Object.keys(BASE);
const HEX = /^#[0-9a-f]{6}$/i;
let own = {};
try { own = Object.fromEntries(Object.entries(JSON.parse(localStorage.getItem(KEY)) || {}).filter(([name, color]) => Object.hasOwn(BASE, name) && HEX.test(color))); } catch { /* guardado ilegible: quedan los de siempre */ }
export const colorOf = (name) => own[name] || BASE[name];
/** Cambia cuando cambia algún color: la vista 3D se arma de nuevo con ella. */
export const paletteKey = () => JSON.stringify(own);
function paint() { const { style } = document.documentElement; for (const name of COLORS) { style.setProperty(`--k-${name}`, colorOf(name)); style.setProperty(`--i-${name}`, inkOn(colorOf(name))); } }
paint();
/** Un selector y un hex por color; names son los que usa el juego. */
export function paletteDialog(names, redraw) {
  const list = h('ul', { class: 'color-list' });
  const save = (name, color) => { if (color) own[name] = color; else delete own[name]; localStorage.setItem(KEY, JSON.stringify(own)); paint(); show(); redraw(); };
  const row = (name) => { const color = colorOf(name);
    const put = (value) => { const short = value.trim().replace(/^#?/, '#'); const full = /^#[0-9a-f]{3}$/i.test(short) ? short.replace(/[0-9a-f]/gi, '$&$&') : short; if (HEX.test(full)) save(name, full); else { toast('Escribe un color como #3366FF', true); show(); } };
    return h('li', {}, h('input', { type: 'color', value: color, 'data-k': `pick-${name}`, 'aria-label': `${name}: elegir`, onchange: (event) => put(event.target.value) }), h('span', {}, name),
      h('input', { value: color.toUpperCase(), maxlength: 7, spellcheck: 'false', autocomplete: 'off', 'data-k': `hex-${name}`, 'aria-label': `${name}: hex`, onchange: (event) => put(event.target.value) }), iconButton('restart', 'Color original', () => save(name, null), { disabled: !own[name] })); };
  const show = () => list.replaceChildren(...names.map(row));
  show(); dialog('Colores', list, h('p', { class: 'hint' }, 'Solo cambian en tu pantalla'));
}
