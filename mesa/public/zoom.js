// Acercar un tablero con dos dedos, la rueda o botones, y moverlo arrastrando cuando está cerca.
// zoom: {k, x, y}: aumento y centro visible, con x e y de 0 a 1 sobre el tablero completo.
import { h, iconButton, toolbar } from './ui.js';
import { zoom3d } from './tres.js';
const MAX = 4;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
export function zoomTo(zoom, k, x = zoom.x, y = zoom.y) {
  zoom.k = clamp(k, 1, MAX); const edge = 0.5 / zoom.k; zoom.x = clamp(x, edge, 1 - edge); zoom.y = clamp(y, edge, 1 - edge);
}
/** node debe seguir vivo entre dibujos. area() da el rectángulo del tablero en pantalla; apply() lo pinta con el zoom nuevo. */
export function zoomable(node, zoom, area, apply) {
  const fingers = new Map(); let from = null; let busy = false; let moved = false;
  const spot = ([px, py]) => { const r = area(); return [(px - r.left) / r.width, (py - r.top) / r.height]; };
  const middle = () => { const list = [...fingers.values()]; return [0, 1].map((axis) => list.reduce((sum, finger) => sum + finger[axis], 0) / list.length); };
  const spread = () => { const [a, b] = [...fingers.values()]; return b ? Math.hypot(a[0] - b[0], a[1] - b[1]) : 0; };
  const around = (k, anchor, [vx, vy]) => { k = clamp(k, 1, MAX); zoomTo(zoom, k, anchor[0] - (vx - 0.5) / k, anchor[1] - (vy - 0.5) / k); apply(); };
  const anchorAt = ([vx, vy]) => [zoom.x + (vx - 0.5) / zoom.k, zoom.y + (vy - 0.5) / zoom.k];
  const begin = () => { const at = middle(); from = { at, anchor: anchorAt(spot(at)), spread: spread(), k: zoom.k }; };
  const end = (event) => { if (!fingers.delete(event.pointerId)) return; if (fingers.size) begin(); else busy = false; };
  node.addEventListener('pointerdown', (event) => { if (event.button) return; if (event.isPrimary) { fingers.clear(); busy = moved = false; } fingers.set(event.pointerId, [event.clientX, event.clientY]); begin(); }, true);
  node.addEventListener('pointermove', (event) => {
    if (!fingers.has(event.pointerId)) return; fingers.set(event.pointerId, [event.clientX, event.clientY]); const at = middle();
    if (!busy) {
      if (fingers.size < 2 && (zoom.k === 1 || Math.hypot(at[0] - from.at[0], at[1] - from.at[1]) < 8)) return;
      busy = moved = true; node.querySelector('canvas')?.dispatchEvent(new PointerEvent('pointercancel')); // la escena 3D deja de girar
      for (const id of fingers.keys()) try { node.setPointerCapture(id); } catch { /* el dedo ya se levantó */ }
    }
    event.stopPropagation(); around(from.spread ? (from.k * spread()) / from.spread : zoom.k, from.anchor, spot(at));
  }, true);
  node.addEventListener('pointerup', end, true); node.addEventListener('pointercancel', (event) => { if (event.isTrusted) end(event); }, true);
  node.addEventListener('click', (event) => { if (moved && event.detail) { moved = false; event.stopPropagation(); event.preventDefault(); } }, true); // arrastrar no es tocar
  node.addEventListener('wheel', (event) => { if (!event.ctrlKey && zoom.k === 1) return; event.preventDefault(); const at = spot([event.clientX, event.clientY]); around(zoom.k * Math.exp(-event.deltaY * (event.ctrlKey ? 0.01 : 0.002)), anchorAt(at), at); }, { passive: false });
}
const frames = new WeakMap();
/** Marco con zoom de una mesa (un solo hijo: el tablero). Vive entre dibujos para no cortar un gesto a medias. flat(board, zoom) lo aplica en la vista plana; en 3D lo hace la escena. */
export function frameOf(el, flat) {
  let st = frames.get(el); if (st) return st;
  const zoom = { k: 1, x: 0.5, y: 0.5 }; const node = h('div', { class: 'zoom-view' }); const is3d = () => node.firstElementChild.classList.contains('stage3d'); let out; let near; let key;
  const mark = () => { out?.setAttribute('aria-disabled', String(zoom.k <= 1)); near?.setAttribute('aria-disabled', String(zoom.k >= MAX)); };
  const apply = () => { node.classList.toggle('near', zoom.k > 1); if (is3d()) zoom3d(zoom); else flat(node.firstElementChild, zoom); mark(); };
  const by = (factor) => { zoomTo(zoom, zoom.k * factor); apply(); };
  st = { node, apply, reset(next) { if (key !== next) { key = next; zoomTo(zoom, 1); } },
    tools() { out = iconButton('zoomout', 'Alejar', () => by(1 / 1.5)); near = iconButton('zoomin', 'Acercar', () => by(1.5)); mark(); return toolbar(out, near); } };
  zoomable(node, zoom, () => (is3d() ? node.firstElementChild : node).getBoundingClientRect(), apply);
  frames.set(el, st); return st;
}
