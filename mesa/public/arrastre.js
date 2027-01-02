// Arrastrar piezas de la interfaz con dedo, lápiz o ratón. Un toque corto sigue siendo un clic.
const START = 7; const HOLD = 220;
/** Lo que se desplaza y contiene a node, o null. */
const scrolls = (node) => { for (let item = node.parentElement; item && item !== document.body; item = item.parentElement) { const { overflowX, overflowY } = getComputedStyle(item); if ((/auto|scroll/.test(overflowX) && item.scrollWidth > item.clientWidth + 1) || (/auto|scroll/.test(overflowY) && item.scrollHeight > item.clientHeight + 1)) return item; } return null; };
/** start() → false si ahora no se puede · move(x, y) · drop(x, y) · cancel(). Lo que se ve viajar es una copia de node.
 *  Con el dedo, si la lista se desplaza, primero hay que mantener presionado un momento. handle: parte que se toma (por omisión, todo). */
export function draggable(node, { start, move, drop, cancel, handle = node }) {
  let press = null; let ghost = null;
  const begin = () => {
    clearTimeout(press.timer); if (!node.isConnected || start?.() === false) { press = null; return; }
    const r = node.getBoundingClientRect(); ghost = node.cloneNode(true); for (const name of ['data-m', 'data-card', 'data-id', 'data-k']) ghost.removeAttribute(name); getSelection()?.removeAllRanges(); ghost.classList.add('drag-ghost'); Object.assign(ghost.style, { width: `${r.width}px`, height: `${r.height}px`, left: `${r.left}px`, top: `${r.top}px` });
    node.parentElement.append(ghost); node.classList.add('dragging'); press.at = [press.now[0], press.now[1]]; if (press.touch) navigator.vibrate?.(8); follow(); // junto a la original: conserva su estilo
  };
  const follow = () => { ghost.style.transform = `translate(${press.now[0] - press.at[0]}px, ${press.now[1] - press.at[1]}px) scale(1.08)`; move?.(...press.now); };
  const finish = (how) => { const was = press; const went = ghost; clearTimeout(press?.timer); press = ghost = null; node.classList.remove('dragging'); went?.remove(); removeEventListener('pointermove', onmove); removeEventListener('pointerup', onup); removeEventListener('pointercancel', oncancel); removeEventListener('blur', onblur); if (!went) return; if (how) { const stop = (event) => { event.stopPropagation(); event.preventDefault(); }; addEventListener('click', stop, { capture: true, once: true }); setTimeout(() => removeEventListener('click', stop, true)); drop?.(...was.now); } else cancel?.(); };
  const onmove = (event) => { if (!press || event.pointerId !== press.id) return; if (!node.isConnected || (!press.touch && !event.buttons)) { finish(false); return; } press.now = [event.clientX, event.clientY]; if (ghost) { follow(); return; } if (Math.hypot(press.now[0] - press.at[0], press.now[1] - press.at[1]) < START) return; if (press.wait) { finish(false); return; } begin(); if (!press) finish(false); };
  const onup = (event) => { if (event.pointerId === press?.id) finish(node.isConnected); }; 
  const onblur = () => finish(false); // se soltó fuera de la ventana
  const oncancel = (event) => { if (event.pointerId === press?.id) finish(false); };
  handle.addEventListener('pointerdown', (event) => {
    if (event.button || !event.isPrimary) return; const touch = event.pointerType !== 'mouse'; const at = [event.clientX, event.clientY]; press = { id: event.pointerId, at, now: at, touch, wait: touch && handle === node && Boolean(scrolls(node)) };
    if (press.wait) press.timer = setTimeout(() => { if (press) { press.wait = false; begin(); } }, HOLD);
    addEventListener('pointermove', onmove); addEventListener('pointerup', onup); addEventListener('pointercancel', oncancel); addEventListener('blur', onblur);
  });
  handle.addEventListener('touchmove', (event) => { if (event.cancelable && (ghost || (press && !press.wait))) event.preventDefault(); }, { passive: false }); // ya se lleva la pieza: la lista no se desplaza; si el dedo deslizó antes, sí
  handle.addEventListener('dragstart', (event) => event.preventDefault()); handle.addEventListener('contextmenu', (event) => { if (press?.touch) event.preventDefault(); });
}
/** Reordena node entre los elementos que cumplen item dentro de root: se abre el hueco mientras se arrastra.
 *  done() al soltar dentro (el nuevo orden se lee del DOM); out(x, y) al soltar fuera de root, con todo en su lugar; over(x, y) mientras va fuera (null al volver). */
export function sortable(node, { root, item, done, out, over, handle }) {
  let origin = null; const inside = (x, y) => { const r = root.getBoundingClientRect(); return x > r.left - 24 && x < r.right + 24 && y > r.top - 24 && y < r.bottom + 24; };
  const back = () => { origin.parent.insertBefore(node, origin.next?.parentNode === origin.parent ? origin.next : null); };
  let slide = null; // cerca de la orilla, lo que no cabe en pantalla se desplaza solo
  const creep = (x, y) => {
    clearInterval(slide); const box = scrolls(node); if (!box || (out && !inside(x, y))) return; const r = box.getBoundingClientRect(); const way = (at, from, to) => (at < from + 34 ? -6 : at > to - 34 ? 6 : 0);
    const dx = box.scrollWidth > box.clientWidth + 1 ? way(x, r.left, r.right) : 0; const dy = box.scrollHeight > box.clientHeight + 1 ? way(y, r.top, r.bottom) : 0; if (!dx && !dy) return;
    slide = setInterval(() => { const was = box.scrollLeft + box.scrollTop; box.scrollBy(dx, dy); if (!node.isConnected || box.scrollLeft + box.scrollTop === was) clearInterval(slide); else place(x, y); }, 16);
  };
  const place = (x, y) => {
      if (!inside(x, y)) { over?.(x, y); return; } over?.(null);
      let best = null; for (const other of root.querySelectorAll(item)) { if (other === node) continue; const r = other.getBoundingClientRect(); const gap = Math.hypot(x - r.left - r.width / 2, (y - r.top - r.height / 2) * 1.6); if (!best || gap < best.gap) best = { other, gap, r }; }
      if (!best) return; const { other, r } = best; const rows = root.querySelectorAll(item).length > 1 && r.width > root.clientWidth * 0.7; const after = rows ? y > r.top + r.height / 2 : x > r.left + r.width / 2;
      const next = after ? other.nextSibling : other; if (next !== node && node.nextSibling !== next) { const before = new Map([...root.querySelectorAll(item)].map((each) => [each, each.getBoundingClientRect()])); other.parentElement.insertBefore(node, next); if (!matchMedia('(prefers-reduced-motion: reduce)').matches) for (const [each, was] of before) { if (each === node) continue; const now = each.getBoundingClientRect(); const dx = was.left - now.left; const dy = was.top - now.top; if (dx || dy) each.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 160, easing: 'ease-out' }); } }
  };
  draggable(node, { handle,
    start() { origin = { parent: node.parentElement, next: node.nextSibling }; },
    move(x, y) { place(x, y); creep(x, y); },
    drop(x, y) { clearInterval(slide); over?.(null); if (!inside(x, y) && out) { back(); out(x, y); } else done(); },
    cancel() { clearInterval(slide); over?.(null); back(); },
  });
  return node;
}
