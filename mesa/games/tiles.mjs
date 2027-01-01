const COLORS = [
  { name: 'coral', hex: '#ef6f61' },
  { name: 'azul', hex: '#4f82e8' },
  { name: 'menta', hex: '#54b982' },
  { name: 'uva', hex: '#8d64d8' }
];
const BOARD = { columns: 12, rows: 8 };
const HAND_SIZE = 12;

const fail = (message) => { throw new Error(message); };
const player = (players, id) => players.find((item) => item.id === id) ?? fail('Usuario no válido.');
const handOf = (state, id) => state.hands[id] ?? fail('Usuario no válido.');
const tileOf = (state, id) => state.tiles.find((tile) => tile.id === id) ?? fail('Ficha no encontrada.');
const integer = (value, fallback) => Number.isFinite(Number(value)) ? Math.round(Number(value)) : fallback;
const point = (x, y) => ({ x: Math.max(0, Math.min(BOARD.columns - 1, integer(x, 0))), y: Math.max(0, Math.min(BOARD.rows - 1, integer(y, 0))) });
function remove(array, value, message) { const index = array.indexOf(value); if (index < 0) fail(message); array.splice(index, 1); }
function removeFromGroups(state, tileId) { state.groups.forEach((group) => { group.tileIds = group.tileIds.filter((id) => id !== tileId); }); state.groups = state.groups.filter((group) => group.tileIds.length > 0); }
function shuffle(items) { for (let index = items.length - 1; index > 0; index--) { const other = Math.floor(Math.random() * (index + 1)); [items[index], items[other]] = [items[other], items[index]]; } return items; }
function draw(state, id, amount = 1) { const hand = handOf(state, id); const count = integer(amount, 1); if (count < 1 || count > 3) fail('Puedes robar entre una y tres fichas.'); if (state.bag.length < count) fail('La bolsa no tiene suficientes fichas.'); hand.push(...state.bag.splice(0, count)); }

export function init(players) {
  if (!Array.isArray(players) || players.length < 1 || players.some((item) => !item || typeof item.id !== 'string' || typeof item.name !== 'string')) fail('La lista de usuarios no es válida.');
  const tiles = [];
  for (let copy = 0; copy < 2; copy++) for (const color of COLORS) for (let number = 1; number <= 13; number++) tiles.push({ id: `ficha-${String(tiles.length + 1).padStart(3, '0')}`, number, color: color.name, hex: color.hex, x: null, y: null, owner: null });
  for (let index = 0; index < 4; index++) tiles.push({ id: `comodin-${index + 1}`, number: null, color: 'comodín', hex: '#f0b33e', joker: true, x: null, y: null, owner: null });
  const state = { title: 'Fichas libres', board: { ...BOARD }, tiles, bag: shuffle(tiles.map((tile) => tile.id)), hands: Object.fromEntries(players.map(({ id }) => [id, []])), groups: [], nextGroup: 1 };
  players.forEach(({ id }) => state.hands[id].push(...state.bag.splice(0, Math.min(HAND_SIZE, state.bag.length))));
  return state;
}

export function action(state, id, a, players) {
  player(players, id); if (!a || typeof a.type !== 'string') fail('Acción no válida.');
  const hand = handOf(state, id);
  if (a.type === 'draw') { draw(state, id, a.amount ?? 1); return; }
  if (a.type === 'place') { const tile = tileOf(state, a.tileId); remove(hand, tile.id, 'La ficha no está en tu mano.'); removeFromGroups(state, tile.id); Object.assign(tile, point(a.x, a.y), { owner: null }); return; }
  if (a.type === 'move') { const tile = tileOf(state, a.tileId); if (tile.x === null || tile.owner !== null) fail('Toma la ficha antes de moverla.'); removeFromGroups(state, tile.id); Object.assign(tile, point(a.x, a.y)); return; }
  if (a.type === 'take') { const tile = tileOf(state, a.tileId); if (tile.x === null || tile.owner !== null) fail('Esa ficha ya está en una mano.'); removeFromGroups(state, tile.id); tile.x = null; tile.y = null; tile.owner = id; hand.push(tile.id); return; }
  if (a.type === 'group') {
    if (!Array.isArray(a.tileIds) || a.tileIds.length > 108 || a.tileIds.length < 2) fail('Selecciona al menos dos fichas para agrupar.');
    if (new Set(a.tileIds).size !== a.tileIds.length) fail('No se puede repetir una ficha en un grupo.');
    const tiles = a.tileIds.map((tileId) => tileOf(state, tileId)); if (tiles.some((tile) => tile.x === null || tile.owner !== null)) fail('Solo se pueden agrupar fichas sobre la mesa.');
    tiles.forEach((tile) => removeFromGroups(state, tile.id)); const origin = point(a.x ?? tiles[0].x, a.y ?? tiles[0].y); state.groups.push({ id: `grupo-${state.nextGroup++}`, tileIds: [...a.tileIds], ...origin }); tiles.forEach((tile) => Object.assign(tile, origin)); return;
  }
  if (a.type === 'move-group') { const group = state.groups.find((item) => item.id === a.groupId) ?? fail('Grupo no encontrado.'); Object.assign(group, point(a.x, a.y)); group.tileIds.forEach((tileId) => Object.assign(tileOf(state, tileId), { x: group.x, y: group.y })); return; }
  if (a.type === 'ungroup') { const index = state.groups.findIndex((group) => group.id === a.groupId); if (index < 0) fail('Grupo no encontrado.'); state.groups.splice(index, 1); return; }
  fail('Acción desconocida.');
}

export function view(state, id) {
  const own = new Set(handOf(state, id)); const publicTile = ({ owner, ...tile }) => tile;
  return { title: state.title, board: { ...state.board }, bagCount: state.bag.length, hand: [...own].map((tileId) => publicTile(tileOf(state, tileId))), tiles: state.tiles.filter((tile) => (tile.owner === null && tile.x !== null) || own.has(tile.id)).map(publicTile), groups: state.groups.map((group) => ({ ...group, tileIds: [...group.tileIds] })), players: Object.entries(state.hands).map(([playerId, hand]) => ({ id: playerId, handCount: hand.length })) };
}
