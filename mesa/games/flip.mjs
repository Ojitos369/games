// Uno Flip según la hoja oficial de Mattel (GDG37): 112 cartas de dos lados. Lo común (robar, decir uno, deshacer…) es de Uno.
import { action as run, draw, move as common, nextIndex, remember, shuffle } from './colors.mjs';
const SIDES = {
  claro: { colors: ['rojo', 'amarillo', 'verde', 'azul'], actions: ['mas1', 'reversa', 'salta', 'flip'], wilds: ['comodin', 'comodin2'] },
  oscuro: { colors: ['rosa', 'turquesa', 'naranja', 'morado'], actions: ['mas5', 'reversa', 'saltatodos', 'flip'], wilds: ['comodin', 'tomacolor'] },
};
const NAMES = { mas1: 'toma 1', mas5: 'toma 5', reversa: 'reversa', salta: 'salta', saltatodos: 'salta a todos', flip: 'flip', comodin: 'comodín', comodin2: 'comodín toma 2', tomacolor: 'comodín toma un color' };
const POINTS = { mas1: 10, mas5: 20, reversa: 20, salta: 20, saltatodos: 30, flip: 20, comodin: 40, comodin2: 50, tomacolor: 60 };
const GOAL = 500; const MAX_PLAYERS = 8;
const other = (side) => (side === 'claro' ? 'oscuro' : 'claro');
const named = (face) => `${face.label}${face.color && face.kind !== 'number' ? ` ${face.color}` : ''}`;
const playing = (s, players) => players.filter((player) => !s.out?.includes(player.id));
const say = (s, text) => { s.message = text; s.history.push(text); };
const top = (s) => s.discard.at(-1)[s.side];

function faces({ colors, actions, wilds }) {
  const list = [];
  for (const color of colors) for (let copy = 0; copy < 2; copy++) {
    for (let value = 1; value <= 9; value++) list.push({ kind: 'number', color, value, label: `${value} ${color}` });
    for (const kind of actions) list.push({ kind, color, label: NAMES[kind] });
  }
  for (const kind of wilds) for (let copy = 0; copy < 4; copy++) list.push({ kind, color: null, label: NAMES[kind] });
  return list;
}
function buildDeck() { // la hoja no dice qué caras van juntas: se emparejan al azar en cada reparto
  const dark = shuffle(faces(SIDES.oscuro));
  return shuffle(faces(SIDES.claro).map((claro, i) => ({ claro, oscuro: dark[i] }))).map((card, i) => ({ id: `f${i}`, ...card }));
}
const fits = (s, face) => s.free || !face.color || s.color === null || face.color === s.color || (face.kind === top(s).kind && face.value === top(s).value);
function playable(s, id, players) {
  if (s.winner || s.pending || (!s.free && players[s.turn]?.id !== id)) return [];
  return (s.hands[id] || []).filter((card) => (!s.drawn || card.id === s.drawn) && fits(s, card[s.side])).map((card) => card.id);
}
const step = (s, players, extra = 1) => { s.turn = nextIndex(s, players, extra); s.drawn = null; };
/** Voltea los dos montones y las manos: la carta recién jugada queda hasta abajo del descarte. */
function turnOver(s) { s.side = other(s.side); s.deck.reverse(); s.discard.reverse(); s.color = top(s).color; }
/** Da el castigo de un comodín y devuelve cuántas cartas fueron. */
function punish(s, id, kind, extra = 0) {
  const cards = [];
  if (kind === 'tomacolor') for (;;) { const [card] = draw(s); if (!card) break; cards.push(card); if (card[s.side].color === s.color) break; }
  cards.push(...draw(s, (kind === 'comodin2' ? 2 : 0) + extra)); s.hands[id].push(...cards); return cards.length;
}
const points = (s, id) => s.hands[id].reduce((sum, card) => sum + (POINTS[card[s.side].kind] ?? card[s.side].value), 0);
function finish(s, winner, players) {
  s.winner = winner.id; s.status = 'terminada'; s.pending = null;
  s.gain = playing(s, players).reduce((sum, player) => sum + (player.id === winner.id ? 0 : points(s, player.id)), 0); s.scores[winner.id] += s.gain;
  say(s, `${winner.name} ganó la ronda y suma ${s.gain}.`);
}

/** previous: partida que se reinicia. Los puntos se conservan hasta que alguien llega a 500. */
export function init(players, free = true, previous) {
  if (!Array.isArray(players) || players.length < 1 || players.length > MAX_PLAYERS) throw new Error('La sala debe tener entre 1 y 8 jugadores.');
  const deck = buildDeck(); const hands = Object.fromEntries(players.map((player) => [player.id, deck.splice(-7)]));
  while (deck.at(-1).claro.kind === 'comodin2') shuffle(deck);
  const first = deck.pop(); const old = previous?.scores && Object.values(previous.scores).every((score) => score < GOAL) ? previous.scores : {};
  const s = { free: Boolean(free), status: 'jugando', side: 'claro', deck, discard: [first], hands, turn: 0, direction: 1, color: first.claro.color, pending: null, drawn: null, winner: null, gain: 0,
    seats: players.map(({ id }) => id), scores: Object.fromEntries(players.map(({ id }) => [id, old[id] || 0])), message: '', history: [], undo: [] };
  say(s, `Se descubrió ${named(first.claro)}.`);
  const { kind } = first.claro; // quien reparte es la última persona de la lista
  if (kind === 'mas1') { hands[players[0].id].push(...draw(s)); step(s, players); }
  else if (kind === 'salta') step(s, players);
  else if (kind === 'reversa') { s.direction = -1; s.turn = players.length - 1; }
  else if (kind === 'flip') turnOver(s);
  if (!s.color) s.pending = { kind: 'color', by: players[0].id, then: 'stay' };
  return s;
}

export const action = (s, id, a, players) => run(s, id, a, players, move);
function move(s, id, a, players) {
  const at = players.findIndex((player) => player.id === id); const player = players[at];
  if (!player || !a || typeof a.type !== 'string') throw new Error('Acción inválida.');
  if (['uno', 'catch', 'undo'].includes(a.type)) return common(s, id, a, players);
  if (s.winner) throw new Error('La partida ya terminó.');
  if (a.type === 'effect' || a.type === 'challenge') return resolve(s, player, at, a, players);
  if (s.pending) throw new Error('Falta resolver la última carta.');
  if (a.type === 'play') return play(s, player, at, a.cardId, players);
  if (s.free) { if (['draw', 'pass', 'collect', 'reshuffle'].includes(a.type)) return common(s, id, a, players); throw new Error('Tipo de acción desconocido.'); }
  if (at !== s.turn) throw new Error('No es tu turno.');
  if (a.type === 'draw') { // una por turno; si se puede jugar, solo esa
    if (s.drawn) throw new Error('Ya robaste: juega esa carta o pasa.');
    const [card] = draw(s); if (card) s.hands[id].push(card); say(s, card ? `${player.name} robó una carta.` : `${player.name} pasó: ya no hay cartas.`);
    if (card && fits(s, card[s.side])) s.drawn = card.id; else step(s, players); return s;
  }
  if (a.type !== 'pass') throw new Error('Tipo de acción desconocido.');
  if (!s.drawn) throw new Error('Primero roba una carta.');
  say(s, `${player.name} pasó.`); step(s, players); return s;
}
function play(s, player, at, cardId, players) {
  const hand = s.hands[player.id]; const card = hand.find((item) => item.id === cardId);
  if (!card) throw new Error('No tienes esa carta.');
  if (!playable(s, player.id, players).includes(cardId)) throw new Error(!s.free && at !== s.turn ? 'No es tu turno.' : 'Esa carta no se puede jugar ahora.');
  remember(s); const face = card[s.side]; const { kind } = face;
  const guilty = s.color !== null && hand.some((item) => item !== card && item[s.side].color === s.color); // tenía otra del color en juego
  s.turn = at; s.drawn = null; hand.splice(hand.indexOf(card), 1); s.discard.push(card); say(s, `${player.name} jugó ${named(face)}.`);
  const last = !hand.length; const target = players[nextIndex({ ...s, turn: at }, players)];
  if (face.color) s.color = face.color;
  if (kind === 'flip') { turnOver(s); s.message += ` Ahora se juega el lado ${s.side}.`; }
  if (last && kind !== 'tomacolor') { const due = { mas1: 1, mas5: 5, comodin2: 2 }[kind]; if (due) s.hands[target.id].push(...draw(s, due)); finish(s, player, players); return s; }
  if (kind === 'comodin2' || kind === 'tomacolor') s.pending = { kind: 'color', by: player.id, then: kind, guilty };
  else if (!top(s).color && (kind === 'flip' || kind === 'comodin')) s.pending = { kind: 'color', by: player.id, then: 'next' };
  else if (kind === 'mas1' || kind === 'mas5') { const cards = draw(s, kind === 'mas1' ? 1 : 5); s.hands[target.id].push(...cards); s.message += ` ${target.name} toma ${cards.length}.`; step(s, players, 2); }
  else if (kind === 'salta') step(s, players, 2);
  else if (kind === 'reversa') { s.direction *= -1; if (playing(s, players).length !== 2) step(s, players); } // entre dos equivale a saltar, como en Uno
  else if (kind !== 'saltatodos') step(s, players);
  return s;
}
/** Elegir color tras un comodín, y aceptar o retar un comodín que hace tomar. */
function resolve(s, player, at, a, players) {
  const wait = s.pending;
  if (wait?.by !== player.id || wait.kind !== (a.type === 'effect' ? 'color' : 'challenge')) throw new Error('No hay nada que resolver.');
  if (a.type === 'effect' ? !SIDES[s.side].colors.includes(a.color) : typeof a.doubt !== 'boolean') throw new Error(a.type === 'effect' ? 'Elige un color válido.' : 'Acepta o reta.');
  remember(s); s.pending = null;
  if (a.type === 'challenge') {
    const from = players.find((item) => item.id === wait.from);
    if (a.doubt && wait.guilty) say(s, `${player.name} retó y acertó: ${from.name} toma ${punish(s, from.id, wait.then)}.`); // conserva su turno
    else { const count = punish(s, player.id, wait.then, a.doubt ? 2 : 0); say(s, `${player.name} ${a.doubt ? 'retó, falló y' : ''} toma ${count}.`.replace('  ', ' ')); step(s, players); }
    return s;
  }
  s.color = a.color; say(s, `${player.name} eligió ${a.color}.`);
  if (wait.then === 'stay') return s;
  if (wait.then === 'next') { step(s, players); return s; }
  const next = nextIndex({ ...s, turn: at }, players);
  if (!s.hands[player.id].length || next === at) { punish(s, players[next].id, wait.then); if (next === at) step(s, players); else finish(s, player, players); return s; }
  s.turn = next; s.pending = { ...wait, kind: 'challenge', by: players[next].id, from: player.id }; return s;
}

/** id deja de jugar y se queda mirando. */
export function retire(s, id, players) {
  s.out = [...(s.out || []), id]; if (s.winner) return;
  say(s, `${players.find((player) => player.id === id).name} pasó a mirar.`);
  if (players[s.turn]?.id === id || s.pending?.by === id) { s.pending = null; step(s, players); }
  const left = playing(s, players); if (!s.free && left.length === 1) finish(s, left[0], players);
}

export function view(s, id, players = s.seats.map((key) => ({ id: key }))) {
  const shown = (card) => ({ id: card.id, ...card[s.side] }); const back = (card) => card[other(s.side)]; const each = (run) => Object.fromEntries(Object.keys(s.hands).map((key) => [key, run(key)]));
  const { kind, by, from, then } = s.pending || {};
  return { side: s.side, colors: SIDES[s.side].colors, uno: [...(s.uno || [])], free: s.free, status: s.status, turn: s.turn, direction: s.direction, color: s.color, pending: s.pending ? { kind, by, from, then } : null, winner: s.winner, drawn: s.drawn && s.hands[id]?.some((card) => card.id === s.drawn) ? s.drawn : null,
    playable: playable(s, id, players), message: s.message, canUndo: s.free && s.undo.length > 0, deckCount: s.deck.length, deckBack: s.deck.length ? back(s.deck.at(-1)) : null, discardCount: s.discard.length - 1, discardTop: shown(s.discard.at(-1)),
    hand: (s.hands[id] || []).map(shown), hands: each((key) => s.hands[key].length), backs: each((key) => s.hands[key].map(back)), scores: { ...s.scores }, gain: s.gain, goal: GOAL, points: s.winner ? each((key) => points(s, key)) : null, history: s.history.slice(-8) };
}
