// Avance de cada ficha: -1 casa, 0..37 circuito desde su propia salida, 38..41 carril final, 42 meta.
const TRACK = 38;
const LANE = 4;
const MAX = TRACK + LANE;
// Columnas de los carriles según cuántos jugadores hay en ese lado del tablero (9 columnas × 12 filas).
const COLUMNS = [[], [5], [3, 7], [2, 5, 8], [2, 4, 6, 8]];
const LIMIT = 30;
const COLORS = ['#ef6f61', '#46a6a0', '#f0b84d', '#7146ed', '#d36fa9', '#6b91d6', '#86aa54', '#bd8053'];

// Casilla física de salida por jugador; la anterior es su entrada al carril. Arriba primero y luego abajo, en sentido horario.
const startsFor = count => {
  const top = Math.ceil(count / 2);
  return [...COLUMNS[top], ...COLUMNS[count - top].map(column => column + 19)];
};

const copyPieces = pieces => pieces.map(group => [...group]);

function actor(s, id) {
  const player = s.players.find(item => item.id === id);
  if (!player) throw new Error('Ese usuario no está en la sala.');
  return player;
}

function updateWinner(s) {
  const index = s.pieces.findIndex(group => group.every(position => position === MAX));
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
  }));
  if (new Set(fixed.map(player => player.id)).size !== fixed.length) {
    throw new Error('Los usuarios de la sala deben ser distintos.');
  }
  return {
    title: 'Carrera al nido',
    subtitle: 'Juego libre, sin turnos. Elige cualquier ficha y su destino.',
    max: MAX,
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
    if (!Number.isInteger(to) || to < -1 || to > MAX) throw new Error('El destino no es válido.');
  } else {
    if (!Number.isInteger(a.steps) || a.steps < -MAX || a.steps > MAX || a.steps === 0) {
      throw new Error(`Los pasos deben ser un entero distinto de cero entre -${MAX} y ${MAX}.`);
    }
    to = Math.max(-1, Math.min(MAX, current + a.steps));
  }
  if (to === current) throw new Error('La ficha ya está en ese destino.');
  s.history.push({ pieces: copyPieces(s.pieces), die: s.die });
  if (s.history.length > LIMIT) s.history.shift();
  s.pieces[owner][a.piece] = to;
  s.die = null;
  updateWinner(s);
  const label = to < 0 ? 'volvió a casa' : to === MAX ? 'llegó a la meta'
    : to >= TRACK ? `entró a su carril, lugar ${to - TRACK + 1}`
      : `fue a la casilla ${(startsFor(s.players.length)[owner] + to) % TRACK + 1}`;
  s.lastAction = `${s.players[owner].name} · ficha ${a.piece + 1} ${label}.`;
}

export function view(s, id) {
  actor(s, id);
  return {
    title: s.title,
    subtitle: s.subtitle,
    max: s.max,
    track: TRACK,
    lane: LANE,
    starts: startsFor(s.players.length),
    me: id,
    players: s.players.map(player => ({ ...player })),
    pieces: copyPieces(s.pieces),
    die: s.die,
    winner: s.winner,
    canUndo: s.history.length > 0,
    lastAction: s.lastAction,
  };
}
