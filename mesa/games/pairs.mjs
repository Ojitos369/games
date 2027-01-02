import { LAYOUTS, PAIRS, THEMES } from '../public/memorama.js';
import { checkDeck, cleanText } from '../public/mazos-guardados.js';
/** Siguiente persona que no se ha retirado. */
function next(s) { const at = s.players.findIndex((p) => p.id === s.turn); for (let i = 1; i <= s.players.length; i++) { const p = s.players[(at + i) % s.players.length]; if (!s.out.includes(p.id)) return p.id; } return s.turn; }
function validatePlayers(players) { if (!Array.isArray(players) || players.length < 1 || players.length > 8) throw Error('La sala necesita entre 1 y 8 jugadores.'); if (players.some((p) => !p || typeof p.id !== 'string' || !p.id || typeof p.name !== 'string')) throw Error('Los jugadores no son válidos.'); if (new Set(players.map((p) => p.id)).size !== players.length) throw Error('Los jugadores deben ser distintos.'); }
function cardAt(s, index) { if (!Number.isInteger(index) || !s.cards[index] || s.cards[index].removed) throw Error('Carta no válida.'); return s.cards[index]; }
const shuffle = (list) => { for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; } return list; };
/** Reparte cartas nuevas; los puntos del modo libre se conservan. Con tema 'mazo' reparte del catálogo (s.deck, valores '#i'). */
function setup(s, pairs, theme, layout, deck) {
  const mazo = theme === 'mazo';
  const catalog = !mazo ? null : deck ? { name: cleanText(deck.name, 40), cards: checkDeck(deck.cards) } : s.catalog;
  if (catalog && !catalog.name) throw Error('El catálogo necesita nombre.');
  const values = mazo ? null : THEMES.find((item) => item.id === theme)?.values;
  const count = mazo ? catalog?.cards.length : values?.length;
  if (!count || !LAYOUTS.some((item) => item.id === layout) || !Number.isInteger(pairs) || pairs < PAIRS[0] || pairs > Math.min(PAIRS[1], count)) throw Error('Ese tablero no es válido.');
  const picks = mazo ? shuffle([...catalog.cards]).slice(0, pairs) : null;
  const chosen = mazo ? picks.map((_, i) => `#${i}`) : shuffle([...values]).slice(0, pairs);
  Object.assign(s, { pairs, theme, layout, catalog, deck: picks, cards: shuffle([...chosen, ...chosen]).map((value, index) => ({ index, value, open: false, found: false, removed: false })), attempts: 0, first: null, mismatch: [], started: false, finished: false, winner: null, hand: (s.hand || 0) + 1 });
  const active = s.players.find((p) => !s.out.includes(p.id));
  if (active && s.out.includes(s.turn)) s.turn = active.id;
  for (const player of s.players) player.pairs = 0;
}
export function init(players, free = true, previous) {
  validatePlayers(players); const s = { game: 'pairs', free: Boolean(free), players: players.map((p) => ({ id: p.id, name: p.name, pairs: 0, score: 0 })), turn: players[0].id, out: [], catalog: previous?.catalog ?? null, deck: null, message: free ? 'Modo libre: voltea, oculta, retira cartas o ajusta puntos.' : 'Encuentra dos cartas iguales.' };
  const count = s.catalog ? s.catalog.cards.length : PAIRS[1];
  setup(s, Math.min(previous?.pairs ?? 8, count), s.catalog ? 'mazo' : (previous?.theme ?? 'figuras'), previous?.layout ?? 'cuadro'); return s;
}
export function action(s, id, a, players) {
  validatePlayers(players || s.players); if (!s.players.some((p) => p.id === id)) throw Error('Jugador no válido.'); if (!a || typeof a.type !== 'string') throw Error('Acción no válida.');
  if (a.type === 'setup') {
    if (!s.free && !s.finished && s.started) throw Error('Termina la partida para cambiar el tablero.');
    setup(s, a.pairs, a.theme, a.layout, a.deck); s.message = `Mesa de ${a.pairs} parejas.`; return s;
  }
  if (s.free) {
    if (a.type === 'flip') { const card = cardAt(s, a.index); card.open = !card.open; s.message = card.open ? 'Carta descubierta.' : 'Carta oculta.'; return s; }
    if (a.type === 'hide') {
      const indices = Array.isArray(a.indices) ? a.indices : (a.index === undefined ? s.cards.filter((card) => !card.removed).map((c) => c.index) : [a.index]);
      const cards = indices.map((index) => cardAt(s, index));
      for (const card of cards) card.open = false;
      s.message = 'Cartas ocultas.'; return s;
    }
    if (a.type === 'remove') { const card = cardAt(s, a.index); card.open = false; card.removed = true; s.message = 'Carta retirada.'; return s; }
    if (a.type === 'score') { const target = a.playerId ?? a.target ?? id; const player = s.players.find((p) => p.id === target); if (!player || !Number.isInteger(a.delta)) throw Error('Puntuación no válida.'); player.score += a.delta; s.message = `Puntuación de ${player.name} actualizada.`; return s; }
    throw Error('Acción libre no válida.');
  }
  if (s.finished) throw Error('La partida ya terminó.'); if (s.turn !== id) throw Error('No es tu turno.');
  if (a.type === 'continue') { if (!s.mismatch.length) throw Error('No hay una pareja que ocultar.'); for (const index of s.mismatch) s.cards[index].open = false; s.mismatch = []; s.turn = next(s); s.message = 'Nuevo turno.'; return s; }
  if (s.mismatch.length) throw Error('Pulsa continuar antes de voltear otra carta.');
  if (a.type !== 'flip') throw Error('Acción no válida.'); const card = cardAt(s, a.index); if (card.open || card.found) throw Error('Carta no válida.'); card.open = true;
  s.started = true;
  if (s.first === null) { s.first = a.index; s.message = 'Elige la segunda carta.'; return s; }
  if (s.players.length === 1) s.attempts += 1;
  const first = s.cards[s.first]; if (first.value === card.value) { first.found = card.found = true; s.first = null; s.players.find((p) => p.id === id).pairs += 1; s.message = '¡Pareja encontrada! Sigue jugando.'; if (s.cards.filter((c) => !c.removed).every((c) => c.found)) { s.finished = true; const left = s.players.filter((p) => !s.out.includes(p.id)); const best = Math.max(...left.map((p) => p.pairs)); s.winner = left.filter((p) => p.pairs === best).map((p) => p.id); s.message = '¡Se terminaron las cartas!'; } } else { s.mismatch = [s.first, a.index]; s.first = null; s.message = 'No coinciden. Pulsa continuar para pasar el turno.'; } return s;
}
/** En modo guiado, quien se retira deja su turno; si queda una sola persona, gana. */
export function retire(s, id) {
  if (s.free || s.out.includes(id)) return; s.out.push(id);
  if (s.finished) return;
  const clearPending = () => {
    for (const index of [...s.mismatch, ...(s.first === null ? [] : [s.first])]) s.cards[index].open = false;
    s.mismatch = []; s.first = null;
  };
  const left = s.players.filter((p) => !s.out.includes(p.id));
  if (left.length < 2) { clearPending(); s.finished = true; s.winner = left.map((p) => p.id); s.message = 'Los demás pasaron a mirar.'; return; }
  if (s.turn !== id) return;
  clearPending();
  s.turn = next(s);
}
/** Con catálogo: el mazo en juego va completo (solo cartas repartidas); el catálogo, solo nombre y tamaño. */
/** Abre id. */
export function first(s, id) { s.turn = id; }
export function view(s, id) { return { ...s, you: id, catalog: s.catalog && { name: s.catalog.name, size: s.catalog.cards.length }, cards: s.cards.map((c) => ({ index: c.index, value: c.removed || (!c.open && !c.found) ? null : c.value, open: c.open, found: c.found, removed: c.removed })), players: s.players.map((p) => ({ ...p })) }; }
