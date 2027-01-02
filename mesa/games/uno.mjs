// Motor de Uno y Uno Flip. Base: hojas oficiales de Mattel (FMB85 y GDG37). Encadenar castigos es regla de la casa y se puede apagar.
import { DECKS, NAMES, WILD, normalize, sizeOf } from '../public/mazos.js';
const SAFE_ID = /^[a-zA-Z0-9_-]{1,64}$/; const GOAL = 500; const MAX_PLAYERS = 8; const UNDO = 12;
const DRAWS = { mas1: 1, mas2: 2, mas5: 5, comodin2: 2, comodin4: 4, tomacolor: 0 }; // tomacolor: hasta que salga el color
const POINTS = { mas1: 10, mas2: 20, mas5: 20, reversa: 20, salta: 20, saltatodos: 30, flip: 20, comodin: 40, comodin2: 50, comodin4: 50, tomacolor: 60, cambiomano: 40 };
const clone = (value) => JSON.parse(JSON.stringify(value));
const other = (side) => (side === 'claro' ? 'oscuro' : 'claro');
const named = (face) => `${face.label}${face.color && face.kind !== 'number' ? ` ${face.color}` : ''}`;
const plural = (count) => `${count} ${count === 1 ? 'carta' : 'cartas'}`;
const playing = (s, players) => players.filter((player) => !s.out?.includes(player.id));
const say = (s, text) => { s.message = text; s.history.push(text); };
const top = (s) => s.discard.at(-1)[s.side];
const draws = (kind) => Object.hasOwn(DRAWS, kind);
function shuffle(cards) { for (let i = cards.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [cards[i], cards[j]] = [cards[j], cards[i]]; } return cards; }
function nextIndex(s, players, extra = 1) { // salta a quienes pasaron a mirar
  if (!playing(s, players).length) return s.turn;
  let index = s.turn; for (let i = 0; i < extra; i++) do index = (index + s.direction + players.length) % players.length; while (s.out?.includes(players[index].id));
  return index;
}
const step = (s, players, extra = 1) => { s.turn = nextIndex(s, players, extra); s.drawn = null; };
function draw(s, amount = 1) {
  const cards = [];
  for (let i = 0; i < amount; i++) {
    if (!s.deck.length) { if (s.discard.length <= 1) break; const last = s.discard.pop(); s.deck = shuffle(s.discard); s.discard = [last]; }
    cards.push(s.deck.pop());
  }
  return cards;
}
function remember(s) { if (!s.free) return; const { undo, history, uno, out, ...rest } = s; undo.push(clone(rest)); if (undo.length > UNDO) undo.shift(); }

function faces(game, side, config, total) {
  const { colors } = DECKS[game].sides[side]; const list = [];
  const number = (color, value) => list.push({ kind: 'number', color, value, label: `${value} ${color}` });
  for (let deck = 0; deck < config.decks; deck++) for (const color of colors) { if (DECKS[game].zeros) number(color, 0); for (let value = 1; value <= 9; value++) { number(color, value); number(color, value); } }
  for (const [kind, count] of Object.entries(config.traps[side])) for (let i = 0; i < count; i++) list.push({ kind, color: WILD.has(kind) ? null : colors[i % 4], label: NAMES[kind] });
  for (let i = 0; list.length < total; i++) number(colors[i % 4], (Math.floor(i / 4) % 9) + 1);
  return list;
}
function buildDeck(game, config) { // qué caras van juntas no es público: se emparejan al azar en cada reparto
  const sides = Object.keys(DECKS[game].sides).map((side) => [side, shuffle(faces(game, side, config, sizeOf(game, config)))]);
  return sides[0][1].map((_, i) => ({ id: `c${i}`, ...Object.fromEntries(sides.map(([side, list]) => [side, list[i]])) }));
}
const fits = (s, face) => s.free || !face.color || s.color === null || face.color === s.color || (face.kind === top(s).kind && face.value === top(s).value);
function playable(s, id, players) {
  const mine = players[s.turn]?.id === id; if (s.winner || s.pending || ((!s.free || s.chain) && !mine)) return [];
  return (s.hands[id] || []).filter((card) => (s.chain ? s.config.chain && draws(card[s.side].kind) : (!s.drawn || card.id === s.drawn) && fits(s, card[s.side]))).map((card) => card.id);
}
/** Voltea los dos montones y las manos: la carta recién jugada queda hasta abajo del descarte. */
function turnOver(s) { s.side = other(s.side); s.deck.reverse(); s.discard.reverse(); s.color = top(s).color; }
/** Suma un castigo a la cadena. dare: a quién se puede retar por el último comodín. */
function load(s, kind, dare = null) { s.chain = { n: (s.chain?.n || 0) + DRAWS[kind], hunts: (s.chain?.hunts || 0) + (kind === 'tomacolor' ? 1 : 0), dare }; }
/** id come toda la cadena; devuelve cuántas cartas fueron. */
function eat(s, id, extra = 0) {
  const { n, hunts } = s.chain; s.chain = null; const cards = [];
  for (let i = 0; i < hunts; i++) for (;;) { const [card] = draw(s); if (!card) break; cards.push(card); if (card[s.side].color === s.color) break; }
  cards.push(...draw(s, n + extra)); s.hands[id].push(...cards); return cards.length;
}
const points = (s, id) => s.hands[id].reduce((sum, card) => sum + (POINTS[card[s.side].kind] ?? card[s.side].value), 0);
function finish(s, winner, players) {
  s.winner = winner.id; s.status = 'terminada'; s.pending = null; s.chain = null;
  s.gain = playing(s, players).reduce((sum, player) => sum + (player.id === winner.id ? 0 : points(s, player.id)), 0); s.scores[winner.id] += s.gain;
  say(s, `${winner.name} se quedó sin cartas.`);
}

/** previous: partida que se reinicia; conserva el mazo elegido y los puntos hasta que alguien llega a 500. */
function init(game, players, free = true, previous, config) {
  if (!Array.isArray(players) || players.length < 1 || players.length > MAX_PLAYERS) throw new Error('La sala debe tener entre 1 y 8 jugadores.');
  if (players.some((player) => typeof player?.id !== 'string' || !SAFE_ID.test(player.id) || typeof player.name !== 'string' || !player.name.trim())) throw new Error('Los jugadores necesitan un id seguro y un nombre.');
  const rules = normalize(game, config ?? previous?.config); const deck = shuffle(buildDeck(game, rules)); const hands = Object.fromEntries(players.map((player) => [player.id, deck.splice(-7)]));
  while (WILD.has(deck.at(-1).claro.kind) && deck.at(-1).claro.kind !== 'comodin') shuffle(deck);
  const first = deck.pop(); const old = previous?.scores && Object.values(previous.scores).every((score) => score < GOAL) ? previous.scores : {};
  const s = { free: Boolean(free), config: rules, seats: players.map(({ id }) => id), status: 'jugando', side: 'claro', deck, discard: [first], hands, turn: 0, direction: 1, color: first.claro.color, pending: null, chain: null, drawn: null, ate: [], winner: null, gain: 0,
    scores: Object.fromEntries(players.map(({ id }) => [id, old[id] || 0])), message: '', history: [], undo: [] };
  say(s, `Se descubrió ${named(first.claro)}.`);
  const { kind } = first.claro; // quien reparte es la última persona de la lista
  if (draws(kind)) { load(s, kind); eat(s, players[0].id); step(s, players); }
  else if (kind === 'salta') step(s, players);
  else if (kind === 'reversa') { s.direction = -1; s.turn = players.length - 1; }
  else if (kind === 'flip') turnOver(s);
  if (!s.color) s.pending = { kind: 'color', by: players[0].id, then: 'stay' };
  s.lead = s.turn; return s; // lead: a cuántos lugares de quien abre dejó el turno la carta inicial
}

/** Quien avisó «¡Uno!» pierde el aviso en cuanto su mano vuelve a crecer. */
function action(s, id, a, players) {
  const before = Object.fromEntries(Object.entries(s.hands).map(([key, cards]) => [key, cards.length]));
  const chained = Boolean(s.chain); move(s, id, a, players); if (!['undo', 'uno', 'catch'].includes(a.type)) s.by = id; // quien hizo la última jugada
  if (a.type === 'draw' && !chained) s.ate = [...new Set([...(s.ate || []), id])]; else if (['draw', 'play', 'pass'].includes(a.type)) s.ate = (s.ate || []).filter((key) => key !== id); // en libre se pasa después de comer
  s.uno = (s.uno || []).filter((key) => s.hands[key].length <= before[key]);
  return s;
}
function move(s, id, a, players) {
  const at = players.findIndex((player) => player.id === id); const player = players[at];
  if (!player || !s.hands[id] || !a || typeof a.type !== 'string') throw new Error('Acción inválida.');
  if (a.type === 'undo') {
    if (!s.free || !s.undo.length) throw new Error('No hay ningún movimiento para deshacer.');
    Object.assign(s, s.undo.pop()); settle(s, players); return say(s, `${player.name} deshizo el último movimiento.`);
  }
  if (s.winner) throw new Error('La partida ya terminó.');
  if (a.type === 'uno') { // vale fuera de turno
    if (![1, 2].includes(s.hands[id].length)) throw new Error('Di «¡Uno!» cuando te queden una o dos cartas.');
    if (!s.uno?.includes(id)) { s.uno = [...(s.uno || []), id]; say(s, `${player.name} dijo ¡Uno!`); } return;
  }
  if (a.type === 'catch') {
    const target = players.find((item) => item.id === a.playerId);
    if (!target || target === player || s.out?.includes(target.id) || s.hands[target.id].length !== 1) throw new Error('Solo puede comer quien tiene una carta.');
    if (s.uno?.includes(target.id)) throw new Error(`${target.name} sí dijo ¡Uno!`);
    remember(s); const cards = draw(s, 2); s.hands[target.id].push(...cards); return say(s, `${target.name} no dijo ¡Uno! y come ${cards.length}.`);
  }
  if (a.type === 'effect') return choose(s, player, at, a.color, players);
  if (a.type === 'swap') return swap(s, player, a.playerId, players);
  if (s.pending) throw new Error('Falta resolver la última carta.');
  if (a.type === 'play') return play(s, player, at, a.cardId, players);
  if (!s.free && at !== s.turn) throw new Error('No es tu turno.');
  if (s.chain) { // solo decide quien recibe el castigo: comer, retar o encadenar otra
    if (at !== s.turn) throw new Error(`Le toca a ${players[s.turn].name}.`);
    const { dare } = s.chain; if (a.type !== 'draw' && (a.type !== 'challenge' || !dare)) throw new Error('Primero come o encadena otra carta.');
    remember(s);
    if (a.type === 'challenge' && dare.guilty) return say(s, `${player.name} retó y acertó: ${players.find((item) => item.id === dare.from).name} come ${eat(s, dare.from)}.`); // quien retó conserva su turno
    const count = eat(s, id, a.type === 'challenge' ? 2 : 0); say(s, `${player.name} ${a.type === 'challenge' ? 'retó, falló y come' : 'come'} ${count}.`); return step(s, players);
  }
  if (a.type === 'draw') {
    if (s.drawn) throw new Error('Ya comiste: juega esa carta o pasa.');
    remember(s); const [card] = draw(s); if (card) s.hands[id].push(card); else if (s.free) { s.undo.pop(); throw new Error('No quedan cartas.'); }
    say(s, card ? `${player.name} come una carta.` : `${player.name} pasa: no quedan cartas.`);
    if (!s.free) { if (card && fits(s, card[s.side])) s.drawn = card.id; else step(s, players); } return; // guiado: una por turno y, si sirve, solo esa se puede jugar
  }
  if (a.type === 'pass') { if (!s.free && !s.drawn) throw new Error('Primero come una carta.'); remember(s); s.turn = at; say(s, `${player.name} pasó.`); return step(s, players); }
  if (a.type === 'reshuffle' && s.free) {
    if (s.discard.length <= 1) throw new Error('No hay descarte para revolver.');
    remember(s); s.deck = shuffle([...s.deck, ...s.discard.splice(0, s.discard.length - 1)]); return say(s, `${player.name} revolvió el descarte en la pila.`);
  }
  throw new Error('Tipo de acción desconocido.');
}
function play(s, player, at, cardId, players) {
  const hand = s.hands[player.id]; const card = hand.find((item) => item.id === cardId);
  if (!card) throw new Error('No tienes esa carta.');
  if (!playable(s, player.id, players).includes(cardId)) throw new Error((!s.free || s.chain) && at !== s.turn ? 'No es tu turno.' : 'Esa carta no se puede jugar ahora.');
  remember(s); const face = card[s.side]; const { kind } = face;
  const dare = s.chain ? null : { from: player.id, guilty: s.color !== null && hand.some((item) => item !== card && item[s.side].color === s.color) }; // culpable: tenía otra del color en juego
  s.turn = at; s.drawn = null; hand.splice(hand.indexOf(card), 1); s.discard.push(card); say(s, `${player.name} jugó ${named(face)}.`);
  const last = !hand.length; const next = nextIndex(s, players);
  if (face.color) s.color = face.color;
  if (kind === 'flip') { turnOver(s); s.message += ` Ahora se juega el lado ${s.side}.`; }
  if (last && kind !== 'tomacolor') { if (draws(kind)) { load(s, kind); eat(s, players[next].id); } return finish(s, player, players); }
  if (kind === 'cambiomano') {
    const rivals = playing(s, players).filter((item) => item !== player);
    s.pending = { kind: rivals.length ? 'swap' : 'color', by: player.id, then: 'next' }; if (rivals.length === 1) swap(s, player, rivals[0].id, players, true); return;
  }
  if (draws(kind) && !face.color) s.pending = { kind: 'color', by: player.id, then: kind, dare };
  else if (!top(s).color && (kind === 'flip' || kind === 'comodin')) s.pending = { kind: 'color', by: player.id, then: 'next' };
  else if (draws(kind)) { load(s, kind); step(s, players); if (!s.config.chain || next === at) { s.message += ` ${players[next].name} come ${eat(s, players[next].id)}.`; step(s, players); } }
  else if (kind === 'salta') step(s, players, 2);
  else if (kind === 'reversa') { s.direction *= -1; if (playing(s, players).length !== 2) step(s, players); } // entre dos equivale a saltar
  else if (kind !== 'saltatodos') step(s, players);
}
function choose(s, player, at, color, players) {
  const wait = s.pending; if (wait?.kind !== 'color' || wait.by !== player.id) throw new Error('No hay color que elegir.');
  if (!DECKS[s.game].sides[s.side].colors.includes(color)) throw new Error('Elige un color válido.');
  remember(s); s.pending = null; s.color = color; say(s, `${player.name} eligió ${color}.`);
  if (wait.then === 'stay') return; if (wait.then === 'next') return step(s, players);
  load(s, wait.then, wait.dare); s.turn = at; step(s, players);
  if (!s.hands[player.id].length) { eat(s, players[s.turn].id); return finish(s, player, players); }
  if (s.turn === at) { eat(s, player.id); step(s, players); }
}
function swap(s, player, targetId, players, auto = false) {
  if (s.pending?.kind !== 'swap' || s.pending.by !== player.id) throw new Error('No hay cambio de mano pendiente.');
  const target = playing(s, players).find((item) => item.id === targetId && item !== player); if (!target) throw new Error('Elige con quién cambiar.');
  if (!auto) remember(s); [s.hands[player.id], s.hands[target.id]] = [s.hands[target.id], s.hands[player.id]]; s.uno = (s.uno || []).filter((id) => id !== player.id && id !== target.id);
  s.pending = { kind: 'color', by: player.id, then: 'next' }; say(s, `${player.name} cambió su mano con ${target.name}.`);
}

/** Nada puede depender de quien ya no juega: ni el turno, ni una elección, ni un reto. */
function settle(s, players) {
  const gone = (id) => s.out?.includes(id);
  if (gone(players[s.turn]?.id) || gone(s.pending?.by)) { s.pending = null; s.chain = null; step(s, players); }
  if (gone(s.chain?.dare?.from)) s.chain.dare = null;
  if (s.pending?.kind === 'swap' && playing(s, players).length < 2) s.pending.kind = 'color';
}
/** Cambia el orden de la mesa sin mover el turno de quien lo tiene. Deshacer se olvida: guardaba el orden anterior. */
function reorder(s, ids) {
  const now = s.seats[s.turn]; const opened = s.seats[s.opener || 0]; s.seats.sort((a, b) => ids.indexOf(a) - ids.indexOf(b)); s.opener = s.seats.indexOf(s.seats.includes(opened) ? opened : now); s.turn = s.seats.indexOf(now); s.undo = [];
}
/** Antes de la primera jugada: abre id. Lo que hizo la carta inicial se recorre a su lugar. */
function first(s, id) {
  const at = s.seats.indexOf(id); const was = s.opener || 0; const n = s.seats.length; if (at === was) return;
  const old = s.seats[was]; if (s.out?.includes(old)) { s.turn = s.opener = at; return; }
  s.turn = (at + s.lead) % n; s.opener = at; if (s.pending) s.pending.by = id;
  s.hands[id].push(...s.hands[old].splice(7)); // la carta inicial castigó a quien abría: solo pasa el castigo
  settle(s, s.seats.map((seat) => ({ id: seat })));
}
/** ¿La jugada enseñó algo nuevo (otra mano, cartas comidas, el otro lado) o terminó la partida? Entonces ya no se puede regresar. */
const reveals = (was, s) => Boolean(s.winner) || was.side !== s.side || s.seats.some((id) => s.hands[id].some((card) => !was.hands[id].some((old) => old.id === card.id)));
/** id deja de jugar y se queda mirando. */
function retire(s, id, players) {
  s.out = [...(s.out || []), id]; if (s.winner) return;
  say(s, `${players.find((player) => player.id === id).name} pasó a mirar.`);
  settle(s, players);
  const left = playing(s, players); if (!s.free && left.length === 1) finish(s, left[0], players);
}

/** Terminar el turno de alguien, quizá ausente: antes se resuelve lo que dejó a medias. */
function skip(s, id, players) {
  const owes = Boolean(s.pending || s.chain);
  if (s.pending) { const { by } = s.pending; if (s.pending.kind === 'swap') s.pending = { kind: 'color', by, then: 'next' }; action(s, by, { type: 'effect', color: DECKS[s.game].sides[s.side].colors[0] }, players); }
  else if (s.chain) action(s, id, { type: 'draw' }, players);
  if (!s.winner && (!owes || players[s.turn].id === id)) action(s, id, { type: 'pass' }, players);
}

function view(s, id) {
  const players = s.seats.map((seat) => ({ id: seat })); const flip = s.game === 'flip'; const shown = (card) => ({ id: card.id, ...card[s.side] }); const back = (card) => card[other(s.side)];
  const each = (run) => Object.fromEntries(s.seats.map((seat) => [seat, run(seat)])); const mine = players[s.turn]?.id === id; const live = Boolean(s.hands[id]) && !s.winner && !s.pending; const { kind, by } = s.pending || {};
  return { free: s.free, config: s.config, status: s.status, colors: DECKS[s.game].sides[s.side].colors, uno: [...(s.uno || [])], turn: s.turn, direction: s.direction, by: s.by ?? null, color: s.color, pending: s.pending ? { kind, by } : null, winner: s.winner,
    chain: s.chain ? { n: s.chain.n, hunts: s.chain.hunts, from: s.chain.dare?.from ?? null } : null, playable: playable(s, id, players), canDraw: live && (s.chain ? mine : s.free || (mine && !s.drawn)), canPass: live && !s.chain && (s.free ? Boolean(s.ate?.includes(id)) || (!s.deck.length && s.discard.length <= 1) : mine && Boolean(s.drawn)),
    message: s.message, canUndo: s.free && s.undo.length > 0, deckCount: s.deck.length, discardCount: s.discard.length - 1, discardTop: shown(s.discard.at(-1)), hand: (s.hands[id] || []).map(shown), hands: each((seat) => s.hands[seat].length), history: s.history.slice(-8),
    ...(flip ? { side: s.side, deckBack: s.deck.length ? back(s.deck.at(-1)) : null, backs: each((seat) => s.hands[seat].map(back)), scores: { ...s.scores }, gain: s.gain, goal: GOAL, points: s.winner ? each((seat) => points(s, seat)) : null } : {}) };
}
export const make = (game) => ({ init: (...args) => Object.assign(init(game, ...args), { game }), action, skip, reveals, retire, reorder, first, view });
