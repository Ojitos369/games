const MAX_CARDS = 24;
const MAX_IMAGE = 80_000;
const DEFAULT_CARDS = [
  ['Lola', '🌼'], ['Bruno', '🧢'], ['Mina', '🦊'], ['Teo', '🎈'],
  ['Nora', '🌙'], ['Paco', '🍀'], ['Vera', '⭐'], ['Simón', '🎒'],
];

const clean = (value, fallback = '') => String(value ?? fallback).trim().slice(0, 80);
const playerOf = (players, id) => players.find((player) => player.id === id);
const ensurePlayer = (players, id) => {
  if (!id || !playerOf(players, id)) throw new Error('No estás en esta sala.');
};
const publicCard = (card) => ({ id: card.id, name: card.name, image: card.image });
const makeDefaultDeck = () => DEFAULT_CARDS.map(([name, image], index) => ({
  id: `original-${index + 1}`, name, image, original: true,
}));
const validImage = (image, original = false) => typeof image === 'string' && ((original && image.length <= 8) || (image.startsWith('data:image/jpeg') && image.length <= MAX_IMAGE));

export function init(players) {
  const first = players[0]?.id ?? null;
  return {
    phase: 'config',
    host: first,
    deck: makeDefaultDeck(),
    secret: {},
    discarded: {},
    turn: first,
    round: 1,
    question: null,
    log: [],
    winner: null,
  };
}

export function action(s, id, a = {}, players) {
  ensurePlayer(players, id);
  const type = clean(a.type);
  const me = playerOf(players, id);
  if (type === 'deck') {
    if (id !== s.host || s.phase !== 'config') throw new Error('Solo quien creó la sala puede preparar el mazo.');
    if (!Array.isArray(a.cards) || a.cards.length < 2 || a.cards.length > MAX_CARDS) throw new Error(`El mazo debe tener entre 2 y ${MAX_CARDS} personajes.`);
    const seen = new Set();
    s.deck = a.cards.map((card, index) => {
      const name = clean(card?.name, `Personaje ${index + 1}`) || `Personaje ${index + 1}`;
      const image = clean(card?.image);
      if (!validImage(image, Boolean(card?.original))) throw new Error('Cada foto debe ser JPEG comprimido de 128 px o usar un avatar original.');
      const cardId = `custom-${index + 1}-${name.toLowerCase().replace(/[^a-z0-9áéíóúñ]+/gi, '-').slice(0, 24)}`;
      if (seen.has(cardId)) throw new Error('Los nombres del mazo deben ser distintos.');
      seen.add(cardId);
      return { id: cardId, name, image, original: false };
    });
    s.log = [{ by: me.name, text: `Mazo preparado con ${s.deck.length} personajes.` }];
    return;
  }
  if (type === 'start') {
    if (id !== s.host) throw new Error('Solo quien creó la sala puede iniciar la partida.');
    if (s.deck.length < 2) throw new Error('Carga al menos dos personajes.');
    s.phase = 'playing';
    s.winner = null;
    s.round = 1;
    s.turn = players[0]?.id ?? id;
    s.question = null;
    s.discarded = {};
    s.secret = Object.fromEntries(players.map((player) => [player.id, s.deck[Math.floor(Math.random() * s.deck.length)].id]));
    s.log = [{ by: 'Mesa', text: 'La partida comenzó. Cada jugador tiene un personaje secreto.' }];
    return;
  }
  if (s.phase !== 'playing') throw new Error('Primero prepara e inicia la partida.');
  if (type === 'discard') {
    const cardId = clean(a.cardId);
    if (!s.deck.some((card) => card.id === cardId)) throw new Error('Ese personaje no existe en el mazo.');
    const list = new Set(s.discarded[id] ?? []);
    list.has(cardId) ? list.delete(cardId) : list.add(cardId);
    s.discarded[id] = [...list];
    return;
  }
  if (type === 'ask') {
    if (s.turn !== id) throw new Error('Espera tu turno para preguntar.');
    const text = clean(a.text);
    if (text.length < 3) throw new Error('Escribe una pregunta breve.');
    s.question = { by: id, byName: me.name, text, answer: null };
    s.log.unshift({ by: me.name, text: `Pregunta: ${text}` });
    return;
  }
  if (type === 'answer') {
    if (!s.question) throw new Error('No hay una pregunta pendiente.');
    if (s.question.by === id) throw new Error('Otro jugador debe responder tu pregunta.');
    const answer = clean(a.answer);
    if (!['sí', 'si', 'no', 'tal vez'].includes(answer.toLowerCase())) throw new Error('Responde Sí, No o Tal vez.');
    s.question.answer = answer;
    s.log.unshift({ by: me.name, text: `${answer} a: ${s.question.text}` });
    return;
  }
  if (type === 'guess') {
    if (s.turn !== id) throw new Error('Solo puedes adivinar en tu turno.');
    const cardId = clean(a.cardId);
    const card = s.deck.find((item) => item.id === cardId);
    if (!card) throw new Error('Elige un personaje válido.');
    if (s.secret[id] === cardId) {
      s.phase = 'won';
      s.winner = { id, name: me.name, card: publicCard(card) };
      s.log.unshift({ by: 'Mesa', text: `${me.name} encontró al personaje secreto.` });
    } else {
      s.log.unshift({ by: 'Mesa', text: `${me.name} falló su intento y queda fuera de esta ronda.` });
      s.discarded[id] = s.deck.map((item) => item.id);
      s.turn = players[(players.findIndex((player) => player.id === id) + 1) % players.length]?.id ?? id;
      s.question = null;
    }
    return;
  }
  if (type === 'next') {
    if (s.phase !== 'won') throw new Error('La ronda aún no termina.');
    if (id !== s.host) throw new Error('Solo quien creó la sala puede comenzar otra ronda.');
    s.phase = 'playing'; s.round += 1; s.winner = null; s.question = null; s.discarded = {};
    s.secret = Object.fromEntries(players.map((player) => [player.id, s.deck[Math.floor(Math.random() * s.deck.length)].id]));
    s.turn = players[0]?.id ?? id; s.log.unshift({ by: 'Mesa', text: `Ronda ${s.round}.` });
    return;
  }
  throw new Error('Acción desconocida.');
}

export function view(s, id) {
  const ownSecret = s.secret[id];
  return {
    phase: s.phase, host: s.host, round: s.round, turn: s.turn, winner: s.winner,
    deck: s.deck.map(publicCard), secret: ownSecret ? s.deck.find((card) => card.id === ownSecret)?.id ?? null : null,
    discarded: s.discarded[id] ?? [], question: s.question, log: s.log.slice(0, 12),
  };
}
