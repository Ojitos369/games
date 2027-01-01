const COLORS = ['rojo', 'amarillo', 'verde', 'azul'];
const SAFE_ID = /^[a-zA-Z0-9_-]{1,64}$/;
const clone = value => JSON.parse(JSON.stringify(value));
const playerOf = (players, id) => players.find(player => player.id === id);
const nextIndex = (s, players, step = 1) => { // salta a quienes pasaron a mirar
  if (players.every(player => s.out?.includes(player.id))) return s.turn;
  let index = s.turn;
  for (let i = 0; i < step; i += 1) do index = (index + s.direction + players.length) % players.length; while (s.out?.includes(players[index].id));
  return index;
};
const cardLabel = card => card.kind === 'number' ? `${card.value} ${card.color}` : ({ roba2: 'roba dos', salta: 'salta turno', cambia: 'elige color' }[card.kind]);

function buildDeck() {
  const deck = []; let serial = 0;
  for (const color of COLORS) {
    for (let value = 1; value <= 9; value += 1) for (let copy = 0; copy < 2; copy += 1) deck.push({ id: `c${serial++}`, color, value, kind: 'number', label: cardLabel({ color, value, kind: 'number' }) });
    for (const kind of ['roba2', 'salta']) deck.push({ id: `c${serial++}`, color, kind, label: cardLabel({ color, kind }) });
  }
  for (let copy = 0; copy < 4; copy += 1) deck.push({ id: `c${serial++}`, color: null, kind: 'cambia', label: cardLabel({ kind: 'cambia' }) });
  return deck;
}
function shuffle(cards) { for (let i = cards.length - 1; i > 0; i -= 1) { const j = Math.floor(Math.random() * (i + 1)); [cards[i], cards[j]] = [cards[j], cards[i]]; } return cards; }
function draw(s, amount = 1) {
  const result = [];
  for (let i = 0; i < amount; i += 1) {
    if (!s.deck.length) { if (s.discard.length <= 1) break; const top = s.discard.pop(); s.deck = shuffle(s.discard.splice(0)); s.discard = [top]; }
    if (s.deck.length) result.push(s.deck.pop());
  }
  return result;
}
function requirePlayer(s, players, id, type) {
  if (!playerOf(players, id)) throw new Error('Ese usuario no está en la sala.');
  if (s.winner && type !== 'undo') throw new Error('La partida ya terminó.');
  if (!s.free && players[s.turn]?.id !== id) throw new Error('No es tu turno.');
  if (!s.free && s.pending && type !== 'effect') throw new Error('Resuelve primero el efecto de la carta.');
}
function advance(s, players, extra = 1) { s.turn = nextIndex(s, players, extra); }
function remember(s) {
  s.undo.push(clone({ deck: s.deck, discard: s.discard, hands: s.hands, turn: s.turn, direction: s.direction, color: s.color, value: s.value, pending: s.pending, winner: s.winner, status: s.status, message: s.message }));
  if (s.undo.length > 20) s.undo.shift();
}

export function init(players, free = true) {
  if (!Array.isArray(players) || players.length < 1 || players.length > 8) throw new Error('La sala debe tener entre 1 y 8 jugadores.');
  if (players.some(player => !player || typeof player.id !== 'string' || !SAFE_ID.test(player.id) || typeof player.name !== 'string' || !player.name.trim())) throw new Error('Los jugadores necesitan un id seguro y un nombre.');
  const deck = shuffle(buildDeck()); const hands = Object.fromEntries(players.map(player => [player.id, []]));
  for (let round = 0; round < 7; round += 1) for (const player of players) hands[player.id].push(deck.pop());
  let first = deck.pop(); while (first.kind === 'cambia') { deck.unshift(first); first = deck.pop(); }
  return { free: Boolean(free), status: 'jugando', deck, discard: [first], hands, turn: 0, direction: 1, color: first.color, value: first.value ?? null, pending: null, winner: null, message: `Empieza ${players[0].name}.`, history: [`Se descubrió ${first.label}.`], undo: [] };
}

/** Quien avisó «¡Uno!» pierde el aviso en cuanto su mano vuelve a crecer. */
export function action(s, id, a, players) {
  const before = Object.fromEntries(Object.entries(s.hands).map(([key, cards]) => [key, cards.length]));
  move(s, id, a, players);
  if (s.free) { // gana quien se queda sin cartas, ya resuelto el efecto de la última; deshacer lo revierte
    const empty = s.pending ? null : players.find(player => !s.out?.includes(player.id) && !s.hands[player.id].length);
    s.winner = empty?.id ?? null; s.status = empty ? 'terminada' : 'jugando';
  }
  s.uno = (s.uno || []).filter(key => s.hands[key].length <= before[key]);
  return s;
}
function move(s, id, a, players) {
  if (!a || typeof a.type !== 'string') throw new Error('Acción inválida.');
  if (a.type === 'uno' || a.type === 'catch') { // valen fuera de turno
    const caller = playerOf(players, id); if (!caller) throw new Error('Ese usuario no está en la sala.');
    if (s.winner) throw new Error('La partida ya terminó.');
    if (a.type === 'uno') {
      if (![1, 2].includes(s.hands[id]?.length)) throw new Error('Di «¡Uno!» cuando te queden una o dos cartas.');
      if (!s.uno?.includes(id)) { s.uno = [...(s.uno || []), id]; s.message = `${caller.name} dijo ¡Uno!`; s.history.push(s.message); }
      return s;
    }
    const target = playerOf(players, a.playerId);
    if (!target || target === caller || s.out?.includes(target.id) || s.hands[target.id].length !== 1) throw new Error('Solo puede comer quien tiene una carta.');
    if (s.uno?.includes(target.id)) throw new Error(`${target.name} sí dijo ¡Uno!`);
    remember(s); const cards = draw(s, 2);
    if (!cards.length) { s.undo.pop(); throw new Error('No quedan cartas para robar.'); }
    s.hands[target.id].push(...cards); s.message = `${target.name} no dijo ¡Uno! y come ${cards.length}.`; s.history.push(s.message); return s;
  }
  requirePlayer(s, players, id, a.type); const hand = s.hands[id]; const player = playerOf(players, id);
  if (!hand) throw new Error('Tu mano no está disponible.');
  if (a.type === 'undo') {
    if (!s.free || !s.undo.length) throw new Error('No hay ningún movimiento para deshacer.');
    const previous = s.undo.pop(); Object.assign(s, clone(previous)); if (s.out?.includes(players[s.turn].id)) advance(s, players); s.message = `${player.name} deshizo el último movimiento.`; s.history.push(s.message); return s;
  }
  remember(s);
  if (a.type === 'pass') { s.turn = players.indexOf(player); s.pending = null; s.message = `${player.name} pasó.`; s.history.push(s.message); advance(s, players); return s; }
  if (a.type === 'draw') {
    const amount = a.amount === undefined ? 1 : Number(a.amount);
    if (!Number.isInteger(amount) || amount < 1 || amount > 52) { s.undo.pop(); throw new Error('La cantidad debe ser un número entre 1 y 52.'); }
    const cards = draw(s, amount); if (!cards.length) { s.undo.pop(); throw new Error('No quedan cartas para robar.'); }
    hand.push(...cards); s.message = `${player.name} robó ${cards.length} carta${cards.length === 1 ? '' : 's'}.`; s.history.push(s.message); return s;
  }
  if (a.type === 'collect' || a.type === 'collect-discard') {
    if (s.discard.length <= 1) { s.undo.pop(); throw new Error('No hay descarte para recoger.'); }
    const collected = s.discard.splice(0, s.discard.length - 1); hand.push(...collected); s.message = `${player.name} recogió ${collected.length} cartas del descarte.`; s.history.push(s.message); return s;
  }
  if (a.type === 'reshuffle') {
    if (s.discard.length <= 1) { s.undo.pop(); throw new Error('No hay descarte para revolver.'); }
    s.deck = shuffle([...s.deck, ...s.discard.splice(0, s.discard.length - 1)]); s.message = `${player.name} revolvió el descarte en la pila.`; s.history.push(s.message); return s;
  }
  if (a.type === 'play') {
    const card = hand.find(item => item.id === a.cardId);
    if (!card) { s.undo.pop(); throw new Error('No tienes esa carta.'); }
    if (!s.free && !(card.kind === 'cambia' || card.color === s.color || (card.kind === 'number' && card.value === s.value))) { s.undo.pop(); throw new Error('Esa carta no coincide con el color o valor activo.'); }
    s.pending = null; s.turn = players.indexOf(player); hand.splice(hand.indexOf(card), 1); s.discard.push(card); s.message = `${player.name} jugó ${card.label}.`; s.history.push(s.message);
    if (card.kind === 'cambia') s.pending = { kind: 'color', cardId: card.id }; else if (card.kind === 'roba2') s.pending = { kind: 'roba2', cardId: card.id }; else if (card.kind === 'salta') s.pending = { kind: 'salta', cardId: card.id }; else { s.color = card.color; s.value = card.value; }
    if (!hand.length && card.kind !== 'roba2') { s.pending = null; if (card.color) { s.color = card.color; s.value = card.value ?? null; } } // última carta: ya no hay color que elegir ni turno que saltar
    if (s.free) advance(s, players); else if (!hand.length && !s.pending) { s.winner = id; s.status = 'terminada'; } else if (!s.pending) advance(s, players);
    return s;
  }
  if (a.type === 'effect') {
    if (!s.pending) { s.undo.pop(); throw new Error('No hay efecto pendiente.'); }
    const effect = s.pending.kind;
    if (effect === 'color') { if (!COLORS.includes(a.color)) { s.undo.pop(); throw new Error('Elige un color válido.'); } s.color = a.color; s.value = null; s.message += ` Color elegido: ${a.color}.`; }
    else if (effect === 'roba2') { const target = s.free ? s.turn : nextIndex(s, players); const cards = draw(s, 2); s.hands[players[target].id].push(...cards); s.message += ` ${players[target].name} roba ${cards.length}.`; s.color = s.discard.at(-1).color; s.value = null; if (!s.free) advance(s, players, 2); }
    else { s.color = s.discard.at(-1).color; s.value = null; if (!s.free) advance(s, players, 2); }
    s.pending = null; if (!s.free && !hand.length) {s.winner=id; s.status='terminada';} s.history.push(s.message); if (s.free !== (effect === 'color')) advance(s, players); return s;
  }
  throw new Error('Tipo de acción desconocido.');
}

/** id deja de jugar y se queda mirando. */
export function retire(s, id, players) {
  s.out = [...(s.out || []), id]; if (s.winner) return;
  s.message = `${playerOf(players, id).name} pasó a mirar.`; s.history.push(s.message);
  if (players[s.turn]?.id === id) { if (!s.free) s.pending = null; advance(s, players); }
  const left = players.filter(player => !s.out.includes(player.id));
  if (!s.free && left.length === 1) { s.winner = left[0].id; s.status = 'terminada'; s.pending = null; }
}

export function view(s, id) {
  return { uno: [...(s.uno || [])], free: s.free, status: s.status, turn: s.turn, direction: s.direction, color: s.color, value: s.value, pending: clone(s.pending), winner: s.winner, message: s.message, canUndo: s.free && s.undo.length > 0, deckCount: s.deck.length, discardCount: Math.max(0, s.discard.length - 1), discardTop: clone(s.discard.at(-1)), hand: clone(s.hands[id] ?? []), hands: Object.fromEntries(Object.entries(s.hands).map(([playerId, cards]) => [playerId, cards.length])), history: s.history.slice(-8) };
}
