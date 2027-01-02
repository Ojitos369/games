// Barrios: compra de calles por turnos. El tablero, los precios, los alquileres y las cartas son propios.
import { randomInt } from 'node:crypto';
const SIZE = 40; const JAIL = 10; const SALARY = 200; const BAIL = 50; const HOUSES = 32; const HOTELS = 12; const MAX_CASH = 1_000_000;
const NAMES = {
  salida: 'Salida', carcel: 'Cárcel', descanso: 'Plaza de descanso', redada: 'A la cárcel', azar: 'Golpe de suerte', vecinos: 'Junta vecinal',
};
// Cada grupo: costo de casa. La renta sale del precio con la misma curva para todas las calles.
const BUILD = [60, 60, 100, 100, 150, 150, 200, 200]; const CURVE = [0.08, 0.4, 1.1, 2.6, 3.4, 4.2];
const street = (name, group, price) => ({ kind: 'calle', name, group, price, build: BUILD[group], rent: CURVE.map((k, n) => (n ? Math.round((price * k) / 5) * 5 : Math.round(price * k))) });
const station = (name) => ({ kind: 'estacion', name, group: 8, price: 200, rent: [25, 50, 100, 200] });
const service = (name, icon) => ({ kind: 'servicio', name, icon, group: 9, price: 150, rent: [4, 10] });
const tax = (name, amount) => ({ kind: 'impuesto', name, amount }); const spot = (kind) => ({ kind, name: NAMES[kind] });
export const BOARD = [
  spot('salida'), street('Calle del Agua', 0, 70), spot('azar'), street('Mercado Norte', 0, 70), street('Los Pinos', 0, 90), station('Estación Central'), street('La Alameda', 1, 110), spot('vecinos'), street('Talleres', 1, 130), tax('Recibo del predial', 90),
  spot('carcel'), street('Barrio del Río', 2, 150), street('Jardines Altos', 2, 150), service('Planta solar', 'sol'), street('Puerto Viejo', 2, 170), station('Estación del Puerto'), street('Los Arcos', 3, 190), spot('azar'), street('Colonia Naranja', 3, 190), street('La Luna', 3, 210),
  spot('descanso'), street('El Teatro', 4, 230), spot('vecinos'), street('Parque Centro', 4, 230), street('Mirador Sur', 4, 250), station('Estación del Valle'), street('San Telmo', 5, 270), street('La Fuente', 5, 270), service('Manantial', 'agua'), street('Las Terrazas', 5, 290),
  spot('redada'), street('El Cobre', 6, 310), street('Distrito Cívico', 6, 310), spot('vecinos'), street('Las Artes', 6, 330), station('Estación del Cerro'), spot('azar'), street('La Estrella', 7, 360), tax('Cuota de lujo', 180), street('Gran Mirador', 7, 420),
];
const CARDS = {
  azar: [
    ['Tu puesto de tamales ganó el concurso de la cuadra.', { cash: 120 }], ['Vendiste la bicicleta que ya nadie usaba.', { cash: 60 }], ['Un mural tuyo sale en el periódico.', { cash: 150 }],
    ['Te quedaste dormido y el taxi salió caro.', { cash: -25 }], ['Se cayó el internet: pagas al técnico.', { cash: -40 }], ['Sigue la música: llega hasta la Salida.', { go: 0 }],
    ['Hay función de estreno: ve a El Teatro.', { go: 21 }], ['Te invitan a desayunar a Puerto Viejo.', { go: 14 }], ['Desde Gran Mirador se ve toda la ciudad. Sube.', { go: 39 }],
    ['Olvidaste las llaves: regresa tres casillas.', { back: 3 }], ['Alcanzas el próximo tren. Si la estación tiene dueño, paga doble.', { near: 'estacion' }], ['Te toca leer el medidor más cercano. Si tiene dueño, paga diez veces los dados.', { near: 'servicio' }],
    ['Confundieron tu fiesta con un disturbio. Ve a la cárcel.', { jail: true }], ['Tu prima es abogada: sales de la cárcel sin pagar. Guárdala.', { keep: true }],
    ['Temporada de lluvias: repara techos. $30 por casa y $110 por hotel.', { repair: [30, 110] }], ['Perdiste la apuesta: invita aguas frescas, $30 a cada persona.', { each: -30 }],
  ],
  vecinos: [
    ['La rifa de la colonia llevaba tu número.', { cash: 180 }], ['Te devuelven el depósito del salón.', { cash: 75 }], ['Cuidaste plantas ajenas todo el mes.', { cash: 35 }],
    ['Organizaste la mejor venta de garaje.', { cash: 110 }], ['Vendiste pan de la abuela.', { cash: 20 }], ['Encontraron tu cartera con todo adentro.', { cash: 90 }],
    ['Visita al dentista.', { cash: -60 }], ['Uniformes para el equipo de la cuadra.', { cash: -45 }], ['Rompiste una ventana jugando futbol.', { cash: -85 }],
    ['Es tu cumpleaños: cada persona te regala $15.', { each: 15 }], ['Tocaste en la fiesta del barrio: $40 de cada persona.', { each: 40 }], ['Desfile vecinal: marcha hasta la Salida.', { go: 0 }],
    ['Estacionaste en la banqueta del juez. Ve a la cárcel.', { jail: true }], ['La junta habla bien de ti: sales de la cárcel sin pagar. Guárdala.', { keep: true }],
    ['Toca pintar fachadas: $35 por casa y $120 por hotel.', { repair: [35, 120] }], ['Ganaste el torneo de dominó.', { cash: 50 }],
  ],
};
export const PIECES = ['carrito', 'moto', 'gato', 'perro', 'cerdito', 'colibri', 'casco', 'compu', 'cocker'];
const fail = (message) => { throw new Error(message); };
const whole = (value, min, max, message) => (Number.isInteger(value) && value >= min && value <= max ? value : fail(message));
const shuffled = (list) => { const out = [...list]; for (let i = out.length - 1; i > 0; i--) { const j = randomInt(i + 1); [out[i], out[j]] = [out[j], out[i]]; } return out; };
const who = (s, id) => s.players.find((p) => p.id === id) || fail('Persona no válida');
const alive = (s) => s.players.filter((p) => !p.out);
const groupOf = (at) => BOARD.flatMap((place, index) => (place.group === BOARD[at].group ? [index] : []));
const owned = (s, id) => s.deeds.flatMap((deed, at) => (deed?.owner === id ? [at] : []));
const built = (s, at) => groupOf(at).some((index) => s.deeds[index].houses);
const money = (n) => `$${n}`;
const say = (s, text) => { s.message = text; s.log.unshift(text); s.log.length = Math.min(s.log.length, 100); };
const mark = (s, event) => s.events.push(event);
function stock(s) { let houses = HOUSES; let hotels = HOTELS; for (const deed of s.deeds) if (deed) { if (deed.houses === 5) hotels--; else houses -= deed.houses; } return { houses, hotels }; }
/** Lo que alguien puede juntar sin ayuda: efectivo, casas a mitad de precio e hipotecas. */
const liquid = (s, p) => owned(s, p.id).reduce((sum, at) => sum + s.deeds[at].houses * (BOARD[at].build || 0) / 2 + (s.deeds[at].mortgaged ? 0 : BOARD[at].price / 2), p.cash);
const worth = (s, p) => owned(s, p.id).reduce((sum, at) => sum + s.deeds[at].houses * (BOARD[at].build || 0) + BOARD[at].price / (s.deeds[at].mortgaged ? 2 : 1), p.cash);
const fee = (at) => Math.ceil(BOARD[at].price / 20); // 10 % de la hipoteca
function rentAt(s, at) {
  const place = BOARD[at]; const deed = s.deeds[at]; if (!deed?.owner || deed.mortgaged) return 0;
  const count = groupOf(at).filter((index) => s.deeds[index].owner === deed.owner).length;
  if (place.kind === 'estacion') return place.rent[count - 1];
  if (place.kind === 'servicio') return place.rent[count - 1] * (s.dice ? s.dice[0] + s.dice[1] : 7);
  return deed.houses ? place.rent[deed.houses] : place.rent[0] * (count === groupOf(at).length ? 2 : 1);
}

/** Solo de quien tiene el turno en «Por turnos». Pagar, cobrar y los tratos son de todos. */
export const turnActions = ['roll', 'move', 'buy', 'draw', 'build', 'unbuild', 'undo'];
const settings = (config, base) => {
  const out = { ...base }; if (config === undefined || config === null) return out; if (typeof config !== 'object' || Array.isArray(config)) fail('Ajustes no válidos');
  if (Object.hasOwn(config, 'cash')) out.cash = whole(config.cash, 500, 5000, 'El dinero inicial va de 500 a 5000');
  if (Object.hasOwn(config, 'rounds')) out.rounds = whole(config.rounds, 0, 100, 'Las rondas van de 0 a 100');
  if (Object.hasOwn(config, 'auctions')) out.auctions = typeof config.auctions === 'boolean' ? config.auctions : fail('Las subastas van en sí o no');
  return out;
};
export function init(players, free = true, previous, config) {
  if (!Array.isArray(players) || !players.length || players.length > 8) fail('Juegan de 1 a 8 personas');
  const rules = settings(config, previous?.config || { cash: 1500, rounds: 0, auctions: true });
  const pieces = new Map(); for (const old of previous?.players || []) if (players.some((p) => p.id === old.id)) pieces.set(old.id, old.piece);
  const spare = PIECES.filter((piece) => ![...pieces.values()].includes(piece));
  return {
    game: 'barrios', free: Boolean(free), host: players[0].id, config: rules, started: false, size: players.length,
    players: players.map(({ id, name }) => ({ id, name, cash: rules.cash, position: 0, jail: 0, cards: [], out: false, piece: pieces.get(id) || spare.shift() })),
    deeds: BOARD.map((place) => (place.price ? { owner: null, houses: 0, mortgaged: false } : null)),
    decks: { azar: shuffled([...CARDS.azar.keys()]), vecinos: shuffled([...CARDS.vecinos.keys()]) },
    turn: free ? null : players[0].id, phase: free ? 'free' : 'roll', round: 1, dice: null, doubles: 0, again: false, offer: null, steps: null, debts: [], auction: null, lots: [], trades: [], nextTrade: 1,
    winner: null, events: [], seq: 0, card: null, message: '', log: [], history: [],
  };
}

function pay(s, from, to, amount) { if (from) who(s, from).cash -= amount; if (to) who(s, to).cash += amount; if (amount) mark(s, { k: 'pay', from, to, amount }); }
/** Cobro obligatorio: se paga al momento o queda como deuda. */
function charge(s, from, to, amount, why) {
  if (amount <= 0) return; const p = who(s, from);
  if (p.cash >= amount && !s.debts.some((debt) => debt.from === from)) { pay(s, from, to, amount); say(s, `${p.name} pagó ${money(amount)} · ${why}`); } else { s.debts.push({ from, to, amount, why }); say(s, `${p.name} debe ${money(amount)} · ${why}`); }
}
function toJail(s, p) { mark(s, { k: 'jump', id: p.id, from: p.position, to: JAIL }); p.position = JAIL; p.jail = 1; s.again = false; say(s, `${p.name} va a la cárcel`); }
function walk(s, p, steps) {
  const from = p.position; p.position = (from + steps + SIZE) % SIZE; mark(s, { k: 'walk', id: p.id, from, to: p.position, back: steps < 0 });
  if (steps > 0 && from + steps >= SIZE) { pay(s, null, p.id, SALARY); say(s, `${p.name} pasó por la Salida: +${money(SALARY)}`); }
}
function drawCard(s, deck, p) {
  const card = s.decks[deck].shift(); if (card === undefined) fail('Ese mazo está vacío'); const [text, effect] = CARDS[deck][card];
  if (effect.keep) p.cards.push(deck); else s.decks[deck].push(card);
  s.card = { deck, text, by: p.id }; mark(s, { k: 'card', ...s.card }); say(s, `${p.name}: ${text}`); return effect;
}
const keeper = (deck) => CARDS[deck].findIndex(([, effect]) => effect.keep);
const returnCard = (s, deck) => s.decks[deck].push(keeper(deck));
function land(s, p, special) {
  const place = BOARD[p.position]; const deed = s.deeds[p.position];
  if (deed) {
    if (!deed.owner) { s.offer = p.position; return; }
    if (deed.owner === p.id || deed.mortgaged) return;
    const rent = special === 'estacion' ? rentAt(s, p.position) * 2 : special === 'servicio' ? 10 * (s.dice[0] + s.dice[1]) : rentAt(s, p.position);
    charge(s, p.id, deed.owner, rent, place.name);
  } else if (place.kind === 'impuesto') charge(s, p.id, null, place.amount, place.name);
  else if (place.kind === 'redada') toJail(s, p);
  else if (CARDS[place.kind]) {
    const effect = drawCard(s, place.kind, p);
    if (effect.cash > 0) pay(s, null, p.id, effect.cash); else if (effect.cash) charge(s, p.id, null, -effect.cash, 'carta');
    if (effect.each) for (const other of alive(s)) if (other !== p) { if (effect.each > 0) charge(s, other.id, p.id, effect.each, 'carta'); else charge(s, p.id, other.id, -effect.each, 'carta'); }
    if (effect.repair) charge(s, p.id, null, owned(s, p.id).reduce((sum, at) => sum + (s.deeds[at].houses === 5 ? effect.repair[1] : s.deeds[at].houses * effect.repair[0]), 0), 'reparaciones');
    if (effect.jail) toJail(s, p);
    if (effect.go !== undefined) { walk(s, p, (effect.go - p.position + SIZE) % SIZE || SIZE); land(s, p); }
    if (effect.back) { walk(s, p, -effect.back); land(s, p); }
    if (effect.near) { let steps = 1; while (BOARD[(p.position + steps) % SIZE].kind !== effect.near) steps++; walk(s, p, steps); land(s, p, effect.near); }
  }
}
function finish(s, winner) { Object.assign(s, { winner: winner?.id ?? null, phase: 'finished', debts: [], auction: null, lots: [], trades: [], offer: null, steps: null, again: false }); say(s, winner ? `Ganó ${winner.name}` : 'Fin de la partida'); }
function nextTurn(s) {
  const at = s.players.findIndex((p) => p.id === s.turn); let to = at; do { to = (to + 1) % s.players.length; if (to === 0) s.round++; } while (s.players[to].out && to !== at);
  Object.assign(s, { turn: s.players[to].id, doubles: 0, again: false, offer: null, steps: null, phase: 'roll' });
  if (s.config.rounds && s.round > s.config.rounds) finish(s, alive(s).sort((a, b) => worth(s, b) - worth(s, a) || b.cash - a.cash)[0]);
}
const bidders = (s) => alive(s).filter((p) => p.id !== s.auction.by && !s.auction.out.includes(p.id) && liquid(s, p) > s.auction.bid);
function hammer(s) {
  const { at, by, bid } = s.auction; s.auction = null;
  if (by) { pay(s, by, null, bid); s.deeds[at].owner = by; mark(s, { k: 'deed', at, to: by }); say(s, `${who(s, by).name} ganó ${BOARD[at].name} por ${money(bid)}`); } else say(s, `Nadie ofreció por ${BOARD[at].name}`);
}
/** Decide qué sigue: deudas, subastas, pasos pendientes, compra, otra tirada o terminar. */
function settle(s) {
  for (;;) {
    if (s.phase === 'finished') return;
    const left = alive(s); if (left.length < 2 && (s.size > 1 || !left.length)) { finish(s, left[0]); return; }
    if (s.debts.length) { s.phase = 'debt'; return; }
    if (s.auction) { if (bidders(s).length) { s.phase = 'auction'; return; } hammer(s); continue; }
    if (s.lots.length) { s.auction = { at: s.lots.shift(), bid: 0, by: null, out: [] }; continue; }
    if (who(s, s.turn).out) { nextTurn(s); return; }
    if (s.steps) { const { steps } = s; s.steps = null; const p = who(s, s.turn); walk(s, p, steps); land(s, p); continue; }
    s.phase = s.offer !== null ? 'buy' : s.again ? 'roll' : 'end'; return;
  }
}
/** Sale del juego: lo suyo pasa a quien debía o vuelve al banco. */
function leaveGame(s, p, creditor, auction) {
  const lands = owned(s, p.id); let cash = p.cash; for (const at of lands) { cash += s.deeds[at].houses * (BOARD[at].build || 0) / 2; s.deeds[at].houses = 0; }
  if (creditor) { p.cash = cash; pay(s, p.id, creditor.id, cash); creditor.cards.push(...p.cards); } else p.cards.forEach((deck) => returnCard(s, deck));
  p.cash = 0; p.cards = []; p.out = true; p.jail = 0;
  s.debts = s.debts.filter((debt) => debt.from !== p.id).map((debt) => (debt.to === p.id ? { ...debt, to: null } : debt)); s.trades = s.trades.filter((trade) => trade.from !== p.id && trade.to !== p.id);
  if (s.auction) { s.auction.out = s.auction.out.filter((id) => id !== p.id); if (s.auction.by === p.id) Object.assign(s.auction, { by: null, bid: 0, out: [] }); }
  for (const at of lands) { const deed = s.deeds[at]; deed.owner = creditor?.id ?? null; if (!creditor) deed.mortgaged = false; else if (deed.mortgaged) charge(s, creditor.id, null, fee(at), `interés de ${BOARD[at].name}`); }
  if (!creditor && auction) s.lots.push(...lands);
  if (s.turn === p.id) Object.assign(s, { offer: null, steps: null, again: false });
}

const deedOf = (s, at) => s.deeds[whole(at, 0, SIZE - 1, 'Casilla no válida')] || fail('Esa casilla no se compra');
const mine = (s, id, at) => { const deed = deedOf(s, at); if (deed.owner !== id) fail('Esa propiedad no es tuya'); return deed; };
function whyNotBuild(s, id, at) {
  const place = BOARD[at]; const deed = s.deeds[at]; if (!place.build) return 'Aquí no se construye'; if (deed.houses === 5) return 'Ya tiene hotel';
  if (!s.free) { const lands = groupOf(at).map((index) => s.deeds[index]); if (lands.some((item) => item.owner !== id)) return 'Necesitas el grupo completo'; if (lands.some((item) => item.mortgaged)) return 'Levanta antes las hipotecas del grupo'; if (lands.some((item) => item.houses < deed.houses)) return 'Construye parejo en el grupo'; }
  else if (deed.mortgaged) return 'Está hipotecada';
  const left = stock(s); if (deed.houses === 4 ? !left.hotels : !left.houses) return `No quedan ${deed.houses === 4 ? 'hoteles' : 'casas'}`;
  return who(s, id).cash < place.build ? 'No te alcanza' : null;
}
const whyNotSell = (s, at) => (!s.deeds[at].houses ? 'No hay nada construido' : !s.free && groupOf(at).some((index) => s.deeds[index].houses > s.deeds[at].houses) ? 'Vende parejo en el grupo' : null);
function bundle(s, id, value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail('Trato no válido');
  const { cash = 0, deeds = [], cards = 0 } = value; const p = who(s, id); whole(cash, 0, MAX_CASH, 'Cantidad no válida'); whole(cards, 0, 2, 'Cartas no válidas');
  if (!Array.isArray(deeds) || deeds.length > 28 || new Set(deeds).size !== deeds.length) fail('Propiedades no válidas');
  for (const at of deeds) { if (deedOf(s, at).owner !== id) fail(`${p.name} ya no tiene esa propiedad`); if (s.free ? s.deeds[at].houses : built(s, at)) fail('Vende antes las casas de ese grupo'); }
  if (cash > p.cash) fail(`A ${p.name} no le alcanza`); if (cards > p.cards.length) fail(`${p.name} no tiene esa carta`); return { cash, deeds: [...deeds], cards };
}
const interest = (s, deeds) => deeds.reduce((sum, at) => sum + (s.deeds[at].mortgaged ? fee(at) : 0), 0);

const ACTIONS = {
  piece(s, p, a) { if (!PIECES.includes(a.piece)) fail('Ficha no válida'); if (s.players.some((other) => other !== p && other.piece === a.piece)) fail('Esa ficha ya la tiene alguien'); p.piece = a.piece; },
  config(s, p, a) {
    if (s.host !== p.id) fail('Solo la persona anfitriona cambia los ajustes'); const next = settings(a.config, s.config);
    if (next.cash !== s.config.cash) { if (s.started) fail('El dinero inicial se elige antes de empezar'); alive(s).forEach((other) => { other.cash = next.cash; }); }
    if (next.rounds && next.rounds < s.round) fail('Esa ronda ya pasó'); s.config = next;
  },
  roll(s, p) {
    if (!s.free) turnIn(s, p, 'roll'); s.dice = [randomInt(1, 7), randomInt(1, 7)]; const [a, b] = s.dice; const total = a + b; s.card = null; mark(s, { k: 'dice', dice: s.dice, id: p.id }); say(s, `${p.name} sacó ${a} y ${b}`);
    if (s.free) { p.jail = 0; walk(s, p, total); return; }
    if (p.jail) {
      if (a === b) { p.jail = 0; say(s, `${p.name} sale de la cárcel con dobles`); s.steps = total; } else if (p.jail >= 3) { p.jail = 0; s.steps = total; charge(s, p.id, null, BAIL, 'fianza'); } else p.jail++;
      s.again = false; return;
    }
    s.again = a === b; if (s.again && ++s.doubles === 3) { say(s, 'Tres dobles seguidos'); toJail(s, p); return; } s.steps = total;
  },
  bail(s, p) { turnIn(s, p, 'roll'); if (!p.jail) fail('No estás en la cárcel'); if (p.cash < BAIL) fail('No te alcanza'); pay(s, p.id, null, BAIL); p.jail = 0; s.again = true; say(s, `${p.name} pagó la fianza`); },
  card(s, p) { if (!s.free) { turnIn(s, p, 'roll'); if (!p.jail) fail('No estás en la cárcel'); } if (!p.cards.length) fail('No tienes esa carta'); returnCard(s, p.cards.shift()); p.jail = 0; s.again = true; say(s, `${p.name} usó su carta para salir de la cárcel`); },
  buy(s, p, a) {
    const at = s.free ? a.at : s.offer; if (!s.free) turnIn(s, p, 'buy'); const deed = deedOf(s, at); if (deed.owner) fail('Ya tiene dueño');
    const price = s.free && a.price !== undefined ? whole(a.price, 0, MAX_CASH, 'Precio no válido') : BOARD[at].price; if (p.cash < price) fail('No te alcanza');
    pay(s, p.id, null, price); deed.owner = p.id; s.offer = null; mark(s, { k: 'deed', at, to: p.id }); say(s, `${p.name} compró ${BOARD[at].name}`);
  },
  decline(s, p) { turnIn(s, p, 'buy'); if (s.config.auctions) { s.lots.push(s.offer); say(s, `${BOARD[s.offer].name} sale a subasta`); } else say(s, `${p.name} no compró`); s.offer = null; },
  bid(s, p, a) { const { auction } = s; if (s.phase !== 'auction') fail('No hay subasta'); if (auction.by === p.id) fail('Ya llevas la oferta más alta'); if (auction.out.includes(p.id)) fail('Ya te retiraste'); whole(a.amount, auction.bid + 1, MAX_CASH, `Ofrece más de ${money(auction.bid)}`); if (a.amount > p.cash) fail('No te alcanza'); auction.bid = a.amount; auction.by = p.id; say(s, `${p.name} ofrece ${money(a.amount)}`); },
  pass(s, p) { const { auction } = s; if (s.phase !== 'auction') fail('No hay subasta'); if (auction.by === p.id) fail('Llevas la oferta más alta'); if (auction.out.includes(p.id)) fail('Ya te retiraste'); auction.out.push(p.id); say(s, `${p.name} se retira de la subasta`); },
  hammer(s, p) { if (s.phase !== 'auction') fail('No hay subasta'); if (s.host !== p.id) fail('Solo la persona anfitriona cierra la subasta'); hammer(s); },
  build(s, p, a) { const deed = mine(s, p.id, a.at); if (['auction', 'debt'].includes(s.phase)) fail('Ahora no se construye'); const why = whyNotBuild(s, p.id, a.at); if (why) fail(why); pay(s, p.id, null, BOARD[a.at].build); deed.houses++; say(s, `${p.name} construyó ${deed.houses === 5 ? 'un hotel' : 'una casa'} en ${BOARD[a.at].name}`); },
  unbuild(s, p, a) {
    const deed = mine(s, p.id, a.at); const why = whyNotSell(s, a.at); if (why) fail(why); const left = stock(s).houses; let lands = [deed]; let next = deed.houses - 1;
    if (next === 4 && left < 4) { // sin casas en el banco, el hotel baja hasta donde alcance; en guiado, parejo con todo su grupo
      if (!s.free) lands = groupOf(a.at).map((at) => s.deeds[at]); const spare = left + lands.reduce((sum, item) => sum + (item.houses < 5 ? item.houses : 0), 0); next = Math.min(3, Math.floor(spare / lands.length));
    }
    pay(s, null, p.id, (lands.reduce((sum, item) => sum + item.houses - next, 0) * BOARD[a.at].build) / 2); for (const item of lands) item.houses = next; say(s, `${p.name} vendió en ${BOARD[a.at].name}${lands.length > 1 ? ' y su grupo' : ''}`);
  },
  mortgage(s, p, a) { const deed = mine(s, p.id, a.at); if (deed.mortgaged) fail('Ya está hipotecada'); if (s.free ? deed.houses : built(s, a.at)) fail('Vende antes las casas'); deed.mortgaged = true; pay(s, null, p.id, BOARD[a.at].price / 2); say(s, `${p.name} hipotecó ${BOARD[a.at].name}`); },
  lift(s, p, a) { const deed = mine(s, p.id, a.at); if (['auction', 'debt'].includes(s.phase)) fail('Ahora no se puede'); if (!deed.mortgaged) fail('No está hipotecada'); const cost = BOARD[a.at].price / 2 + fee(a.at); if (p.cash < cost) fail('No te alcanza'); pay(s, p.id, null, cost); deed.mortgaged = false; say(s, `${p.name} levantó la hipoteca de ${BOARD[a.at].name}`); },
  settle(s, p) { const debt = s.debts[0]; if (!debt || debt.from !== p.id) fail('No debes nada'); if (p.cash < debt.amount) fail('Todavía no te alcanza'); s.debts.shift(); pay(s, p.id, debt.to, debt.amount); say(s, `${p.name} pagó ${money(debt.amount)} · ${debt.why}`); },
  bankrupt(s, p) { const debt = s.debts[0]; if (!debt || debt.from !== p.id) fail('No debes nada'); if (liquid(s, p) >= debt.amount) fail('Aún puedes vender o hipotecar para pagar'); say(s, `${p.name} quebró`); leaveGame(s, p, debt.to ? who(s, debt.to) : null, s.config.auctions); },
  end(s, p) { turnIn(s, p, 'end'); nextTurn(s); },
  offer(s, p, a) {
    const other = typeof a.to === 'string' ? who(s, a.to) : fail('Persona no válida'); if (other === p || other.out) fail('Elige con quién'); const give = bundle(s, p.id, a.give); const want = bundle(s, other.id, a.want);
    if (![give, want].some((side) => side.cash || side.deeds.length || side.cards)) fail('El trato está vacío');
    s.trades = s.trades.filter((trade) => trade.from !== p.id); s.trades.push({ id: s.nextTrade++, from: p.id, to: other.id, give, want }); say(s, `${p.name} propone un trato a ${other.name}`);
  },
  accept(s, p, a) {
    const trade = s.trades.find((item) => item.id === a.id && item.to === p.id) || fail('Ese trato ya no está'); if (s.phase === 'auction') fail('Espera a que acabe la subasta'); const from = who(s, trade.from); const give = bundle(s, from.id, trade.give); const want = bundle(s, p.id, trade.want);
    const costs = [interest(s, want.deeds), interest(s, give.deeds)]; if (from.cash - give.cash + want.cash < costs[0] || p.cash - want.cash + give.cash < costs[1]) fail('No alcanza para el interés de la hipoteca');
    if (give.cash) pay(s, from.id, p.id, give.cash); if (want.cash) pay(s, p.id, from.id, want.cash); if (costs[0]) pay(s, from.id, null, costs[0]); if (costs[1]) pay(s, p.id, null, costs[1]);
    for (const [side, to] of [[give, p], [want, from]]) for (const at of side.deeds) { s.deeds[at].owner = to.id; mark(s, { k: 'deed', at, to: to.id }); }
    const cards = [from.cards.splice(0, give.cards), p.cards.splice(0, want.cards)]; p.cards.push(...cards[0]); from.cards.push(...cards[1]); s.trades = s.trades.filter((item) => item !== trade); say(s, `${p.name} aceptó el trato de ${from.name}`);
  },
  reject(s, p, a) { const trade = s.trades.find((item) => item.id === a.id && [item.to, item.from].includes(p.id)) || fail('Ese trato ya no está'); s.trades = s.trades.filter((item) => item !== trade); say(s, trade.from === p.id ? `${p.name} retiró su trato` : `${p.name} rechazó el trato`); },
};
/** Ajustes a mano: solo en libre. */
const MANUAL = {
  move(s, p, a) { const to = whole(a.to, 0, SIZE - 1, 'Casilla no válida'); if (to === p.position) fail('Ya estás ahí'); mark(s, { k: 'jump', id: p.id, from: p.position, to }); p.position = to; p.jail = 0; say(s, `${p.name} fue a ${BOARD[to].name}`); },
  draw(s, p, a) { if (typeof a.deck !== 'string' || !Object.hasOwn(CARDS, a.deck)) fail('Mazo no válido'); drawCard(s, a.deck, p); },
  pay(s, p, a) { const amount = whole(a.amount, 1, MAX_CASH, 'Cantidad no válida'); const to = a.to === null ? null : who(s, a.to); if (to === p || to?.out) fail('Elige a quién'); if (p.cash < amount) fail('No te alcanza'); pay(s, p.id, to?.id ?? null, amount); say(s, `${p.name} pagó ${money(amount)} ${to ? `a ${to.name}` : 'al banco'}`); },
  collect(s, p, a) { const amount = whole(a.amount, 1, MAX_CASH, 'Cantidad no válida'); if (p.cash + amount > MAX_CASH) fail('Es demasiado dinero'); pay(s, null, p.id, amount); say(s, `${p.name} cobró ${money(amount)} del banco`); },
  release(s, p, a) { const deed = mine(s, p.id, a.at); Object.assign(deed, { owner: null, houses: 0, mortgaged: false }); say(s, `${p.name} devolvió ${BOARD[a.at].name}`); },
};
const GUIDED = new Set(['bail', 'decline', 'bid', 'pass', 'hammer', 'settle', 'bankrupt', 'end']);
function turnIn(s, p, phase) { if (s.turn !== p.id) fail(`Le toca a ${who(s, s.turn).name}`); if (s.phase !== phase) fail('Ahora no se puede'); }

export function action(state, id, a) {
  if (!a || typeof a !== 'object' || typeof a.type !== 'string') fail('Acción no válida');
  const { history, ...rest } = state; const s = structuredClone(rest); const p = who(s, id); if (p.out) fail('Ya saliste de la partida');
  if (a.type === 'undo') { if (!s.free || !history.length) fail('No hay nada que deshacer'); const { host, config } = s; Object.assign(state, structuredClone(history.at(-1)), { host, config, history: history.slice(0, -1), seq: s.seq + 1, events: [], message: 'Jugada deshecha' }); return state; }
  const run = Object.hasOwn(ACTIONS, a.type) && !(s.free && GUIDED.has(a.type)) ? ACTIONS[a.type] : s.free && Object.hasOwn(MANUAL, a.type) ? MANUAL[a.type] : fail('Acción desconocida');
  if (s.phase === 'finished' && a.type !== 'piece') fail('La partida terminó');
  s.events = []; run(s, p, a); s.seq++; if (!['piece', 'config'].includes(a.type)) s.started = true;
  // Solo estas jugadas cambian la fase; las demás ocurren sin mover el turno.
  if (!s.free && ['roll', 'bail', 'card', 'buy', 'decline', 'bid', 'pass', 'hammer', 'settle', 'bankrupt'].includes(a.type)) settle(s);
  if (s.free && !['piece', 'config', 'offer', 'reject'].includes(a.type)) history.push(structuredClone(rest));
  Object.assign(state, s, { history: history.slice(-30) }); return state;
}
export function retire(s, id) {
  const p = s.players.find((item) => item.id === id); if (!p || p.out) return; s.events = []; s.seq++; s.history = []; say(s, `${p.name} dejó la partida`); leaveGame(s, p, null, false);
  if (s.free || s.phase === 'finished') return; const rolling = s.phase === 'roll' && s.turn !== id; settle(s); if (rolling && s.phase === 'end') s.phase = 'roll'; // quien iba a tirar conserva su tirada
}
export function reorder(s, ids) { s.players.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id)); s.history.forEach((old) => old.players.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id))); }

/** Abre id. */
export function first(s, id) { if (!s.free) s.turn = id; }
export function view(s, id) {
  const me = s.players.find((p) => p.id === id && !p.out);
  return {
    game: s.game, free: s.free, phase: s.phase, turn: s.free ? null : s.turn, winner: s.winner, canUndo: Boolean(s.free && me && s.history.length), host: s.host, config: s.config, started: s.started, round: s.round,
    players: s.players.map((p) => ({ id: p.id, name: p.name, cash: p.cash, position: p.position, jail: p.jail, cards: p.cards.length, out: p.out, piece: p.piece, worth: worth(s, p) })),
    board: BOARD, deeds: s.deeds.map((deed, at) => deed && { ...deed, rent: rentAt(s, at), ...(me && deed.owner === id ? { noBuild: whyNotBuild(s, id, at), noSell: whyNotSell(s, at) } : {}) }), stock: stock(s), pieces: PIECES,
    dice: s.dice, again: s.again, offer: s.offer, debt: s.debts[0] ? { ...s.debts[0], can: liquid(s, who(s, s.debts[0].from)) } : null, auction: s.auction, trades: s.trades, card: s.card, decks: { azar: s.decks.azar.length, vecinos: s.decks.vecinos.length }, events: s.events, seq: s.seq, message: s.message, log: s.log,
  };
}
