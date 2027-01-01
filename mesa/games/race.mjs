const SIDE = 4; // casillas por lado de cada brazo
const LANE = 3; // casillas del camino final de cada jugador
const LIMIT = 30;
const COLORS = ['#ef6f61', '#46a6a0', '#f0b84d', '#7146ed', '#d36fa9', '#6b91d6', '#86aa54', '#bd8053'];

// Posiciones relativas a cada jugador: -1 casa, 0 su salida, ring su camino final, max la meta.
const armsFor = count => (count <= 4 ? 4 : count <= 6 ? 6 : 8);
const seat = (index, count) => (count === 2 ? index * 2 : index);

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

export function init(players) {
  if (!Array.isArray(players) || players.length < 1 || players.length > 8) {
    throw new Error('La sala necesita entre 1 y 8 jugadores.');
  }
  const fixed = players.map((player, index) => ({
    id: String(player.id),
    name: String(player.name || `Jugador ${index + 1}`).slice(0, 40),
    color: COLORS[index],
    arm: seat(index, players.length),
  }));
  if (new Set(fixed.map(player => player.id)).size !== fixed.length) {
    throw new Error('Los usuarios de la sala deben ser distintos.');
  }
  const arms = armsFor(fixed.length);
  const ring = arms * (SIDE * 2 + 1);
  return {
    title: 'Carrera al nido',
    subtitle: 'Juego libre, sin turnos. Elige cualquier ficha y su destino.',
    arms,
    ring,
    max: ring + LANE,
    players: fixed,
    pieces: fixed.map(() => [-1, -1, -1, -1]),
    die: null,
    winner: null,
    history: [],
    lastAction: 'Elige cualquier ficha para empezar.',
  };
}

export function action(s, id, a) {
  const user = actor(s, id);
  if (!a || typeof a.type !== 'string') throw new Error('La acción no es válida.');
  if (a.type === 'undo') {
    const previous = s.history.pop();
    if (!previous) throw new Error('No hay movimientos para deshacer.');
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
  if (a.type !== 'move') throw new Error('Tipo de acción desconocido.');
  const owner = a.player === undefined ? s.players.findIndex(p => p.id === id) : a.player;
  if (!Number.isInteger(owner) || owner < 0 || owner >= s.players.length ||
      !Number.isInteger(a.piece) || a.piece < 0 || a.piece > 3) {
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
  s.die = null;
  updateWinner(s);
  const label = to < 0 ? 'volvió a casa' : to === 0 ? 'salió de casa' : to === s.max ? 'llegó a la meta' : to >= s.ring ? 'va en su camino final' : `fue a la casilla ${to + 1}`;
  s.lastAction = `${s.players[owner].name} · ficha ${a.piece + 1} ${label}.`;
}

export function view(s, id) {
  actor(s, id);
  return {
    title: s.title,
    subtitle: s.subtitle,
    arms: s.arms,
    ring: s.ring,
    max: s.max,
    me: id,
    players: s.players.map(player => ({ ...player })),
    pieces: copyPieces(s.pieces),
    die: s.die,
    winner: s.winner,
    canUndo: s.history.length > 0,
    lastAction: s.lastAction,
  };
}
