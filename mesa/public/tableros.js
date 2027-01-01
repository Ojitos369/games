// Disposición de los tableros de Cerditos, en unidades SVG y sin DOM: la usan la vista plana, la 3D y las pruebas.
// Todos se centran en (550, 429). Cada corral: shape, slots (huecos de radio 41), label (número plano) y badge (número 3D, al frente).
// El 6 es un pozo sin número: pit es el hueco y shape, la zona que se toca. collar: el pozo va dentro del corral 5.
import { isBoard } from './corrales.js';
const PAD = 'M456 388Q550 322 644 388L716 458Q750 492 738 540L712 640Q704 672 674 686L588 716Q550 728 512 716L426 686Q396 672 388 640L362 540Q350 492 384 458Z';
const round = (value) => Math.round(value * 10) / 10;
const circle = (x, y, r) => `<circle cx="${round(x)}" cy="${round(y)}" r="${r}"/>`;
const box = (x, y, w, t, r) => `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${t - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${2 * r - w}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - t}a${r} ${r} 0 0 1 ${r} ${-r}z`;
const turn = (x, y, r, degrees) => [round(x + Math.cos((degrees * Math.PI) / 180) * r), round(y + Math.sin((degrees * Math.PI) / 180) * r)];
const well = (x, y, r = 62, rim = 86) => ({ shape: circle(x, y, rim), pit: circle(x, y, r), slots: [[x, y]] });
/** Corral redondo: los huecos rodean el número y dejan libre el lado de la placa (front, en grados). El último queda a la derecha, donde cabe el +n. */
function pen(count, x, y, r, front = 90) {
  const slots = Array.from({ length: count }, (_, i) => turn(x, y, 73, front + ((i + 0.5) * 360) / count)).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  return { shape: circle(x, y, r), slots, label: [round(x), round(y)], badge: turn(x, y, r, front) };
}

// Silueta del tablero físico (huella/tablero.png), con los corrales en orden de izquierda a derecha.
const huella = {
  view: '118 118 864 622', stage: { width: 9.7, depth: 6.9, aspect: 1.35 }, collar: true,
  frame: 'M235 302a118 118 0 0 0 0 236c40 0 78-8 100 30l34 84c10 26 26 40 52 50l96 32q33 10 66 0l96-32c26-10 42-24 52-50l34-84c22-38 60-30 100-30a118 118 0 0 0 0-236c-40 0-58-10-58-48a130 130 0 0 0-257-62 130 130 0 0 0-257 62c0 38-18 48-58 48z',
  zones: {
    1: { shape: circle(235, 420, 102), slots: [[235, 420]], label: [235, 350], badge: [235, 524] },
    2: { shape: circle(424, 255, 118), slots: [[373, 268], [475, 268]], label: [424, 192], badge: [424, 374] },
    3: { shape: circle(677, 255, 118), slots: [[677, 198], [627, 284], [728, 284]], label: [751, 205], badge: [677, 374] },
    // En relieve los cuatro huecos necesitan separarse del borde: un poco más juntos y pequeños.
    4: { shape: circle(865, 420, 102), slots: [[822, 377], [908, 377], [822, 463], [908, 463]], label: [865, 421], badge: [865, 524], relief: { slots: [822, 908].flatMap((x) => [377, 463].map((y) => [865 + (x - 865) * 0.94, 420 + (y - 420) * 0.94])).sort((a, b) => a[1] - b[1] || a[0] - b[0]), hole: 36 } },
    5: { shape: `<path d="${PAD}"/>`, slots: [[415, 516], [451, 617], [550, 661], [649, 617], [685, 516]], label: [550, 400], badge: [550, 402] },
    6: well(550, 530), // separado del 5 por un aro del marco
  },
};

const PETALS = [-90, -18, 54, 126, 198]; const HEART = [550, 450];
const petal = (spot, front) => pen(spot, ...turn(...HEART, 216, PETALS[spot - 1]), 118, front);
const notches = PETALS.map((angle) => turn(...HEART, 216 * Math.cos(Math.PI / 5) + Math.sqrt(136 ** 2 - (216 * Math.sin(Math.PI / 5)) ** 2), angle - 36)); // donde se cruzan los bordes de dos pétalos
const flor = {
  view: '202 92 696 674', stage: { width: 8.3, depth: 7.7, aspect: 1.15 }, hole: 38,
  frame: `M${notches[0].join(' ')}${[1, 2, 3, 4, 0].map((i) => `A136 136 0 1 1 ${notches[i].join(' ')}`).join('')}Z`,
  zones: { 1: { ...petal(1), slots: [[550, 234]], label: [550, 164] }, 2: petal(2, 50), 3: petal(3), 4: petal(4), 5: petal(5, 130), 6: well(...HEART) },
};

const yard = (spot, slots) => {
  const x = 550 + (((spot - 1) % 3) - 1) * 252; const y = spot < 4 ? 303 : 555;
  return { shape: `<path d="${box(x - 116, y - 116, 232, 232, 34)}"/>`, slots: slots.map(([dx, dy]) => [x + dx, y + dy]), label: [x, y - 82], badge: [x, y + 116] };
};
const granja = {
  view: '152 157 796 544', stage: { width: 9.9, depth: 7, aspect: 1.4 }, hole: 38,
  frame: box(158, 163, 784, 532, 54),
  zones: {
    1: yard(1, [[0, 6]]), 2: yard(2, [[-54, 10], [54, 10]]), 3: yard(3, [[-62, 58], [0, -12], [62, 58]]), 4: yard(4, [[-60, 60], [-60, -40], [60, 60], [60, -40]]),
    5: yard(5, [[0, 0], [-66, 66], [-66, -66], [66, 66], [66, -66]]),
    6: { ...yard(6, [[0, 0]]), label: undefined, badge: undefined, pit: `<path d="${box(802 - 78, 555 - 78, 156, 156, 26)}"/>` },
  },
};

const TRAIL = [[250, 315, 86], [365, 543, 100], [480, 315, 112], [608, 543, 118], [735, 315, 118], [850, 543, 86]];
const sendero = {
  view: '134 167 832 524', stage: { width: 10.3, depth: 6.8, aspect: 1.45 }, hole: 38,
  frame: box(140, 173, 820, 512, 120),
  zones: {
    1: { ...pen(1, ...TRAIL[0]), slots: [[250, 330]], label: [250, 258] },
    2: { ...pen(2, ...TRAIL[1]), slots: [[317, 559], [413, 559]], label: [365, 485] },
    3: { ...pen(3, ...TRAIL[2]), slots: [[420, 350], [480, 246], [540, 350]] }, 4: pen(4, ...TRAIL[3]), 5: pen(5, ...TRAIL[4]), 6: well(850, 543),
  },
  // Piedras que unen cada corral con el siguiente.
  stones: TRAIL.slice(1).flatMap(([x, y, r], i) => { const [fromX, fromY, from] = TRAIL[i]; const far = Math.hypot(x - fromX, y - fromY); const gap = far - r - from; const count = Math.max(1, Math.floor(gap / 28)); return Array.from({ length: count }, (_, j) => { const k = (from + (gap * (j + 0.5)) / count) / far; return [round(fromX + (x - fromX) * k), round(fromY + (y - fromY) * k)]; }); }),
};

export const TABLEROS = { huella, flor, granja, sendero };
export const boardOf = (id) => TABLEROS[isBoard(id) ? id : 'huella'];
