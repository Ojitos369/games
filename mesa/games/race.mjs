import { isAnimal } from '../public/fichas.js';
import { isTrack, piecesFor } from '../public/race-mapa.js';
const SIDES = [3, 7]; // casillas por lado de cada brazo; el camino final tiene una menos
const LIMIT = 30;
const NAMES = ['Verde', 'Rojo', 'Azul', 'Naranja', 'Morado', 'Rosa', 'Celeste', 'Lima', 'Amarillo', 'Café', 'Gris', 'Marino']; // mismo orden que --p0…--p11
const MIN = 4; // colores del tablero: de MIN a MAX; los que no tienen dueño también se pueden mover
const MAX = NAMES.length;

// Posiciones relativas a cada jugador: -1 casa, 0 su salida, ring su camino final, max la meta.
/** Reparte a las personas alrededor del tablero y completa con colores libres. */
function seats(people, arms) {
  const used = people.map((_, index) => Math.floor((index * arms) / people.length));
  const free = Array.from({ length: arms }, (_, arm) => arm).filter(arm => !used.includes(arm));
  return [...people.map(({ id, name }, index) => ({ id, name, arm: used[index] })),
    ...free.map((arm, index) => ({ id: `color-${people.length + index}`, name: NAMES[people.length + index], arm, vacant: true }))];
}
function measure(s, arms, side = s.side) { s.arms = arms; s.side = side; s.ring = arms * (side * 2 + 1); s.max = s.ring + side - 1; }
/** Al acortar salen las fichas menos avanzadas; las demás conservan su orden. */
function fitPieces(list, count) {
  const drop = new Set(list.map((pos, index) => ({ pos, index })).sort((a, b) => a.pos - b.pos || b.index - a.index).slice(0, Math.max(0, list.length - count)).map(({ index }) => index));
  return [...list.filter((_, index) => !drop.has(index)), ...Array(Math.max(0, count - list.length)).fill(-1)];
}
/** Cambia los colores o el largo de los brazos; cada ficha conserva los pasos que lleva. */
function resize(s, arms, side) {
  const { ring, max } = s; const people = s.players.filter(player => !player.vacant);
  measure(s, arms, side); s.players = seats(people, arms);
  s.pieces = s.players.map((_, index) => fitPieces(s.pieces[index] || [], piecesFor(side)).map(pos => (pos === max ? s.max : pos >= ring ? Math.min(s.ring + pos - ring, s.max - 1) : Math.min(pos, s.ring - 1))));
}

const copyPieces = pieces => pieces.map(group => [...group]);

function actor(s, id) {
  const player = s.players.find(item => item.id === id);
  if (!player) throw new Error('Ese usuario no está en la sala.');
  return player;
}

function updateWinner(s) {
  const index = s.pieces.findIndex(group => group.every(position => position === s.max));
  s.winner = index < 0 ? null : index;
}

export function init(players, free, previous) {
  if (!Array.isArray(players) || players.length < 1 || players.length > MAX) {
    throw new Error('La sala necesita entre 1 y 12 jugadores.');
  }
  const fixed = players.map((player, index) => ({
    id: String(player.id),
    name: String(player.name || `Jugador ${index + 1}`).slice(0, 40),
  }));
  if (new Set(fixed.map(player => player.id)).size !== fixed.length) {
    throw new Error('Los usuarios de la sala deben ser distintos.');
  }
  const size = previous?.size ?? MIN; // al reiniciar se conserva el tablero elegido
  const arms = Math.max(size, fixed.length); const all = seats(fixed, arms);
  const s = {
    title: 'Carrera al nido',
    subtitle: 'Juego libre, sin turnos. Elige cualquier ficha y su destino.',
    size,
    track: previous?.track ?? 'cruz', // forma de la pista; no cambia cuántas casillas hay
    players: all,
    pieces: all.map(() => Array(piecesFor(previous?.side ?? 4)).fill(-1)),
    die: null,
    colors: Object.fromEntries(all.map(({ id }) => [id, previous?.colors?.[id]]).filter(([, color]) => color)), // colores a gusto, en #rrggbb; sobreviven al reinicio
    figures: Object.fromEntries(all.map(({ id }) => [id, previous?.figures?.[id]]).filter(([, figure]) => figure)), // modelo elegido; sin él, peón
    picks: {}, // ficha que tiene elegida cada persona: la ve toda la sala
    winner: null,
    history: [],
    lastAction: 'Elige cualquier ficha para empezar.',
  };
  measure(s, arms, previous?.side ?? 4);
  return s;
}

export function action(s, id, a) {
  const user = actor(s, id);
  if (!a || typeof a.type !== 'string') throw new Error('La acción no es válida.');
  if (a.type === 'pick') {
    if (a.player === null) { delete s.picks[id]; return; }
    if (!Number.isInteger(a.player) || !s.pieces[a.player] || !Number.isInteger(a.piece) || a.piece < 0 || a.piece >= s.pieces[a.player].length) throw new Error('Elige una ficha válida.');
    s.picks[id] = { player: a.player, piece: a.piece };
    return;
  }
  if (a.type === 'figure') { // mismo permiso que el color
    const target = s.players[a.player];
    if (!target || (target.id !== id && !target.vacant)) throw new Error('Solo puedes cambiar tu ficha o una sin dueño.');
    if (a.figure === null) { delete s.figures[target.id]; return; }
    if (!isAnimal(a.figure)) throw new Error('Elige una de las fichas disponibles.');
    s.figures[target.id] = a.figure;
    return;
  }
  if (a.type === 'color') { // cada quien el suyo; los que no tienen dueño, cualquiera
    const target = s.players[Number.isInteger(a.player) ? a.player : -1];
    if (!target || (target.id !== id && !target.vacant)) throw new Error('Solo puedes cambiar tu color o uno sin dueño.');
    if (a.color === null) { delete s.colors[target.id]; return; }
    if (typeof a.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(a.color)) throw new Error('Escribe un color como #3366FF.');
    s.colors[target.id] = a.color.toLowerCase();
    return;
  }
  if (a.type === 'undo') {
    const previous = s.history.pop();
    if (!previous) throw new Error('No hay movimientos para deshacer.');
    if (previous.arms) { s.picks = {}; measure(s, previous.arms, previous.side); s.size = previous.size; s.track = previous.track; s.players = previous.players; }
    s.pieces = previous.pieces;
    s.die = previous.die;
    updateWinner(s);
    s.lastAction = `${user.name} deshizo el último movimiento.`;
    return;
  }
  if (a.type === 'roll') {
    s.die = Math.floor(Math.random() * 6) + 1;
    s.lastAction = `${user.name} obtuvo ${s.die}.`;
    return;
  }
  if (a.type === 'size') {
    const { arms = s.arms, side = s.side, track = s.track } = a;
    if (!Number.isInteger(arms) || arms < MIN || arms > MAX || arms < s.players.filter(player => !player.vacant).length || !Number.isInteger(side) || side < SIDES[0] || side > SIDES[1]) throw new Error('Ese tamaño de tablero no es válido.');
    if (!isTrack(track)) throw new Error('Esa pista no existe.');
    if (arms === s.arms && side === s.side && track === s.track) return;
    s.history.push({ arms: s.arms, side: s.side, size: s.size, track: s.track, players: s.players, pieces: copyPieces(s.pieces), die: s.die });
    if (s.history.length > LIMIT) s.history.shift();
    s.picks = {}; s.track = track; if (arms !== s.arms) s.size = arms; resize(s, arms, side); updateWinner(s);
    s.lastAction = `${user.name} cambió el tablero.`;
    return;
  }
  if (a.type !== 'move') throw new Error('Tipo de acción desconocido.');
  const owner = a.player === undefined ? s.players.findIndex(p => p.id === id) : a.player;
  if (!Number.isInteger(owner) || owner < 0 || owner >= s.players.length ||
      !Number.isInteger(a.piece) || a.piece < 0 || a.piece >= s.pieces[owner].length) {
    throw new Error('Elige una ficha válida.');
  }
  const current = s.pieces[owner][a.piece];
  const hasTo = Object.prototype.hasOwnProperty.call(a, 'to');
  const hasSteps = Object.prototype.hasOwnProperty.call(a, 'steps');
  if (hasTo === hasSteps) throw new Error('Indica un destino o un número de pasos.');
  let to;
  if (hasTo) {
    to = a.to === 'home' || a.to === 'casa' ? -1 : a.to;
    if (!Number.isInteger(to) || to < -1 || to > s.max) throw new Error('El destino no es válido.');
  } else {
    if (!Number.isInteger(a.steps) || a.steps < -s.max || a.steps > s.max || a.steps === 0) {
      throw new Error(`Los pasos deben ser un entero distinto de cero entre -${s.max} y ${s.max}.`);
    }
    to = Math.max(-1, Math.min(s.max, current + a.steps));
  }
  if (to === current) throw new Error('La ficha ya está en ese destino.');
  s.history.push({ pieces: copyPieces(s.pieces), die: s.die });
  if (s.history.length > LIMIT) s.history.shift();
  s.pieces[owner][a.piece] = to;
  if (hasTo) delete s.picks[id]; // con pasos la ficha sigue elegida
  s.die = null;
  updateWinner(s);
  const label = to < 0 ? 'volvió a casa' : to === 0 ? 'salió de casa' : to === s.max ? 'llegó a la meta' : to >= s.ring ? 'va en su camino final' : `fue a la casilla ${to + 1}`;
  s.lastAction = `${s.players[owner].name} · ficha ${a.piece + 1} ${label}.`;
}

/** El orden de turnos lo lleva la sala: cada quien conserva su brazo y sus fichas. */
export const reorder = () => {};
/** Quien pasa a mirar suelta su ficha elegida. */
export function retire(s, id) { delete s.picks[id]; }

export function view(s, id) {
  return {
    title: s.title,
    subtitle: s.subtitle,
    arms: s.arms,
    side: s.side,
    track: s.track,
    ring: s.ring,
    max: s.max,
    me: id,
    players: s.players.map((player) => { const color = s.colors[player.id] ?? null; return { ...player, color, figure: s.figures[player.id] ?? null, name: player.vacant && color ? color.toUpperCase() : player.name }; }),
    pieces: copyPieces(s.pieces),
    die: s.die,
    picks: { ...s.picks },
    winner: s.winner,
    canUndo: s.history.length > 0,
    lastAction: s.lastAction,
  };
}
