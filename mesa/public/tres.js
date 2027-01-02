// Mesa 3D de cada juego. Este módulo es ligero: el motor se descarga al abrir la primera.
import { h, icon } from './ui.js';
const CAMERA = 'sobremesa-camara';
/** ¿La cámara acompaña a las fichas que avanzan? Es de este dispositivo. */
export const follows = () => localStorage.getItem(CAMERA) !== '0';
export const setFollows = (value) => localStorage.setItem(CAMERA, value ? '1' : '0');
let current = null; let pad = {};
/** Cierra la escena abierta y libera la tarjeta gráfica. */
export function close3d() { current?.close(); current = null; }
/** Acerca la escena abierta; también vale antes de que termine de cargar. */
export function zoom3d(zoom) { if (!current) return; current.zoom = zoom; current.stage?.zoom(zoom); }
/** Gira (radianes) e inclina (grados) la escena abierta; sin valores la endereza. */
export function orbit3d(turn, lean) { current?.stage?.orbit(turn, lean); }
/** Lugar [x, y] de 0 a 1 que ocupa un punto de la mesa en el cuadro completo, o null si aún no carga. */
export const spot3d = (x, y, z) => current?.stage?.spot(x, y, z) || null;
/** ¿Se puede girar la cámara de la mesa abierta? */
export const turns3d = () => Boolean(current?.stage?.turns);
/** Alguien lleva una pieza del tablero: los gestos de la mesa esperan. */
export const holding3d = () => Boolean(current?.stage?.holding);
/** Orillas de la pantalla que tapan los controles, en píxeles. */
export function inset3d(next) { pad = next; current?.stage?.inset(next); }
/** Qué hay en la mesa bajo un punto de la pantalla: {key, point} o null (un botón encima no cuenta). Para soltar sobre ella algo de la mano. */
export const under3d = (x, y) => (document.elementFromPoint(x, y)?.closest('.edge, .hud-players, .hud-call, .hud-over, .menu, dialog') ? null : current?.stage?.under(x, y) || null);
/** Si el 3D falla (sin WebGL, tarjeta gráfica ocupada), se ofrece abrirlo otra vez. */
function giveUp(reason) {
  console.error(reason); const box = current?.box; close3d();
  box?.replaceChildren(h('div', { class: 'stage3d-fail', role: 'alert' }, h('p', {}, 'No se pudo abrir la mesa 3D'), h('button', { type: 'button', class: 'btn primary', html: icon('restart'), onclick: () => dispatchEvent(new Event('sobremesa-3d')) }, h('span', {}, 'Reintentar'))));
}
/** Devuelve el lienzo persistente del juego y le entrega el modelo. view: archivo de ./tres/ que exporta create(stage). */
export function board3d(el, view, model, label = 'Tablero') {
  if (current?.el !== el || current.view !== view || current.model.variant !== model.variant) { // otra disposición: la escena se arma de nuevo
    close3d();
    const box = h('div', { class: `stage3d stage-${view}`, role: 'group', 'aria-label': label });
    const mine = { el, view, box, model, live: null, closed: false, close() { mine.closed = true; mine.live?.dispose?.(); mine.stage?.dispose(); } };
    current = mine;
    Promise.all([import('./tres/escena.js'), import(`./tres/${view}.js`)]).then(([{ createStage }, module]) => {
      if (mine.closed) return;
      mine.stage = createStage(box, () => mine.live?.update(mine.model), giveUp); mine.live = module.create(mine.stage); mine.stage.inset(pad); mine.stage.refresh(); if (mine.zoom) mine.stage.zoom(mine.zoom);
    }).catch((reason) => { if (!mine.closed) giveUp(reason); });
  }
  const { box } = current; current.model = model;
  try { current.stage?.refresh(); } catch (reason) { giveUp(reason); }
  return box;
}
