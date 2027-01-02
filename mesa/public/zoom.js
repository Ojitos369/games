// Mover y acercar una mesa, igual en todos los juegos y en las dos vistas.
// Dedos: dos acercan, mueven y giran (3D); uno mueve cuando está cerca; doble toque acerca o vuelve.
// Ratón: la rueda acerca hacia el puntero, arrastrar mueve, el botón derecho gira (3D), doble clic acerca o vuelve.
import { beforeMount, h, iconButton, toolbar } from './ui.js';
import { orbit3d, zoom3d } from './tres.js';
import { MAX, blend, clamp, fit, toward } from './lente.js';
const NEAR = 2.5; const TWIST = 0.2; // giro de dedos (radianes) que cuenta como intención de girar
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Escucha los gestos sobre node, que debe seguir vivo entre dibujos. area(): rectángulo del tablero sin acercar; apply(): lo pinta; grab(): alguien tomó la mesa. */
function gestures(node, zoom, { area, apply, is3d, grab }) {
  const fingers = new Map(); let from = null; let busy = false; let moved = false; let spin = null; let press = null; let lastTap = null; let speed = [0, 0]; let seen = 0;
  let goal = null; let tau = 70; let frame = 0; let clock = 0; let wheel = { at: -1e9, mode: null };
  const put = (next) => { Object.assign(zoom, next); apply(); };
  const stop = () => { cancelAnimationFrame(frame); frame = 0; goal = null; };
  const step = (now) => { const next = blend(zoom, goal, 1 - Math.exp(-Math.max(0, now - clock) / tau)); clock = now; if (Math.abs(1 / next.k - 1 / goal.k) + Math.abs(next.x - goal.x) + Math.abs(next.y - goal.y) < 0.001) { const end = goal; stop(); put(end); return; } put(next); frame = requestAnimationFrame(step); };
  const to = (next, ease = 70) => { if (calm()) { stop(); put(next); return; } goal = next; tau = ease; if (!frame) { clock = performance.now(); frame = requestAnimationFrame(step); } };
  const spot = ([px, py]) => { const r = area(); return [(px - r.left) / r.width, (py - r.top) / r.height]; };
  const points = () => [...fingers.values()]; const middle = () => { const list = points(); return [0, 1].map((axis) => list.reduce((sum, point) => sum + point[axis], 0) / list.length); };
  const spread = () => { const [a, b] = points(); return b ? Math.max(1, Math.hypot(a[0] - b[0], a[1] - b[1])) : 0; }; const angle = () => { const [a, b] = points(); return b ? Math.atan2(b[1] - a[1], b[0] - a[0]) : 0; };
  const begin = () => { const at = middle(); const [vx, vy] = spot(at); from = { at, x: zoom.x + (vx - 0.5) / zoom.k, y: zoom.y + (vy - 0.5) / zoom.k, k: zoom.k, spread: spread(), angle: angle(), bias: 0, spun: 0 }; speed = [0, 0]; };
  const release = () => node.querySelector('canvas')?.dispatchEvent(new PointerEvent('pointercancel')); // la escena 3D suelta su propio arrastre
  const take = (id) => { try { node.setPointerCapture(id); } catch { /* el dedo ya se levantó */ } };
  const end = (event) => {
    if (spin?.id === event.pointerId) { spin = null; return; }
    if (!fingers.delete(event.pointerId)) return; if (fingers.size) { begin(); return; }
    if (busy && event.type === 'pointerup' && zoom.k > 1 && event.timeStamp - seen < 60 && Math.hypot(...speed) > 0.3) { const r = area(); to(fit(zoom.k, zoom.x - (speed[0] * 180) / (r.width * zoom.k), zoom.y - (speed[1] * 180) / (r.height * zoom.k)), 180); } // sigue un poco al soltar
    busy = false;
  };
  node.addEventListener('pointerdown', (event) => {
    if (event.button === 2 && is3d()) { stop(); grab(); spin = { id: event.pointerId, at: [event.clientX, event.clientY] }; take(event.pointerId); return; }
    if (event.button) return; if (event.isPrimary) { fingers.clear(); busy = moved = false; press = { at: [event.clientX, event.clientY], time: event.timeStamp }; }
    stop(); grab(); fingers.set(event.pointerId, [event.clientX, event.clientY]); seen = event.timeStamp; begin(); if (fingers.size > 1) { moved = true; release(); }
  }, true);
  node.addEventListener('pointermove', (event) => {
    const now = [event.clientX, event.clientY]; if (event.pointerType === 'mouse' && !event.buttons) { if (fingers.size) { fingers.clear(); busy = false; } spin = null; return; } // se soltó fuera de la ventana
    if (spin?.id === event.pointerId) { orbit3d((spin.at[0] - now[0]) * 0.006, (now[1] - spin.at[1]) * 0.2); spin.at = now; event.stopPropagation(); return; }
    const old = fingers.get(event.pointerId); if (!old) return; fingers.set(event.pointerId, now); const at = middle();
    if (!busy) {
      if (fingers.size < 2 && (zoom.k === 1 || Math.hypot(at[0] - from.at[0], at[1] - from.at[1]) < 8)) return;
      busy = moved = true; release(); for (const id of fingers.keys()) take(id); if (fingers.size < 2) from = { ...from, at }; // sin salto al empezar
      if (fingers.size < 2) begin();
    }
    event.stopPropagation(); const gap = Math.max(1, event.timeStamp - seen); seen = event.timeStamp;
    if (fingers.size > 1) {
      if (is3d()) { let turn = angle() - from.angle; turn = Math.atan2(Math.sin(turn), Math.cos(turn)); if (!from.bias && Math.abs(turn) > TWIST) from.bias = Math.sign(turn) * TWIST; if (from.bias) { orbit3d(turn - from.bias - from.spun, 0); from.spun = turn - from.bias; } }
    } else speed = speed.map((value, axis) => value * 0.4 + ((now[axis] - old[axis]) / gap) * 0.6);
    const [vx, vy] = spot(at); const k = clamp(from.spread && spread() ? (from.k * spread()) / from.spread : zoom.k, 1, MAX); const y = from.y - (vy - 0.5) / k; const next = fit(k, from.x - (vx - 0.5) / k, y);
    put(next); const rest = (y - next.y) * k * area().height; if (fingers.size < 2 && event.pointerType !== 'mouse' && Math.abs(rest) > 1) scrollBy({ top: rest, behavior: 'instant' }); // al llegar al borde sigue la página
  }, true);
  node.addEventListener('pointerup', end, true); node.addEventListener('pointercancel', (event) => { if (event.isTrusted) end(event); }, true);
  node.addEventListener('click', (event) => { if (moved && event.detail) { moved = false; event.stopPropagation(); event.preventDefault(); } }, true); // arrastrar no es tocar
  node.addEventListener('contextmenu', (event) => { if (is3d()) event.preventDefault(); });
  // Con dos dedos, o ya de cerca, el navegador no desplaza ni acerca la página.
  for (const type of ['touchstart', 'touchmove']) node.addEventListener(type, (event) => { if (event.cancelable && (event.touches.length > 1 || (type === 'touchmove' && zoom.k > 1))) event.preventDefault(); }, { passive: false });
  // Doble toque en un lugar sin piezas ni botones. La escena 3D marca event.used si el toque activó algo.
  node.addEventListener('pointerup', (event) => {
    if (!event.isPrimary || event.button || !press) return; const at = [event.clientX, event.clientY]; const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    if (moved || event.used || event.timeStamp - press.time > 300 || far(at, press.at) > 8 || event.target.closest('button, a, input, select, [role=button]')) { lastTap = null; return; }
    if (!lastTap || event.timeStamp - lastTap.time > 320 || far(at, lastTap.at) > 30) { lastTap = { at, time: event.timeStamp }; return; }
    lastTap = null; if (zoom.k > 1.05) { to(fit(1, 0.5, 0.5), 90); orbit3d(); } else to(toward(zoom, NEAR, spot(at)), 90);
  });
  const scrolled = (target) => { for (let item = target; item && item !== node; item = item.parentElement) if (item.scrollTop > 0) return true; return node.getBoundingClientRect().top < 0; };
  node.addEventListener('wheel', (event) => {
    const unit = [1, 16, 400][event.deltaMode] || 1; const dx = event.deltaX * unit; const dy = event.deltaY * unit; const now = event.timeStamp;
    if (now - wheel.at > 250) wheel.mode = event.ctrlKey ? 'zoom' : zoom.k > 1 ? (Math.abs(dx) > Math.abs(dy) * 0.3 ? 'pan' : 'zoom') : dy < 0 && Math.abs(dy) > Math.abs(dx) && !scrolled(event.target) ? 'zoom' : 'page'; // lo que empieza una racha no cambia a media racha
    wheel.at = now; if (wheel.mode === 'page') return; event.preventDefault(); grab(); const r = area();
    if (wheel.mode === 'pan') { stop(); put(fit(zoom.k, zoom.x + dx / (r.width * zoom.k), zoom.y + dy / (r.height * zoom.k))); return; }
    const base = goal || zoom; to(toward(base, base.k * Math.exp(-(event.ctrlKey ? clamp(dy, -30, 30) * 0.01 : clamp(dy, -150, 150) * 0.002)), spot([event.clientX, event.clientY])));
  }, { passive: false });
  return { to, stop, get goal() { return goal || zoom; } };
}
const frames = new WeakMap();
// Tablero plano sin zoom propio: se agranda con transform, que conserva nítido el texto.
const scale = (board, { k, x, y }) => { board.style.transformOrigin = '0 0'; board.style.transform = k > 1 ? `translate(${(0.5 - x * k) * 100}%, ${(0.5 - y * k) * 100}%) scale(${k})` : ''; };
/** Marco con zoom de una mesa (un solo hijo: el tablero). Vive entre dibujos para no cortar un gesto a medias.
 *  flat(board, zoom) lo aplica en la vista plana; sin él se usa scale. home() da el punto [x, y] al que acerca el botón desde la vista completa. */
export function frameOf(el, flat, home) {
  let st = frames.get(el); if (st) return st;
  const zoom = { k: 1, x: 0.5, y: 0.5 }; const node = h('div', { class: 'zoom-view' }); const is3d = () => Boolean(node.firstElementChild?.classList.contains('stage3d')); let out; let near; let key; let aim = null;
  const mark = () => { out?.setAttribute('aria-disabled', String(zoom.k <= 1)); near?.setAttribute('aria-disabled', String(zoom.k >= MAX)); };
  const apply = () => { if (!node.firstElementChild) return; node.classList.toggle('near', zoom.k > 1); if (is3d()) zoom3d(zoom); else (flat || scale)(node.firstElementChild, zoom); mark(); };
  const area = () => { const board = node.firstElementChild; if (is3d()) return board.getBoundingClientRect(); if (flat) return node.getBoundingClientRect(); const r = board.getBoundingClientRect(); const { k, x, y } = zoom; const width = r.width / k; const height = r.height / k; return { width, height, left: r.left - (0.5 - x * k) * width, top: r.top - (0.5 - y * k) * height }; };
  const hands = gestures(node, zoom, { area, apply, is3d, grab() { aim = null; } });
  const by = (factor) => { const now = hands.goal; if (now.k <= 1) aim = home?.() || null; const [x, y] = aim || [now.x, now.y]; hands.to(fit(now.k * factor, x, y), 90); };
  st = { node, apply, reset(next) { if (key !== next) { key = next; hands.stop(); Object.assign(zoom, { k: 1, x: 0.5, y: 0.5 }); } },
    /** Pone el tablero recién dibujado al montar, para que las piezas se deslicen desde donde estaban. */
    show(board) { if (node.firstElementChild === board) apply(); else if (!node.isConnected) { node.replaceChildren(board); apply(); } else beforeMount(() => { node.replaceChildren(board); apply(); }); return st; },
    tools() { out = iconButton('zoomout', 'Alejar', () => by(1 / 1.5)); near = iconButton('zoomin', 'Acercar', () => by(1.5)); mark(); return toolbar(out, near); } };
  frames.set(el, st); return st;
}
