import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { resolve, join as pathJoin, extname, normalize, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { randomBytes } from 'node:crypto';

const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)));
const PUBLIC = pathJoin(ROOT, 'public');
const PORT = Number(process.env.PORT || 8080);
const MAX_BODY = 5 * 1024 * 1024;
const MAX_PLAYERS = 8;
const IDLE_MS = 3 * 60 * 1000;
const games = new Set(['pigs', 'faces', 'colors', 'tiles', 'trio', 'pairs']);
const loaded = new Map();
const rooms = new Map();
const rates = new Map();

const json = (res, code, body) => {
  res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(JSON.stringify(body));
};
const error = (res, code, message) => json(res, code, { error: message });
const token = () => randomBytes(24).toString('base64url');
const safeRoom = (value) => String(value || '').trim().toLowerCase();
const safeName = (value) => String(value || '').trim().replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 40);
const safeId = (value) => typeof value === 'string' && /^[a-zA-Z0-9_-]{10,80}$/.test(value);

function allowRequest(req) {
  const key = req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const entry = rates.get(key) || { at: now, count: 0 };
  if (now - entry.at > 60_000) { entry.at = now; entry.count = 0; }
  entry.count += 1;
  rates.set(key, entry);
  return entry.count <= 120;
}

async function body(req) {
  const length = Number(req.headers['content-length'] || 0);
  if (length > MAX_BODY) throw new Error('El cuerpo supera 5 MB');
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > MAX_BODY) throw new Error('El cuerpo supera 5 MB');
    chunks.push(chunk);
  }
  if (!total) return {};
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { throw new Error('JSON inválido'); }
}

async function gameModule(id) {
  if (!games.has(id)) throw new Error('Juego no disponible');
  if (!loaded.has(id)) loaded.set(id, import(pathToFileURL(pathJoin(ROOT, 'games', `${id}.mjs`)).href));
  return loaded.get(id);
}

function findPlayer(tokenValue) {
  if (!safeId(tokenValue)) throw new Error('Token inválido');
  for (const room of rooms.values()) {
    const player = room.players.find((p) => p.token === tokenValue);
    if (player) return { room, player };
  }
  throw new Error('Sesión no encontrada');
}

function cleanRoom(room) {
  const now = Date.now();
  for (const player of room.players) if (now - player.seen > IDLE_MS) player.active = false;
  const active = room.players.filter((p) => p.active);
  if (!active.length) { rooms.delete(room.name); return; }
  if (!active.some((p) => p.id === room.host)) room.host = active[0].id;
}

function publicPlayers(room) { return room.players.filter((p) => p.active).map(({ id, name }) => ({ id, name })); }

async function snapshot(room, playerId) {
  cleanRoom(room);
  const players = publicPlayers(room);
  const g = room.game && room.state ? (await gameModule(room.game)).view(room.state, playerId) : null;
  return { id: playerId, room: room.name, host: room.host, players, game: room.game, g, rev: room.rev };
}

function checkRoom(value) {
  const room = safeRoom(value);
  if (!/^[a-z0-9_-]{1,32}$/.test(room)) throw new Error('Sala inválida');
  return room;
}

async function join(input) {
  const roomName = checkRoom(input.room);
  const name = safeName(input.name);
  if (!name) throw new Error('Escribe un nombre');
  if (input.token) {
    const found = findPlayer(input.token);
    if (found.room.name !== roomName) throw new Error('El token pertenece a otra sala');
    found.player.name = name;
    found.player.active = true;
    found.player.seen = Date.now();
    return { room: found.room, player: found.player };
  }
  let room = rooms.get(roomName);
  if (!room) { room = { name: roomName, players: [], host: null, game: null, state: null, rev: 0 }; rooms.set(roomName, room); }
  if (room.players.length) cleanRoom(room);
  if (room.players.filter((p) => p.active).length >= MAX_PLAYERS) throw new Error('La sala está llena');
  const player = { id: `p_${randomBytes(12).toString('base64url')}`, token: token(), name, active: true, seen: Date.now() };
  room.players.push(player);
  if (!room.host) room.host = player.id;
  room.rev += 1;
  return { room, player };
}

async function action(input) {
  const found = findPlayer(input.token);
  const { room, player } = found;
  cleanRoom(room);
  player.active = true; player.seen = Date.now();
  const a = input.a && typeof input.a === 'object' ? input.a : {};
  if (a.type === 'leave') {
    room.players = room.players.filter((p) => p.id !== player.id);
    if (room.host === player.id) room.host = room.players.find((p) => p.active)?.id || null;
    room.rev += 1;
    if (!room.players.length) { rooms.delete(room.name); return { id: player.id, room: room.name, host: null, players: [], game: null, g: null, rev: room.rev }; }
    const result = await snapshot(room, room.players.find((p) => p.active)?.id || player.id);
    return { ...result, id: player.id, g: null };
  }
  if (a.type === 'start') {
    if (room.host !== player.id) throw new Error('Solo la persona anfitriona puede iniciar');
    if (a.game === 'lobby') { room.game = null; room.state = null; }
    else {
      if (!games.has(a.game)) throw new Error('Juego no disponible');
      const mod = await gameModule(a.game);
      room.game = a.game; room.state = mod.init(publicPlayers(room));
    }
    room.rev += 1;
  } else if (a.type === 'restart') {
    if (room.host !== player.id) throw new Error('Solo la persona anfitriona puede reiniciar');
    if (!room.game) throw new Error('La sala está en el lobby');
    room.state = (await gameModule(room.game)).init(publicPlayers(room)); room.rev += 1;
  } else if (room.game && room.state) {
    const mod = await gameModule(room.game);
    mod.action(room.state, player.id, a, publicPlayers(room)); room.rev += 1;
  } else throw new Error('La sala está en el lobby');
  return snapshot(room, player.id);
}

async function serveStatic(req, res) {
  let pathname;
  try { pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname); } catch { return error(res, 400, 'Ruta inválida'); }
  if (pathname === '/') pathname = '/index.html';
  const file = normalize(pathJoin(PUBLIC, pathname));
  if (!file.startsWith(PUBLIC + sep) && file !== PUBLIC) return error(res, 403, 'Ruta no permitida');
  try {
    const info = await stat(file);
    if (!info.isFile()) throw new Error('not file');
    const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8' };
    res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' });
    res.end(await readFile(file));
  } catch { error(res, 404, 'No encontrado'); }
}

const server = createServer(async (req, res) => {
  try {
    if (!allowRequest(req)) return error(res, 429, 'Demasiadas solicitudes');
    if (req.method === 'GET') return serveStatic(req, res);
    if (req.method !== 'POST') return error(res, 405, 'Método no permitido');
    const input = await body(req);
    if (req.url === '/api/join') {
      const result = await join(input);
      return json(res, 200, { token: result.player.token });
    }
    if (req.url === '/api/state') {
      const found = findPlayer(input.token); found.player.seen = Date.now(); found.player.active = true;
      return json(res, 200, await snapshot(found.room, found.player.id));
    }
    if (req.url === '/api/action') return json(res, 200, await action(input));
    return error(res, 404, 'Ruta no encontrada');
  } catch (err) { return error(res, 400, err instanceof Error ? err.message : 'Solicitud inválida'); }
});

server.listen(PORT, () => console.log(`Mesa en http://localhost:${PORT}`));
process.on('SIGTERM', () => server.close(() => process.exit(0)));
process.on('SIGINT', () => server.close(() => process.exit(0)));
