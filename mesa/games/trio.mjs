import { ORDER, SIZES, findLine } from '../public/marcas.js';
function validatePlayers(players) {
  if (!Array.isArray(players) || players.length < 1 || players.length > ORDER.length) throw Error('La sala necesita entre 1 y 8 jugadores.');
  if (players.some((p) => !p || typeof p.id !== 'string' || !p.id || typeof p.name !== 'string')) throw Error('Los jugadores no son válidos.');
  if (new Set(players.map((p) => p.id)).size !== players.length) throw Error('Los jugadores deben ser distintos.');
}
/** Siguiente persona que no se ha retirado. */
function next(s) { const at = s.players.findIndex((p) => p.id === s.turn); for (let i = 1; i <= s.players.length; i++) { const p = s.players[(at + i) % s.players.length]; if (!s.out.includes(p.id)) return p.id; } return s.turn; }
function setup(s, size, need) {
  if (!Number.isInteger(size) || size < SIZES[0] || size > SIZES[1] || !Number.isInteger(need) || need < 3 || need > size) throw Error('Ese tablero no es válido.');
  Object.assign(s, { size, need, board: Array(size * size).fill(null), line: [], finished: false, winner: null, draw: false });
  const active = s.players.find((p) => !s.out.includes(p.id));
  if (active && s.out.includes(s.turn)) s.turn = active.id;
}
export function init(players, free = true, previous) {
  validatePlayers(players); const least = players.length > 2 ? Math.min(SIZES[1], players.length + 2) : SIZES[0]; // con más gente, más espacio
  const s = { game: 'trio', free: Boolean(free), players: players.map((p) => ({ id: p.id, name: p.name })), turn: players[0].id, out: [], symbols: Object.fromEntries(players.map((p, i) => [p.id, ORDER[i]])), message: free ? 'Modo libre: elige una marca y toca cualquier casilla.' : 'Elige una casilla.' };
  setup(s, Math.max(previous?.size ?? 0, least), previous?.need ?? 3); return s;
}
export function action(s, id, a, players) {
  validatePlayers(players || s.players); if (!s.players.some((p) => p.id === id)) throw Error('Jugador no válido.'); if (!a || typeof a.type !== 'string') throw Error('Acción no válida.');
  if (a.type === 'setup') { if (!s.free && !s.finished && s.board.some(Boolean)) throw Error('Termina la partida para cambiar el tablero.'); setup(s, a.size, a.need); s.message = `Tablero de ${a.size} por ${a.size}.`; return s; }
  const valid = Number.isInteger(a.index) && a.index >= 0 && a.index < s.board.length;
  if (s.free) {
    if (!['place', 'clear'].includes(a.type) || !valid) throw Error('Casilla no válida.'); const value = a.type === 'clear' ? null : (a.value ?? a.symbol);
    if (value !== null && !ORDER.includes(value)) throw Error('Elige una marca o borrar.');
    s.board[a.index] = value; s.line = findLine(s.board, s.size, s.need) || []; s.message = value ? 'Marca colocada.' : 'Casilla borrada.'; return s;
  }
  if (a.type !== 'place' || !valid) throw Error('Casilla no válida.'); if (s.finished) throw Error('La partida ya terminó.'); if (s.turn !== id) throw Error('No es tu turno.'); if (s.board[a.index]) throw Error('Esa casilla ya está ocupada.');
  s.board[a.index] = s.symbols[id]; s.line = findLine(s.board, s.size, s.need) || []; s.winner = s.line.length ? s.symbols[id] : null; s.draw = !s.winner && s.board.every(Boolean); s.finished = Boolean(s.winner || s.draw);
  if (!s.finished) s.turn = next(s); s.message = s.winner ? `${s.players.find((p) => p.id === id).name} ganó.` : s.draw ? 'Empate: tablero completo.' : 'Movimiento realizado.'; return s;
}
/** En modo guiado, quien se retira deja su turno; si queda una sola persona, gana. */
export function retire(s, id) {
  if (s.free || s.out.includes(id)) return; s.out.push(id); if (s.finished) return; const left = s.players.filter((p) => !s.out.includes(p.id));
  if (left.length < 2) { s.finished = true; s.winner = left.length ? s.symbols[left[0].id] : null; s.message = 'Los demás pasaron a mirar.'; } else if (s.turn === id) s.turn = next(s);
}
export function view(s, id) { return { ...s, you: id, board: [...s.board], players: s.players.map((p) => ({ ...p })) }; }
