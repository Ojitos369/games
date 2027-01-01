// Viste la página con el escenario de la sala: colores, cielo y adornos de fondo. No toca las reglas ni los tableros.
import { dialog, h } from './ui.js';
import { SCENES, VARS } from './escenarios.js';
let shown = 'clasico';
/** Devuelve true si cambió. */
export function applyScene(id = 'clasico') {
  const scene = SCENES.find((item) => item.id === id) || SCENES[0]; if (scene.id === shown) return false; shown = scene.id;
  const { style, dataset } = document.documentElement; const colors = scene.colors?.split(' ') || [];
  VARS.forEach((name, index) => style.setProperty(name, colors[index] || ''));
  style.setProperty('--sky', scene.sky || ''); style.setProperty('--danger', scene.colors ? (scene.dark ? '#ff8a73' : '#a32c1a') : ''); style.colorScheme = scene.colors ? (scene.dark ? 'dark' : 'light') : '';
  if (scene.colors) dataset.scene = scene.id; else delete dataset.scene;
  document.querySelector('.scenery')?.remove();
  if (scene.props) { const props = [...new Intl.Segmenter('es', { granularity: 'grapheme' }).segment(scene.props)].map((part) => part.segment);
    document.body.prepend(h('div', { class: 'scenery', 'aria-hidden': 'true' }, Array.from({ length: 18 }, (_, i) => h('i', { style: `left:${(i % 2 ? 100 - ((i * 37) % 19) : (i * 37) % 19) - 2}%;top:${(i * 5.6 + (i % 3) * 2).toFixed(1)}%;font-size:${26 + ((i * 13) % 30)}px;animation-delay:${-((i * 1.7) % 9)}s` }, props[i % props.length])))); }
  return true;
}
/** Muestra de cada escenario; elegir uno lo cambia para toda la sala. */
export function scenesDialog(current, onpick) {
  const box = dialog('Escenario', h('div', { class: 'scenes' }, SCENES.map((scene) => { const [bg, , , , ink] = scene.colors?.split(' ') || [];
    return h('button', { type: 'button', class: 'scene-pick', 'data-k': `scene-${scene.id}`, 'aria-pressed': String(scene.id === current), style: scene.sky ? `background:${scene.sky};--ink:${ink};--bg:${bg}` : undefined, onclick: () => { box.close(); onpick(scene.id); } }, h('span', { class: 'scene-icon' }, scene.icon), h('b', {}, scene.name)); })));
}
