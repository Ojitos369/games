import { randomInt } from 'node:crypto';

const MAX_CARDS = 24;
const MAX_IMAGE = 80_000;
const DEFAULT_CARDS = [
  ['Lola', '🌼'], ['Bruno', '🧢'], ['Mina', '🦊'], ['Teo', '🎈'],
  ['Nora', '🌙'], ['Paco', '🍀'], ['Vera', '⭐'], ['Simón', '🎒'],
];
const originalImages = new Set(DEFAULT_CARDS.map(([, image]) => image));
const makeDeck = () => DEFAULT_CARDS.map(([name, image], i) => ({ id: `original-${i + 1}`, name, image }));
const cleanText = (value, max) => typeof value === 'string'
  ? value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max) : '';
const validImage = (image) => typeof image === 'string' && (originalImages.has(image)
  || (image.length <= MAX_IMAGE && /^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(image)));
const cardView = ({ id, name, image }) => ({ id, name, image });
const requirePlayer = (players, id) => {
  if (!Array.isArray(players) || !players.some((p) => p.id === id)) throw new Error('No estás en esta sala.');
};
const addLog = (s, by, text) => {
  s.log.unshift({ by: cleanText(by, 40), text: cleanText(text, 180) });
  s.log.length = Math.min(s.log.length, 20);
};
const rivalOf = (s, id) => {
  const index = s.order.indexOf(id);
  return index < 0 || s.order.length < 2 ? null : s.order[(index + 1) % s.order.length];
};
const chooseRival = (s, id, rivalId) => {
  const rival = s.free ? rivalId : rivalOf(s, id);
  if (!rival || rival === id || !s.order.includes(rival)) throw new Error('Elige un rival de la sala.');
  return rival;
};
const nextTurn = (s) => { s.turn = rivalOf(s, s.turn); };

function startRound(s, players) {
  if (players.length < 2) throw new Error('Se necesitan al menos dos jugadores.');
  if (s.deck.length < players.length) throw new Error('Se necesita un personaje distinto por jugador.');
  const cards = [...s.deck];
  for (let i = cards.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  s.order = players.map((p) => p.id);
  s.seats = [...s.order];
  s.names = Object.fromEntries(players.map((p) => [p.id, cleanText(p.name, 40)]));
  s.secret = s.free ? {} : Object.fromEntries(s.order.map((id, i) => [id, cards[i].id]));
  s.discarded = {};
  s.questions = [];
  s.winner = null;
  s.lastGuess = null;
  s.turn = s.order[0];
  s.phase = 'playing';
  s.log = [];
  addLog(s, 'Mesa', `Comenzó la ronda ${s.round}.`);
}

export function init(players, free = true) {
  if (!Array.isArray(players) || players.length < 1) throw new Error('La sala necesita un usuario.');
  return { phase: 'config', free: Boolean(free), host: players[0]?.id ?? null, deck: makeDeck(),
    secret: {}, discarded: {}, order: [], names: {}, turn: null, round: 1,
    questions: [], log: [], winner: null, lastGuess: null };
}

export function action(s, id, a = {}, players) {
  requirePlayer(players, id);
  if (!a || typeof a.type !== 'string') throw new Error('Acción no válida.');
  const me = players.find((p) => p.id === id);
  if (a.type === 'deck') {
    if (id !== s.host || s.phase !== 'config') throw new Error('Solo quien creó la sala puede preparar el mazo.');
    if (!Array.isArray(a.cards) || a.cards.length < 2 || a.cards.length > MAX_CARDS) throw new Error('El mazo debe tener entre 2 y 24 personajes.');
    const names = new Set();
    s.deck = a.cards.map((card, i) => {
      const name = cleanText(card?.name, 40); const key = name.toLocaleLowerCase('es');
      if (!name || names.has(key)) throw new Error('Cada personaje necesita un nombre distinto.');
      if (!validImage(card?.image)) throw new Error('Cada foto debe ser JPEG comprimido o un avatar original.');
      names.add(key); return { id: `card-${i + 1}`, name, image: card.image };
    });
    addLog(s, me.name, 'Actualizó el mazo.'); return s;
  }
  if (a.type === 'begin' || a.type === 'start' || a.type === 'next') {
    if (id !== s.host) throw new Error('Solo quien creó la sala puede iniciar la ronda.');
    const allowed = a.type === 'next' ? s.phase === 'playing' || s.phase === 'won' : s.phase === 'config';
    if (!allowed) throw new Error('No se puede iniciar la ronda ahora.');
    if (a.type === 'next') s.round += 1; startRound(s, players); return s;
  }
  if (s.phase !== 'playing' || !s.order.includes(id)) throw new Error('No participas en esta ronda.');
  if (s.order.some((playerId) => !players.some((p) => p.id === playerId))) throw new Error('Un jugador salió. Reinicien la partida desde la sala.');
  if (a.type === 'choose-secret') {
    if (!s.free) throw new Error('En el modo guiado el personaje secreto se asigna automáticamente.');
    if (!s.deck.some((card) => card.id === a.cardId)) throw new Error('Elige un personaje válido.');
    s.secret[id] = a.cardId; addLog(s, me.name, 'Eligió su personaje secreto.'); return s;
  }
  if (a.type === 'discard') {
    if (!s.deck.some((card) => card.id === a.cardId)) throw new Error('El personaje no existe.');
    const list = new Set(s.discarded[id] ?? []); list.has(a.cardId) ? list.delete(a.cardId) : list.add(a.cardId);
    s.discarded[id] = [...list]; return s;
  }
  if (a.type === 'answer') {
    const question = s.questions.find((item) => item.id === a.questionId && item.to === id && !item.answer);
    if (!question) throw new Error('Esa pregunta ya no está pendiente.');
    const answer = cleanText(a.answer, 12); if (!['Sí', 'No', 'Tal vez'].includes(answer)) throw new Error('Responde Sí, No o Tal vez.');
    question.answer = answer; addLog(s, me.name, `${answer} a: ${question.text}`);
    if (!s.free) { nextTurn(s); s.questions = s.questions.filter((item) => item.id !== question.id); } return s;
  }
  if (a.type === 'ask') {
    if (!s.free && (s.turn !== id || s.questions.some((item) => !item.answer))) throw new Error('Espera tu turno o la respuesta del rival.');
    const text = cleanText(a.text, 120); if (text.length < 3) throw new Error('Escribe una pregunta de 3 a 120 caracteres.');
    const rival = chooseRival(s, id, a.rivalId);
    s.questions = s.questions.filter(q => !q.answer); if(s.questions.length >= 64) throw Error('Respondan las preguntas pendientes.');
    s.questions.unshift({ id: `q-${Date.now()}-${randomInt(100000)}`, by: id, to: rival, text, answer: null });
    addLog(s, me.name, `Pregunta a ${s.names[rival]}: ${text}`); return s;
  }
  if (a.type === 'guess') {
    if (!s.free && (s.turn !== id || s.questions.some((item) => !item.answer))) throw new Error('Espera tu turno o la respuesta del rival.');
    const card = s.deck.find((item) => item.id === a.cardId); if (!card) throw new Error('Elige un personaje válido.');
    const rival = chooseRival(s, id, a.rivalId); const correct = s.secret[rival] === card.id;
    s.lastGuess = { by: id, rival, card: cardView(card), correct }; addLog(s, me.name, `${correct ? 'Acertó' : 'Falló'} el personaje de ${s.names[rival]}.`);
    if (correct && !s.free) { s.phase = 'won'; s.winner = { id, name: cleanText(me.name, 40), card: cardView(card), rival }; } else if (!s.free) nextTurn(s); return s;
  }
  throw new Error('Acción desconocida.');
}

/** Mientras se prepara el mazo todavía se puede entrar. */
export const join = (s) => s.phase === 'config';
/** id deja de jugar y se queda mirando. */
export function retire(s, id) {
  if (s.phase !== 'playing') return;
  if (s.turn === id) nextTurn(s);
  s.order = s.order.filter((playerId) => playerId !== id);
  s.questions = s.questions.filter((item) => item.by !== id && item.to !== id);
  addLog(s, s.names[id], 'Pasó a mirar.');
  if (!s.free && s.order.length === 1) {
    const [last] = s.order; s.phase = 'won';
    s.winner = { id: last, name: s.names[last], card: cardView(s.deck.find((card) => card.id === s.secret[id])), rival: id };
  }
}

export function view(s, id) {
  const pending = s.questions.filter((item) => item.to === id && !item.answer);
  const visibleQuestion = s.free ? pending[0] : s.questions.find((item) => !item.answer);
  const rival = s.free ? null : rivalOf(s, id);
  return { phase: s.phase, free: s.free, host: s.host, round: s.round, turn: s.turn, winner: s.winner, lastGuess: s.lastGuess,
    deck: s.deck.map(cardView), secret: s.secret[id] ?? null, rival, rivalName: s.names[rival] ?? null,
    players: (s.seats ?? s.order).map((playerId) => ({ id: playerId, name: s.names[playerId] })), discarded: [...(s.discarded[id] ?? [])],
    question: visibleQuestion ?? null, questions: pending.map((item) => ({ id: item.id, by: item.by, to: item.to, text: item.text })),
    log: s.log.map((entry) => ({ ...entry })) };
}
