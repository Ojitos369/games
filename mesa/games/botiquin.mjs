import { randomInt } from 'node:crypto';

// Cada órgano de la mesa es { id, cards: [órgano, ...virus o medicinas encima] }; su estado se deduce de las cartas.
export const COLORS = ['corazon', 'estomago', 'cerebro', 'hueso'];
const NAMES = { corazon: 'Corazón', estomago: 'Estómago', cerebro: 'Cerebro', hueso: 'Hueso', comodin: 'Comodín' };
const CARES = { trasplante: 3, ladron: 3, contagio: 2, guante: 1, error: 1 };
const CARE_NAMES = { trasplante: 'Trasplante', ladron: 'Ladrón de órganos', contagio: 'Contagio', guante: 'Guante de látex', error: 'Error médico' };
const HAND = 3;
const GOAL = 4;
const UNDO = 30;

const fail = (message) => { throw new Error(message); };
const shuffle = (cards) => { for (let i = cards.length - 1; i > 0; i--) { const j = randomInt(i + 1); [cards[i], cards[j]] = [cards[j], cards[i]]; } return cards; };
export const cardName = ({ kind, color }) => (kind === 'organo' ? NAMES[color] : kind === 'cuidado' ? CARE_NAMES[color] : `${kind === 'virus' ? 'Virus' : 'Medicina'} (${NAMES[color].toLowerCase()})`);

/** Mazo de 68 cartas; con siete u ocho personas, dos. */
export function makeDeck(copies = 1) {
  const cards = []; const add = (count, kind, color) => { for (let i = 0; i < count; i++) cards.push({ id: `c${cards.length}`, kind, color }); };
  for (let copy = 0; copy < copies; copy++) {
    for (const color of COLORS) { add(5, 'organo', color); add(4, 'virus', color); add(4, 'medicina', color); }
    add(1, 'organo', 'comodin'); add(1, 'virus', 'comodin'); add(4, 'medicina', 'comodin');
    for (const [care, count] of Object.entries(CARES)) add(count, 'cuidado', care);
  }
  return shuffle(cards);
}

const match = (a, b) => a.color === b.color || a.color === 'comodin' || b.color === 'comodin';
export function conditionOf({ cards }) {
  const count = (kind) => cards.filter((card) => card.kind === kind).length; const virus = count('virus'); const medicine = count('medicina');
  return virus && virus >= medicine ? 'infectado' : medicine >= 2 ? 'inmune' : medicine ? 'vacunado' : 'libre';
}
const healthy = (body) => new Set(body.filter((organ) => conditionOf(organ) !== 'infectado').map((organ) => organ.cards[0].color)).size;
const nameOf = (s, id) => s.players.find((player) => player.id === id)?.name || '';
const organsOf = (s) => s.players.flatMap(({ id }) => s.bodies[id].map((organ) => ({ organ, owner: id, color: organ.cards[0].color, condition: conditionOf(organ) })));
const findOrgan = (s, id) => organsOf(s).find(({ organ }) => organ.id === id) || fail('Ese órgano ya no está en la mesa');
const hasColor = (s, owner, color, except) => s.bodies[owner].some((organ) => organ.id !== except && organ.cards[0].color === color);

/** Lo que pasaría al poner un virus o una medicina sobre un órgano según las reglas; null si no se puede. */
function effect(card, { organ, condition }) {
  const base = organ.cards[0]; const top = organ.cards[1];
  if (condition === 'inmune' || organ.cards.length > 2) return null;
  if (card.kind === 'virus') return condition === 'vacunado' ? (match(card, top) ? 'destruye' : null) : match(card, base) ? (condition === 'infectado' ? 'extirpa' : 'infecta') : null;
  return condition === 'infectado' ? (match(card, top) ? 'cura' : null) : match(card, base) ? (condition === 'vacunado' ? 'inmuniza' : 'vacuna') : null;
}
const canSwap = (s, a, b) => a.owner !== b.owner && (s.free || (a.condition !== 'inmune' && b.condition !== 'inmune' && !hasColor(s, a.owner, b.color, a.organ.id) && !hasColor(s, b.owner, a.color, b.organ.id)));
const virusOn = ({ organ }) => organ.cards.find((card) => card.kind === 'virus');
const canSpread = (s, id, from, to) => (s.free ? from.organ !== to.organ && Boolean(virusOn(from)) : from.owner === id && from.condition === 'infectado' && to.owner !== id && to.condition === 'libre' && match(virusOn(from), to.organ.cards[0]));

/** Destinos de una carta de la mano: cuerpos u órganos que se pueden tocar. */
function optionsOf(s, id, card) {
  const all = organsOf(s); const others = s.players.filter((player) => player.id !== id).map((player) => player.id); const ids = (list) => list.map(({ organ }) => organ.id);
  if (card.kind === 'organo') return { bodies: s.free ? s.players.map((player) => player.id) : hasColor(s, id, card.color) ? [] : [id] };
  if (card.kind !== 'cuidado') return { organs: ids(all.filter((item) => s.free || ((item.owner === id) === (card.kind === 'medicina') && effect(card, item)))) };
  if (card.color === 'ladron') return { organs: ids(all.filter((item) => item.owner !== id && (s.free || (item.condition !== 'inmune' && !hasColor(s, id, item.color))))) };
  if (card.color === 'trasplante') return { pairs: Object.fromEntries(all.map((a) => [a.organ.id, ids(all.filter((b) => canSwap(s, a, b)))]).filter(([, list]) => list.length)) };
  if (card.color === 'contagio') return { pairs: Object.fromEntries(all.map((a) => [a.organ.id, ids(all.filter((b) => canSpread(s, id, a, b)))]).filter(([, list]) => list.length)) };
  return { bodies: others }; // guante de látex y error médico
}

function log(s, text) { s.log.unshift(text); s.log.length = Math.min(s.log.length, 100); }
/** Último suceso, para que todos vean el mismo efecto. */
const happen = (s, by, kind, extra = {}) => { s.event = { n: (s.event?.n || 0) + 1, by, kind, ...extra }; };
function drawCards(s, id, count) {
  let taken = 0;
  for (; taken < count; taken++) {
    if (!s.deck.length) { s.deck = shuffle(s.discard.splice(0)); if (!s.deck.length) break; }
    s.hands[id].push(s.deck.pop());
  }
  return taken;
}
const toDiscard = (s, ...cards) => { s.discard.push(...cards); };
function dropOrgan(s, owner, organ) { s.bodies[owner] = s.bodies[owner].filter((item) => item !== organ); toDiscard(s, ...organ.cards.slice().reverse()); }
function finish(s, id) { s.winner = id; s.phase = 'won'; s.turn = null; }
function checkWinner(s, first) {
  const order = [...s.players].sort((a, b) => (b.id === first) - (a.id === first)); const found = order.find((player) => healthy(s.bodies[player.id]) >= GOAL)?.id || null;
  if (s.free) { if (found && found !== s.winner) log(s, `${nameOf(s, found)} completó su cuerpo`); s.winner = found; return; } // en libre la mesa sigue abierta
  if (found) { finish(s, found); log(s, `${nameOf(s, found)} completó su cuerpo y gana`); }
}
/** Pasa el turno. Quien no tiene cartas las repone y lo pierde. from: lugar desde el que se cuenta. */
function advance(s, from) {
  const count = s.players.length;
  for (let step = 1; step <= count * 2; step++) {
    const { id, name } = s.players[(from + step) % count];
    if (s.hands[id].length) { s.turn = id; return; }
    if (drawCards(s, id, HAND)) log(s, `${name} repone su mano y pierde el turno`);
  }
  // Nadie tiene cartas ni quedan por robar: gana el cuerpo más sano.
  finish(s, [...s.players].sort((a, b) => healthy(s.bodies[b.id]) - healthy(s.bodies[a.id]))[0].id); log(s, `Se acabaron las cartas: gana ${nameOf(s, s.winner)}`);
}

export function init(players, free = false) {
  const s = { host: players[0].id, free: Boolean(free), phase: 'playing', players: players.map(({ id, name }) => ({ id, name })), started: players.length,
    deck: makeDeck(players.length > 6 ? 2 : 1), discard: [], hands: {}, bodies: {}, turn: free ? null : players[0].id, winner: null, event: null, history: [], log: [] };
  for (const { id } of players) { s.hands[id] = []; s.bodies[id] = []; }
  for (let round = 0; round < HAND; round++) for (const { id } of players) drawCards(s, id, 1);
  return s;
}

/** Ids distintos que pertenecen a la mano de quien juega. */
function handCards(s, id, ids, max) {
  if (!Array.isArray(ids) || !ids.length || ids.length > max) fail(`Elige de 1 a ${max} cartas`);
  if (new Set(ids).size !== ids.length) fail('Hay cartas repetidas');
  return ids.map((wanted) => s.hands[id].find((card) => card.id === wanted) || fail('Esa carta no está en tu mano'));
}
const removeFromHand = (s, id, cards) => { s.hands[id] = s.hands[id].filter((card) => !cards.includes(card)); };
const bodyOf = (s, id) => (typeof id === 'string' && s.players.some((player) => player.id === id) ? id : fail('Elige un cuerpo de la mesa'));

function play(s, id, a) {
  const [card] = handCards(s, id, [a.card], 1); const who = nameOf(s, id); const options = optionsOf(s, id, card);
  const body = () => { const target = bodyOf(s, a.player); if (!options.bodies.includes(target)) fail(card.kind === 'organo' ? 'Ese cuerpo ya tiene ese órgano o no es el tuyo' : 'Elige a otra persona'); return target; };
  const organ = (ref) => { const item = findOrgan(s, ref); if (!options.organs.includes(item.organ.id)) fail('Esa carta no se puede usar ahí'); return item; };
  const pair = (from, to) => { const x = findOrgan(s, from); const y = findOrgan(s, to); if (!Object.hasOwn(options.pairs, x.organ.id) || !options.pairs[x.organ.id].includes(y.organ.id)) fail('Esos órganos no se pueden combinar'); return [x, y]; };
  const spend = () => { removeFromHand(s, id, [card]); toDiscard(s, card); };

  if (card.kind === 'organo') {
    const target = body(); removeFromHand(s, id, [card]); s.bodies[target].push({ id: card.id, cards: [card] });
    happen(s, id, 'organo', { organs: [card.id] }); log(s, `${who} pone ${cardName(card)}${target === id ? '' : ` a ${nameOf(s, target)}`}`);
  } else if (card.kind !== 'cuidado') {
    const item = organ(a.organ); const what = effect(card, item); const label = `${NAMES[item.color]} de ${nameOf(s, item.owner)}`; removeFromHand(s, id, [card]);
    if (what === 'extirpa') { toDiscard(s, card); dropOrgan(s, item.owner, item.organ); }
    else if (what === 'destruye' || what === 'cura') { toDiscard(s, ...item.organ.cards.splice(1), card); }
    else item.organ.cards.push(card);
    happen(s, id, what || 'encima', { organs: [item.organ.id], owner: item.owner, card });
    log(s, `${who} ${{ extirpa: 'extirpa', destruye: 'rompe la vacuna de', cura: 'cura', infecta: 'infecta', vacuna: 'vacuna', inmuniza: 'inmuniza' }[what] || `pone ${cardName(card)} en`} ${label}`);
  } else if (card.color === 'ladron') {
    const item = organ(a.organ); spend(); s.bodies[item.owner] = s.bodies[item.owner].filter((entry) => entry !== item.organ); s.bodies[id].push(item.organ);
    happen(s, id, 'ladron', { organs: [item.organ.id], card }); log(s, `${who} roba ${NAMES[item.color]} a ${nameOf(s, item.owner)}`);
  } else if (card.color === 'trasplante') {
    const [x, y] = pair(a.organ, a.other); spend();
    s.bodies[x.owner][s.bodies[x.owner].indexOf(x.organ)] = y.organ; s.bodies[y.owner][s.bodies[y.owner].indexOf(y.organ)] = x.organ;
    happen(s, id, 'trasplante', { organs: [x.organ.id, y.organ.id], card }); log(s, `${who} hace un trasplante: ${NAMES[x.color]} de ${nameOf(s, x.owner)} por ${NAMES[y.color]} de ${nameOf(s, y.owner)}`);
  } else if (card.color === 'contagio') {
    if (!Array.isArray(a.moves) || !a.moves.length || a.moves.length > organsOf(s).length || !a.moves.every((move) => Array.isArray(move) && move.length === 2)) fail('Elige qué virus pasan y a dónde');
    const moves = a.moves.map(([from, to]) => pair(from, to));
    for (const side of [0, 1]) if (new Set(moves.map((move) => move[side].organ.id)).size !== moves.length) fail('Cada virus va a un órgano distinto');
    spend(); for (const [from, to] of moves) to.organ.cards.push(...from.organ.cards.splice(from.organ.cards.findIndex((entry) => entry.kind === 'virus'), 1));
    happen(s, id, 'contagio', { organs: moves.map(([, to]) => to.organ.id), card }); log(s, `${who} contagia ${moves.length} virus`);
  } else if (card.color === 'guante') {
    if (!options.bodies.length) fail('No hay nadie más en la mesa');
    spend(); for (const other of options.bodies) toDiscard(s, ...s.hands[other].splice(0));
    s.discard.push(...s.discard.splice(s.discard.indexOf(card), 1)); happen(s, id, 'guante', { card }); log(s, `${who} saca el guante de látex: los demás tiran su mano`);
  } else {
    const other = body(); spend(); [s.bodies[id], s.bodies[other]] = [s.bodies[other], s.bodies[id]];
    happen(s, id, 'error', { bodies: [id, other], card }); log(s, `${who} comete un error médico: cambia todo su cuerpo con ${nameOf(s, other)}`);
  }
}
function discard(s, id, a) {
  const cards = handCards(s, id, a.cards, s.free ? 200 : HAND); removeFromHand(s, id, cards); toDiscard(s, ...cards);
  happen(s, id, 'descarte', { count: cards.length }); log(s, `${nameOf(s, id)} descarta ${cards.length}`);
}
/** Libre: cualquier carta de la mesa va a otro cuerpo u órgano, al descarte o a tu mano. Un órgano lleva consigo lo que tiene encima. */
function move(s, id, a) {
  const found = organsOf(s).find(({ organ }) => organ.cards.some((card) => card.id === a.card)) || fail('Esa carta ya no está en la mesa');
  const { organ, owner } = found; const card = organ.cards.find((item) => item.id === a.card); const whole = card === organ.cards[0]; const who = nameOf(s, id);
  const lift = () => { if (whole) s.bodies[owner] = s.bodies[owner].filter((item) => item !== organ); else organ.cards.splice(organ.cards.indexOf(card), 1); return whole ? organ.cards : [card]; };
  if (a.to === 'descarte') toDiscard(s, ...lift().slice().reverse());
  else if (a.to === 'mano') s.hands[id].push(...lift());
  else if (a.to === 'cuerpo' && whole) { const target = bodyOf(s, a.player); lift(); s.bodies[target].push(organ); }
  else if (a.to === 'organo' && !whole) { const target = findOrgan(s, a.organ).organ; lift(); target.cards.push(card); }
  else fail('Ahí no va esa carta');
  happen(s, id, 'mueve', { organs: [organ.id] }); log(s, `${who} mueve ${cardName(card)}`);
}

export const turnActions = ['play', 'discard', 'move', 'draw', 'reshuffle', 'undo'];
const KEPT = ['deck', 'discard', 'hands', 'bodies', 'winner'];
const FREE = {
  move,
  draw(s, id, a) {
    const count = a.count ?? 1; if (!Number.isInteger(count) || count < 1 || count > HAND) fail(`Roba de 1 a ${HAND} cartas`);
    const taken = drawCards(s, id, count); if (!taken) fail('No quedan cartas');
    happen(s, id, 'roba', { count: taken }); log(s, `${nameOf(s, id)} roba ${taken}`);
  },
  reshuffle(s, id) { if (!s.discard.length) fail('El descarte está vacío'); s.deck = shuffle([...s.deck, ...s.discard.splice(0)]); happen(s, id, 'baraja'); log(s, `${nameOf(s, id)} baraja el descarte`); },
};
export function action(s, id, a) {
  if (!a || typeof a !== 'object' || typeof a.type !== 'string') fail('Acción inválida');
  if (!s.players.some((player) => player.id === id)) fail('No estás en esta partida');
  const known = a.type === 'play' ? play : a.type === 'discard' ? discard : null;
  if (s.free) {
    if (a.type === 'undo') { const last = s.history.pop() || fail('No hay nada que deshacer'); Object.assign(s, JSON.parse(last)); happen(s, id, 'deshace'); log(s, `${nameOf(s, id)} deshace`); return; }
    const run = known || (Object.hasOwn(FREE, a.type) ? FREE[a.type] : fail('Acción desconocida'));
    const before = JSON.stringify(Object.fromEntries(KEPT.map((key) => [key, s[key]])));
    run(s, id, a); s.history.push(before); s.history = s.history.slice(-UNDO); checkWinner(s, id); return;
  }
  if (!known) fail('Acción desconocida');
  if (s.phase !== 'playing') fail('La partida ya terminó');
  if (s.turn !== id) fail(`Le toca a ${nameOf(s, s.turn)}`);
  known(s, id, a); checkWinner(s, id); if (s.winner) return;
  const drawn = drawCards(s, id, HAND - s.hands[id].length); s.event.drawn = drawn;
  advance(s, s.players.findIndex((player) => player.id === id));
}

/** Abre id. */
export function first(s, id) { if (!s.free) s.turn = id; }
export function view(s, id) {
  const mine = s.players.some((player) => player.id === id) && Object.hasOwn(s.hands, id) ? s.hands[id] : []; const active = s.free || (s.phase === 'playing' && s.turn === id);
  return {
    host: s.host, free: s.free, phase: s.phase, turn: s.turn, winner: s.winner, canUndo: s.free && s.history.length > 0, goal: GOAL,
    players: s.players.map((player) => ({ ...player, hand: s.hands[player.id].length, healthy: healthy(s.bodies[player.id]), body: s.bodies[player.id].map((organ) => ({ id: organ.id, condition: conditionOf(organ), cards: organ.cards })) })),
    hand: mine, options: active ? Object.fromEntries(mine.map((card) => [card.id, optionsOf(s, id, card)])) : {},
    deck: s.deck.length, discard: { count: s.discard.length, top: s.discard.at(-1) || null }, event: s.event, log: s.log,
  };
}

/** Quien se va deja sus cartas en el descarte; si era su turno, sigue la próxima persona. */
export function retire(s, id) {
  const at = s.players.findIndex((player) => player.id === id); if (at < 0 || s.phase === 'won') return; // ya terminó: la mesa final se queda como está
  log(s, `${s.players[at].name} deja la partida`);
  toDiscard(s, ...s.hands[id], ...s.bodies[id].flatMap((organ) => organ.cards)); delete s.hands[id]; delete s.bodies[id]; s.players.splice(at, 1);
  s.history = []; happen(s, id, 'sale'); // deshacer devolvería cartas de alguien que ya no está
  if (!s.players.length) { s.turn = null; if (s.winner === id) s.winner = null; return; }
  if (s.free) { checkWinner(s, null); return; }
  if (s.players.length === 1 && s.started > 1) { finish(s, s.players[0].id); log(s, `${nameOf(s, s.winner)} gana: no queda nadie más`); return; }
  if (s.turn === id) advance(s, at - 1 + s.players.length);
}
export function reorder(s, ids) { s.players.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id)); }
