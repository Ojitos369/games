const MAX_HISTORY = 24;
const SAFE_ID = /^(?=.{1,64}$)[A-Za-z0-9][A-Za-z0-9_.:-]*$/;
const fail = (message) => { throw new Error(message); };
const copy = (value) => structuredClone(value);
const validId = (id) => typeof id === 'string' && SAFE_ID.test(id);
const findPlayer = (players, id) => {
  if (!Array.isArray(players) || !players.some((player) => player?.id === id)) fail('Usuario no válido.');
};
const tile = (state, id) => state.tiles.find((item) => item.id === id) ?? fail('Ficha no encontrada.');
const hand = (state, id) => state.hands[id] ?? fail('Usuario no válido.');
const getHandTile = (state, id, tileId) => hand(state, id).find((item) => item.id === tileId) ?? fail('No tienes esa ficha.');
const shuffle = (items) => { for (let i = items.length - 1; i > 0; i -= 1) { const j = Math.floor(Math.random() * (i + 1)); [items[i], items[j]] = [items[j], items[i]]; } return items; };
const snapshot = (state) => { const result = copy(state); delete result.history; return result; };
const replace = (state, next) => { for (const key of Object.keys(state)) delete state[key]; Object.assign(state, next); };

function validatePlayers(players) {
  if (!Array.isArray(players) || players.length < 1 || players.length > 8) fail('El dominó admite de 1 a 8 jugadores.');
  const ids = new Set();
  for (const player of players) {
    if (!validId(player?.id) || typeof player.name !== 'string' || !player.name.trim() || player.name.length > 120 || ids.has(player.id)) fail('La lista de usuarios no es válida.');
    ids.add(player.id);
  }
}

function assertState(state) {
  const ids = new Set(state.tiles.map((item) => item.id));
  if (ids.size !== 28 || state.tiles.some((item) => !Number.isInteger(item.a) || !Number.isInteger(item.b) || item.a < 0 || item.b > 6)) fail('Estado de dominó inválido.');
  const located = new Set();
  for (const items of Object.values(state.hands)) for (const item of items) { if (!ids.has(item.id) || located.has(item.id)) fail('Ficha repetida o desconocida.'); located.add(item.id); }
  for (const item of state.chain) { if (!ids.has(item.id) || located.has(item.id)) fail('Ficha repetida o desconocida.'); located.add(item.id); }
  for (const id of state.boneyard) { if (!ids.has(id) || located.has(id)) fail('Ficha repetida o desconocida.'); located.add(id); }
  if (located.size !== ids.size) fail('Hay fichas sin ubicación.');
}

function orientFor(state, item, side) {
  if (state.chain.length === 0) return { a: item.flipped ? item.b : item.a, b: item.flipped ? item.a : item.b };
  const left = state.chain[0].a; const right = state.chain.at(-1).b;
  if (side === 'left') {
    if (item.a === left) return { a: item.b, b: item.a };
    if (item.b === left) return { a: item.a, b: item.b };
  } else {
    if (item.a === right) return { a: item.a, b: item.b };
    if (item.b === right) return { a: item.b, b: item.a };
  }
  return null;
}

export function init(players, free = true, previous) {
  validatePlayers(players);
  const old = previous && previous.tiles ? previous : null;
  const tiles = old ? copy(old.tiles) : [];
  if (!tiles.length) for (let a = 0; a <= 6; a += 1) for (let b = a; b <= 6; b += 1) tiles.push({ id: `d-${a}-${b}`, a, b });
  const ids = new Set(players.map(({ id }) => id));
  const state = old && old.hands ? copy(old) : { title: 'Dominó', tiles, hands: Object.fromEntries(players.map(({ id }) => [id, []])), boneyard: shuffle(tiles.map((item) => item.id)), chain: [], passes: [], history: [] };
  state.tiles = tiles;
  if (!state.hands || !old) {
    const amount = Math.min(7, Math.floor(28 / players.length));
    for (const player of players) state.hands[player.id] = state.hands[player.id] || [];
    for (const player of players) while (state.hands[player.id].length < amount && state.boneyard.length) state.hands[player.id].push({ id: state.boneyard.shift(), flipped: false });
  } else {
    for (const id of Object.keys(state.hands)) if (!ids.has(id)) delete state.hands[id];
    for (const { id } of players) state.hands[id] ||= [];
  }
  state.history ||= []; state.passes ||= []; state.chain ||= []; state.boneyard ||= [];
  assertState(state);
  return state;
}

export function action(state, id, a, players) {
  findPlayer(players, id); hand(state, id);
  if (!a || typeof a.type !== 'string') fail('Acción no válida.');
  assertState(state);
  if (a.type === 'undo') {
    if (!state.history.length) fail('No hay movimientos para deshacer.');
    const old = copy(state.history.at(-1)); const history = state.history.slice(0, -1); replace(state, old); state.history = history; return;
  }
  const next = copy(state); const before = snapshot(state);
  if (a.type === 'flip') {
    const item = getHandTile(next, id, a.tileId); item.flipped = !item.flipped;
  } else if (a.type === 'draw') {
    if (!next.boneyard.length) fail('El pozo está vacío.');
    next.hands[id].push({ id: next.boneyard.shift(), flipped: false });
  } else if (a.type === 'pass') {
    next.passes.push({ playerId: id, at: Date.now() });
  } else if (a.type === 'play') {
    if (a.side !== 'left' && a.side !== 'right') fail('El extremo no es válido.');
    const item = getHandTile(next, id, a.tileId); const source = tile(next, item.id); const oriented = orientFor(next, { ...source, flipped: item.flipped }, a.side);
    if (!oriented) fail('Esa ficha no encaja en ese extremo.');
    next.hands[id] = next.hands[id].filter((candidate) => candidate.id !== item.id);
    const placed = { id: item.id, a: oriented.a, b: oriented.b, owner: id };
    if (next.chain.length && a.side === 'left') next.chain.unshift(placed); else next.chain.push(placed);
    next.passes = [];
  } else if (a.type === 'recover') {
    const index = next.chain.findIndex((item) => item.id === a.tileId && item.owner === id);
    if (index < 0) fail('Solo puedes recuperar tus propias fichas.');
    if (index !== 0 && index !== next.chain.length - 1) fail('Solo puedes recuperar una ficha de un extremo.');
    const [item] = next.chain.splice(index, 1); next.hands[id].push({ id: item.id, flipped: false });
    if (next.chain.length === 0) next.passes = [];
  } else fail('Acción desconocida.');
  assertState(next); next.history = [...state.history, before].slice(-MAX_HISTORY); replace(state, next);
}

export function view(state, id) {
  const own = state.hands[id] ?? [];
  const names = state.players || [];
  return { title: state.title, you: id, hand: own.map((item) => ({ ...tile(state, item.id), flipped: Boolean(item.flipped) })), chain: state.chain.map(({ id: tileId, a, b, owner }) => ({ id: tileId, a, b, mine: owner === id })), boneyardCount: state.boneyard.length, passes: state.passes.map((item) => item.playerId), canUndo: state.history.length > 0, players: Object.keys(state.hands).map((playerId) => ({ id: playerId, handCount: state.hands[playerId].length })) , help: 'Coloca una ficha que coincida con el número del extremo. Puedes voltear fichas, robar del pozo, recuperar las tuyas o pasar.' };
}
