import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { resolve, join, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes, randomInt } from 'node:crypto';
import { WebSocket, WebSocketServer } from 'ws';
import { isAnimal } from './public/fichas.js';

const ROOT = fileURLToPath(new URL('.', import.meta.url));
const PUBLIC = resolve(ROOT, 'public');
const PORT = Number(process.env.PORT || 8080);
const MAX_BODY = 5 * 1024 * 1024;
const MAX_PLAYERS = 8; // en una partida (salvo lo que diga SEATS); el resto de la sala mira
const MAX_PEOPLE = 16;
const SEATS = { race: 12 };
const IDLE_MS = Number(process.env.IDLE_MS) || 15 * 60 * 1000;
const MAX_ROOMS = 1000;
const MAX_SOCKETS = 2000;
const MAX_STATE = 5 * 1024 * 1024;
const MAX_STATES = 40 * 1024 * 1024; // cada sala guarda además el estado previo de «Reiniciar turno»
const MAX_BODIES = 32 * 1024 * 1024;
const PHOTO_GAMES = new Set(['faces', 'pairs']); // reciben catálogos con fotos: mensajes grandes
const games = new Set(['pigs', 'faces', 'colors', 'flip', 'tiles', 'trio', 'pairs', 'race', 'domino', 'barrios', 'islas', 'botiquin']);
// «Por turnos»: reglas libres, pero estas acciones solo las hace quien tiene el turno. Lo demás (tablero, colores, responder) es de todos.
const TURN_ACTIONS = { // los juegos que exportan turnActions no van aquí
  pigs: ['roll', 'place', 'move', 'eat_spot', 'undo'], faces: ['ask', 'guess'], colors: ['play', 'draw', 'pass', 'reshuffle'], flip: ['play', 'draw', 'pass', 'reshuffle'],
  race: ['roll', 'pick', 'move', 'undo'], trio: ['place', 'clear'], pairs: ['flip', 'remove', 'hide'] };
/** ¿La acción cambia las reglas de la mesa, o deshace un cambio de reglas? Solo quien creó la sala puede. Los demás juegos lo revisan en su módulo. */
function changesRules(game, state, a) {
  const last = a.type === 'undo' ? state.history?.at(-1) : null;
  if (game === 'pigs') return ['board', 'deal', 'set_pieces'].includes(a.type) || (a.type === 'begin' && a.initialPieces !== undefined && a.initialPieces !== state.initialPieces)
    || Boolean(last?.pieces && (last.nextPiece !== state.nextPiece || last.pieces.length !== state.pieces.length)); // repartir o cambiar la cantidad
  if (game === 'race') return a.type === 'size' || Boolean(last?.arms) || (a.type === 'color' && Boolean(state.players[a.player]?.vacant));
  if (game === 'trio') return a.type === 'setup' && (a.size !== state.size || a.need !== state.need); // vaciar el tablero es parte del juego
  return game === 'pairs' && a.type === 'setup';
}
// «Reiniciar turno» en guiado: solo lo que no reveló nada al azar. En libre vale cualquier jugada.
const REWIND = { colors: ['play', 'pass', 'effect', 'swap'], flip: ['play', 'pass', 'effect', 'swap'], barrios: ['build', 'unbuild', 'mortgage', 'lift'], islas: ['build', 'bank'] };
const UNO = new Set(['colors', 'flip']); // llevan su propio turno: saltos, reversa y castigos
const loaded = new Map();
const rooms = new Map();
const sessions = new Map();
const rates = new Map();
const sockets = new Set();
let stateBytes = 0;
let bodyBytes = 0;
const wsServer = new WebSocketServer({ noServer: true, maxPayload: MAX_BODY, perMessageDeflate: false });
const headers = {
  'content-security-policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' ws: wss:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
};
const json = (res, code, value) => {
  res.writeHead(code, { ...headers, 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(JSON.stringify(value));
};
const fail = (message) => { throw new Error(message); };
const messageOf = (err) => err instanceof Error ? err.message : 'Solicitud inválida';
const validObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const token = () => randomBytes(24).toString('base64url');
const ipOf = (req) => String(req.headers['cf-connecting-ip'] || req.socket.remoteAddress || 'unknown').slice(0, 64);

function allowRequest(ip) {
  const now = Date.now();
  let entry = rates.get(ip);
  if (!entry || now - entry.at >= 60_000) {
    if (!entry && rates.size >= 10000) return false;
    entry = { at: now, count: 0 };
    rates.set(ip, entry);
  }
  return ++entry.count <= 1200;
}

async function body(req) {
  if (Number(req.headers['content-length'] || 0) > MAX_BODY) fail('El cuerpo supera 5 MB');
  const chunks = [];
  let size = 0;
  try {
    for await (const chunk of req) {
      if (size + chunk.length > MAX_BODY || bodyBytes + chunk.length > MAX_BODIES) fail('Límite de cuerpo alcanzado');
      size += chunk.length;
      bodyBytes += chunk.length;
      chunks.push(chunk);
    }
    let value;
    try { value = size ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}; }
    catch { fail('JSON inválido'); }
    if (!validObject(value)) fail('JSON inválido');
    return value;
  } finally { bodyBytes -= size; }
}

async function gameModule(id, free) {
  if (!games.has(id)) fail('Juego no disponible');
  if (free && id === 'pigs') id = 'paw';
  if (!loaded.has(id)) {
    const promise = import(new URL(`./games/${id}.mjs`, import.meta.url));
    loaded.set(id, promise);
    promise.catch(() => loaded.delete(id));
  }
  return loaded.get(id);
}

// Serializa las operaciones que pueden esperar una importación.
let pending = Promise.resolve();
let queued = 0;
function transact(fn) {
  if (queued >= 256) return Promise.reject(new Error('Servidor ocupado'));
  queued++;
  const result = pending.then(fn);
  pending = result.catch(() => {}).finally(() => { queued--; });
  return result;
}

function findPlayer(value) {
  if (typeof value !== 'string' || !/^[a-zA-Z0-9_-]{32}$/.test(value)) fail('Token inválido');
  const found = sessions.get(value);
  if (!found || rooms.get(found.room.name) !== found.room) fail('Sesión no encontrada');
  return found;
}
function resetLobby(room) {
  setState(room, null);
  room.game = null;
  room.roll = null;
  room.roster = null;
  room.out = [];
  room.free = true;
  room.turns = false; room.turn = null; room.starter = null; room.actor = null; room.run = null; room.moves = 0;
}
function setState(room, state) {
  const bytes = state === null ? 0 : Buffer.byteLength(JSON.stringify(state));
  const total = stateBytes - (room.bytes || 0) + bytes;
  if (bytes > MAX_STATE || total > MAX_STATES) fail('Memoria de partidas agotada');
  stateBytes = total;
  room.bytes = bytes;
  room.state = state;
}
function removePlayer(room, player) {
  sessions.delete(player.token);
  room.players = room.players.filter((p) => p !== player);
  for (const ws of player.sockets) {
    ws.player = null;
    ws.close(1000, 'Sesión terminada');
  }
  player.sockets.clear();
  if (room.host === player.id) { room.host = room.players[0]?.id || null; room.run = null; } // el orden de turnos no cambia quién es anfitrión
  if (room.state?.host) room.state.host = room.host;
  room.rev++;
}
/** Retira a alguien de la partida en curso para poder quitarlo de la sala sin cerrarla. */
async function withdraw(room, target) {
  if (room.next === target.id) room.next = null;
  if (!room.game || !plays(room, target.id)) return;
  room.run = null;
  const mod = await gameModule(room.game, room.free);
  const state = structuredClone(room.state);
  if (['setup', 'config'].includes(state.phase)) { // aún se prepara: su lugar pasa a quien esperaba
    if (state.players) state.players = state.players.filter((p) => p.id !== target.id);
    room.roster = room.roster.filter((p) => p.id !== target.id);
    const next = room.players.find((p) => p !== target && !plays(room, p.id));
    if (next && mod.join?.(state, { id: next.id, name: next.name })) { room.roster.push({ id: next.id, name: next.name }); next.played = room.deal; }
    setState(room, state);
  } else {
    mod.retire?.(state, target.id, playersOf(room));
    setState(room, state); room.out.push(target.id);
  }
  skipGone(room);
}
async function cleanRoom(room) {
  if (rooms.get(room.name) !== room) return;
  const now = Date.now();
  for (const player of [...room.players]) {
    if (!player.sockets.size && now - player.seen > IDLE_MS) { await withdraw(room, player); removePlayer(room, player); }
  }
  if (!room.players.length && rooms.get(room.name) === room) { setState(room, null); rooms.delete(room.name); }
}
async function cleanAndNotify(room) {
  const rev = room.rev;
  await cleanRoom(room);
  if (room.rev !== rev && rooms.get(room.name) === room) await broadcast(room);
}
function playersOf(room) {
  return (room.roster || room.players).map(({ id, name }) => ({ id, name }));
}
const plays = (room, id) => Boolean(room.roster?.some((p) => p.id === id)) && !room.out.includes(id);
/** Pasa el turno de la sala a la siguiente persona que sigue jugando. */
function passTurn(room) {
  const at = room.roster.findIndex((p) => p.id === room.turn);
  for (let i = 1; i <= room.roster.length; i++) { const { id } = room.roster[(at + i) % room.roster.length]; if (plays(room, id)) { room.turn = id; return; } }
  room.turn = null;
}
const skipGone = (room) => { if (room.turns && !plays(room, room.turn)) passTurn(room); };
/** De quién es el turno en «Por turnos»; null si no aplica o la partida no está en marcha. */
function turnOf(room) {
  if (!room.turns || !room.game || ['setup', 'config', 'finished', 'won'].includes(room.state.phase)) return null;
  if (!UNO.has(room.game)) return room.turn;
  const id = room.state.seats[room.state.turn]; return !room.state.winner && plays(room, id) ? id : null;
}
const won = (state, id) => [state?.winner].flat().some((w) => w && (w === id || w.id === id || w === state.symbols?.[id]));
/** Quién juega la siguiente ronda. Si no caben todos entra primero quien lleva más tiempo mirando y, entre iguales, quien ganó. */
function nextRoster(room, max, keep) {
  const rank = (p) => (p.id === keep ? -1 : p.played || 0);
  const chosen = new Set([...room.players].sort((a, b) => rank(a) - rank(b) || won(room.state, b.id) - won(room.state, a.id)).slice(0, max));
  return room.players.filter((p) => chosen.has(p)).map(({ id, name }) => ({ id, name }));
}
function seat(room, roster, round, starter = roster[0].id) {
  room.roster = roster; room.out = []; room.starter = starter; room.actor = starter; room.run = null; room.moves = 0; room.turn = room.turns ? starter : null;
  for (const p of room.players) if (roster.some((r) => r.id === p.id)) p.played = round;
}
async function snapshot(room, id) {
  const g = room.game ? (await gameModule(room.game, room.free)).view(room.state, id) : null;
  return { id, room: room.name, host: room.host, players: playersOf(room), out: room.out, watchers: room.game ? room.players.filter((p) => !plays(room, p.id)).map(({ id, name }) => ({ id, name })) : [], game: room.game, deal: room.deal, roll: room.roll, free: room.free, turns: room.turns, turn: turnOf(room), starter: room.starter, next: room.next, actor: room.actor, canRewind: room.run?.by === id, order: room.players.map((p) => p.id), avatars: Object.fromEntries(room.players.filter((p) => p.avatar).map((p) => [p.id, p.avatar])), g, rev: room.rev };
}
function send(ws, value) {
  if (ws.readyState !== WebSocket.OPEN) return;
  if (ws.bufferedAmount > MAX_BODY) { ws.terminate(); return; }
  ws.send(JSON.stringify(value));
}
async function broadcast(room) {
  for (const player of room.players) {
    if (!player.sockets.size) continue;
    const view = await snapshot(room, player.id);
    for (const ws of player.sockets) send(ws, view);
  }
}
const upper = (text) => (typeof text === 'string' ? text.trim().toUpperCase() : '');
/** Antes de volver con el mismo nombre, descarta las conexiones anteriores que ya no responden (sin señal, equipo dormido). */
async function dropDead(input) {
  const same = rooms.get(upper(input.room))?.players.find((p) => p.name === upper(input.name));
  if (!same || input.token || input.take) return;
  await Promise.all([...same.sockets].map((ws) => new Promise((done) => {
    const timer = setTimeout(() => { same.sockets.delete(ws); ws.terminate(); done(); }, 1200);
    ws.once('pong', () => { clearTimeout(timer); done(); });
    if (ws.readyState === WebSocket.OPEN) ws.ping();
  })));
}
async function joinRoom(input) {
  const name = upper(input.name);
  const roomName = upper(input.room);
  if (!/^[A-Z0-9_-]{1,32}$/.test(roomName)) fail('Sala: solo letras, números, guion y guion bajo');
  if (!/^[A-Z0-9_-]{1,24}$/.test(name)) fail('Nombre: solo letras, números, guion y guion bajo');
  let room = rooms.get(roomName);
  if (room) { await cleanAndNotify(room); room = rooms.get(roomName); }
  if (input.token) {
    const found = findPlayer(input.token);
    if (found.room !== room) fail('El token pertenece a otra sala');
    found.player.seen = Date.now();
    return { ...await snapshot(room, found.player.id), token: found.player.token };
  }
  if (!room) {
    if (rooms.size >= MAX_ROOMS) fail('No hay espacio para más salas');
    room = { name: roomName, players: [], host: null, game: null, state: null, roster: null, out: [], free: true, turns: false, turn: null, starter: null, next: null, actor: null, run: null, moves: 0, rev: 0 };
    rooms.set(roomName, room);
  }
  const same = room.players.find((p) => p.name === name);
  if (same) { // cerró la ventana y volvió: recupera su lugar; el código de la sala es lo que da acceso
    if (input.take !== true && (same.sockets.size || Date.now() - same.polled < 4000)) fail('Ese nombre está en uso');
    for (const ws of same.sockets) { send(ws, { kicked: true, moved: true }); ws.player = null; ws.close(1000, 'Abierta en otra ventana'); }
    same.sockets.clear();
    if (isAnimal(input.avatar) && input.avatar !== same.avatar) { same.avatar = input.avatar; room.rev++; await broadcast(room); }
    sessions.delete(same.token); same.token = token(); same.seen = same.polled = Date.now();
    sessions.set(same.token, { room, player: same });
    return { ...await snapshot(room, same.id), token: same.token };
  }
  if (room.players.length >= MAX_PEOPLE) fail('La sala está llena');
  const player = { id: `p_${randomBytes(12).toString('base64url')}`, token: token(), name, seen: Date.now(), polled: Date.now(), sockets: new Set(), avatar: isAnimal(input.avatar) ? input.avatar : null };
  room.players.push(player);
  sessions.set(player.token, { room, player });
  room.host ||= player.id;
  // Con la partida en marcha entra a mirar, salvo que el juego aún se esté preparando.
  if (room.game && room.roster.length < MAX_PLAYERS && (await gameModule(room.game, room.free)).join?.(room.state, { id: player.id, name })) {
    room.roster.push({ id: player.id, name }); player.played = room.deal; setState(room, room.state);
  }
  room.rev++;
  await broadcast(room);
  return { ...await snapshot(room, player.id), token: player.token };
}

async function perform(input) {
  const { room, player } = findPlayer(input.token);
  await cleanAndNotify(room);
  if (!sessions.has(player.token)) fail('Sesión no encontrada');
  player.seen = Date.now();
  const a = input.a ?? input;
  if (!validObject(a) || typeof a.type !== 'string') fail('Acción inválida');
  if (a.type === 'leave') {
    const id = player.id;
    // Entrega al autor una vista vacía antes de invalidar sus sockets.
    const result = { id, room: room.name, host: null, players: [], game: null, free: true, g: null, rev: room.rev + 1 };
    for (const ws of player.sockets) send(ws, result);
    await withdraw(room, player);
    removePlayer(room, player);
    if (!room.players.length) { setState(room, null); rooms.delete(room.name); }
    else await broadcast(room);
    return result;
  }
  if (a.type === 'kick') {
    if (room.host !== player.id) fail('Solo la persona anfitriona puede sacar a alguien');
    const target = room.players.find((p) => p.id === a.playerId && p !== player);
    if (!target) fail('Esa persona ya no está en la sala');
    await withdraw(room, target);
    for (const ws of target.sockets) send(ws, { kicked: true });
    removePlayer(room, target);
    await broadcast(room);
    return snapshot(room, player.id);
  }
  if (a.type === 'avatar') { // también quien mira puede cambiar su imagen
    if (a.avatar !== null && !isAnimal(a.avatar)) fail('Elige un modelo o un emoji');
    player.avatar = a.avatar; room.rev++; await broadcast(room); return snapshot(room, player.id);
  }
  if (a.type === 'order') { // nuevo orden de turnos: todas las personas de la sala, una vez cada una
    if (room.host !== player.id) fail('Solo la persona anfitriona puede ordenar los turnos');
    const ids = a.ids;
    if (!Array.isArray(ids) || ids.length !== room.players.length || new Set(ids).size !== ids.length || !room.players.every((p) => ids.includes(p.id))) fail('La sala cambió; vuelve a ordenar');
    const sort = (list) => list.sort((x, y) => ids.indexOf(x.id) - ids.indexOf(y.id));
    if (room.game) {
      const mod = await gameModule(room.game, room.free); const state = structuredClone(room.state);
      if (mod.reorder) mod.reorder(state, ids); else if (state.players) sort(state.players);
      setState(room, state); sort(room.roster); room.run = null;
    }
    sort(room.players); room.rev++; await broadcast(room); return snapshot(room, player.id);
  }
  if (a.type === 'first') { // quién empieza: en la sala, la siguiente partida (null: al azar); en la mesa, la actual
    if (room.host !== player.id) fail('Solo la persona anfitriona puede elegir quién empieza');
    if (!room.game) {
      if (a.id !== null && !room.players.some((p) => p.id === a.id)) fail('Esa persona ya no está en la sala');
      room.next = a.id;
    } else {
      if (!plays(room, a.id)) fail('Esa persona no está jugando');
      const mod = await gameModule(room.game, room.free); const state = structuredClone(room.state);
      if (mod.first && (!room.free || UNO.has(room.game))) {
        if (room.moves && !['setup', 'config'].includes(state.phase)) fail('La partida ya empezó: reiníciala para elegir quién abre');
        mod.first(state, a.id); setState(room, state);
      }
      room.starter = room.actor = a.id; room.run = null; if (room.turns) room.turn = a.id;
    }
    room.rev++; await broadcast(room); return snapshot(room, player.id);
  }
  if (a.type === 'turns') { // cambia entre libre y por turnos sin reiniciar
    if (room.host !== player.id) fail('Solo la persona anfitriona puede cambiar los turnos');
    if (typeof a.value !== 'boolean' || !room.game || !room.free) fail('Esta partida ya lleva sus propios turnos');
    room.run = null; room.turns = a.value; room.turn = a.value ? room.roster.find((p) => plays(room, p.id))?.id ?? null : null;
    room.rev++; await broadcast(room); return snapshot(room, player.id);
  }
  if ((a.type === 'start' && a.game) || a.type === 'lobby' || a.type === 'restart') {
    if (room.host !== player.id) fail('Solo la persona anfitriona puede cambiar la partida');
    if (a.type === 'lobby' || (a.type === 'start' && a.game === 'lobby')) {
      resetLobby(room);
    } else {
      const game = a.type === 'restart' ? room.game : a.game;
      if (!game) fail('La sala está en el lobby');
      const free = a.type === 'restart' ? room.free : (a.free ?? true);
      if (typeof free !== 'boolean') fail('La opción libre debe ser booleana');
      const turns = free && (a.type === 'restart' ? room.turns : a.turns === true);
      const mod = await gameModule(game, free);
      const roster = nextRoster(room, SEATS[game] || MAX_PLAYERS, game === 'faces' ? room.host : null);
      const state = mod.init(roster, free, a.type === 'restart' ? room.state : undefined, a.config);
      const chosen = [a.first, room.next].find((id) => roster.some((p) => p.id === id)); const starter = chosen ?? roster[randomInt(roster.length)].id;
      const opener = mod.first?.(state, starter, !chosen) ?? starter; room.next = null; // el dominó guiado abre con la mula más alta si nadie eligió
      if (state.host) state.host = room.host; // puede no ser quien tiene el primer turno
      setState(room, state);
      room.turns = turns;
      room.game = game;
      room.deal = room.rev + 1;
      room.free = free;
      seat(room, roster, room.deal, opener);
    }
  } else {
    if (!room.game) fail('La sala está en el lobby');
    const mod = await gameModule(room.game, room.free);
    const state = structuredClone(room.state);
    const round = room.game === 'faces' && a.type === 'next'; // otra ronda sin reiniciar: entran quienes esperaban
    if (!round && !plays(room, player.id)) fail('Estás mirando: juegas en la siguiente ronda');
    if (a.type === 'rewind') { // la mesa vuelve a como estaba cuando esta persona empezó a jugar
      if (room.run?.by !== player.id) fail('No hay jugadas tuyas que regresar');
      setState(room, room.run.state); room.turn = room.run.turn; room.moves = room.run.moves; room.run = null;
      room.rev++; await broadcast(room); return snapshot(room, player.id);
    }
    if (a.type === 'watch') {
      if (['setup', 'config'].includes(state.phase)) fail('La partida todavía no empieza');
      mod.retire?.(state, player.id, playersOf(room));
      setState(room, state); room.out.push(player.id); room.run = null; skipGone(room);
      room.rev++; await broadcast(room); return snapshot(room, player.id);
    }
    const turn = turnOf(room);
    if (a.type === 'endturn') {
      if (!turn) fail('Ahora no hay turnos');
      if (turn !== player.id && room.host !== player.id) fail(`Le toca a ${room.roster.find((p) => p.id === turn).name}`);
      if (UNO.has(room.game)) { mod.skip(state, turn, playersOf(room)); setState(room, state); } else passTurn(room);
      room.run = null; room.actor = turnOf(room) ?? room.actor; room.rev++; await broadcast(room); return snapshot(room, player.id);
    }
    const barred = (mod.turnActions ?? TURN_ACTIONS[room.game]).includes(a.type) || (UNO.has(room.game) && a.type === 'undo' && state.by !== player.id); // en Uno el turno avanza solo: quien jugó puede corregir
    if (room.host !== player.id && changesRules(room.game, state, a)) fail('Solo la persona anfitriona cambia las reglas');
    if (turn && turn !== player.id && barred) fail(`Le toca a ${room.roster.find((p) => p.id === turn).name}`);
    const roster = round ? nextRoster(room, Math.min(MAX_PLAYERS, state.deck.length), room.host) : playersOf(room);
    mod.action(state, player.id, a, roster);
    if (a.type === 'roll') { const value = state.die?.value ?? state.die ?? state.lastDie; if (Number.isInteger(value)) room.roll = { n: room.rev + 1, by: player.id, value }; }
    if (Array.isArray(state.history)) state.history = state.history.slice(-100);
    if (Array.isArray(state.log)) state.log = state.log.slice(0, 100);
    const before = { by: player.id, state: room.state, turn: room.turn, moves: room.moves };
    setState(room, state);
    if (round) seat(room, roster, room.rev + 1, state.turn || undefined);
    else if (a.type !== 'pick') {
      if ((mod.turnActions ?? TURN_ACTIONS[room.game]).includes(a.type)) { room.moves++; room.actor = player.id; }
      if (!room.free && (!REWIND[room.game]?.includes(a.type) || mod.reveals?.(before.state, state))) room.run = null; else if (room.run?.by !== player.id) room.run = before;
    }
  }
  room.rev++;
  await broadcast(room);
  return snapshot(room, player.id);
}

async function serveStatic(req, res) {
  let pathname;
  try { pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname); }
  catch { return json(res, 400, { error: 'Ruta inválida' }); }
  if (pathname === '/') pathname = '/index.html';
  pathname = pathname.replace(/^\/assets\/v[0-9]+\//, '/');
  const file = resolve(PUBLIC, `.${pathname}`);
  if (!file.startsWith(PUBLIC + sep)) return json(res, 403, { error: 'Ruta no permitida' });
  try {
    if (!(await stat(file)).isFile()) throw new Error();
    const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.ico': 'image/x-icon' };
    const data = await readFile(file);
    res.writeHead(200, { ...headers, 'cache-control': 'private, no-store', 'content-type': types[extname(file).toLowerCase()] || 'application/octet-stream' });
    res.end(data);
  } catch { json(res, 404, { error: 'No encontrado' }); }
}

const server = createServer(async (req, res) => {
  try {
    if (!allowRequest(ipOf(req))) return json(res, 429, { error: 'Demasiadas solicitudes' });
    if (req.method === 'GET') return await serveStatic(req, res);
    if (req.method !== 'POST') return json(res, 405, { error: 'Método no permitido' });
    if (!['/api/join', '/api/state', '/api/action'].includes(req.url)) return json(res, 404, { error: 'Ruta no encontrada' });
    const input = await body(req);
    if (req.url === '/api/join') await dropDead(input);
    const result = await transact(async () => {
      if (req.url === '/api/join') return joinRoom(input);
      if (req.url === '/api/action') return perform(input);
      const { room, player } = findPlayer(input.token);
      await cleanAndNotify(room);
      if (!sessions.has(player.token)) fail('Sesión no encontrada');
      player.seen = player.polled = Date.now();
      return snapshot(room, player.id);
    });
    json(res, 200, result);
  } catch (err) {
    if (!res.headersSent && !res.destroyed) json(res, 400, { error: messageOf(err) });
  }
});

server.on('upgrade', (req, socket, head) => {
  if (req.url !== '/ws' || !allowRequest(ipOf(req)) || sockets.size >= MAX_SOCKETS ||
      [...sockets].filter((ws) => ws.ip === ipOf(req)).length >= 24) {
    socket.end('HTTP/1.1 429 Too Many Requests\r\nConnection: close\r\n\r\n');
    return;
  }
  wsServer.handleUpgrade(req, socket, head, (ws) => {
    ws.ip = ipOf(req);
    ws.alive = true;
    sockets.add(ws);
    const authTimeout = setTimeout(() => ws.close(1008, 'Falta token'), 5000);
    authTimeout.unref();
    ws.on('error', () => {});
    ws.on('pong', () => {
      ws.alive = true;
      if (ws.player) ws.player.seen = Date.now();
    });
    ws.on('close', () => {
      clearTimeout(authTimeout);
      sockets.delete(ws);
      if (ws.player) {
        ws.player.sockets.delete(ws);
        ws.player.seen = Date.now();
      }
    });
    let chain = Promise.resolve();
    let messages = 0;
    ws.on('message', (data, binary) => {
      if (binary || (data.length>16384 && !PHOTO_GAMES.has(ws.player && sessions.get(ws.player.token)?.room.game)) || !allowRequest(ws.ip) || messages >= 8) {
        ws.close(1008, 'Límite de solicitudes');
        return;
      }
      messages++;
      chain = chain.then(() => transact(async () => {
        if (ws.readyState !== WebSocket.OPEN) return;
        let input;
        try { input = JSON.parse(data.toString()); } catch { fail('JSON inválido'); }
        if (!validObject(input)) fail('JSON inválido');
        if (!ws.player) {
          const { room, player } = findPlayer(input.token);
          await cleanAndNotify(room);
          if (!sessions.has(player.token)) fail('Sesión no encontrada');
          if (ws.readyState !== WebSocket.OPEN) return;
          ws.player = player;
          player.sockets.add(ws);
          player.polled = 0; // desde aquí su presencia la dice el socket
          player.seen = Date.now();
          clearTimeout(authTimeout);
          send(ws, await snapshot(room, player.id));
        } else {
          const a = input.a ?? (typeof input.type === 'string' ? input : null);
          if (!validObject(a)) fail('Acción inválida');
          await perform({ token: ws.player.token, a });
        }
      })).catch((err) => {
        send(ws, { error: messageOf(err) });
        if (!ws.player) ws.close(1008, 'Sesión inválida');
      }).finally(() => { messages--; });
    });
  });
});

const maintenance = setInterval(() => {
  const now = Date.now();
  for (const [ip, entry] of rates) if (now - entry.at >= 60_000) rates.delete(ip);
  for (const ws of sockets) {
    if (!ws.alive) { ws.terminate(); continue; }
    ws.alive = false;
    ws.ping();
  }
  void transact(async () => {
    for (const room of rooms.values()) {
      const rev = room.rev;
      await cleanRoom(room);
      if (room.rev !== rev && rooms.get(room.name) === room) await broadcast(room);
    }
  }).catch(() => {});
}, 25_000);
maintenance.unref();
server.requestTimeout = 15000;
server.headersTimeout = 10000;
server.listen(PORT, () => console.log(`Mesa en http://localhost:${PORT}`));
function shutdown() {
  clearInterval(maintenance);
  for (const ws of sockets) ws.terminate();
  server.close(() => process.exit(0));
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
