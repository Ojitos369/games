import http from 'node:http';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('./public/', import.meta.url));
export const games = Object.fromEntries(await Promise.all(
  ['pigs','faces','colors','tiles','trio','pairs'].map(async id =>
    [id, await import(`./games/${id}.mjs`)])
));
const rooms = new Map(), sessions = new Map(), rates = new Map();
const ACTIVE = 90_000, EXPIRE = 600_000, LIMIT = 5 * 1024 * 1024;
const fail = message => { throw new Error(message); };
const publicPlayers = r => r.members.map(({id,name}) => ({id,name}));
function refresh(r, now = Date.now()) {
  const old = r.members.length;
  r.members = r.members.filter(p => {
    if (now - p.seen <= EXPIRE) return true;
    sessions.delete(p.token);
    return false;
  });
  if (old !== r.members.length) { r.game = null; r.g = null; r.rev++; }
  const host = r.members.find(p => p.id === r.host);
  const active = r.members.find(p => now - p.seen <= ACTIVE);
  if (!host || (now - host.seen > ACTIVE && active)) {
    r.host = (active || r.members[0])?.id ?? null;
    r.rev++;
  }
  if (!r.members.length) rooms.delete(r.room);
}
function state(r, p) {
  return {id:p.id, room:r.room, host:r.host, players:publicPlayers(r),
    game:r.game, g:r.game ? games[r.game].view(r.g,p.id) : null, rev:r.rev};
}
function authenticate(token) {
  const s = typeof token === 'string' && sessions.get(token);
  if (!s) fail('Sesión inválida. Vuelve a entrar.');
  refresh(s.r);
  if (!sessions.has(token)) fail('La sesión caducó.');
  s.p.seen = Date.now();
  refresh(s.r);
  return s;
}
export function api(route, body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) fail('Solicitud inválida.');
  if (route === '/api/join') {
    if (body.token) {
      const {r} = authenticate(body.token);
      if (body.room && String(body.room).trim().toLowerCase() !== r.room) fail('La sesión pertenece a otra sala.');
      return {token:body.token};
    }
    const room = typeof body.room === 'string' && body.room.trim().toLowerCase();
    const name = typeof body.name === 'string' && body.name.trim();
    if (!room || !/^[a-z0-9-]{1,32}$/.test(room)) fail('La sala admite letras, números y guiones.');
    if (!name || name.length > 32 || /[\x00-\x1f\x7f]/.test(name)) fail('Escribe un nombre de hasta 32 caracteres.');
    let r = rooms.get(room);
    if (r) refresh(r);
    r = rooms.get(room);
    if (!r) {
      if (rooms.size >= 100) fail('No hay espacio para más salas.');
      r = {room,host:null,members:[],game:null,g:null,rev:0};
      rooms.set(room,r);
    }
    if (r.game) fail('La partida ya comenzó.');
    if (r.members.length >= 8) fail('La sala está llena.');
    if (r.members.some(p => p.name.toLowerCase() === name.toLowerCase())) fail('Ese nombre ya está en la sala.');
    const token = randomBytes(32).toString('hex');
    const p = {id:randomUUID(),name,token,seen:Date.now()};
    r.members.push(p); r.host ??= p.id; r.rev++;
    sessions.set(token,{r,p});
    return {token};
  }
  if (!['/api/state','/api/action'].includes(route)) fail('Ruta desconocida.');
  const {r,p} = authenticate(body.token);
  if (route === '/api/state') return state(r,p);
  const a = body.a;
  if (!a || typeof a !== 'object' || Array.isArray(a) || typeof a.type !== 'string') fail('Acción inválida.');
  if (a.type === 'leave') {
    sessions.delete(p.token);
    r.members = r.members.filter(x => x !== p);
    r.game = null; r.g = null; r.rev++;
    refresh(r);
    return {id:p.id,room:r.room,host:r.host,players:publicPlayers(r),game:null,g:null,rev:r.rev};
  }
  if (['start','lobby','restart'].includes(a.type)) {
    if (r.host !== p.id) fail('Solo quien crea o dirige la sala puede cambiar la partida.');
    if (a.type === 'lobby') { r.game = null; r.g = null; }
    else {
      const game = a.type === 'restart' ? r.game : a.game;
      if (!Object.hasOwn(games,game)) fail('Juego inválido.');
      const g = games[game].init(publicPlayers(r));
      r.game = game; r.g = g;
    }
  } else {
    if (!r.game) fail('Primero inicia un juego.');
    if (r.game === 'faces' && a.type === 'deck' && r.host !== p.id) fail('Solo el anfitrión puede preparar personajes.');
    const draft = structuredClone(r.g);
    games[r.game].action(draft,p.id,a,publicPlayers(r));
    r.g = draft;
  }
  r.rev++;
  return state(r,p);
}

const mime = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png'};
export function createServer() {
  return http.createServer(async (req,res) => {
    const reply = (status,data,type='application/json; charset=utf-8') => {
      res.writeHead(status, {'Content-Type':type,'X-Content-Type-Options':'nosniff',
        'Cache-Control':'no-store','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"});
      res.end(typeof data === 'string' || Buffer.isBuffer(data) ? data : JSON.stringify(data));
    };
    try {
      const url = new URL(req.url,'http://localhost');
      const ip = req.socket.remoteAddress;
      if (url.pathname.startsWith('/api/')) {
        if (req.method !== 'POST') return reply(405,{error:'Usa POST.'});
        const now = Date.now();
        let rate = rates.get(ip);
        if (!rate || now-rate.start >= 60_000) { rate={start:now,n:0}; rates.set(ip,rate); }
        if (++rate.n > 600) return reply(429,{error:'Demasiadas solicitudes.'});
        if (Number(req.headers['content-length']) > LIMIT) return reply(413,{error:'Solicitud demasiado grande.'});
        const chunks=[]; let size=0;
        for await (const chunk of req) {
          size+=chunk.length;
          if (size > LIMIT) { reply(413,{error:'Solicitud demasiado grande.'}); return; }
          chunks.push(chunk);
        }
        let body;
        try { body=JSON.parse(Buffer.concat(chunks).toString('utf8')); }
        catch { return reply(400,{error:'JSON inválido.'}); }
        return reply(200,api(url.pathname,body));
      }
      if (!['GET','HEAD'].includes(req.method)) return reply(405,{error:'Método inválido.'});
      const name = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
      const file = path.resolve(root, '.'+name);
      if (!file.startsWith(path.resolve(root)+path.sep) || !mime[path.extname(file)]) return reply(404,{error:'No encontrado.'});
      let data;
      try { data=await readFile(file); } catch { return reply(404,{error:'No encontrado.'}); }
      return reply(200,req.method === 'HEAD' ? '' : data,mime[path.extname(file)]);
    } catch (e) { if (!res.headersSent) reply(400,{error:e instanceof Error ? e.message : 'Solicitud inválida.'}); }
  });
}
const sweep = setInterval(() => {
  const now=Date.now();
  for (const r of rooms.values()) refresh(r,now);
  for (const [ip,v] of rates) if (now-v.start >= 60_000) rates.delete(ip);
},30_000);
sweep.unref();
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  createServer().listen(Number(process.env.PORT || 8080),'0.0.0.0');
}
