import { randomInt } from 'node:crypto';

const MAX_CARDS = 24;
const MAX_IMAGE = 80_000;
const DEFAULT_CARDS = [
  ['Lola', '🌼'], ['Bruno', '🧢'], ['Mina', '🦊'], ['Teo', '🎈'],
  ['Nora', '🌙'], ['Paco', '🍀'], ['Vera', '⭐'], ['Simón', '🎒'],
];
const originalImages = new Set(DEFAULT_CARDS.map(([, image]) => image));
const makeDeck = () => DEFAULT_CARDS.map(([name, image], i) => ({ id: `original-${i + 1}`, name, image }));
const cardView = ({ id, name, image }) => ({ id, name, image });
const cleanText = (value, max) => typeof value === 'string'
  ? value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max) : '';
const validImage = (image) => typeof image === 'string' && (originalImages.has(image) ||
  (image.length <= MAX_IMAGE && /^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(image)));
const requirePlayer = (players, id) => {
  if (!players.some(p => p.id === id)) throw new Error('No estás en esta sala.');
};
const addLog = (s, by, text) => {
  s.log.unshift({ by: cleanText(by, 40), text: cleanText(text, 180) });
  s.log.length = Math.min(s.log.length, 12);
};
const rivalOf = (s, id) => {
  const i = s.order.indexOf(id);
  return i < 0 || s.order.length < 2 ? null : s.order[(i + 1) % s.order.length];
};
const advance = (s) => {
  s.turn = rivalOf(s, s.turn);
  s.question = null;
};
function startRound(s, players) {
  if (players.length < 2) throw new Error('Se necesitan al menos dos jugadores.');
  if (s.deck.length < players.length) throw new Error('Se necesita un personaje distinto por jugador.');
  const cards = [...s.deck];
  for (let i = cards.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  s.order = players.map(p => p.id);
  s.names = Object.fromEntries(players.map(p => [p.id, cleanText(p.name, 40)]));
  s.secret = Object.fromEntries(s.order.map((id, i) => [id, cards[i].id]));
  s.discarded = {};
  s.question = null;
  s.winner = null;
  s.turn = s.order[0];
  s.phase = 'playing';
  s.log = [];
  addLog(s, 'Mesa', `Comenzó la ronda ${s.round}.`);
}
export function init(players) {
  return { phase: 'config', host: players[0]?.id ?? null, deck: makeDeck(),
    secret: {}, discarded: {}, order: [], names: {}, turn: null, round: 1,
    question: null, log: [], winner: null };
}
export function action(s, id, a = {}, players) {
  requirePlayer(players, id);
  const me = players.find(p => p.id === id);
  if (a.type === 'deck') {
    if (id !== s.host || s.phase !== 'config') throw new Error('Solo quien creó la sala puede preparar el mazo.');
    if (!Array.isArray(a.cards) || a.cards.length < 2 || a.cards.length > MAX_CARDS)
      throw new Error('El mazo debe tener entre 2 y 24 personajes.');
    const names = new Set();
    const deck = a.cards.map((card, i) => {
      const name = cleanText(card?.name, 40);
      const key = name.toLocaleLowerCase('es');
      if (!name || names.has(key)) throw new Error('Cada personaje necesita un nombre distinto.');
      if (!validImage(card?.image)) throw new Error('Cada foto debe ser JPEG comprimido o un avatar original.');
      names.add(key);
      return { id: `card-${i + 1}`, name, image: card.image };
    });
    s.deck = deck;
    addLog(s, me.name, 'Actualizó el mazo.');
    return;
  }
  if (a.type === 'begin' || a.type === 'start' || a.type === 'next') {
    if (id !== s.host) throw new Error('Solo quien creó la sala puede iniciar la ronda.');
    if ((a.type !== 'next' && s.phase !== 'config') || (a.type === 'next' && s.phase !== 'won'))
      throw new Error('No se puede iniciar la ronda ahora.');
    startRound(s, players);
    if (a.type === 'next') {
      s.round++;
      s.log = [];
      addLog(s, 'Mesa', `Comenzó la ronda ${s.round}.`);
    }
    return;
  }
  if (s.phase !== 'playing' || !s.order.includes(id)) throw new Error('No participas en esta ronda.');
  if (s.order.some(p => !players.some(q => q.id === p)))
    throw new Error('Un jugador salió. Reinicien la partida desde la sala.');
  if (a.type === 'discard') {
    if (!s.deck.some(c => c.id === a.cardId)) throw new Error('El personaje no existe.');
    const list = new Set(s.discarded[id] ?? []);
    list.has(a.cardId) ? list.delete(a.cardId) : list.add(a.cardId);
    s.discarded[id] = [...list];
    return;
  }
  if (a.type === 'answer') {
    if (!s.question || s.question.to !== id) throw new Error('Solo el rival señalado puede responder.');
    const answer = cleanText(a.answer, 12);
    if (!['Sí', 'No', 'Tal vez'].includes(answer)) throw new Error('Responde Sí, No o Tal vez.');
    addLog(s, me.name, `${answer} a: ${s.question.text}`);
    advance(s);
    return;
  }
  if (s.turn !== id) throw new Error('Espera tu turno.');
  if (s.question) throw new Error('Espera la respuesta del rival.');
  const rival = rivalOf(s, id);
  if (!rival) throw new Error('No hay rival disponible.');
  if (a.type === 'ask') {
    const text = cleanText(a.text, 120);
    if (text.length < 3) throw new Error('Escribe una pregunta de 3 a 120 caracteres.');
    s.question = { by: id, to: rival, text };
    addLog(s, me.name, `Pregunta a ${s.names[rival]}: ${text}`);
    return;
  }
  if (a.type === 'guess') {
    const card = s.deck.find(c => c.id === a.cardId);
    if (!card) throw new Error('Elige un personaje válido.');
    if (s.secret[rival] === card.id) {
      s.phase = 'won';
      s.winner = { id, name: cleanText(me.name, 40), card: cardView(card), rival };
      addLog(s, 'Mesa', `${me.name} acertó el personaje de ${s.names[rival]}.`);
    } else {
      addLog(s, me.name, `Falló al adivinar el personaje de ${s.names[rival]}.`);
      advance(s);
    }
    return;
  }
  throw new Error('Acción desconocida.');
}
export function view(s, id) {
  const rival = rivalOf(s, id);
  return { phase: s.phase, host: s.host, round: s.round, turn: s.turn, winner: s.winner,
    deck: s.deck.map(cardView), secret: s.secret[id] ?? null,
    rival, rivalName: s.names[rival] ?? null, discarded: [...(s.discarded[id] ?? [])],
    question: s.question, log: s.log.map(entry => ({ ...entry })) };
}
