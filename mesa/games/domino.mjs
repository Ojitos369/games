// Dominó clásico. Doble 6 (7 fichas por persona) hasta cuatro; doble 9 (6 por persona) de cinco a ocho.
// Guiado: abre la mula más alta; después, quien ganó la mano. Quien no puede jugar roba hasta poder y, sin pozo, pasa.
// La mano acaba al dominar o por tranque: nadie puede jugar y tampoco sirve ninguna ficha del pozo.
// En tranque gana quien suma menos (en parejas, la pareja). Si empatan en lo más bajo nadie anota y vuelve a abrir la misma persona.
// Quien gana anota los puntos de sus rivales; la pareja no cuenta los de su propia compañía.
import { randomInt } from 'node:crypto';
import { orient } from '../public/tres/domino-acomodo.js';
const GOALS = [50, 100, 150, 200];
const MAX_HISTORY = 24;
const fail = (message) => { throw new Error(message); };
const ends = (id) => id.split('-').map(Number);
const sum = (ids) => ids.reduce((total, id) => total + ends(id)[0] + ends(id)[1], 0);
const shuffle = (items) => { for (let i = items.length - 1; i > 0; i--) { const j = randomInt(i + 1); [items[i], items[j]] = [items[j], items[i]]; } return items; };
const active = (state) => state.players.filter((player) => !state.out.includes(player.id)).map((player) => player.id);
const nameOf = (state, id) => state.players.find((player) => player.id === id)?.name ?? '';
const groupOf = (state, id) => (state.pairs ? state.teams[id] : id);
const note = (state, text) => { state.log.unshift(text); state.log.length = Math.min(state.log.length, 100); };
const mark = (state, type, by, more = {}) => { state.last = { n: ++state.seq, type, by, ...more }; };
/** Orden alrededor de la mesa; en parejas siempre se alternan, aunque el anfitrión cambie el orden. */
function ring(state) {
  const ids = state.players.map((player) => player.id); if (!state.pairs) return ids;
  const mine = ids.filter((id) => state.teams[id] === state.teams[ids[0]]); const other = ids.filter((id) => !mine.includes(id)); return mine.flatMap((id, i) => [id, other[i]]);
}
function after(state, id) { const order = ring(state); const alive = active(state); const at = order.indexOf(id); for (let i = 1; i <= order.length; i++) { const next = order[(at + i) % order.length]; if (alive.includes(next)) return next; } return null; }
const sidesFor = (state, id) => (state.chain.length ? ['left', 'right'].filter((side) => state.free || orient(state.chain, ends(id), side)) : ['right']);
const fits = (state, id) => sidesFor(state, id).length > 0;
const canPlay = (state, id) => state.hands[id].some((tile) => fits(state, tile));
function playable(state, id) {
  if (state.phase !== 'playing' || !Object.hasOwn(state.hands, id) || state.out.includes(id) || (!state.free && state.turn !== id)) return {};
  return Object.fromEntries(state.hands[id].filter((tile) => !state.must || tile === state.must).map((tile) => [tile, sidesFor(state, tile)]).filter(([, sides]) => sides.length));
}
/** Abre la mula más alta; si nadie tiene mulas, la ficha de más puntos. */
function firstTile(state) {
  const rank = (tile) => { const [a, b] = ends(tile); return (a === b ? 1000 : 0) + (a + b) * 10 + b; }; let best = null;
  for (const id of active(state)) for (const tile of state.hands[id]) if (!best || rank(tile) > rank(best.tile)) best = { id, tile };
  state.turn = state.opener = best.id; state.must = best.tile;
}
function deal(state) {
  const people = active(state); const top = people.length > 4 ? 9 : 6; const each = top === 9 ? 6 : 7; const tiles = [];
  for (let a = 0; a <= top; a++) for (let b = a; b <= top; b++) tiles.push(`${a}-${b}`);
  shuffle(tiles); for (const { id } of state.players) state.hands[id] = people.includes(id) ? tiles.splice(0, each) : [];
  Object.assign(state, { top, boneyard: tiles, chain: [], anchor: 0, passes: [], result: null, phase: 'playing', turn: null, must: null }); state.hand++;
  if (!state.free) { if (state.hand === 1) firstTile(state); else { if (!people.includes(state.opener)) state.opener = after(state, state.opener); state.turn = state.opener; } }
  mark(state, 'deal', null); state.round = state.seq; note(state, `Mano ${state.hand}`);
}
function match(state) {
  const count = state.players.length; state.pairs = state.pairs && count === 4 && !state.out.length; state.teams = Object.fromEntries(state.players.map(({ id }, i) => [id, i % 2]));
  Object.assign(state, { hand: 0, winner: null, winners: [], scores: Object.fromEntries(state.players.map(({ id }) => [id, 0])) }); deal(state);
}
/** Nadie puede jugar y ninguna ficha del pozo serviría. */
const blocked = (state) => state.chain.length > 0 && ![...state.boneyard, ...active(state).flatMap((id) => state.hands[id])].some((tile) => ['left', 'right'].some((side) => orient(state.chain, ends(tile), side)));
function crown(state, id) { state.winner = id; state.winners = active(state).filter((other) => groupOf(state, other) === groupOf(state, id)); state.phase = 'finished'; state.turn = null; note(state, `Ganó ${state.winners.map((who) => nameOf(state, who)).join(' y ')}`); }
function finish(state) {
  const people = active(state); const totals = new Map(); for (const id of people) totals.set(groupOf(state, id), (totals.get(groupOf(state, id)) || 0) + sum(state.hands[id]));
  const out = people.find((id) => !state.hands[id].length); const low = Math.min(...totals.values()); const lowest = [...totals].filter(([, total]) => total === low).map(([group]) => group); const tie = !out && lowest.length > 1;
  const by = tie ? null : out ?? people.filter((id) => groupOf(state, id) === lowest[0]).sort((a, b) => sum(state.hands[a]) - sum(state.hands[b]))[0]; const group = by && groupOf(state, by);
  const points = tie ? 0 : [...totals].reduce((total, [key, value]) => total + (key === group ? 0 : value), 0);
  state.result = { reason: out ? 'domino' : 'tranque', by, points, rows: people.map((id) => ({ id, tiles: [...state.hands[id]], sum: sum(state.hands[id]), won: !tie && groupOf(state, id) === group })) };
  if (by) { for (const { id } of state.players) if (groupOf(state, id) === group) state.scores[id] += points; state.opener = by; }
  state.phase = 'count'; state.turn = null; state.must = null; mark(state, 'end', by);
  note(state, `${out ? `${nameOf(state, by)} dominó` : tie ? 'Tranque empatado' : `Tranque: gana ${nameOf(state, by)}`}${tie ? '' : ` (+${points})`}`);
  if (!state.free && by && state.scores[by] >= state.goal) crown(state, by);
}

/** Lo que solo hace quien tiene el turno en «Por turnos». */
export const turnActions = ['play', 'draw', 'pass', 'recover', 'undo'];
export function init(players, free = true, previous, config) {
  if (!Array.isArray(players) || players.length < 1 || players.length > 8 || new Set(players.map((player) => player?.id)).size !== players.length) fail('El dominó admite de 1 a 8 personas');
  const wish = config ?? previous; const state = {
    title: 'Dominó', host: players[0].id, free: Boolean(free), players: players.map(({ id, name }) => ({ id, name })), out: [], hands: {}, seq: previous?.seq || 0,
    goal: GOALS.includes(wish?.goal) ? wish.goal : 100, pairs: wish?.pairs === true, log: [], history: [] };
  match(state); return state;
}
export function action(state, id, a) {
  if (!a || typeof a.type !== 'string') fail('Acción no válida');
  if (!Object.hasOwn(state.hands, id) || state.out.includes(id)) fail('No estás en esta partida');
  const { type } = a; const host = state.host === id;
  if (type === 'config') {
    if (!host) fail('Solo la persona anfitriona cambia los ajustes');
    const goal = a.goal ?? state.goal; const pairs = a.pairs ?? state.pairs;
    if (!GOALS.includes(goal)) fail('Elige una meta de 50, 100, 150 o 200'); if (typeof pairs !== 'boolean') fail('Elige individual o parejas');
    if (pairs && !state.pairs && (state.players.length !== 4 || state.out.length)) fail('Las parejas son para cuatro personas');
    if (pairs === state.pairs && !state.free && state.phase !== 'finished' && Math.max(...Object.values(state.scores)) >= goal) fail('Alguien ya llegó a esa meta');
    state.goal = goal; if (pairs !== state.pairs) { state.pairs = pairs; state.history = []; match(state); } return;
  }
  if (type === 'undo') {
    if (!state.free || !state.history.length) fail('No hay movimientos para deshacer');
    const { history, seq, log, host: owner, goal, players } = state; const old = history.pop(); Object.assign(state, old, { history, seq, log, host: owner, goal, players }); mark(state, 'undo', id); note(state, `${nameOf(state, id)} deshizo`); return;
  }
  if (type === 'next') { if (state.phase !== 'count') fail('La mano no ha terminado'); state.history = []; deal(state); return; }
  const save = () => { if (!state.free) return; const { history, log, ...rest } = state; history.push(structuredClone(rest)); if (history.length > MAX_HISTORY) history.shift(); };
  if (type === 'score') { // ajuste a mano de la mesa libre
    if (!state.free) fail('En guiado los puntos se cuentan solos'); if (typeof a.playerId !== 'string' || !Object.hasOwn(state.scores, a.playerId)) fail('Esa persona no está en la partida');
    if (!Number.isInteger(a.value) || a.value < 0 || a.value > 9999) fail('Los puntos no son válidos'); save(); state.scores[a.playerId] = a.value; return;
  }
  if (type === 'deal') { if (!state.free || !host) fail('Solo la persona anfitriona reparte en la mesa libre'); state.history = []; deal(state); return; }
  if (state.phase !== 'playing') fail('La mano ya terminó');
  if (type === 'count') { if (!state.free) fail('El conteo es automático'); if (!blocked(state) && active(state).every((who) => state.hands[who].length)) fail('Todavía hay jugadas'); save(); finish(state); return; }
  if (!state.free && state.turn !== id) fail(`Le toca a ${nameOf(state, state.turn)}`);
  const hand = state.hands[id];
  if (type === 'play') {
    if (typeof a.tileId !== 'string' || !hand.includes(a.tileId)) fail('No tienes esa ficha'); if (a.side !== 'left' && a.side !== 'right') fail('El extremo no es válido'); if (a.flipped !== undefined && typeof a.flipped !== 'boolean') fail('Ficha no válida');
    if (state.must && a.tileId !== state.must) fail(`Se abre con ${state.must.replace('-', '|')}`);
    const shown = orient(state.chain, ends(a.tileId), a.side, state.free, a.flipped); if (!shown) fail('Esa ficha no encaja ahí');
    save(); const tile = { id: a.tileId, a: shown[0], b: shown[1], owner: id }; if (a.side === 'left' && state.chain.length) { state.chain.unshift(tile); state.anchor++; } else state.chain.push(tile);
    hand.splice(hand.indexOf(a.tileId), 1); state.passes = []; state.must = null; mark(state, 'play', id, { tile: a.tileId }); note(state, `${nameOf(state, id)}: ${shown.join('|')}`);
    if (!state.free) { if (!hand.length || blocked(state)) finish(state); else state.turn = after(state, id); }
  } else if (type === 'draw') {
    if (!state.boneyard.length) fail('El pozo está vacío'); if (!state.free && canPlay(state, id)) fail('Ya puedes jugar una ficha');
    save(); hand.push(state.boneyard.pop()); mark(state, 'draw', id); note(state, `${nameOf(state, id)} robó`);
  } else if (type === 'pass') {
    if (!state.free && canPlay(state, id)) fail('Puedes jugar una ficha'); if (!state.free && state.boneyard.length) fail('Primero roba del pozo');
    save(); state.passes = [...state.passes.filter((who) => who !== id), id]; mark(state, 'pass', id); note(state, `${nameOf(state, id)} pasó`); if (!state.free) state.turn = after(state, id);
  } else if (type === 'recover') {
    if (!state.free) fail('En guiado la ficha jugada se queda'); const at = state.chain.findIndex((tile) => tile.id === a.tileId);
    if (at < 0 || state.chain[at].owner !== id) fail('Solo recuperas tus fichas'); if (at !== 0 && at !== state.chain.length - 1) fail('Solo se recupera la ficha de un extremo');
    save(); state.chain.splice(at, 1); if (at < state.anchor || state.anchor >= state.chain.length) state.anchor = Math.max(0, state.anchor - 1); hand.push(a.tileId); mark(state, 'recover', id); note(state, `${nameOf(state, id)} recuperó una ficha`);
  } else fail('Acción desconocida');
}
/** Quien se va devuelve sus fichas al pozo; en guiado sigue el turno y gana quien quede. */
export function retire(state, id) {
  if (!Object.hasOwn(state.hands, id) || state.out.includes(id)) return;
  const next = after(state, id); state.out.push(id); state.boneyard = shuffle([...state.boneyard, ...state.hands[id]]); state.hands[id] = []; state.passes = state.passes.filter((who) => who !== id); state.history = []; note(state, `${nameOf(state, id)} se retiró`);
  const people = active(state); if (state.free || state.phase === 'finished' || !people.length) { if (!people.length) state.turn = null; return; }
  if (new Set(people.map((who) => groupOf(state, who))).size === 1 && state.players.length > 1) { crown(state, people[0]); return; }
  if (state.phase !== 'playing') return;
  if (state.must) firstTile(state); else if (state.turn === id) { state.turn = next; if (!state.chain.length) state.opener = next; }
  if (blocked(state)) finish(state);
}
/** Abre id la primera mano. Si se eligió al azar (random) en guiado manda la regla: la mula más alta. */
export function first(state, id, random) {
  if (state.free || state.hand !== 1 || state.chain.length) return undefined;
  if (!random) { state.turn = state.opener = id; state.must = null; }
  return state.opener;
}
export function reorder(state, ids) {
  const fresh = state.hand === 1 && !state.chain.length; state.players.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
  if (fresh && state.pairs) state.teams = Object.fromEntries(state.players.map(({ id }, i) => [id, i % 2])); // antes de la primera ficha el orden decide las parejas
}
export function view(state, id) {
  const own = Object.hasOwn(state.hands, id) && !state.out.includes(id); const moves = playable(state, id); const mine = own && state.phase === 'playing' && (state.free || state.turn === id); const stuck = mine && !Object.keys(moves).length;
  return {
    title: state.title, host: state.host, free: state.free, phase: state.phase, top: state.top, hand: own ? [...state.hands[id]] : [], chain: state.chain, anchor: state.anchor, pool: state.boneyard.length,
    players: state.players.map((player) => ({ ...player, count: state.hands[player.id].length, score: state.scores[player.id], team: state.pairs ? state.teams[player.id] : null, out: state.out.includes(player.id) })), ring: ring(state),
    turn: state.turn, winner: state.winner, winners: state.winners, goal: state.goal, pairs: state.pairs, round: state.round, must: mine ? state.must : null, playable: moves, canDraw: mine && state.boneyard.length > 0 && (state.free || stuck), canPass: mine && (state.free || (stuck && !state.boneyard.length)),
    canCount: state.free && own && state.phase === 'playing' && (blocked(state) || active(state).some((who) => !state.hands[who].length)), passes: state.passes, last: state.last, result: state.result, log: state.log, canUndo: state.free && state.history.length > 0,
  };
}
