import { isAnimal } from '../public/fichas.js';
import { isBoard } from '../public/corrales.js';
const CAPACITIES = [1, 2, 3, 4, 5];

function clone(value) { return JSON.parse(JSON.stringify(value)); }
function indexOf(state, id) {
  const index = state.players.findIndex((player) => player.id === id);
  if (index < 0) throw new Error('Ese jugador no está en la sala.');
  return index;
}
function rollsFor(state) { return state.round === 0 ? 1 : state.round === 1 ? 2 : Infinity; }
function requireTurn(state, id) {
  const index = indexOf(state, id);
  if (state.phase !== 'playing') throw new Error('La partida no está en juego.');
  if (state.current !== id) throw new Error('Espera tu turno.');
  return index;
}
function advance(state, message) {
  const from = indexOf(state, state.current); let next = from;
  do next = (next + 1) % state.players.length; while (next !== from && state.out?.includes(state.players[next].id));
  if (next <= from) state.round += 1;
  state.current = state.players[next].id;
  state.rolls = 0; state.pending = null; state.message = message;
}
function winIfEmpty(state, player, id) {
  if (player.hand !== 0) return false;
  state.phase = 'finished'; state.winner = id; state.pending = null;
  state.message = `${player.name} sacó todas sus piezas y ganó.`;
  return true;
}
function eatAll(state, player, id) {
  const collected = state.corrals.reduce((total, corral) => total + corral.length, 0);
  player.eaten += collected; player.hand += collected;
  state.corrals = state.corrals.map(() => []);
  if (!winIfEmpty(state, player, id)) advance(state, `${player.name} encontró un corral lleno, recogió todos los corrales y pasó.`);
}
function put(state, id, value) {
  const player = state.players[indexOf(state, id)];
  if (player.hand < 1) throw new Error('Ya no tienes piezas en la mano.');
  const token = { playerId: id, playerName: player.name, character: player.character };
  if (value !== 6 && state.corrals[value-1].length >= state.capacities[value-1]) return eatAll(state,player,id);
  player.hand -= 1; player.placed += 1;
  if (value === 6) {
    state.exit.push(token); state.message = `${player.name} salió por la puerta 6 para siempre.`;
  } else {
    const corral = state.corrals[value - 1];

    corral.push(token); state.message = `${player.name} puso una pieza en el corral ${value}.`;
  }
  if (!winIfEmpty(state, player, id) && state.rolls >= rollsFor(state)) advance(state, `${player.name} terminó sus tiradas y pasó.`);
}
export function init(players, free, previous) {
  if (!Array.isArray(players) || players.length < 1) throw new Error('Se necesita al menos un jugador.');
  const clean = players.map((player) => {
    if (!player || typeof player.id !== 'string' || !/^[\w-]{1,80}$/u.test(player.id)) throw new Error('Identificador de jugador inválido.');
    return { id: player.id, name: String(player.name || 'Jugador').slice(0, 40), character: null, hand: 0, placed: 0, eaten: 0 };
  });
  return { title: 'Huella · Cerditos', board: previous?.board || 'huella', phase: 'setup', host: clean[0].id, players: clean, initialPieces: Math.min(20, Math.max(1, Math.floor(60 / clean.length))), capacities: [...CAPACITIES], corrals: [[], [], [], [], []], exit: [], current: clean[0].id, round: 0, rolls: 0, pending: null, lastDie: null, winner: null, message: 'Cada jugador elige su pieza. Después, quien creó la sala puede comenzar.' };
}
export function action(state, id, a, players) {
  if (!state || !a || typeof a.type !== 'string') throw new Error('Acción inválida.');
  if (!Array.isArray(players) || players.length !== state.players.length) throw new Error('La sala cambió mientras jugabas.');
  const own = indexOf(state, id);
  if (a.type === 'board') { if (!isBoard(a.board)) throw new Error('Tablero no válido.'); state.board = a.board; return state; }
  if (a.type === 'character') {
    if (state.phase !== 'setup') throw new Error('La elección terminó.');
    if (!isAnimal(a.character)) throw new Error('Elige una de las fichas disponibles.');
    state.players[own].character = a.character; state.message = `${state.players[own].name} eligió su pieza.`; return state;
  }
  if (a.type === 'begin') {
    if (state.phase !== 'setup') throw new Error('La partida ya comenzó.');
    if (id !== state.host && id !== state.players[0].id) throw new Error('Empieza la partida quien creó la sala.');
    if (state.players.some((player) => !player.character)) throw new Error('Todos los jugadores deben elegir una pieza.');
    const count = a.initialPieces ?? state.initialPieces;
    if (!Number.isInteger(count) || count < 1 || count > 60) throw Error('Elige entre 1 y 60 fichas.');
    state.initialPieces = count;
    state.players.forEach((player) => { player.hand = state.initialPieces; player.placed = 0; player.eaten = 0; });
    const opener = state.players.find((player) => player.id === state.starter) || state.players[0];
    state.current = opener.id; state.phase = 'playing'; state.message = `Comienza ${opener.name}: tiene una tirada.`; return state;
  }
  const turn = requireTurn(state, id);
  if (a.type === 'roll') {
    if (state.pending !== null) throw new Error('Primero coloca el dado que ya salió.');
    if (state.rolls >= rollsFor(state)) throw new Error('Ya terminaste tus tiradas de este turno.');
    const value = a.value == null ? 1 + Math.floor(Math.random() * 6) : Number(a.value);
    if (!Number.isInteger(value) || value < 1 || value > 6) throw new Error('El dado debe valer de 1 a 6.');
    state.pending = value; state.lastDie = value; state.rolls += 1; state.message = `${state.players[turn].name} tiró ${value}; toca el corral ${value}.`; return state;
  }
  if (a.type === 'place') {
    let value = state.pending;
    if (value === null) {
      value = Number(a.value);
      if (!Number.isInteger(value) || value < 1 || value > 6) throw new Error('Para colocar un dado físico indica su cara del 1 al 6.');
      if (state.rolls >= rollsFor(state)) throw new Error('Ya terminaste tus tiradas de este turno.');
      state.rolls += 1;
    }
    if (a.corral != null && Number(a.corral) !== value) throw new Error(`Ese dado solo puede ir al corral ${value}.`);
    put(state, id, value); state.pending = null; return state;
  }
  if (a.type === 'pass') {
    if (state.round < 2) throw new Error('Puedes pasar desde la tercera ronda.');
    if (state.rolls < 1) throw new Error('Tira o coloca un dado antes de pasar.');
    if (state.pending !== null) throw new Error('Primero coloca el dado que ya salió.');
    advance(state, `${state.players[turn].name} decidió pasar.`); return state;
  }
  throw new Error('Acción desconocida.');
}
/** Mientras se eligen piezas todavía se puede entrar. */
export function join(state, { id, name }) {
  if (state.phase !== 'setup') return false;
  state.players.push({ id, name: name.slice(0, 40), character: null, hand: 0, placed: 0, eaten: 0 });
  state.initialPieces = Math.min(20, Math.floor(60 / state.players.length)); return true;
}
/** id deja de jugar y se queda mirando; sus piezas siguen en el tablero. */
export function retire(state, id) {
  state.out = [...(state.out || []), id]; if (state.phase !== 'playing') return;
  const text = `${state.players[indexOf(state, id)].name} pasó a mirar.`; const left = state.players.filter((player) => !state.out.includes(player.id));
  if (left.length === 1) { state.phase = 'finished'; state.winner = left[0].id; state.pending = null; state.message = text; }
  else if (state.current === id) advance(state, text); else state.message = text;
}
/** Abre id. */
export function first(state, id) { if (['setup', 'playing'].includes(state.phase) && !state.round) state.current = state.starter = id; }
export function view(state, id) {
  const me = state.players.find((player) => player.id === id);
  return { title: state.title, host: state.host, board: state.board, phase: state.phase, players: state.players.map((player) => ({ id: player.id, name: player.name, character: player.character, hand: player.id === id ? player.hand : null, handCount: player.hand, placed: player.placed, eaten: player.eaten })), me: me ? { id: me.id, name: me.name, character: me.character, hand: me.hand, placed: me.placed, eaten: me.eaten } : null, initialPieces: state.initialPieces, capacities: [...state.capacities], corrals: clone(state.corrals), exit: clone(state.exit), current: state.current, round: state.round, rolls: state.rolls, maxRolls: rollsFor(state) === Infinity ? null : rollsFor(state), pending: state.pending, lastDie: state.lastDie, winner: state.winner, message: state.message, canRoll: state.phase === 'playing' && state.current === id && state.pending === null && state.rolls < rollsFor(state), canPlace: state.phase === 'playing' && state.current === id && state.pending !== null, canPass: state.phase === 'playing' && state.current === id && state.round >= 2 && state.pending === null && state.rolls > 0 };
}
