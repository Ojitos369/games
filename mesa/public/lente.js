// Cuentas del zoom, sin DOM. zoom: {k, x, y}: aumento y centro visible, con x e y de 0 a 1 sobre el tablero completo.
export const MAX = 4;
export const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
/** Aumento y centro válidos: el borde del tablero nunca entra a la vista. */
export function fit(k, x, y) { k = clamp(k, 1, MAX); const edge = 0.5 / k; return { k, x: clamp(x, edge, 1 - edge), y: clamp(y, edge, 1 - edge) }; }
/** Acerca a k dejando quieto lo que está bajo el punto [vx, vy] de la vista. */
export function toward(zoom, k, [vx, vy]) { const x = zoom.x + (vx - 0.5) / zoom.k; const y = zoom.y + (vy - 0.5) / zoom.k; k = clamp(k, 1, MAX); return fit(k, x - (vx - 0.5) / k, y - (vy - 0.5) / k); }
/** Un paso de t (0 a 1) hacia la meta. Interpola 1/k para que el punto bajo el dedo no se mueva en el camino. */
export function blend(zoom, goal, t) { const mix = (a, b) => a + (b - a) * t; return { k: 1 / mix(1 / zoom.k, 1 / goal.k), x: mix(zoom.x, goal.x), y: mix(zoom.y, goal.y) }; }
