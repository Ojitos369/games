function nonNegativeInteger(value, label) {
  if (!Number.isInteger(value) || value < 0 || value > 9999) throw Error('Cantidad inválida de ' + label);
  return value;
}
const RESOURCE_NAMES = ['grano', 'madera', 'metal', 'especia'];
const ISLANDS = [
  ['Nácar', 'grano', 1, '🌾'], ['Bruma', 'madera', 2, '🌲'], ['Coral', 'metal', 3, '⛏️'],
  ['Cobalto', 'especia', 4, '🫚'], ['Faro', 'grano', 5, '🌾'], ['Marea', 'madera', 6, '🌲'], ['Duna', 'metal', 2, '⛏️'],
];
const EDGES = [[0,1],[1,2],[2,3],[3,4],[4,5],[5,6],[6,0],[1,5],[2,6]];
const COSTS = { island: { coins: 5, metal: 1, madera: 1 }, route: { coins: 3, madera: 1 }, ship: { coins: 4, metal: 1, madera: 1 } };
const cleanPlayers = (players) => {
  if (!Array.isArray(players) || players.length < 1 || players.length > 8) throw new Error('Catán admite entre 1 y 8 jugadores.');
  const out = players.map((p, i) => ({ id: String(p.id), name: String(p.name || `Jugador ${i + 1}`).slice(0, 40) }));
  if (new Set(out.map(p => p.id)).size !== out.length) throw new Error('Los usuarios deben ser distintos.');
  return out;
};
const resources = (value = 0) => Object.fromEntries(RESOURCE_NAMES.map(r => [r, value]));
const actor = (s, id) => { const p = s.players.find(x => x.id === String(id)); if (!p) throw new Error('Ese usuario no está en la sala.'); return p; };
const ownerIndex = (s, island) => s.islands[island]?.owner == null ? -1 : s.players.findIndex(p => p.id === s.islands[island].owner);
const canPay = (p, cost) => p.coins >= (cost.coins || 0) && Object.entries(cost).filter(([k]) => k !== 'coins').every(([k, n]) => (p.resources[k] || 0) >= n);
const pay = (p, cost) => { p.coins -= cost.coins || 0; for (const [k, n] of Object.entries(cost)) if (k !== 'coins') p.resources[k] -= n; };
const snapshot = (s) => JSON.parse(JSON.stringify({ islands: s.islands, routes: s.routes, players: s.players, bank: s.bank, dice: s.dice, lastAction: s.lastAction, winner: s.winner, target: s.target, round: s.round }));
const restore = (s, x) => Object.assign(s, x);

/** Lo que solo hace quien tiene el turno en «Por turnos». */
export const turnActions = ['roll', 'trade', 'transfer', 'configure', 'build', 'undo'];
export function init(players, free, previous) {
  const roster = cleanPlayers(players);
  const target = Number.isInteger(previous?.target) ? Math.max(5, Math.min(30, previous.target)) : 12;
  const state = {
    title: 'Catán', subtitle: 'Comercio marítimo libre: produce, navega, construye y negocia.', target,
    players: roster.map((p) => ({ ...p, coins: 12, resources: resources(1), ships: 1, points: 0 })),
    islands: ISLANDS.map(([name, resource, number, icon]) => ({ name, resource, number, icon, owner: null, level: 0 })),
    routes: EDGES.map(([a, b]) => ({ a, b, owner: null, level: 0 })),
    bank: resources(20), dice: null, round: 0, winner: null, history: [], lastAction: 'Tira los dados o elige una acción. Es un juego sin turnos obligatorios.',
  };
  return state;
}

export function action(s, id, a, players) {
  const p = actor(s, id); if (!a || typeof a.type !== 'string') throw new Error('La acción no es válida.');
  if (a.type === 'roll') {
    s.history.push(snapshot(s)); p.coins += 1; const d = Math.floor(Math.random() * 6) + 1; s.dice = d; s.round += 1;
    const gains = [];
    for (const island of s.islands) if (island.owner && island.number === d) { const receiver = actor(s, island.owner); const amount = island.level + 1; receiver.resources[island.resource] += amount; gains.push(`${receiver.name} +${amount} ${island.resource}`); }
    s.lastAction = `${p.name} lanzó ${d}${gains.length ? ` · ${gains.join(', ')}` : ' · no hubo producción'}`; return;
  }
  if (a.type === 'undo') { const previous = s.history.pop(); if (!previous) throw new Error('No hay acciones para deshacer.'); restore(s, previous); s.lastAction = `${p.name} deshizo la última acción.`; return; }
  if (a.type === 'configure') {
    s.history.push(snapshot(s));
    if (a.target !== undefined) {
      if (!Number.isInteger(a.target) || a.target < 5 || a.target > 30) throw new Error('La meta debe estar entre 5 y 30 puntos.');
      s.target = a.target;
    }
    const edited = actor(s, a.playerId || a.player || p.id);
    if (a.coins !== undefined) edited.coins = nonNegativeInteger(a.coins, 'monedas');
    if (a.points !== undefined) edited.points = nonNegativeInteger(a.points, 'puntos');
    if (a.resources !== undefined) {
      if (!a.resources || typeof a.resources !== 'object') throw new Error('Los recursos no son válidos.');
      for (const resource of RESOURCE_NAMES) if (a.resources[resource] !== undefined) edited.resources[resource] = nonNegativeInteger(a.resources[resource], resource);
    }
    s.lastAction = `${p.name} ajustó la partida libremente.`; s.winner = s.players.find(x => x.points >= s.target)?.id ?? null; return;
  }
  if (a.type === 'transfer') {
    const to = actor(s, a.to); const resource = a.resource; const amount = a.amount;
    if (to.id === p.id || !RESOURCE_NAMES.includes(resource) || !Number.isInteger(amount) || amount < 1 || p.resources[resource] < amount) throw new Error('Transferencia no válida.');
    s.history.push(snapshot(s)); if (s.history.length > 20) s.history.shift(); p.resources[resource] -= amount; to.resources[resource] += amount; s.lastAction = `${p.name} transfirió ${amount} ${resource} a ${to.name}.`; return;
  }
  if (a.type === 'trade') {
    const give = a.give, get = a.get; if (!RESOURCE_NAMES.includes(give) || !RESOURCE_NAMES.includes(get) || give === get || !Number.isInteger(a.amount) || a.amount < 3 || p.resources[give] < a.amount) throw new Error('Intercambio no válido.');
    const receive = Math.floor(a.amount / 3); if ((s.bank[get] || 0) < receive) throw new Error('El banco no tiene ese recurso.'); s.history.push(snapshot(s)); p.resources[give] -= receive * 3; p.resources[get] += receive; s.bank[give] += receive * 3; s.bank[get] -= receive; s.lastAction = `${p.name} cambió ${receive * 3} ${give} por ${receive} ${get}.`; return;
  }
  if (a.type === 'build') {
    const kind = a.kind; if (kind === 'island') {
      const i = a.island; const island = s.islands[i]; if (!Number.isInteger(i) || !island) throw new Error('Isla inexistente.'); if (island.owner && island.owner !== p.id) throw new Error('Esa isla ya tiene dueño.');
      const cost = island.owner === p.id ? { coins: 4, metal: 1 } : COSTS.island; if (!canPay(p, cost)) throw new Error('No tienes recursos suficientes.'); s.history.push(snapshot(s)); pay(p, cost); island.owner = p.id; island.level += 1; p.points += island.owner === p.id && island.level > 1 ? 1 : 2; p.ships += island.level === 1 ? 1 : 0; s.lastAction = `${p.name} mejoró ${island.name}.`;
    } else if (kind === 'route') {
      const route = s.routes[a.route]; if (!Number.isInteger(a.route) || !route) throw new Error('Ruta inexistente.'); if (route.owner) throw new Error('Esa ruta ya tiene dueño.'); if (ownerIndex(s, route.a) !== s.players.indexOf(p) && ownerIndex(s, route.b) !== s.players.indexOf(p)) throw new Error('Construye una ruta junto a una isla propia.'); if (!canPay(p, COSTS.route)) throw new Error('No tienes recursos suficientes.'); s.history.push(snapshot(s)); pay(p, COSTS.route); route.owner = p.id; route.level += 1; p.points += 1; s.lastAction = `${p.name} abrió una ruta marítima.`;
    } else if (kind === 'ship') { if (!canPay(p, COSTS.ship)) throw new Error('No tienes recursos suficientes.'); s.history.push(snapshot(s)); pay(p, COSTS.ship); p.ships += 1; p.points += 1; s.lastAction = `${p.name} botó un barco.`; } else throw new Error('Construcción desconocida.');
    if (!s.winner && p.points >= s.target) s.winner = p.id; return;
  }
  throw new Error('Tipo de acción desconocido.');
}

export function view(s, id) {
  const me = String(id); return { title: s.title, subtitle: s.subtitle, target: s.target, me, round: s.round, dice: s.dice, winner: s.winner,
    players: s.players.map(p => ({ id: p.id, name: p.name, coins: p.coins, ships: p.ships, points: p.points, resources: p.id === me ? { ...p.resources } : null, resourceCount: Object.values(p.resources).reduce((a, n) => a + n, 0) })),
    islands: s.islands.map(x => ({ ...x })), routes: s.routes.map(x => ({ ...x })), bank: { ...s.bank }, canUndo: s.history.length > 0, lastAction: s.lastAction };
}
