// Vista 3D: la de entrada; quien la apaga conserva la plana. Este módulo es ligero: el motor solo se descarga al activarla.
import { h, toast } from './ui.js';
const KEY = 'sobremesa-3d';
export const wants3d = () => localStorage.getItem(KEY) !== '0';
export const set3d = (value) => localStorage.setItem(KEY, value ? '1' : '0');
let current = null;
/** Cierra la escena abierta y libera la tarjeta gráfica. */
export function close3d() { current?.close(); current = null; }
/** Acerca la escena abierta; también vale antes de que termine de cargar. */
export function zoom3d(zoom) { if (!current) return; current.zoom = zoom; current.stage?.zoom(zoom); }
/** Gira (radianes) e inclina (grados) la escena abierta; sin valores la endereza. */
export function orbit3d(turn, lean) { current?.stage?.orbit(turn, lean); }
/** Lugar [x, y] de 0 a 1 que ocupa un punto de la mesa en el cuadro completo, o null si aún no carga. */
export const spot3d = (x, y, z) => current?.stage?.spot(x, y, z) || null;
/** Si el 3D falla en cualquier momento, el juego sigue en la vista plana. */
function giveUp(reason) { console.error(reason); close3d(); set3d(false); toast('Este equipo no pudo mantener la vista 3D', true); setTimeout(() => dispatchEvent(new Event('sobremesa-3d'))); }
/** Devuelve el lienzo persistente del juego y le entrega el modelo. view: archivo de ./tres/ que exporta create(stage). */
export function board3d(el, view, model, label = 'Tablero') {
  if (current?.el !== el || current.view !== view || current.model.variant !== model.variant) { // otra disposición: la escena se arma de nuevo
    close3d();
    const box = h('div', { class: `stage3d stage-${view}`, role: 'group', 'aria-label': label });
    const mine = { el, view, box, model, live: null, closed: false, close() { mine.closed = true; mine.live?.dispose?.(); mine.stage?.dispose(); } };
    current = mine;
    Promise.all([import('./tres/escena.js'), import(`./tres/${view}.js`)]).then(([{ createStage }, module]) => {
      if (mine.closed) return;
      mine.stage = createStage(box, () => mine.live?.update(mine.model), giveUp); mine.live = module.create(mine.stage); mine.stage.refresh(); if (mine.zoom) mine.stage.zoom(mine.zoom);
    }).catch((reason) => { if (!mine.closed) giveUp(reason); });
  }
  const { box } = current; current.model = model;
  try { current.stage?.refresh(); } catch (reason) { giveUp(reason); }
  return box;
}
