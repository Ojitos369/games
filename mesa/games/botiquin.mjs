import { randomInt } from 'node:crypto';

const PETS = ['🐶 Perrito', '🐱 Gatito', '🐰 Conejito', '🐹 Hámster', '🐢 Tortuga', '🦜 Lorito', '🦊 Zorrito', '🦔 Erizo'];
const AILMENTS = ['Pulgas', 'Panza revuelta', 'Resfriado', 'Patita adolorida'];
const REMEDIES = ['Baño sanador', 'Caldito', 'Manta tibia', 'Curita'];
const PROTECT = ['Collar protector', 'Vacuna', 'Cama segura', 'Amuleto'];
const TYPES = new Set(['pet', 'ailment', 'remedy', 'protection', 'wild']);
const clean = (value, max = 80) => String(value ?? '').replace(/[<>]/g, '').trim().slice(0, max);
const player = (players, id) => players?.find((p) => p.id === id);
const mustPlayer = (players, id) => { const p = player(players, id); if (!p) throw Error('No estás en esta sala.'); return p; };
const shuffle = (cards) => { for (let i = cards.length - 1; i > 0; i--) { const j = randomInt(i + 1); [cards[i], cards[j]] = [cards[j], cards[i]]; } return cards; };
const card = (type, name, n) => ({ id: `b-${type}-${n}`, type, name });
const makeDeck = () => shuffle([
  ...PETS.flatMap((name, i) => [card('pet', name, i * 2 + 1), card('pet', name, i * 2 + 2)]),
  ...AILMENTS.flatMap((name, i) => Array.from({ length: 3 }, (_, j) => card('ailment', name, i * 3 + j + 1))),
  ...REMEDIES.flatMap((name, i) => Array.from({ length: 3 }, (_, j) => card('remedy', name, i * 3 + j + 1))),
  ...PROTECT.flatMap((name, i) => Array.from({ length: 2 }, (_, j) => card('protection', name, i * 2 + j + 1))),
  ...Array.from({ length: 4 }, (_, i) => card('wild', 'Cambio de guardia', i + 1)),
]);
const copy = (value) => JSON.parse(JSON.stringify(value));
const log = (s, text) => { s.log.unshift(clean(text, 180)); s.log.length = Math.min(s.log.length, 24); };
const allCards = (s) => [...s.deck, ...s.discard, ...Object.values(s.hands).flat()];
const findCard = (s, id) => allCards(s).find((c) => c.id === id);
const takeFromHand = (s, id, cardId) => { const hand = s.hands[id] || []; const at = hand.findIndex((c) => c.id === cardId); if (at < 0) throw Error('Esa carta no está en tu mano.'); return hand.splice(at, 1)[0]; };
const recycle = (s) => { if (!s.deck.length && s.discard.length > 1) { const top = s.discard.pop(); s.deck = shuffle(s.discard.splice(0)); s.discard = [top]; } };
const drawOne = (s, id) => { recycle(s); const c = s.deck.pop(); if (c) s.hands[id].push(c); return c; };
const petOf = (s, id, petId) => { const pet = s.pets[id]?.find((p) => p.id === petId); if (!pet) throw Error('Elige una mascota tuya.'); return pet; };
const targetPet = (s, id, petId) => { for (const [owner, pets] of Object.entries(s.pets)) { const found = pets.find((p) => p.id === petId); if (found) return [owner, found]; } throw Error('Esa mascota no existe.'); };
const newPet = (c, owner, n) => ({ id: `pet-${owner}-${n}`, name: c.name, ailment: null, protected: false });

/** Lo que solo hace quien tiene el turno en «Por turnos». */
export const turnActions = ['adopt', 'play', 'discard', 'draw', 'undo'];
export function init(players, free = true, previous) {
  if (!Array.isArray(players) || players.length < 1 || players.length > 8) throw Error('Virus admite de 1 a 8 jugadores.');
  const people = players.map((p) => ({ id: p.id, name: clean(p.name, 40) || 'Jugador' }));
  const s = { game: 'botiquin', free: Boolean(free), phase: 'playing', players: people, deck: makeDeck(), discard: [], hands: {}, pets: {}, nextPet: {}, winner: null, message: 'Adopta mascotas, cuídalas y comparte remedios.', log: [] };
  for (const p of people) { s.hands[p.id] = []; s.pets[p.id] = []; s.nextPet[p.id] = 1; }
  people.forEach((p) => { for (let i = 0; i < 5; i++) drawOne(s, p.id); });
  return s;
}

export function action(s, id, a = {}, players) {
  const me = mustPlayer(players, id); if (!a || typeof a.type !== 'string') throw Error('Acción no válida.');
  if (s.phase !== 'playing') throw Error('La partida terminó.');
  if (!s.hands[id]) throw Error('No participas en esta partida.');
  if (a.type === 'draw') { const c = drawOne(s, id); if (!c) throw Error('No quedan cartas.'); log(s, `${me.name} robó una carta.`); return s; }
  if (a.type === 'discard') { const c = takeFromHand(s, id, a.cardId); s.discard.push(c); log(s, `${me.name} descartó ${c.name}.`); return s; }
  if (a.type === 'adopt') { const c = takeFromHand(s, id, a.cardId); if (c.type !== 'pet') { s.hands[id].push(c); throw Error('Solo puedes adoptar una carta de mascota.'); } const pet = newPet(c, id, s.nextPet[id]++); s.pets[id].push(pet); log(s, `${me.name} adoptó a ${c.name}.`); checkWinner(s, id); return s; }
  if (a.type === 'play') {
    const c = takeFromHand(s, id, a.cardId); if (!TYPES.has(c.type)) throw Error('Carta desconocida.');
    try {
      if (c.type === 'pet') throw Error('Las mascotas se adoptan con Adoptar.');
      if (c.type === 'wild') { const [owner, pet] = targetPet(s, id, a.petId); if (pet.protected) throw Error('Esa mascota está protegida.'); pet.ailment = pet.ailment ? null : 'Cambio de guardia'; log(s, `${me.name} cambió el estado de una mascota de ${owner === id ? 'su hogar' : 'un rival'}.`); }
      else if (c.type === 'ailment') { const [owner, pet] = targetPet(s, id, a.petId); if (owner === id) throw Error('Una dolencia se juega sobre un rival.'); if (pet.protected) throw Error('Esa mascota está protegida.'); pet.ailment = c.name; log(s, `${me.name} aplicó ${c.name}.`); }
      else if (c.type === 'remedy') { const pet = petOf(s, id, a.petId); if (!pet.ailment) throw Error('Esa mascota no tiene dolencia.'); pet.ailment = null; log(s, `${me.name} usó ${c.name} para cuidar a su mascota.`); }
      else if (c.type === 'protection') { const pet = petOf(s, id, a.petId); pet.protected = true; log(s, `${me.name} protegió a ${pet.name}.`); }
    } catch (error) { s.hands[id].push(c); throw error; }
    s.discard.push(c); for (const p of s.players) { checkWinner(s, p.id); if (s.winner) break; } return s;
  }
  throw Error('Acción desconocida.');
}
const checkWinner = (s, id) => { if (s.pets[id]?.length >= 3 && s.pets[id].every((p) => !p.ailment)) { s.winner = id; s.phase = 'won'; s.message = `${s.players.find((p) => p.id === id)?.name} tiene tres mascotas sanas.`; } };
const cardView = (c) => ({ id: c.id, type: c.type, name: c.name });
const petView = (p) => ({ id: p.id, name: p.name, ailment: p.ailment, protected: p.protected });
export function view(s, id) {
  return { game: s.game, free: s.free, phase: s.phase, winner: s.winner, message: s.message, deckCount: s.deck.length, discard: s.discard.slice(-8).map(cardView), hand: (s.hands[id] || []).map(cardView), handCount: Object.fromEntries(Object.entries(s.hands).map(([who, hand]) => [who, hand.length])), pets: Object.fromEntries(Object.entries(s.pets).map(([who, pets]) => [who, pets.map(petView)])), players: s.players.map((p) => ({ ...p })), log: [...s.log] };
}
