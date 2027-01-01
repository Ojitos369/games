const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
function validatePlayers(players) { if (!Array.isArray(players) || players.length !== 2) throw Error('La sala necesita exactamente dos jugadores.'); if (players.some((p) => !p || typeof p.id !== 'string' || !p.id || typeof p.name !== 'string')) throw Error('Los jugadores no son válidos.'); if (new Set(players.map((p) => p.id)).size !== players.length) throw Error('Los jugadores deben ser distintos.'); }
function next(s) { return s.players[(s.players.findIndex((p) => p.id === s.turn) + 1) % s.players.length].id; }
function winner(board) { for (const [a, b, c] of LINES) if (board[a] && board[a] === board[b] && board[a] === board[c]) return board[a]; return null; }
function finish(s) { s.winner = winner(s.board); s.draw = !s.winner && s.board.every(Boolean); s.finished = Boolean(s.winner || s.draw); }
function validIndex(index) { return Number.isInteger(index) && index >= 0 && index < 9; }
export function init(players, free = true) { validatePlayers(players); return { game: 'trio', free: Boolean(free), players: players.map((p) => ({ id: p.id, name: p.name })), board: Array(9).fill(null), turn: players[0].id, symbols: Object.fromEntries(players.map((p, i) => [p.id, i === 0 ? 'X' : 'O'])), finished: false, winner: null, draw: false, message: free ? 'Modo libre: elige X, O o borrar y toca cualquier casilla.' : 'Elige una casilla.' }; }
export function action(s, id, a, players) {
  validatePlayers(players || s.players); if (!s.players.some((p) => p.id === id)) throw Error('Jugador no válido.'); if (!a || typeof a.type !== 'string') throw Error('Acción no válida.');
  if (s.free) { if (!['place', 'clear'].includes(a.type) || !validIndex(a.index)) throw Error('Casilla no válida.'); const value = a.type === 'clear' ? null : (a.value ?? a.symbol); if (value !== null && value !== 'X' && value !== 'O') throw Error('Elige X, O o borrar.'); s.board[a.index] = value; s.finished = false; s.winner = null; s.draw = false; s.message = value ? `Casilla ${value} colocada.` : 'Casilla borrada.'; return s; }
  if (a.type !== 'place' || !validIndex(a.index)) throw Error('Casilla no válida.'); if (s.finished) throw Error('La partida ya terminó.'); if (s.turn !== id) throw Error('No es tu turno.'); if (s.board[a.index]) throw Error('Esa casilla ya está ocupada.'); s.board[a.index] = s.symbols[id]; finish(s); if (!s.finished) s.turn = next(s); s.message = s.finished ? (s.draw ? 'Empate: tablero completo.' : `${s.players.find((p) => s.symbols[p.id] === s.winner)?.name || 'Alguien'} ganó.`) : 'Movimiento realizado.'; return s;
}
/** En modo guiado, quien se retira cede la partida. */
export function retire(s, id) { if (s.free || s.finished) return; s.finished = true; s.winner = s.symbols[next({ ...s, turn: id })]; s.message = 'El rival pasó a mirar.'; }
export function view(s, id) { return { ...s, you: id, board: [...s.board], players: s.players.map((p) => ({ ...p })) }; }
