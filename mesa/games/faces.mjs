import { randomInt } from 'node:crypto';
import { checkDeck, cleanText, ORIGINALS } from '../public/mazos-guardados.js';

const makeDeck = () => ORIGINALS.map(([name, image], i) => ({ id: `original-${i + 1}`, name, image }));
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
/** Lo último que se preguntó o se arriesgó sobre cada persona. */
const say = (s, about, what) => { (s.said ??= {})[about] = { at: Date.now(), ...what }; };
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
  s.said = {};
  s.questions = [];
  s.winner = null;
  s.lastGuess = null;
  s.turn = s.order.includes(s.opener) ? s.opener : s.order[0]; s.opener = null;
  s.phase = 'playing';
  s.log = [];
  addLog(s, 'Mesa', `Comenzó la ronda ${s.round}.`);
}

/** previous: partida que se reinicia; conserva el mazo elegido. */
export function init(players, free = true, previous) {
  if (!Array.isArray(players) || players.length < 1) throw new Error('La sala necesita un usuario.');
  return { phase: 'config', free: Boolean(free), host: players[0]?.id ?? null, deck: previous?.deck ?? makeDeck(),
    secret: {}, discarded: {}, said: {}, order: [], names: {}, turn: null, round: 1,
    questions: [], log: [], winner: null, lastGuess: null };
}

export function action(s, id, a = {}, players) {
  requirePlayer(players, id);
  if (!a || typeof a.type !== 'string') throw new Error('Acción no válida.');
  const me = players.find((p) => p.id === id);
  if (a.type === 'deck') {
    if (id !== s.host || s.phase !== 'config') throw new Error('Solo quien creó la sala puede preparar el mazo.');
    s.deck = checkDeck(a.cards).map((card, i) => ({ id: `card-${i + 1}`, ...card }));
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
    const rival = chooseRival(s, id, a.rivalId); const mine = s.discarded[id] ??= {}; // aparte para cada rival: cada quien tiene otro personaje
    const list = new Set(mine[rival]); list.has(a.cardId) ? list.delete(a.cardId) : list.add(a.cardId);
    mine[rival] = [...list]; return s;
  }
  if (a.type === 'discards') { // de una vez: levantar todo el tablero de un rival o volver a dejarlo como estaba
    if (!Array.isArray(a.cards) || a.cards.length > s.deck.length || !a.cards.every((cardId) => s.deck.some((card) => card.id === cardId))) throw new Error('El personaje no existe.');
    (s.discarded[id] ??= {})[chooseRival(s, id, a.rivalId)] = [...new Set(a.cards)]; return s;
  }
  if (a.type === 'answer') {
    const question = s.questions.find((item) => item.id === a.questionId && item.to === id && !item.answer);
    if (!question) throw new Error('Esa pregunta ya no está pendiente.');
    const answer = cleanText(a.answer, 12); if (!['Sí', 'No', 'Tal vez', 'No sé'].includes(answer)) throw new Error('Responde Sí, No, Tal vez o No sé.');
    question.answer = answer; say(s, id, { by: question.by, text: question.text, answer }); addLog(s, me.name, `${answer} a: ${question.text}`);
    if (!s.free) { nextTurn(s); s.questions = s.questions.filter((item) => item.id !== question.id); } return s;
  }
  if (a.type === 'ask') {
    if (!s.free && (s.turn !== id || s.questions.some((item) => !item.answer))) throw new Error('Espera tu turno o la respuesta del rival.');
    const text = cleanText(a.text, 120); if (text.length < 3) throw new Error('Escribe una pregunta de 3 a 120 caracteres.');
    const rival = chooseRival(s, id, a.rivalId);
    s.questions = s.questions.filter(q => !q.answer); if(s.questions.length >= 64) throw Error('Respondan las preguntas pendientes.');
    s.questions.unshift({ id: `q-${Date.now()}-${randomInt(100000)}`, by: id, to: rival, text, answer: null }); say(s, rival, { by: id, text, answer: null });
    addLog(s, me.name, `Pregunta a ${s.names[rival]}: ${text}`); return s;
  }
  if (a.type === 'guess') {
    if (!s.free && (s.turn !== id || s.questions.some((item) => !item.answer))) throw new Error('Espera tu turno o la respuesta del rival.');
    const card = s.deck.find((item) => item.id === a.cardId); if (!card) throw new Error('Elige un personaje válido.');
    const rival = chooseRival(s, id, a.rivalId); const correct = s.secret[rival] === card.id;
    s.lastGuess = { by: id, rival, card: cardView(card), correct }; say(s, rival, { by: id, card: cardView(card), correct }); addLog(s, me.name, `${correct ? 'Acertó' : 'Falló'} el personaje de ${s.names[rival]}.`);
    if (correct && !s.free) { s.phase = 'won'; s.winner = { id, name: cleanText(me.name, 40), card: cardView(card), rival }; } else if (!s.free) nextTurn(s); return s;
  }
  throw new Error('Acción desconocida.');
}

/** Mientras se prepara el mazo todavía se puede entrar. */
export const join = (s) => s.phase === 'config';
/** En guiado el orden decide a quién adivina cada quien: no cambia a media ronda, sino en la siguiente. */
export function reorder(s, ids) { if (s.free) for (const list of [s.order, s.seats ?? []]) list.sort((a, b) => ids.indexOf(a) - ids.indexOf(b)); }
/** id deja de jugar y se queda mirando. */
export function retire(s, id) {
  if (s.phase !== 'playing') return;
  if (s.turn === id) nextTurn(s);
  s.order = s.order.filter((playerId) => playerId !== id);
  s.questions = s.questions.filter((item) => item.by !== id && item.to !== id);
  for (const [about, { by, answer }] of Object.entries(s.said ?? {})) if (about === id || (by === id && answer === null)) delete s.said[about];
  addLog(s, s.names[id], 'Pasó a mirar.');
  if (!s.free && s.order.length === 1) {
    const [last] = s.order; s.phase = 'won';
    s.winner = { id: last, name: s.names[last], card: cardView(s.deck.find((card) => card.id === s.secret[id])), rival: id };
  }
}

/** Abre id: la ronda en curso si ya se reparte por turnos, o la próxima que se prepare. */
export function first(s, id) { if (s.phase === 'playing' && !s.free) s.turn = id; else s.opener = id; }
export function view(s, id) {
  const pending = s.questions.filter((item) => item.to === id && !item.answer);
  const visibleQuestion = s.free ? pending[0] : s.questions.find((item) => !item.answer);
  const rival = s.free ? null : rivalOf(s, id);
  return { phase: s.phase, free: s.free, host: s.host, round: s.round, turn: s.turn, winner: s.winner, lastGuess: s.lastGuess,
    deck: s.deck.map(cardView), secret: s.secret[id] ?? null, rival, rivalName: s.names[rival] ?? null,
    players: (s.seats ?? s.order).map((playerId) => ({ id: playerId, name: s.names[playerId] })), discarded: { ...s.discarded[id] },
    said: { ...s.said }, question: visibleQuestion ?? null, questions: pending.map((item) => ({ id: item.id, by: item.by, to: item.to, text: item.text })),
    log: s.log.map((entry) => ({ ...entry })) };
}
