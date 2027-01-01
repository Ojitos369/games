const DEFAULT_CAPACITIES = [1, 2, 3, 4, 5];
const MAX_PIECES = 60;

function copy(value) { return JSON.parse(JSON.stringify(value)); }
function playerIndex(state, id) {
  const index = state.players.findIndex((player) => player.id === id);
  if (index < 0) throw new Error('Ese jugador no está en la sala.');
  return index;
}
function ensureTurn(state, id) {
  const index = playerIndex(state, id);
  if (state.phase !== 'playing') throw new Error('La partida no está en juego.');
  if (index !== state.current) throw new Error('Espera tu turno.');
  return index;
}
function maxRolls(state) { return state.turn === 0 ? 1 : state.turn === 1 ? 2 : Infinity; }
function nextTurn(state, reason) {
  state.current = (state.current + 1) % state.players.length;
  state.turn += 1; state.rolls = 0; state.pending = null; state.message = reason;
}
function finishIfEmpty(state, player, id) {
  if (player.hand !== 0) return false;
  state.phase = 'finished'; state.winner = id; state.pending = null;
  state.message = `${player.name} vació su mano y ganó.`; return true;
}
function placePiece(state, id, value, corral) {
  const player = state.players[state.current];
  if (player.hand < 1) throw new Error('Ya no tienes piezas en la mano.');
  if (!Number.isInteger(value) || value < 1 || value > 6) throw new Error('El dado debe valer de 1 a 6.');
  const target = corral ?? value;
  if (!Number.isInteger(target) || target < 1 || target > 6) throw new Error('Elige una salida o un corral del 1 al 5.');
  if (target !== 6 && state.corrals[target - 1].length >= state.capacities[target - 1]) throw new Error('Ese corral ya está lleno; coloca en otro para hacerlo comer.');
  const token = { playerId: id, playerName: player.name };
  player.hand -= 1; player.placed += 1;
  if (target === 6) state.exit.push(token);
  else {
    const board = state.corrals[target - 1]; board.push(token);
    if (board.length === state.capacities[target - 1]) {
      const eaten = state.corrals.reduce((sum, corrall) => sum + corrall.length, 0);
      player.eaten += eaten; state.corrals = state.corrals.map(() => []);
      state.message = `${player.name} llenó el corral ${target} y se comió todo el tablero.`;
      if (!finishIfEmpty(state, player, id)) nextTurn(state, `${player.name} comió y pasó el turno.`);
      return;
    }
  }
  state.message = target === 6 ? `${player.name} salió por la puerta 6.` : `${player.name} puso una pieza en el corral ${target}.`;
  if (finishIfEmpty(state, player, id)) return;
  if (state.rolls >= maxRolls(state)) nextTurn(state, `${player.name} terminó sus tiradas y pasó.`);
}

export function init(players) {
  if (!Array.isArray(players) || players.length < 1) throw new Error('Se necesita al menos un jugador.');
  const cleanPlayers = players.map((player) => {
    if (!player || typeof player.id !== 'string' || !/^[\w-]{1,80}$/u.test(player.id)) throw new Error('Identificador de jugador inválido.');
    return { id: player.id, name: String(player.name || 'Jugador').slice(0, 40), hand: 0, placed: 0, eaten: 0 };
  });
  const pieces = Math.min(20, Math.floor(60 / cleanPlayers.length));
  return { title: 'Cerditos', phase: 'setup', players: cleanPlayers, initialPieces: Math.max(1, pieces), capacities: [...DEFAULT_CAPACITIES], corrals: [[], [], [], [], []], exit: [], current: 0, turn: 0, rolls: 0, pending: null, winner: null, message: 'Configura los corrales y comienza la granja.' };
}

export function action(state, id, a, players) {
  if (!state || !a || typeof a.type !== 'string') throw new Error('Acción inválida.');
  if (!Array.isArray(players) || players.length !== state.players.length) throw new Error('La sala cambió mientras jugabas.');
  playerIndex(state, id);
  if (a.type === 'config') {
    if (state.phase !== 'setup') throw new Error('La configuración ya terminó.');
    if (id !== state.players[0].id) throw new Error('Solo quien creó la sala configura la partida.');
    const pieces = Number(a.initialPieces);
    const capacities = Array.isArray(a.capacities) ? a.capacities.map(Number) : state.capacities;
    if (!Number.isInteger(pieces) || pieces < 1 || pieces > MAX_PIECES) throw new Error('Las piezas deben estar entre 1 y 60.');
    if (capacities.length !== 5 || capacities.some((capacity) => !Number.isInteger(capacity) || capacity < 1 || capacity > 20)) throw new Error('Cada corral debe tener capacidad de 1 a 20.');
    state.initialPieces = pieces; state.capacities = capacities; return state;
  }
  if (a.type === 'start') {
    if (state.phase !== 'setup') throw new Error('La partida ya comenzó.');
    if (id !== state.players[0].id) throw new Error('Solo quien creó la sala puede comenzar.');
    state.players.forEach((player) => { player.hand = state.initialPieces; player.placed = 0; player.eaten = 0; });
    state.phase = 'playing'; state.message = `Comienza ${state.players[0].name}: tiene una tirada.`; return state;
  }
  const index = ensureTurn(state, id);
  if (a.type === 'roll') {
    if (state.pending !== null) throw new Error('Primero coloca el dado que ya salió.');
    if (state.rolls >= maxRolls(state)) throw new Error('Ya terminaste tus tiradas de este turno.');
    const value = a.value == null ? 1 + Math.floor(Math.random() * 6) : Number(a.value);
    if (!Number.isInteger(value) || value < 1 || value > 6) throw new Error('El dado debe valer de 1 a 6.');
    state.pending = value; state.lastDie = value; state.rolls += 1; state.message = `${state.players[index].name} tiró ${value}; elige dónde ponerlo.`; return state;
  }
  if (a.type === 'place') {
    let value = state.pending;
    if (state.pending === null) {
      value = Number(a.value);
      if (!Number.isInteger(value) || value < 1 || value > 6) throw new Error('Para colocar un dado físico indica su cara del 1 al 6.');
      if (state.rolls >= maxRolls(state)) throw new Error('Ya terminaste tus tiradas de este turno.');
      state.rolls += 1;
    }
    placePiece(state, id, value, a.corral == null ? value : Number(a.corral)); state.pending = null; return state;
  }
  if (a.type === 'pass') {
    if (state.turn < 2) throw new Error('Puedes pasar desde el tercer turno.');
    if (state.rolls < 1) throw new Error('Tira o coloca un dado antes de pasar.');
    if (state.pending !== null) throw new Error('Primero coloca el dado que ya salió.');
    nextTurn(state, `${state.players[index].name} decidió pasar.`); return state;
  }
  throw new Error('Acción desconocida.');
}

export function view(state, id) {
  const me = state.players.find((player) => player.id === id);
  return {
    title: state.title, phase: state.phase,
    players: state.players.map((player) => ({ id: player.id, name: player.name, hand: player.id === id ? player.hand : null, handCount: player.hand, placed: player.placed, eaten: player.eaten })),
    me: me ? { id: me.id, name: me.name, hand: me.hand, placed: me.placed, eaten: me.eaten } : null,
    initialPieces: state.initialPieces, capacities: [...state.capacities], corrals: copy(state.corrals), exit: copy(state.exit),
    current: state.players[state.current]?.id ?? null, turn: state.turn, rolls: state.rolls, maxRolls: maxRolls(state) === Infinity ? null : maxRolls(state), pending: state.pending, lastDie: state.lastDie ?? null, winner: state.winner, message: state.message,
    canRoll: state.phase === 'playing' && state.current === id && state.pending === null && state.rolls < maxRolls(state),
    canPlace: state.phase === 'playing' && state.current === id && state.pending !== null,
    canPass: state.phase === 'playing' && state.current === id && state.turn >= 2 && state.pending === null && state.rolls > 0,
  };
}
