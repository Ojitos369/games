const COLORS = [
  { name: 'amarillo', hex: '#ffcf24' },
  { name: 'rojo', hex: '#d92e3d' },
  { name: 'verde', hex: '#078449' },
  { name: 'azul', hex: '#1764d7' }
];
const HAND_SIZE = 14;
const MAX_HISTORY = 20;
const SAFE_ID = /^(?=.{1,64}$)[A-Za-z0-9][A-Za-z0-9_.:-]*$/;

const fail = (message) => { throw new Error(message); };
const clone = (value) => JSON.parse(JSON.stringify(value));
const isSafeId = (value) => typeof value === 'string' && SAFE_ID.test(value);
const player = (players, id) => {
  if (!Array.isArray(players)) fail('La lista de usuarios no es válida.');
  return players.find((item) => item?.id === id) ?? fail('Usuario no válido.');
};
const handOf = (state, id) => state.hands[id] ?? fail('Usuario no válido.');
const tileOf = (state, id) => state.tiles.find((tile) => tile.id === id) ?? fail('Ficha no encontrada.');
const groupOf = (state, id) => state.groups.find((group) => group.id === id) ?? fail('Grupo no encontrado.');
const publicTile = ({ id, number, color, hex, joker }) => ({ id, number, color, hex, ...(joker ? { joker: true } : {}) });

function validatePlayers(players) {
  if (!Array.isArray(players) || players.length < 1) fail('Debe existir al menos un usuario.');
  const ids = new Set();
  for (const item of players) {
    if (!item || !isSafeId(item.id) || typeof item.name !== 'string' || item.name.trim().length === 0 || item.name.length > 120) fail('La lista de usuarios no es válida.');
    if (ids.has(item.id)) fail('Los usuarios deben tener identificadores distintos.');
    ids.add(item.id);
  }
}

function shuffle(items) {
  for (let index = items.length - 1; index > 0; index--) {
    const other = Math.floor(Math.random() * (index + 1));
    [items[index], items[other]] = [items[other], items[index]];
  }
  return items;
}

function snapshotOf(state) {
  const snapshot = clone(state);
  delete snapshot.history;
  return snapshot;
}

function replaceState(state, next) {
  for (const key of Object.keys(state)) delete state[key];
  Object.assign(state, next);
}

function tableLocations(state) {
  const locations = new Map();
  for (const group of state.groups) {
    for (const tileId of group.tileIds) {
      if (locations.has(tileId)) fail('La mesa contiene una ficha repetida.');
      locations.set(tileId, group.id);
    }
  }
  return locations;
}

function assertIntegrity(state) {
  const locations = tableLocations(state);
  const seen = new Set(state.tiles.map((tile) => tile.id));
  if (seen.size !== state.tiles.length) fail('El estado contiene fichas repetidas.');
  for (const group of state.groups) {
    if (!isSafeId(group.id) || !Array.isArray(group.tileIds) || group.tileIds.length === 0) fail('El estado contiene un grupo inválido.');
  }
  for (const ids of Object.values(state.hands)) for (const tileId of ids) {
    if (!seen.has(tileId) || locations.has(tileId)) fail('El estado contiene una ficha mal ubicada.');
    seen.delete(tileId);
  }
  for (const tileId of state.bag) {
    if (!seen.has(tileId) || locations.has(tileId)) fail('La bolsa contiene una ficha mal ubicada.');
    seen.delete(tileId);
  }
  for (const tileId of locations.keys()) {
    if (!seen.has(tileId)) fail('La mesa contiene una ficha desconocida.');
    seen.delete(tileId);
  }
  if (seen.size !== 0) fail('Hay fichas sin ubicación.');
}

function idsFromAction(a) {
  if (!Array.isArray(a.tileIds) || a.tileIds.length < 1 || a.tileIds.some((tileId) => typeof tileId !== 'string')) fail('Debes indicar al menos una ficha.');
  if (new Set(a.tileIds).size !== a.tileIds.length) fail('No se puede repetir una ficha.');
  return a.tileIds;
}

function accessibleTileIds(state, id, tileIds) {
  const own = new Set(handOf(state, id));
  const table = tableLocations(state);
  for (const tileId of tileIds) {
    tileOf(state, tileId);
    if (own.has(tileId) || table.has(tileId)) continue;
    if (state.bag.includes(tileId)) fail('No puedes usar fichas de la bolsa.');
    fail('No puedes usar fichas de otro usuario.');
  }
}

function removeFromHand(hand, ids) {
  const remove = new Set(ids);
  return hand.filter((tileId) => !remove.has(tileId));
}

function removeFromGroups(groups, ids) {
  const remove = new Set(ids);
  return groups.map((group) => ({ id: group.id, tileIds: group.tileIds.filter((tileId) => !remove.has(tileId)) })).filter((group) => group.tileIds.length > 0);
}

function play(state, id, a) {
  const tileIds = idsFromAction(a);
  accessibleTileIds(state, id, tileIds);
  const selected = new Set(tileIds);
  if (a.groupId !== undefined && a.groupId !== null) {
    if (typeof a.groupId !== 'string') fail('El grupo no es válido.');
    const target = groupOf(state, a.groupId);
    const omitted = target.tileIds.filter((tileId) => !selected.has(tileId));
    const groups = state.groups.map((group) => {
      if (group.id === target.id) return { id: group.id, tileIds: [...tileIds] };
      return { id: group.id, tileIds: group.tileIds.filter((tileId) => !selected.has(tileId)) };
    }).filter((group) => group.tileIds.length > 0);
    const rebuilt = [];
    for (const group of groups) {
      rebuilt.push(group);
      if (group.id === target.id) omitted.forEach((tileId) => rebuilt.push({ id: `grupo-${state.nextGroup++}`, tileIds: [tileId] }));
    }
    state.groups = rebuilt;
  } else {
    const index = a.index ?? state.groups.length;
    if (!Number.isInteger(index) || index < 0 || index > state.groups.length) fail('El lugar no es válido.');
    const at = removeFromGroups(state.groups.slice(0, index), tileIds).length; // los grupos que se vacían dejan de contar
    state.groups = removeFromGroups(state.groups, tileIds);
    state.groups.splice(at, 0, { id: `grupo-${state.nextGroup++}`, tileIds: [...tileIds] });
  }
  state.hands[id] = removeFromHand(handOf(state, id), tileIds);
}

/** Cambia un grupo de lugar; index es su lugar final en la mesa. */
function arrange(state, a) {
  if (typeof a.groupId !== 'string') fail('El grupo no es válido.');
  const group = groupOf(state, a.groupId);
  if (!Number.isInteger(a.index) || a.index < 0 || a.index >= state.groups.length) fail('El lugar no es válido.');
  state.groups = state.groups.filter((item) => item !== group);
  state.groups.splice(a.index, 0, group);
}

function take(state, id, a) {
  const tileIds = idsFromAction(a);
  const table = tableLocations(state);
  for (const tileId of tileIds) {
    tileOf(state, tileId);
    if (!table.has(tileId)) fail('Solo puedes tomar fichas de la mesa.');
  }
  state.groups = removeFromGroups(state.groups, tileIds);
  state.hands[id].push(...tileIds);
}

function draw(state, id, a) {
  const amount = a.amount === undefined ? 1 : a.amount;
  if (!Number.isInteger(amount) || amount < 1 || amount > 3) fail('Puedes robar entre una y tres fichas.');
  if (state.bag.length < amount) fail('La bolsa no tiene suficientes fichas.');
  state.hands[id].push(...state.bag.splice(0, amount));
}

/** Lo que en «Por turnos» solo hace quien tiene el turno. */
export const turnActions = ['play', 'take', 'draw', 'arrange', 'undo'];

export function init(players) {
  validatePlayers(players);
  const tiles = []; const copies = players.length > 4 ? 4 : 2; // un juego de 106 alcanza para 4 personas; con más se usan dos
  for (let copy = 0; copy < copies; copy++) for (const color of COLORS) for (let number = 1; number <= 13; number++) tiles.push({ id: `ficha-${String(tiles.length + 1).padStart(3, '0')}`, number, color: color.name, hex: color.hex });
  for (let index = 0; index < copies; index++) tiles.push({ id: `comodin-${index + 1}`, number: null, color: 'comodín', hex: '#f0b33e', joker: true });
  const state = { title: 'Fichas libres', tiles, bag: shuffle(tiles.map((tile) => tile.id)), hands: Object.fromEntries(players.map(({ id }) => [id, []])), groups: [], nextGroup: 1, history: [] };
  players.forEach(({ id }) => state.hands[id].push(...state.bag.splice(0, Math.min(HAND_SIZE, state.bag.length))));
  assertIntegrity(state);
  return state;
}

export function action(state, id, a, players) {
  player(players, id);
  handOf(state, id);
  if (!a || typeof a.type !== 'string') fail('Acción no válida.');
  assertIntegrity(state);
  if (a.type === 'undo') {
    if (!Array.isArray(state.history) || state.history.length === 0) fail('No hay movimientos para deshacer.');
    const previous = clone(state.history[state.history.length - 1]);
    const remaining = state.history.slice(0, -1);
    replaceState(state, previous);
    state.history = remaining;
    assertIntegrity(state);
    return;
  }
  const next = clone(state);
  const before = snapshotOf(state);
  if (a.type === 'play') play(next, id, a);
  else if (a.type === 'arrange') arrange(next, a);
  else if (a.type === 'take') take(next, id, a);
  else if (a.type === 'draw') draw(next, id, a);
  else fail('Acción desconocida.');
  next.history = [...state.history, before].slice(-MAX_HISTORY);
  assertIntegrity(next);
  replaceState(state, next);
}

export function view(state, id) {
  const own = state.hands[id] ?? []; // quien mira no tiene mano
  const ownIds = new Set(own);
  const tableIds = new Set(state.groups.flatMap((group) => group.tileIds));
  const visibleIds = new Set([...ownIds, ...tableIds]);
  return {
    title: state.title,
    bagCount: state.bag.length,
    canUndo: Array.isArray(state.history) && state.history.length > 0,
    hand: own.map((tileId) => publicTile(tileOf(state, tileId))),
    tiles: state.tiles.filter((tile) => visibleIds.has(tile.id)).map(publicTile),
    groups: state.groups.map((group) => ({ id: group.id, tileIds: [...group.tileIds] })),
    players: Object.keys(state.hands).map((playerId) => ({ id: playerId, handCount: state.hands[playerId].length }))
  };
}
