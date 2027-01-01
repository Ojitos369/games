const MAX_PLAYERS = 8;
const BOARD = [
  ['Calle del Agua', 'agua', 90, 14], ['Mercado Norte', 'mercado', 110, 16], ['Plaza del Sol', 'sol', 130, 18],
  ['Barrio de los Pinos', 'pinos', 150, 20], ['Estación Central', 'estacion', 170, 23], ['La Alameda', 'alameda', 190, 25],
  ['Talleres del Este', 'talleres', 210, 28], ['Barrio del Río', 'rio', 230, 30], ['Jardines Altos', 'jardines', 250, 33],
  ['Puerto Viejo', 'puerto', 270, 36], ['Los Arcos', 'arcos', 290, 39], ['Colonia Naranja', 'naranja', 310, 42],
  ['Avenida de la Luna', 'luna', 330, 45], ['Barrio del Teatro', 'teatro', 350, 48], ['Parque del Centro', 'parque', 370, 51],
  ['Mirador Sur', 'mirador', 390, 54], ['San Telmo', 'telmo', 410, 57], ['Fábricas del Oeste', 'fabricas', 430, 60],
  ['Barrio de la Fuente', 'fuente', 450, 63], ['Las Terrazas', 'terrazas', 470, 66], ['Distrito Cívico', 'civico', 490, 69],
  ['Barrio del Cobre', 'cobre', 510, 72], ['Plaza de las Artes', 'artes', 530, 75], ['La Estrella', 'estrella', 550, 78],
];
const SPECIAL = { 0: ['salida', 'Comienzo'], 6: ['fiesta', 'Fiesta del barrio'], 12: ['banco', 'Banco comunitario'], 18: ['descanso', 'Descanso'], 23: ['fiesta', 'Festival'] };
const SAFE = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,63}$/;
const copy = (value) => JSON.parse(JSON.stringify(value));
const fail = (message) => { throw new Error(message); };
function validatePlayers(players) {
  if (!Array.isArray(players) || players.length < 1 || players.length > MAX_PLAYERS) fail('Barrios admite de 1 a 8 personas.');
  const ids = new Set();
  players.forEach((p) => {
    if (!p || !SAFE.test(String(p.id)) || !String(p.name || '').trim() || String(p.name).length > 120 || ids.has(String(p.id))) fail('La lista de personas no es válida.');
    ids.add(String(p.id));
  });
}
function player(s, id) { return s.players.find((p) => p.id === id) || fail('Persona no válida.'); }
function property(s, id) { return s.properties.find((p) => p.id === id) || fail('Propiedad no válida.'); }
function snapshot(s) { const { history, ...rest } = s; return copy(rest); }
function record(s, text) { s.history.push(snapshot(s)); if (s.history.length > 24) s.history.shift(); s.message = text; }
function pay(s, from, to, amount, reason) {
  if (!Number.isInteger(amount) || amount < 1 || amount > 100000) fail('El importe debe ser un entero entre 1 y 100000.');
  const sender = player(s, from); if (sender.cash < amount) fail('No tienes suficiente dinero.');
  sender.cash -= amount;
  if (to === 'bank') s.bank += amount;
  else player(s, to).cash += amount;
  s.message = `${sender.name} pagó ${amount} al ${to === 'bank' ? 'banco' : player(s, to).name}${reason ? ` (${reason})` : ''}.`;
}
function landing(s, p) {
  const here = s.properties.find((x) => x.at === p.position);
  if (here?.owner && here.owner !== p.id) {
    const rent = here.rent + here.buildings * here.buildCost;
    if (p.cash >= rent) pay(s, p.id, here.owner, rent, `alquiler de ${here.name}`);
    else { const amount = p.cash; if (amount) pay(s, p.id, here.owner, amount, `pago parcial de ${here.name}`); s.message = `${p.name} no pudo cubrir todo el alquiler de ${here.name}.`; }
  }
}
function publicProperty(p) { return { id: p.id, at: p.at, name: p.name, district: p.district, price: p.price, rent: p.rent, buildCost: p.buildCost, buildings: p.buildings, owner: p.owner }; }

export function init(players, free = true, previous) {
  validatePlayers(players);
  const clean = players.map((p) => ({ id: String(p.id), name: String(p.name || 'Persona'), cash: 1500, position: 0 }));
  const properties = BOARD.map(([name, district, price, rent], at) => ({ id: `b${at}`, at, name, district, price, rent, buildCost: Math.round(price * 0.55), buildings: 0, owner: null }));
  return { game: 'barrios', title: 'Barrios', free: Boolean(free), players: clean, properties, bank: 30000, dice: null, pending: null, message: previous ? 'Nueva vuelta por la ciudad.' : 'Tira los dados y recorre la ciudad a tu ritmo.', history: [] };
}

export function action(s, id, a, players) {
  player(s, id); if (!a || typeof a.type !== 'string') fail('Acción no válida.');
  if (Array.isArray(players)) s.players.forEach((p) => { const fresh = players.find((x) => String(x.id) === p.id); if (fresh) p.name = String(fresh.name || p.name); });
  if (a.type === 'undo') { if (!s.history.length) fail('No hay nada para deshacer.'); const old = s.history.pop(); const history = s.history; Object.assign(s, copy(old), { history }); s.message = 'Última acción deshecha.'; return s; }
  const before = snapshot(s);
  if (a.type === 'roll') {
    const dice = [1 + Math.floor(Math.random() * 6), 1 + Math.floor(Math.random() * 6)]; s.dice = { values: dice, by: id }; s.pending = { by: id, steps: dice[0] + dice[1] }; s.message = `${player(s, id).name} sacó ${dice[0]} + ${dice[1]}. Elige cuántas casillas avanzar.`;
  } else if (a.type === 'move') {
    if (!s.pending || s.pending.by !== id) fail('Primero tira tus dados.');
    const steps = Number(a.steps); if (!Number.isInteger(steps) || steps < 1 || steps > s.pending.steps) fail('Movimiento no válido.');
    const p = player(s, id); const old = p.position; p.position = (p.position + steps) % BOARD.length;
    if (p.position <= old) { p.cash += 200; s.bank -= 200; }
    s.pending = null; landing(s, p); if (!s.message.includes('pagó')) s.message = `${p.name} llegó a ${BOARD[p.position][0]}.`;
  } else if (a.type === 'buy') {
    const p = player(s, id); const prop = property(s, a.propertyId); if (prop.at !== p.position) fail('Debes estar en ese barrio para comprarlo.'); if (prop.owner) fail('Ese barrio ya tiene dueño.'); if (p.cash < prop.price) fail('No tienes suficiente dinero.');
    p.cash -= prop.price; s.bank += prop.price; prop.owner = id; s.message = `${p.name} compró ${prop.name}.`;
  } else if (a.type === 'build') {
    const p = player(s, id); const prop = property(s, a.propertyId); if (prop.owner !== id) fail('Solo puedes construir en tus barrios.'); if (prop.buildings >= 4) fail('Ese barrio ya tiene cuatro edificios.'); if (p.cash < prop.buildCost) fail('No tienes suficiente dinero.');
    p.cash -= prop.buildCost; s.bank += prop.buildCost; prop.buildings += 1; s.message = `${p.name} construyó en ${prop.name}.`;
  } else if (a.type === 'sell') {
    const p = player(s, id); const prop = property(s, a.propertyId); if (prop.owner !== id) fail('Solo puedes vender tus barrios.'); const buyer = a.buyerId == null ? 'bank' : String(a.buyerId); if (buyer !== 'bank' && buyer === id) fail('No puedes venderte a ti mismo.');
    const amount = a.amount == null ? Math.round(prop.price * 0.6 + prop.buildings * prop.buildCost * 0.5) : Number(a.amount); if (!Number.isInteger(amount) || amount < 1 || amount > 100000) fail('Precio no válido.');
    if (buyer === 'bank') { p.cash += amount; s.bank -= amount; } else { const b = player(s, buyer); if (b.cash < amount) fail('La persona compradora no tiene suficiente dinero.'); b.cash -= amount; p.cash += amount; }
    prop.owner = buyer === 'bank' ? null : buyer; prop.buildings = 0; s.message = `${p.name} vendió ${prop.name} por ${amount}.`;
  } else if (a.type === 'pay') {
    const to = a.to === 'bank' ? 'bank' : String(a.to || ''); if (to !== 'bank') player(s, to); pay(s, id, to, Number(a.amount), String(a.reason || '').slice(0, 80));
  } else if (a.type === 'reset') {
    Object.assign(s, init(s.players, s.free)); s.message = 'La ciudad se reinició.';
  } else fail('Acción desconocida.');
  if (a.type !== 'undo' && a.type !== 'reset') { s.history.push(before); if (s.history.length > 24) s.history.shift(); }
  return s;
}

export function view(s, id) {
  const me = s.players.find((p) => p.id === id);
  return { game: s.game, title: s.title, free: s.free, board: BOARD.map(([name, district], at) => ({ at, name, district, special: SPECIAL[at]?.[0] || null, label: SPECIAL[at]?.[1] || name })), players: s.players.map((p) => ({ id: p.id, name: p.name, cash: p.cash, position: p.position })), properties: s.properties.map(publicProperty), bank: s.bank, dice: s.dice, pending: s.pending?.by === id ? s.pending : null, message: s.message, canUndo: s.history.length > 0, me: me ? { cash: me.cash, position: me.position } : null };
}
