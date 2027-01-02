// Catán: colonizar una isla de hexágonos. Guiado lleva turnos, fases y reglas; libre solo cuida que nada se duplique ni se pierda.
// Con más de cuatro personas la isla es de 37 hexágonos y, para no esperar la vuelta entera, se usa la construcción especial de la
// ampliación oficial: quien aparta su lugar (reserve) construye al acabar el turno de otra persona, sin comerciar ni jugar cartas.
// Solo se detiene en quien lo apartó y puede pagar algo; los puntos ganados ahí valen para vencer hasta su propio turno.
import { randomInt } from 'node:crypto';
import { COST, DEV, RES, STOCK, islandMap } from '../public/tres/islas-mapa.js';

const KITS = {
  2: { land: { madera: 4, lana: 4, trigo: 4, arcilla: 3, mineral: 3, desierto: 1 }, numbers: [2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12], ports: [...Array(4).fill('any'), ...RES], bank: 19, deck: { knight: 14, point: 5, roads: 2, plenty: 2, monopoly: 2 } },
  3: { land: { madera: 8, lana: 8, trigo: 7, arcilla: 6, mineral: 6, desierto: 2 }, numbers: [2, 12, 12, ...[3, 4, 5, 6, 8, 9, 10, 11].flatMap((n) => [n, n, n, n])], ports: [...Array(6).fill('any'), ...RES, 'lana'], bank: 38, deck: { knight: 28, point: 10, roads: 4, plenty: 4, monopoly: 4 } },
};
const NAMES = { road: 'camino', town: 'pueblo', city: 'ciudad' };
const UNDO = 30;
const fail = (text) => { throw new Error(text); };
const need = (ok, text) => { if (!ok) fail(text); };
const shuffle = (list) => { for (let i = list.length - 1; i > 0; i--) { const j = randomInt(i + 1); [list[i], list[j]] = [list[j], list[i]]; } return list; };
const spread = (counts) => Object.entries(counts).flatMap(([key, n]) => Array(n).fill(key));
const none = () => Object.fromEntries(RES.map((r) => [r, 0]));
const total = (cards) => RES.reduce((sum, r) => sum + cards[r], 0);
const covers = (cards, cost) => Object.entries(cost).every(([r, n]) => cards[r] >= n);
const shift = (from, to, cards) => { for (const [r, n] of Object.entries(cards)) { from[r] -= n; to[r] += n; } };
const says = (cards) => Object.entries(cards).filter(([, n]) => n).map(([r, n]) => `${n} de ${r}`).join(', ');
/** Recursos que llegan de internet: {madera: 2, ...} con enteros de 0 a 99. */
function bundle(value, empty = false) {
  need(value !== null && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).every((key) => RES.includes(key)), 'Recursos no válidos');
  const cards = none(); for (const r of RES) if (Object.hasOwn(value, r)) { need(Number.isInteger(value[r]) && value[r] >= 0 && value[r] <= 99, 'Cantidad no válida'); cards[r] = value[r]; }
  need(empty || total(cards) > 0, 'Elige al menos un recurso'); return cards;
}
const within = (value, length, text) => { need(Number.isInteger(value) && value >= 0 && value < length, text); return value; };
const resource = (value) => { need(RES.includes(value), 'Recurso no válido'); return value; };
const validTarget = (value) => Number.isInteger(value) && value >= 8 && value <= 14;

/** Terrenos, números (6 y 8 nunca juntos) y puertos al azar. */
function layBoard(n) {
  const kit = KITS[n]; const map = islandMap(n); const lands = shuffle(spread(kit.land)); let red;
  do { // los rojos van primero, en lugares que no se tocan
    red = []; for (const at of shuffle(map.hexes.map((_, index) => index))) if (lands[at] !== 'desierto' && !map.hexes[at].near.some((other) => red.includes(other))) red.push(at);
  } while (red.length < kit.numbers.filter((number) => number === 6 || number === 8).length);
  const reds = shuffle(kit.numbers.filter((number) => number === 6 || number === 8)); const rest = shuffle(kit.numbers.filter((number) => number !== 6 && number !== 8)); red.length = reds.length;
  const hexes = lands.map((t, at) => ({ t, n: t === 'desierto' ? null : red.includes(at) ? reds[red.indexOf(at)] : rest.pop() }));
  const first = randomInt(map.coast.length); const kinds = shuffle([...kit.ports]);
  const ports = kinds.map((kind, index) => ({ edge: map.coast[(first + Math.floor((index * map.coast.length) / kinds.length)) % map.coast.length].edge, kind }));
  return { hexes, ports, robber: lands.indexOf('desierto') };
}

/** Lo que solo hace quien tiene el turno en «Por turnos». */
export const turnActions = ['roll', 'build', 'remove', 'buy', 'dev', 'robber', 'steal', 'take', 'bank', 'undo'];
export function init(players, free, previous, config) {
  const size = players.length > 4 ? 3 : 2; const kit = KITS[size]; const ids = players.map((p) => p.id);
  const target = [config?.target, previous?.target].find(validTarget) ?? 10;
  return {
    host: ids[0], free: Boolean(free), size, target, pay: Boolean(previous?.pay), ...layBoard(size),
    players: players.map(({ id, name }) => ({ id, name, cards: none(), dev: [], knights: 0, out: false })),
    nodes: {}, edges: {}, bank: Object.fromEntries(RES.map((r) => [r, kit.bank])), deck: shuffle(spread(kit.deck)), used: [],
    phase: free ? 'free' : 'place', turn: free ? null : ids[0], queue: free ? [] : [...ids, ...[...ids].reverse()], spot: null, starter: ids[0],
    dice: null, back: null, played: false, roadsLeft: 0, owed: {}, victims: [], offer: null, reserve: [], special: [], after: null, loot: false,
    road: null, army: null, winner: null, tick: 0, events: [], history: [], log: [],
  };
}

// --- Consultas ---
const person = (s, id) => s.players.find((p) => p.id === id);
const mapOf = (s) => islandMap(s.size);
const active = (s) => s.players.filter((p) => !p.out);
const built = (s, id, kind) => (kind === 'road' ? Object.values(s.edges).filter((owner) => owner === id).length : Object.values(s.nodes).filter((node) => node.p === id && node.city === (kind === 'city')).length);
const left = (s, id, kind) => STOCK[kind] - built(s, id, kind);
const openPoints = (s, id) => built(s, id, 'town') + 2 * built(s, id, 'city') + (s.road === id ? 2 : 0) + (s.army === id ? 2 : 0);
const pointsOf = (s, p) => openPoints(s, p.id) + p.dev.filter((card) => card.k === 'point').length;
/** Camino sin bifurcaciones más largo. Un pueblo rival en un cruce lo corta. */
function roadLength(s, id) {
  const { nodes, edges } = mapOf(s); const mine = (edge) => s.edges[edge] === id; let best = 0;
  const walk = (node, seen) => { best = Math.max(best, seen.size); if (seen.size && s.nodes[node] && s.nodes[node].p !== id) return; for (const edge of nodes[node].edges) if (mine(edge) && !seen.has(edge)) { seen.add(edge); walk(edges[edge].a === node ? edges[edge].b : edges[edge].a, seen); seen.delete(edge); } };
  for (const edge of Object.keys(s.edges)) if (mine(edge)) { walk(edges[edge].a, new Set()); walk(edges[edge].b, new Set()); }
  return best;
}
/** Quien tiene el premio lo conserva en empate; si nadie lo tiene, hace falta ser la única persona con más. */
function award(s, holder, score, least) {
  const list = active(s).map((p) => [p.id, score(p)]); const top = Math.max(0, ...list.map(([, n]) => n)); if (top < least) return null;
  const best = list.filter(([, n]) => n === top).map(([id]) => id); return best.includes(holder) ? holder : best.length === 1 ? best[0] : null;
}
function prizes(s) { s.road = award(s, s.road, (p) => roadLength(s, p.id), 5); s.army = award(s, s.army, (p) => p.knights, 3); }
const far = (s, at) => !s.nodes[at] && mapOf(s).nodes[at].near.every((other) => !s.nodes[other]);
const linked = (s, id, edge) => { const map = mapOf(s); const { a, b } = map.edges[edge]; return [a, b].some((node) => (s.nodes[node] ? s.nodes[node].p === id : map.nodes[node].edges.some((other) => s.edges[other] === id))); };
/** Lugares donde esta persona puede poner cada pieza ahora, sin mirar el costo. */
function spots(s, id) {
  const map = mapOf(s); const keys = (list, test) => list.flatMap((_, index) => (test(index) ? [index] : [])); const empty = { road: [], town: [], city: [] };
  const own = (at) => s.nodes[at]?.p === id && !s.nodes[at].city;
  const has = (kind) => left(s, id, kind) > 0; const p = person(s, id); if (!p || p.out || s.winner && !s.free) return empty;
  if (s.free) return { road: has('road') ? keys(map.edges, (at) => !s.edges[at]) : [], town: has('town') ? keys(map.nodes, (at) => !s.nodes[at]) : [], city: has('city') ? keys(map.nodes, (at) => !s.nodes[at] || own(at)) : [] };
  if (s.turn !== id) return empty;
  if (s.phase === 'place') return { ...empty, ...(s.spot === null ? { town: keys(map.nodes, (at) => far(s, at)) } : { road: map.nodes[s.spot].edges.filter((edge) => !s.edges[edge]) }) };
  const road = has('road') ? keys(map.edges, (at) => !s.edges[at] && linked(s, id, at)) : [];
  if (s.phase === 'roads') return { ...empty, road };
  if (!['main', 'special'].includes(s.phase)) return empty;
  return { road, town: has('town') ? keys(map.nodes, (at) => far(s, at) && map.nodes[at].edges.some((edge) => s.edges[edge] === id)) : [], city: has('city') ? keys(map.nodes, own) : [] };
}
/** Tipo de cambio con el banco para cada recurso. */
function rates(s, id) {
  const { edges } = mapOf(s); const mine = new Set(s.ports.filter(({ edge }) => [edges[edge].a, edges[edge].b].some((node) => s.nodes[node]?.p === id)).map((port) => port.kind));
  return Object.fromEntries(RES.map((r) => [r, mine.has(r) ? 2 : mine.has('any') ? 3 : 4]));
}
const neighbours = (s, hex) => [...new Set(mapOf(s).hexes[hex].nodes.flatMap((node) => (s.nodes[node] ? [s.nodes[node].p] : [])))];

// --- Pasos ---
const say = (s, text) => { s.log.unshift(text); };
const tell = (s, event) => { s.events.push(event); };
const pay = (s, p, cost) => { shift(p.cards, s.bank, cost); tell(s, { type: 'pay', id: p.id, cards: { ...cost } }); };
function produce(s, sum) {
  const map = mapOf(s); const asks = [];
  s.hexes.forEach((hex, at) => { if (hex.n !== sum || at === s.robber) return; for (const node of map.hexes[at].nodes) { const here = s.nodes[node]; if (here) asks.push({ hex: at, id: here.p, r: hex.t, n: here.city ? 2 : 1 }); } });
  const gains = [];
  for (const r of RES) { // si el banco no alcanza para todos nadie recibe, salvo que solo cobre una persona
    const list = asks.filter((ask) => ask.r === r); const wanted = list.reduce((sum2, ask) => sum2 + ask.n, 0); if (!wanted) continue;
    if (wanted > s.bank[r] && new Set(list.map((ask) => ask.id)).size > 1) { say(s, `El banco no tiene suficiente ${r}: nadie recibe`); continue; }
    for (const ask of list) { const n = Math.min(ask.n, s.bank[r]); if (!n) continue; shift(s.bank, person(s, ask.id).cards, { [r]: n }); gains.push({ ...ask, n }); }
  }
  tell(s, { type: 'gain', gains, hexes: s.hexes.flatMap((hex, at) => (hex.n === sum && at !== s.robber ? [at] : [])) });
}
function begin(s, id) { // abre el turno de alguien
  Object.assign(s, { turn: id, phase: 'roll', played: false, offer: null, roadsLeft: 0, victims: [], owed: {}, back: null, after: null, special: [], spot: null, reserve: s.reserve.filter((other) => other !== id) });
  for (const card of person(s, id).dev) card.fresh = false;
}
function next(s, from) { const at = s.players.findIndex((p) => p.id === from); for (let i = 1; i <= s.players.length; i++) { const p = s.players[(at + i) % s.players.length]; if (!p.out) return begin(s, p.id); } }
/** Construcción especial: pasa a quien la apartó y puede pagar algo; si no hay nadie, al siguiente turno. */
function extra(s) {
  while (s.special.length) {
    const id = s.special.shift(); s.reserve = s.reserve.filter((other) => other !== id); const p = person(s, id); if (!p || p.out) continue;
    Object.assign(s, { turn: id, phase: 'special' }); const open = spots(s, id);
    if (['road', 'town', 'city'].some((kind) => open[kind].length && covers(p.cards, COST[kind])) || (s.deck.length && covers(p.cards, COST.dev))) return;
  }
  next(s, s.after);
}
function finish(s) {
  const at = s.players.findIndex((p) => p.id === s.turn); s.offer = null; s.after = s.turn;
  s.special = s.players.map((_, i) => s.players[(at + 1 + i) % s.players.length].id).filter((id) => id !== s.turn && s.reserve.includes(id)); extra(s);
}
function advancePlace(s) { s.spot = null; s.queue.shift(); openPlace(s); }
function openPlace(s) { if (s.queue.length) { s.turn = s.queue[0]; return; } const first = person(s, s.starter); if (first && !first.out) begin(s, first.id); else next(s, s.starter); }
function toRobber(s, back) { s.back = back; s.phase = 'robber'; }
function rob(s, p, from) {
  const victim = person(s, from); const pile = RES.flatMap((r) => Array(victim.cards[r]).fill(r)); if (!pile.length) return;
  const r = pile[randomInt(pile.length)]; shift(victim.cards, p.cards, { [r]: 1 }); tell(s, { type: 'steal', from, to: p.id, r }); say(s, `${p.name} le robó una carta a ${victim.name}`);
}
function settle(s) { // premios y victoria: solo se gana en el propio turno
  prizes(s);
  if (s.free) { s.victims = s.victims.filter((id) => total(person(s, id).cards) > 0); s.loot = s.loot && s.victims.length > 0; s.winner = active(s).find((p) => pointsOf(s, p) >= s.target)?.id ?? null; return; }
  if (s.winner || ['place', 'special'].includes(s.phase)) return;
  const p = person(s, s.turn); if (p && !p.out && pointsOf(s, p) >= s.target) win(s, p);
}
function win(s, p) { s.winner = p.id; s.phase = 'won'; s.offer = null; say(s, `${p.name} ganó la partida`); }
const roster = (s) => s.players.map((p) => p.id);
/** Quien ya salió de la sala no viene en ids: queda al final. */
function sortPlayers(s, ids) { const at = (p) => (ids.includes(p.id) ? ids.indexOf(p.id) : ids.length); s.players.sort((a, b) => at(a) - at(b)); }

// --- Acciones ---
const host = (s, id) => need(s.host === id, 'Solo la persona anfitriona puede cambiar eso');
const fresh = (s) => !Object.keys(s.nodes).length && !Object.keys(s.edges).length;
const kindOf = (kind) => { need(Object.hasOwn(NAMES, kind), 'Pieza desconocida'); return kind; };
function putPiece(s, p, kind, at) { if (kind === 'road') s.edges[at] = p.id; else s.nodes[at] = { p: p.id, city: kind === 'city' }; tell(s, { type: 'build', id: p.id, kind, at }); say(s, `${p.name} puso ${kind === 'city' ? 'una' : 'un'} ${NAMES[kind]}`); }
function playCard(s, p, a) {
  const kind = a.card; need(Object.hasOwn(DEV, kind) && kind !== 'point', 'Carta desconocida');
  const index = p.dev.findIndex((card) => card.k === kind && (s.free || !card.fresh)); need(index >= 0, p.dev.some((card) => card.k === kind) ? 'Esa carta es nueva: juégala en otro turno' : 'No tienes esa carta');
  let cards; if (kind === 'plenty') { cards = bundle(a.cards, true); need(total(cards) === Math.min(2, total(s.bank)), 'Elige dos recursos'); need(covers(s.bank, cards), 'El banco no tiene esos recursos'); } if (kind === 'monopoly') resource(a.res);
  p.dev.splice(index, 1); s.used.push(kind); s.played = true; tell(s, { type: 'dev', id: p.id, kind }); say(s, `${p.name} jugó ${DEV[kind]}`);
  if (kind === 'knight') { p.knights += 1; if (!s.free) toRobber(s, s.phase); }
  if (kind === 'roads' && !s.free) { const back = s.phase; s.phase = 'roads'; s.roadsLeft = Math.min(2, left(s, p.id, 'road')); s.back = back; if (!s.roadsLeft || !spots(s, p.id).road.length) { s.phase = back; s.roadsLeft = 0; } }
  if (kind === 'plenty') { shift(s.bank, p.cards, cards); tell(s, { type: 'take', id: p.id, cards }); }
  if (kind === 'monopoly') for (const other of active(s)) { const n = other.cards[a.res]; if (other === p || !n) continue; shift(other.cards, p.cards, { [a.res]: n }); tell(s, { type: 'move', from: other.id, to: p.id, cards: { [a.res]: n } }); say(s, `${other.name} entregó ${n} de ${a.res}`); }
}
function bankTrade(s, p, a) {
  const give = bundle(a.give); const get = bundle(a.get); const rate = rates(s, p.id);
  need(covers(p.cards, give), 'No tienes esos recursos'); need(RES.every((r) => !give[r] || !get[r]), 'Pide algo distinto de lo que das');
  need(RES.every((r) => give[r] % rate[r] === 0) && RES.reduce((sum, r) => sum + give[r] / rate[r], 0) === total(get), 'El banco no acepta ese cambio'); need(covers(s.bank, get), 'El banco no tiene esos recursos');
  shift(p.cards, s.bank, give); shift(s.bank, p.cards, get); tell(s, { type: 'pay', id: p.id, cards: give }); tell(s, { type: 'take', id: p.id, cards: get }); say(s, `${p.name} cambió ${says(give)} por ${says(get)}`);
}
function roll(s, p) { s.dice = [randomInt(1, 7), randomInt(1, 7)]; const sum = s.dice[0] + s.dice[1]; tell(s, { type: 'roll', id: p.id, dice: [...s.dice] }); say(s, `${p.name} tiró ${sum}`); if (sum !== 7) produce(s, sum); return sum; }
function moveRobber(s, p, at) { within(at, s.hexes.length, 'Ese lugar no existe'); need(at !== s.robber, 'Llévalo a otro hexágono'); s.robber = at; tell(s, { type: 'robber', hex: at }); say(s, `${p.name} movió al ladrón`); return neighbours(s, at).filter((id) => id !== p.id && total(person(s, id).cards) > 0); }

function freeAction(s, p, a) {
  const save = () => { const { history, log, hexes, ports, host: h, tick, events, size, free, pay: charge, ...rest } = s; s.history.push(structuredClone(rest)); if (s.history.length > UNDO) s.history.shift(); };
  switch (a.type) {
    case 'undo': { const old = s.history.pop(); need(old, 'No hay nada que deshacer'); const ids = roster(s); Object.assign(s, old); sortPlayers(s, ids); say(s, `${p.name} deshizo lo último`); return; }
    case 'roll': save(); roll(s, p); return;
    case 'build': { const kind = kindOf(a.kind); need(Number.isInteger(a.at) && spots(s, p.id)[kind].includes(a.at), left(s, p.id, kind) ? 'Ese lugar no está libre' : `Ya no te quedan piezas de ${NAMES[kind]}`); need(!s.pay || covers(p.cards, COST[kind]), 'No te alcanza'); save(); if (s.pay) pay(s, p, COST[kind]); putPiece(s, p, kind, a.at); return; }
    case 'remove': {
      need(['edge', 'node'].includes(a.on) && Number.isInteger(a.at), 'Pieza desconocida'); const list = a.on === 'edge' ? s.edges : s.nodes; need(Object.hasOwn(list, a.at), 'Ahí no hay nada'); const piece = list[a.at]; need((piece.p ?? piece) === p.id, 'Esa pieza no es tuya');
      save(); if (piece.city && left(s, p.id, 'town') > 0) piece.city = false; else delete list[a.at]; say(s, `${p.name} quitó una pieza`); return; }
    case 'buy': need(s.deck.length, 'Ya no quedan cartas'); need(!s.pay || covers(p.cards, COST.dev), 'No te alcanza'); save(); if (s.pay) pay(s, p, COST.dev); p.dev.push({ k: s.deck.pop(), fresh: false }); tell(s, { type: 'buy', id: p.id }); say(s, `${p.name} tomó una carta`); return;
    case 'dev': { const copy = structuredClone({ ...s, history: [] }); playCard(s, p, a); const { history, log, hexes, ports, host: h, tick, events, size, free, pay: charge, ...rest } = copy; s.history.push(rest); if (s.history.length > UNDO) s.history.shift(); return; }
    case 'robber': within(a.hex, s.hexes.length, 'Ese lugar no existe'); need(a.hex !== s.robber, 'Llévalo a otro hexágono'); save(); s.victims = moveRobber(s, p, a.hex); s.loot = true; return;
    case 'steal': need(s.loot && s.victims.includes(a.from) && a.from !== p.id, 'Mueve antes al ladrón junto a esa persona'); save(); s.loot = false; s.victims = []; rob(s, p, a.from); return;
    case 'take': { const cards = bundle(a.cards); need(covers(s.bank, cards), 'El banco no tiene esos recursos'); save(); shift(s.bank, p.cards, cards); tell(s, { type: 'take', id: p.id, cards }); say(s, `${p.name} tomó ${says(cards)}`); return; }
    case 'return': { const cards = bundle(a.cards); need(covers(p.cards, cards), 'No tienes esos recursos'); save(); pay(s, p, cards); say(s, `${p.name} devolvió ${says(cards)}`); return; }
    case 'give': { const cards = bundle(a.cards); const to = person(s, a.to); need(to && to !== p && !to.out, 'Elige a otra persona'); need(covers(p.cards, cards), 'No tienes esos recursos'); save(); shift(p.cards, to.cards, cards); tell(s, { type: 'move', from: p.id, to: to.id, cards }); say(s, `${p.name} le dio ${says(cards)} a ${to.name}`); return; }
    case 'bank': { const give = bundle(a.give); const get = bundle(a.get); need(covers(p.cards, give), 'No tienes esos recursos'); need(RES.every((r) => s.bank[r] + give[r] >= get[r]), 'El banco no tiene esos recursos'); save(); pay(s, p, give); shift(s.bank, p.cards, get); tell(s, { type: 'take', id: p.id, cards: get }); say(s, `${p.name} cambió ${says(give)} por ${says(get)}`); return; } // sin tipo de cambio: lo acuerda la mesa
    default: fail('Acción desconocida');
  }
}

function guidedAction(s, p, a) {
  need(!s.winner, 'La partida ya terminó');
  const mine = s.turn === p.id; const turn = (...phases) => { need(mine, `Le toca a ${person(s, s.turn)?.name}`); need(phases.includes(s.phase), 'Ahora no puedes hacer eso'); };
  switch (a.type) {
    case 'discard': { need(Object.hasOwn(s.owed, p.id), 'No tienes que descartar'); const cards = bundle(a.cards); need(total(cards) === s.owed[p.id], `Descarta ${s.owed[p.id]}`); need(covers(p.cards, cards), 'No tienes esos recursos'); pay(s, p, cards); delete s.owed[p.id]; say(s, `${p.name} descartó ${total(cards)}`); if (!Object.keys(s.owed).length) toRobber(s, 'main'); return; }
    case 'answer': need(s.offer && !mine && !p.out, 'No hay una oferta'); need(typeof a.yes === 'boolean', 'Respuesta no válida'); need(!a.yes || covers(p.cards, s.offer.get), 'No tienes lo que pide'); s.offer.answers[p.id] = a.yes; return;
    case 'reserve': need(typeof a.value === 'boolean' && s.players.length > 4, 'Acción no válida'); need(!mine && s.phase !== 'place', 'Apártalo en el turno de otra persona'); s.reserve = s.reserve.filter((id) => id !== p.id); if (a.value) s.reserve.push(p.id); return;
    case 'undo': turn('place'); need(s.spot !== null, 'No hay nada que deshacer'); delete s.nodes[s.spot]; if (built(s, p.id, 'town') === 1) for (const hex of mapOf(s).nodes[s.spot].hexes) { const { t } = s.hexes[hex]; if (t !== 'desierto') shift(p.cards, s.bank, { [t]: 1 }); } s.spot = null; return;
    case 'build': {
      turn('place', 'roads', 'main', 'special'); const kind = kindOf(a.kind); need(Number.isInteger(a.at) && spots(s, p.id)[kind].includes(a.at), 'Ahí no se puede construir');
      if (s.phase === 'place') {
        putPiece(s, p, kind, a.at); if (kind === 'road') { advancePlace(s); return; }
        s.spot = a.at; if (built(s, p.id, 'town') !== 2) return;
        const gains = []; for (const hex of mapOf(s).nodes[a.at].hexes) { const { t } = s.hexes[hex]; if (t === 'desierto' || !s.bank[t]) continue; shift(s.bank, p.cards, { [t]: 1 }); gains.push({ hex, id: p.id, r: t, n: 1 }); }
        tell(s, { type: 'gain', gains, hexes: [] }); return;
      }
      if (s.phase === 'roads') { putPiece(s, p, kind, a.at); s.roadsLeft -= 1; if (!s.roadsLeft || !spots(s, p.id).road.length) { s.roadsLeft = 0; s.phase = s.back; s.back = null; } return; }
      need(covers(p.cards, COST[kind]), 'No te alcanza'); pay(s, p, COST[kind]); putPiece(s, p, kind, a.at); return;
    }
    case 'roll': { turn('roll'); if (roll(s, p) !== 7) { s.phase = 'main'; return; } s.owed = Object.fromEntries(active(s).filter((q) => total(q.cards) > 7).map((q) => [q.id, Math.floor(total(q.cards) / 2)])); if (Object.keys(s.owed).length) s.phase = 'discard'; else toRobber(s, 'main'); return; }
    case 'robber': turn('robber'); s.victims = moveRobber(s, p, a.hex); if (s.victims.length > 1) { s.phase = 'steal'; return; } if (s.victims.length) rob(s, p, s.victims[0]); s.victims = []; s.phase = s.back; s.back = null; return;
    case 'steal': turn('steal'); need(s.victims.includes(a.from), 'Elige a alguien junto al ladrón'); rob(s, p, a.from); s.victims = []; s.phase = s.back; s.back = null; return;
    case 'buy': turn('main', 'special'); need(s.deck.length, 'Ya no quedan cartas'); need(covers(p.cards, COST.dev), 'No te alcanza'); pay(s, p, COST.dev); p.dev.push({ k: s.deck.pop(), fresh: true }); tell(s, { type: 'buy', id: p.id }); say(s, `${p.name} compró una carta`); return;
    case 'dev': turn('roll', 'main'); need(!s.played, 'Solo una carta por turno'); playCard(s, p, a); return;
    case 'bank': turn('main'); bankTrade(s, p, a); return;
    case 'offer': { turn('main'); const give = bundle(a.give); const get = bundle(a.get); need(covers(p.cards, give), 'No tienes esos recursos'); need(RES.every((r) => !give[r] || !get[r]), 'Pide algo distinto de lo que das'); need(active(s).length > 1, 'No hay con quién comerciar'); s.offer = { by: p.id, give, get, answers: {} }; say(s, `${p.name} ofrece ${says(give)} por ${says(get)}`); return; }
    case 'cancel': turn('main'); need(s.offer, 'No hay una oferta'); s.offer = null; return;
    case 'deal': { turn('main'); need(s.offer && typeof a.with === 'string' && Object.hasOwn(s.offer.answers, a.with) && s.offer.answers[a.with], 'Esa persona no aceptó'); const other = person(s, a.with); const { give, get } = s.offer; need(covers(p.cards, give) && covers(other.cards, get), 'Ya no tienen esos recursos'); shift(p.cards, other.cards, give); shift(other.cards, p.cards, get); tell(s, { type: 'move', from: p.id, to: other.id, cards: give }); tell(s, { type: 'move', from: other.id, to: p.id, cards: get }); say(s, `${p.name} y ${other.name} cambiaron ${says(give)} por ${says(get)}`); s.offer = null; return; }
    case 'done': turn('main', 'special', 'roads'); if (s.phase === 'roads') { s.phase = s.back; s.back = null; s.roadsLeft = 0; } else if (s.phase === 'special') extra(s); else finish(s); return;
    default: fail('Acción desconocida');
  }
}
export function action(s, id, a) {
  const p = person(s, id); need(p && !p.out, 'No estás en esta partida'); need(a && typeof a === 'object' && typeof a.type === 'string', 'Acción no válida');
  const old = s.events; s.events = [];
  try {
    if (a.type === 'target') { host(s, id); need(validTarget(a.value), 'La meta va de 8 a 14'); need(s.free || fresh(s), 'La partida ya empezó'); s.target = a.value; }
    else if (a.type === 'pay') { host(s, id); need(s.free && typeof a.value === 'boolean', 'Acción no válida'); s.pay = a.value; }
    else if (a.type === 'board') { host(s, id); need(fresh(s), 'Quita antes las piezas'); Object.assign(s, layBoard(s.size)); s.history = []; }
    else if (s.free) freeAction(s, p, a); else guidedAction(s, p, a);
  } catch (reason) { s.events = old; throw reason; }
  s.tick += 1; if (s.offer) for (const [other, yes] of Object.entries(s.offer.answers)) if (yes && !covers(person(s, other).cards, s.offer.get)) delete s.offer.answers[other];
  if (s.offer && !covers(person(s, s.offer.by).cards, s.offer.give)) s.offer = null;
  settle(s);
}

/** Se va de la partida: sus cartas vuelven al banco y al mazo, y sus piezas salen del tablero para no estorbar. */
export function retire(s, id) {
  const p = person(s, id); if (!p || p.out) return; p.out = true;
  shift(p.cards, s.bank, { ...p.cards }); s.deck = shuffle([...s.deck, ...p.dev.map((card) => card.k)]); p.dev = []; p.knights = 0;
  for (const [at, node] of Object.entries(s.nodes)) if (node.p === id) delete s.nodes[at]; for (const [at, owner] of Object.entries(s.edges)) if (owner === id) delete s.edges[at];
  s.history = []; s.events = []; s.tick += 1; s.reserve = s.reserve.filter((other) => other !== id); s.special = s.special.filter((other) => other !== id); s.victims = s.victims.filter((other) => other !== id); delete s.owed[id];
  if (s.offer) { if (s.offer.by === id) s.offer = null; else delete s.offer.answers[id]; }
  say(s, `${p.name} dejó la partida`);
  if (!s.free && !s.winner) {
    const rest = active(s); if (rest.length === 1) { prizes(s); win(s, rest[0]); return; } if (!rest.length) return;
    if (s.phase === 'place') { const current = s.queue[0] === id; s.queue = s.queue.filter((other) => other !== id); if (current) { s.spot = null; openPlace(s); } }
    else if (s.turn === id) { if (s.phase === 'special') extra(s); else next(s, id); }
    else if (s.phase === 'discard' && !Object.keys(s.owed).length) toRobber(s, 'main');
    else if (s.phase === 'steal' && !s.victims.length) { s.phase = s.back; s.back = null; }
  }
  settle(s);
}
export function reorder(s, ids) {
  sortPlayers(s, ids); if (s.phase !== 'place' || !fresh(s)) return;
  const list = roster(s).filter((id) => !person(s, id).out); const at = list.indexOf(s.turn); const order = [...list.slice(at), ...list.slice(0, at)]; // aún no hay piezas: la serpiente sigue el orden nuevo
  s.queue = [...order, ...[...order].reverse()]; s.starter = s.turn;
}

/** Abre id, antes de la primera aldea. */
export function first(s, id) { if (s.phase !== 'place' || !fresh(s)) return; s.turn = id; reorder(s, s.players.map((p) => p.id)); }
export function view(s, id) {
  const me = person(s, id); const over = Boolean(s.winner) && !s.free;
  return {
    host: s.host, free: s.free, size: s.size, target: s.target, pay: s.pay, hexes: s.hexes, ports: s.ports, robber: s.robber, nodes: s.nodes, edges: s.edges, bank: s.bank, deck: s.deck.length,
    phase: s.phase, turn: s.turn, winner: s.winner, dice: s.dice, step: s.phase === 'place' ? (s.spot === null ? 'town' : 'road') : null, spot: s.spot, roadsLeft: s.roadsLeft, owed: s.owed, victims: s.victims, loot: s.loot, offer: s.offer, reserve: s.reserve, fresh: fresh(s),
    players: s.players.map((p) => ({ id: p.id, name: p.name, out: p.out, count: total(p.cards), dev: p.dev.length, knights: p.knights, road: roadLength(s, p.id), longest: s.road === p.id, largest: s.army === p.id, points: over || p === me ? pointsOf(s, p) : openPoints(s, p.id), left: { road: left(s, p.id, 'road'), town: left(s, p.id, 'town'), city: left(s, p.id, 'city') } })),
    cards: me ? { ...me.cards } : null, hand: me ? me.dev.map((card) => ({ ...card })) : [], played: s.played, rates: me ? rates(s, id) : null, spots: spots(s, id),
    canUndo: s.free ? s.history.length > 0 : s.phase === 'place' && s.spot !== null && s.turn === id,
    tick: s.tick, events: s.events.map((event) => (event.type === 'steal' && ![event.from, event.to].includes(id) ? { ...event, r: null } : event)), log: s.log.slice(0, 40),
  };
}
