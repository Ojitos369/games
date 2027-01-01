const COLORS = ['rojo', 'naranja', 'verde', 'morado'];
const FRUITS = { rojo: 'fresa', naranja: 'naranja', verde: 'manzana', morado: 'uva' };
const SPECIALS = ['roba2', 'salta', 'cambia'];
const SAFE_ID = /^[a-zA-Z0-9_-]{1,64}$/;

const clone = value => JSON.parse(JSON.stringify(value));
const isPlayer = (players, id) => players.some(player => player.id === id);
const nextIndex = (s, players, step = 1) => (s.turn + step * s.direction + players.length * 10) % players.length;
const cardLabel = card => card.kind === 'number' ? `${FRUITS[card.color]} ${card.value}` : ({ roba2: 'roba dos', salta: 'salta turno', cambia: 'elige color' }[card.kind]);

function buildDeck() {
  const deck = [];
  let serial = 0;
  for (const color of COLORS) {
    for (let value = 1; value <= 9; value += 1) {
      for (let copy = 0; copy < 2; copy += 1) deck.push({ id: `c${serial++}`, color, value, kind: 'number', label: cardLabel({ color, value, kind: 'number' }) });
    }
    for (const kind of ['roba2', 'salta']) {
      deck.push({ id: `c${serial++}`, color, kind, label: cardLabel({ color, kind }) });
    }
  }
  for (let copy = 0; copy < 4; copy += 1) deck.push({ id: `c${serial++}`, color: null, kind: 'cambia', label: cardLabel({ kind: 'cambia' }) });
  return deck;
}

function shuffle(cards) {
  for (let i = cards.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}

function draw(s, amount = 1) {
  const result = [];
  for (let i = 0; i < amount; i += 1) {
    if (!s.deck.length) {
      if (s.discard.length <= 1) break;
      const top = s.discard.pop();
      s.deck = shuffle(s.discard.splice(0));
      s.discard = [top];
    }
    if (s.deck.length) result.push(s.deck.pop());
  }
  return result;
}

function requireTurn(s, players, id) {
  if (s.winner) throw new Error('La partida ya terminó.');
  if (!isPlayer(players, id)) throw new Error('Ese usuario no está en la sala.');
  if (players[s.turn]?.id !== id) throw new Error('No es tu turno.');
  if (s.pending) throw new Error('Resuelve primero el efecto de la carta.');
}

function canPlay(card, s) {
  return card.kind === 'cambia' || card.color === s.color || (card.kind === 'number' && card.value === s.value);
}

function advance(s, players, extra = 1) {
  s.turn = nextIndex(s, players, extra);
}

export function init(players) {
  if (!Array.isArray(players) || players.length < 1 || players.length > 8) throw new Error('La sala debe tener entre 1 y 8 jugadores.');
  if (players.some(player => !player || typeof player.id !== 'string' || !SAFE_ID.test(player.id) || typeof player.name !== 'string' || !player.name.trim())) throw new Error('Los jugadores necesitan un id seguro y un nombre.');
  const deck = shuffle(buildDeck());
  const hands = Object.fromEntries(players.map(player => [player.id, []]));
  for (let round = 0; round < 7; round += 1) for (const player of players) hands[player.id].push(deck.pop());
  let first = deck.pop();
  while (first.kind === 'cambia') { deck.unshift(first); first = deck.pop(); }
  return {
    status: 'jugando', deck, discard: [first], hands, turn: 0, direction: 1,
    color: first.color, value: first.value ?? null, pending: null, winner: null,
    message: `Empieza ${players[0].name}.`, history: [`Se descubrió ${first.label}.`]
  };
}

export function action(s, id, a, players) {
  if (!a || typeof a.type !== 'string') throw new Error('Acción inválida.');
  requireTurn(s, players, id);
  const hand = s.hands[id];
  if (a.type === 'pass') {
    s.message = `${players.find(player => player.id === id).name} pasó.`;
    s.history.push(s.message);
    advance(s, players);
    return s;
  }
  if (a.type === 'draw') {
    const cards = draw(s, 1);
    if (!cards.length) throw new Error('No quedan cartas para robar.');
    hand.push(...cards);
    s.message = `${players.find(player => player.id === id).name} robó una carta.`;
    s.history.push(s.message);
    return s;
  }
  if (a.type === 'play') {
    const card = hand.find(item => item.id === a.cardId);
    if (!card) throw new Error('No tienes esa carta.');
    if (!canPlay(card, s)) throw new Error('Esa carta no coincide con el color o valor activo.');
    hand.splice(hand.indexOf(card), 1);
    s.discard.push(card);
    s.message = `${players.find(player => player.id === id).name} jugó ${card.label}.`;
    s.history.push(s.message);
    if (!hand.length) { s.winner = id; s.status = 'terminada'; return s; }
    if (card.kind === 'cambia') { s.pending = { kind: 'color', cardId: card.id }; return s; }
    if (card.kind === 'roba2') { s.pending = { kind: 'roba2', cardId: card.id }; return s; }
    if (card.kind === 'salta') { s.pending = { kind: 'salta', cardId: card.id }; return s; }
    s.color = card.color; s.value = card.value; advance(s, players); return s;
  }
  if (a.type === 'effect') {
    if (!s.pending) throw new Error('No hay efecto pendiente.');
    const effect = s.pending.kind;
    if (effect === 'color') {
      if (!COLORS.includes(a.color)) throw new Error('Elige un color válido.');
      s.color = a.color; s.value = null; s.message += ` Color elegido: ${a.color}.`;
      s.pending = null; advance(s, players); return s;
    }
    if (effect === 'roba2') {
      const target = nextIndex(s, players);
      const cards = draw(s, 2); s.hands[players[target].id].push(...cards);
      s.message += ` ${players[target].name} roba ${cards.length}.`;
      s.pending = null; s.color = s.discard.at(-1).color; s.value = null; advance(s, players, 2); return s;
    }
    s.pending = null; s.color = s.discard.at(-1).color; s.value = null; advance(s, players, 2); return s;
  }
  throw new Error('Tipo de acción desconocido.');
}

export function view(s, id) {
  const hand = s.hands[id] ?? [];
  return {
    status: s.status, turn: s.turn, direction: s.direction, color: s.color, value: s.value,
    pending: clone(s.pending), winner: s.winner, message: s.message,
    deckCount: s.deck.length, discardTop: clone(s.discard.at(-1)), hand: clone(hand),
    hands: Object.fromEntries(Object.entries(s.hands).map(([playerId, cards]) => [playerId, playerId === id ? cards.length : cards.length])),
    history: s.history.slice(-8)
  };
}
