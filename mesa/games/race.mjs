const MAX = 32;
const COLORS = ['#ef6f61', '#46a6a0', '#f0b84d', '#7146ed'];

const clone = value => JSON.parse(JSON.stringify(value));

function validPlayer(players, id) {
  const player = players.find(item => item.id === id);
  if (!player) throw new Error('Ese usuario no está en la sala.');
  return player;
}

function pieceOf(s, id, piece) {
  if (!Number.isInteger(piece) || piece < 0 || piece > 3) {
    throw new Error('La ficha debe ser un número del 1 al 4.');
  }
  const owner = s.players.findIndex(player => player.id === id);
  if (owner < 0) throw new Error('Ese usuario no está en la sala.');
  return { owner, piece: s.pieces[owner][piece] };
}

function destination(value, current) {
  if (value === 'home' || value === 'casa') return -1;
  const number = Number(value);
  if (!Number.isInteger(number) || number < -1 || number > MAX) {
    throw new Error(`El destino debe estar entre 0 y ${MAX}, o ser casa.`);
  }
  return number;
}

function checkFinish(s) {
  s.winner = s.pieces.findIndex(group => group.every(position => position === MAX));
  if (s.winner < 0) s.winner = null;
}

export function init(players) {
  if (!Array.isArray(players) || players.length < 1 || players.length > 4) {
    throw new Error('La sala necesita entre 1 y 4 jugadores.');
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
    subtitle: 'Juego libre: mueve, prueba y decide.',
    max: MAX,
    players: fixed,
    pieces: fixed.map(() => [-1, -1, -1, -1]),
    die: null,
    winner: null,
    history: [],
    lastAction: 'Elige cualquier ficha para empezar.',
  };
}

export function action(s, id, a, players) {
  validPlayer(players, id);
  if (!a || typeof a.type !== 'string') throw new Error('La acción no es válida.');
  if (a.type === 'undo') {
    const previous = [...s.history].reverse().find(entry => entry.id === id);
    if (!previous) throw new Error('No tienes una acción para deshacer.');
    const restored = clone(previous.state);
    Object.keys(s).forEach(key => delete s[key]);
    Object.assign(s, restored);
    s.lastAction = `${s.players.find(player => player.id === id).name} deshizo su movimiento.`;
    return;
  }
  if (a.type === 'roll') {
    s.history.push({ id, state: clone(s) });
    s.die = Math.floor(Math.random() * 8) + 1;
    s.lastAction = `${s.players.find(player => player.id === id).name} obtuvo ${s.die}.`;
    return;
  }
  if (a.type !== 'move') throw new Error('Tipo de acción desconocido.');
  const { owner, piece: current } = pieceOf(s, id, a.piece);
  const hasTo = Object.prototype.hasOwnProperty.call(a, 'to');
  const hasSteps = Object.prototype.hasOwnProperty.call(a, 'steps');
  if (!hasTo && !hasSteps) throw new Error('Indica un destino o cuántas casillas mover.');
  const to = hasTo ? destination(a.to, current) : destination(current < 0 ? Number(a.steps) - 1 : current + Number(a.steps), current);
  if (hasSteps && (!Number.isInteger(Number(a.steps)) || Number(a.steps) < -MAX || Number(a.steps) > MAX)) {
    throw new Error(`El avance debe estar entre -${MAX} y ${MAX}.`);
  }
  s.history.push({ id, state: clone(s) });
  s.pieces[owner][a.piece] = to;
  s.die = null;
  checkFinish(s);
  const label = to < 0 ? 'volvió a casa' : to === MAX ? 'llegó al nido' : `fue a la casilla ${to}`;
  s.lastAction = `${s.players[owner].name} ${label}.`;
}

export function view(s, id) {
  validPlayer(s.players, id);
  return {
    title: s.title,
    subtitle: s.subtitle,
    max: s.max,
    me: id,
    players: clone(s.players),
    pieces: clone(s.pieces),
    die: s.die,
    winner: s.winner,
    canUndo: s.history.some(entry => entry.id === id),
    lastAction: s.lastAction,
  };
}
