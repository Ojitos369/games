const COLORS = [
  { name: 'coral', hex: '#ef6f61' },
  { name: 'maíz', hex: '#f4bf4f' },
  { name: 'menta', hex: '#55b985' },
  { name: 'azul', hex: '#5b8def' },
  { name: 'uva', hex: '#9a6bdd' },
  { name: 'rosa', hex: '#e98bb4' },
  { name: 'turquesa', hex: '#45bfc2' },
  { name: 'naranja', hex: '#ed9150' }
];

const BOARD = { columns: 12, rows: 8 };

const fail = (message) => { throw new Error(message); };
const hasPlayer = (players, id) => players.some((player) => player.id === id);
const ownHand = (s, id) => s.hands[id] ?? fail('Usuario no válido.');
const tileOf = (s, tileId) => s.tiles.find((tile) => tile.id === tileId) ?? fail('Ficha no encontrada.');
const integer = (value, fallback) => Number.isFinite(Number(value)) ? Math.round(Number(value)) : fallback;
const position = (x, y) => ({
  x: Math.max(0, Math.min(BOARD.columns - 1, integer(x, 0))),
  y: Math.max(0, Math.min(BOARD.rows - 1, integer(y, 0)))
});

function removeFromHand(s, id, tileId) {
  const hand = ownHand(s, id);
  const index = hand.indexOf(tileId);
  if (index < 0) fail('La ficha no está en tu mano.');
  hand.splice(index, 1);
}

function removeFromGroups(s, tileId) {
  for (const group of s.groups) {
    const index = group.tileIds.indexOf(tileId);
    if (index >= 0) group.tileIds.splice(index, 1);
  }
  s.groups = s.groups.filter((group) => group.tileIds.length > 0);
}

export function init(players) {
  if (!Array.isArray(players) || players.some((player) => !player || typeof player.id !== 'string' || typeof player.name !== 'string')) {
    fail('La lista de usuarios no es válida.');
  }
  const hands = Object.fromEntries(players.map((player) => [player.id, []]));
  return {
    board: BOARD,
    tiles: COLORS.map((color, index) => ({
      id: `ficha-${index + 1}`,
      number: index + 1,
      color: color.name,
      hex: color.hex,
      x: index % BOARD.columns,
      y: Math.floor(index / BOARD.columns),
      owner: null
    })),
    hands,
    groups: [],
    nextGroup: 1
  };
}

export function action(s, id, a, players) {
  if (!hasPlayer(players, id)) fail('Usuario no válido.');
  if (!a || typeof a.type !== 'string') fail('Acción no válida.');

  if (a.type === 'take') {
    const tile = tileOf(s, a.tileId);
    if (tile.owner !== null) fail('Esa ficha ya está tomada.');
    removeFromGroups(s, tile.id);
    tile.owner = id;
    ownHand(s, id).push(tile.id);
    return;
  }

  if (a.type === 'place') {
    const tile = tileOf(s, a.tileId);
    if (tile.owner !== id) fail('Solo puedes colocar una ficha de tu mano.');
    removeFromHand(s, id, tile.id);
    tile.owner = null;
    Object.assign(tile, position(a.x, a.y));
    return;
  }

  if (a.type === 'move') {
    const tile = tileOf(s, a.tileId);
    if (tile.owner !== null) fail('Toma la ficha antes de moverla.');
    removeFromGroups(s, tile.id);
    Object.assign(tile, position(a.x, a.y));
    return;
  }

  if (a.type === 'group') {
    if (!Array.isArray(a.tileIds) || a.tileIds.length < 2) fail('Un grupo necesita al menos dos fichas.');
    const tiles = a.tileIds.map((tileId) => tileOf(s, tileId));
    if (tiles.some((tile) => tile.owner !== null)) fail('Solo se pueden agrupar fichas sobre la mesa.');
    const unique = new Set(a.tileIds);
    if (unique.size !== a.tileIds.length) fail('No se puede repetir una ficha en un grupo.');
    tiles.forEach((tile) => removeFromGroups(s, tile.id));
    const first = position(a.x ?? tiles[0].x, a.y ?? tiles[0].y);
    s.groups.push({ id: `grupo-${s.nextGroup++}`, tileIds: [...a.tileIds], ...first });
    return;
  }

  if (a.type === 'move-group') {
    const group = s.groups.find((item) => item.id === a.groupId) ?? fail('Grupo no encontrado.');
    Object.assign(group, position(a.x, a.y));
    group.tileIds.forEach((tileId) => {
      const tile = tileOf(s, tileId);
      Object.assign(tile, { x: group.x, y: group.y });
    });
    return;
  }

  if (a.type === 'reorder') {
    const group = s.groups.find((item) => item.id === a.groupId) ?? fail('Grupo no encontrado.');
    const from = integer(a.from, -1);
    const to = integer(a.to, -1);
    if (from < 0 || from >= group.tileIds.length || to < 0 || to >= group.tileIds.length) fail('Orden de grupo no válido.');
    const [tileId] = group.tileIds.splice(from, 1);
    group.tileIds.splice(to, 0, tileId);
    return;
  }

  if (a.type === 'ungroup') {
    const index = s.groups.findIndex((item) => item.id === a.groupId);
    if (index < 0) fail('Grupo no encontrado.');
    s.groups.splice(index, 1);
    return;
  }

  fail('Acción desconocida.');
}

export function view(s, id) {
  const hand = new Set(ownHand(s, id));
  const publicTile = ({ owner, ...tile }) => tile;
  return {
    board: { ...s.board },
    tiles: s.tiles.filter((tile) => tile.owner === null || hand.has(tile.id)).map(publicTile),
    hand: s.hands[id].map((tileId) => publicTile(tileOf(s, tileId))),
    groups: s.groups.map((group) => ({ ...group, tileIds: [...group.tileIds] }))
  };
}
