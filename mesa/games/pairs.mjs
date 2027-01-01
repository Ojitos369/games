function next(s) { return s.players[(s.players.findIndex((p) => p.id === s.turn) + 1) % s.players.length].id; }
function validatePlayers(players) { if (!Array.isArray(players) || players.length !== 2) throw Error('La sala necesita exactamente dos jugadores.'); if (players.some((p) => !p || typeof p.id !== 'string' || !p.id || typeof p.name !== 'string')) throw Error('Los jugadores no son válidos.'); if (new Set(players.map((p) => p.id)).size !== players.length) throw Error('Los jugadores deben ser distintos.'); }
function cardAt(s, index) { if (!Number.isInteger(index) || !s.cards[index] || s.cards[index].removed) throw Error('Carta no válida.'); return s.cards[index]; }
export function init(players, free = true) { validatePlayers(players); const values = [...'AABBCCDDEEFFGGHH']; for (let i = values.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [values[i], values[j]] = [values[j], values[i]]; } return { game: 'pairs', free: Boolean(free), players: players.map((p) => ({ id: p.id, name: p.name, pairs: 0, score: 0 })), cards: values.map((value, index) => ({ index, value, open: false, found: false, removed: false })), turn: players[0].id, first: null, mismatch: [], finished: false, winner: null, message: free ? 'Modo libre: voltea, oculta, retira cartas o ajusta puntos.' : 'Encuentra dos cartas iguales.' }; }
export function action(s, id, a, players) {
  validatePlayers(players || s.players); if (!s.players.some((p) => p.id === id)) throw Error('Jugador no válido.'); if (!a || typeof a.type !== 'string') throw Error('Acción no válida.');
  if (s.free) {
    if (a.type === 'flip') { const card = cardAt(s, a.index); card.open = !card.open; s.message = card.open ? 'Carta descubierta.' : 'Carta oculta.'; return s; }
    if (a.type === 'hide') { const indices = Array.isArray(a.indices) ? a.indices : (a.index === undefined ? s.cards.map((c) => c.index) : [a.index]); for (const index of indices) cardAt(s, index).open = false; s.message = 'Cartas ocultas.'; return s; }
    if (a.type === 'remove') { const card = cardAt(s, a.index); card.open = false; card.removed = true; s.message = 'Carta retirada.'; return s; }
    if (a.type === 'score') { const target = a.playerId ?? a.target ?? id; const player = s.players.find((p) => p.id === target); if (!player || !Number.isInteger(a.delta)) throw Error('Puntuación no válida.'); player.score += a.delta; s.message = `Puntuación de ${player.name} actualizada.`; return s; }
    throw Error('Acción libre no válida.');
  }
  if (s.finished) throw Error('La partida ya terminó.'); if (s.turn !== id) throw Error('No es tu turno.');
  if (a.type === 'continue') { if (!s.mismatch.length) throw Error('No hay una pareja que ocultar.'); for (const index of s.mismatch) s.cards[index].open = false; s.mismatch = []; s.turn = next(s); s.message = 'Nuevo turno.'; return s; }
  if (s.mismatch.length) throw Error('Pulsa continuar antes de voltear otra carta.');
  if (a.type !== 'flip') throw Error('Acción no válida.'); const card = cardAt(s, a.index); if (card.open || card.found) throw Error('Carta no válida.'); card.open = true;
  if (s.first === null) { s.first = a.index; s.message = 'Elige la segunda carta.'; return s; }
  const first = s.cards[s.first]; if (first.value === card.value) { first.found = card.found = true; s.first = null; s.players.find((p) => p.id === id).pairs += 1; s.message = '¡Pareja encontrada! Sigue jugando.'; if (s.cards.filter((c) => !c.removed).every((c) => c.found)) { s.finished = true; s.winner = s.players.filter((p) => p.pairs === Math.max(...s.players.map((x) => x.pairs))).map((p) => p.id); s.message = '¡Se terminaron las cartas!'; } } else { s.mismatch = [s.first, a.index]; s.first = null; s.message = 'No coinciden. Pulsa continuar para pasar el turno.'; } return s;
}
/** En modo guiado, quien se retira cede la partida. */
export function retire(s, id) { if (s.free || s.finished) return; s.finished = true; s.winner = [next({ ...s, turn: id })]; s.message = 'El rival pasó a mirar.'; }
export function view(s, id) { return { ...s, you: id, cards: s.cards.map((c) => ({ index: c.index, value: c.removed || (!c.open && !c.found) ? null : c.value, open: c.open, found: c.found, removed: c.removed })), players: s.players.map((p) => ({ ...p })) }; }
