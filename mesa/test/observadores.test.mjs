// node --test test/  — entrar tarde, retirarse y turnos entre rondas, contra un servidor real.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { connect } from 'node:net';
const PORT = 20000 + (process.pid % 20000); let server; let serial = 0;
before(async () => { server = spawn(process.execPath, ['server.mjs'], { cwd: new URL('..', import.meta.url), env: { ...process.env, PORT }, windowsHide: true }); await once(server.stdout, 'data'); });
after(() => server.kill());
const api = async (path, body) => { const data = await (await fetch(`http://localhost:${PORT}/api/${path}`, { method: 'POST', body: JSON.stringify(body) })).json(); if (data.error) throw new Error(data.error); return data; };
async function room(...names) {
  const code = `T${++serial}`; const people = {};
  const join = async (name) => { const { token, id } = await api('join', { room: code, name }); people[name] = { id, act: async (type, more) => api('action', { token, a: { type, ...(type === 'start' ? { config: PLAIN } : {}), ...(['start', 'restart'].includes(type) ? { first: (await api('state', { token })).order[0] } : {}), ...more } }), see: () => api('state', { token }) }; return people[name]; };
  for (const name of names) await join(name);
  return { ...people, join, people };
}
/** Sin trampas la primera carta siempre es número: el turno inicial no depende del azar. */
const PLAIN = { traps: { claro: Object.fromEntries(['mas1', 'mas2', 'reversa', 'salta', 'saltatodos', 'flip', 'comodin', 'comodin2', 'comodin4', 'cambiomano'].map((kind) => [kind, 0])) } };
const skip = async (person) => { const s = await person.act('draw'); return s.g.canPass ? person.act('pass') : s; };
const names = (list) => list.map((p) => p.name).join();

for (const [game, free] of [['pigs', true], ['colors', true], ['colors', false], ['flip', true], ['flip', false], ['tiles', true], ['race', true], ['domino', true], ['barrios', true], ['islas', true], ['botiquin', true], ['domino', false], ['barrios', false], ['islas', false], ['botiquin', false], ['trio', true], ['trio', false], ['pairs', true], ['pairs', false]]) test(`${game} ${free ? 'libre' : 'guiado'}: llega tarde, mira y juega después`, async () => {
  const r = await room('ANA', 'BETO'); await r.ANA.act('start', { game, free });
  const C = await r.join('CARLA'); let s = await C.see();
  assert.equal(names(s.players), 'ANA,BETO'); assert.equal(names(s.watchers), 'CARLA'); assert.ok(s.g);
  assert.equal(s.g.hand?.length ?? 0, 0);
  for (const type of ['roll', 'draw', 'undo', 'watch', 'place', 'flip', 'pass']) await assert.rejects(C.act(type, { index: 0 }), /Estás mirando/);
  s = await r.ANA.act('restart'); assert.ok(names(s.players).includes('CARLA')); assert.equal(s.players.length, 3);
});
test('retirarse: mira, no actúa, puede salir sin cerrar la partida y vuelve con la siguiente', async () => {
  const r = await room('ANA', 'BETO', 'CARLA'); await r.ANA.act('start', { game: 'race', free: true });
  let s = await r.BETO.act('watch'); assert.equal(names(s.watchers), 'BETO'); assert.equal(s.players.length, 3); await assert.rejects(r.BETO.act('roll'), /mirando/);
  await r.CARLA.act('watch'); await r.CARLA.act('leave'); s = await r.ANA.see(); assert.equal(s.game, 'race');
  s = await r.ANA.act('restart'); assert.equal(names(s.players), 'ANA,BETO'); assert.equal(s.out.length, 0);
  await r.BETO.act('leave'); s = await r.ANA.see(); assert.equal(s.game, 'race'); assert.equal(s.out.length, 1);
});
test('uno guiado: salta al retirado y gana quien queda', async () => {
  const r = await room('ANA', 'BETO', 'CARLA'); let s = await r.ANA.act('start', { game: 'colors', free: false });
  s = await r.BETO.act('watch'); assert.equal(s.g.turn, 0); s = await skip(r.ANA); assert.equal(s.g.turn, 2); s = await skip(r.CARLA); assert.equal(s.g.turn, 0);
  s = await r.ANA.act('watch'); assert.equal(s.g.winner, r.CARLA.id);
});
test('cerditos guiado: se entra mientras eligen; salta turnos y cuenta rondas', async () => {
  const r = await room('ANA', 'BETO'); await r.ANA.act('start', { game: 'pigs', free: false }); await r.join('CARLA'); const { ANA, BETO, CARLA } = r.people;
  await assert.rejects(BETO.act('watch'), /no empieza/);
  for (const p of [ANA, BETO, CARLA]) await p.act('character', { character: 'gato' });
  let s = await ANA.act('begin'); assert.equal(s.g.players.length, 3);
  s = await ANA.act('watch'); assert.equal(s.g.current, BETO.id); assert.equal(s.g.round, 0);
  await BETO.act('place', { value: 1 }); s = await CARLA.act('place', { value: 2 }); assert.equal(s.g.current, BETO.id); assert.equal(s.g.round, 1);
  s = await CARLA.act('watch'); assert.equal(s.g.winner, BETO.id);
});
test('adivina quién: la nueva ronda incluye a quien miraba y al retirado', async () => {
  const r = await room('ANA', 'BETO'); await r.ANA.act('start', { game: 'faces', free: false }); await r.join('CARLA'); const { ANA, BETO, CARLA } = r.people;
  let s = await ANA.act('begin'); assert.equal(s.g.players.length, 3); const D = await r.join('DANI'); s = await D.see(); assert.equal(s.g.secret, null); assert.equal(names(s.watchers), 'DANI');
  await ANA.act('ask', { text: '¿Tiene gorra?' }); s = await BETO.act('watch'); assert.equal(s.g.question, null); assert.equal(s.g.turn, ANA.id); assert.equal(s.g.rival === CARLA.id || s.id !== ANA.id, true);
  s = await ANA.act('watch'); assert.equal(s.g.winner.id, CARLA.id);
  await assert.rejects(D.act('next'), /Solo quien creó/);
  s = await ANA.act('next'); assert.equal(names(s.g.players), 'ANA,BETO,CARLA,DANI'); assert.equal(s.watchers.length, 0); assert.ok((await D.see()).g.secret);
});
test('gato con tres: juegan todos y, si se retiran, gana quien queda', async () => {
  const r = await room('ANA', 'BETO', 'CARLA'); let s = await r.ANA.act('start', { game: 'trio', free: false }); assert.equal(s.players.length, 3); assert.equal(s.g.size, 5);
  s = await r.ANA.act('watch'); assert.equal(s.g.finished, false); assert.equal(s.g.turn, r.BETO.id);
  s = await r.BETO.act('watch'); assert.equal(s.g.symbols[r.CARLA.id], s.g.winner);
});
test('memorama guiado: quien se retira cede; la mano ajena nunca se envía a quien mira', async () => {
  const r = await room('ANA', 'BETO'); await r.ANA.act('start', { game: 'pairs', free: false }); const s = await r.ANA.act('watch'); assert.deepEqual(s.g.winner, [r.BETO.id]);
  const u = await room('ANA', 'BETO'); await u.ANA.act('start', { game: 'colors', free: true }); const C = await u.join('CARLA'); const own = (await u.ANA.see()).g.hand.map((c) => c.id); const text = JSON.stringify(await C.see());
  assert.ok(own.every((id) => !text.includes(`"${id}"`)));
});
test('caben 16; juegan 8', async () => {
  const r = await room(...Array.from({ length: 16 }, (_, i) => `J${i}`)); let s = await r.J0.act('start', { game: 'colors', free: true }); assert.equal(s.players.length, 8); assert.equal(s.watchers.length, 8);
  await assert.rejects(r.join('J16'), /llena/); s = await r.J0.act('restart'); assert.equal(s.players[0].name, 'J8');
});
test('volver con el mismo nombre recupera lugar y mano; con la ventana abierta se rechaza', async () => {
  const r = await room('ANA', 'ISA'); await r.ANA.act('start', { game: 'colors', free: true }); const before = (await r.ISA.see()).g.hand;
  await assert.rejects(r.join('ISA'), /en uso/);
  await new Promise((done) => { setTimeout(done, 4200); });
  const again = await r.join('ISA'); assert.equal(again.id, r.ISA.id); const s = await again.see(); assert.deepEqual(s.g.hand, before); assert.equal(s.players.length, 2); assert.equal(s.watchers.length, 0);
  await assert.rejects(r.ISA.see(), /Sesión no encontrada/);
});
test('el anfitrión saca a alguien y la partida sigue', async () => {
  const r = await room('ANA', 'BETO', 'ISA'); await assert.rejects(r.BETO.act('kick', { playerId: r.ISA.id }), /anfitriona/);
  await r.ANA.act('start', { game: 'colors', free: false }); await skip(r.ANA);
  let s = await r.ANA.act('kick', { playerId: r.BETO.id }); assert.equal(s.game, 'colors'); assert.equal(s.g.turn, 2); await assert.rejects(r.BETO.see(), /Sesión/);
  await assert.rejects(r.ANA.act('kick', { playerId: r.ANA.id }), /ya no está/);
  s = await r.ANA.act('kick', { playerId: r.ISA.id }); assert.equal(s.g.winner, r.ANA.id); s = await r.ANA.act('restart'); assert.equal(names(s.players), 'ANA');
});
const wsOpen = async (token) => { const ws = new WebSocket(`ws://localhost:${PORT}/ws`); await once(ws, 'open'); ws.send(JSON.stringify({ token })); await once(ws, 'message'); return ws; };
test('conexión colgada: entra sola; conexión viva: pide confirmar y avisa a la otra ventana', async () => {
  const code = `W${++serial}`; await api('join', { room: code, name: 'ANA' }); const isa = await api('join', { room: code, name: 'ISA' });
  const live = await wsOpen(isa.token); await assert.rejects(api('join', { room: code, name: 'ISA' }), /en uso/);
  const told = once(live, 'message'); const moved = await api('join', { room: code, name: 'ISA', take: true }); assert.equal(moved.id, isa.id); assert.equal(JSON.parse((await told)[0].data).moved, true); assert.equal(moved.players.length, 2);
  // Un cliente que abre el socket y nunca contesta al ping, como un teléfono sin señal.
  const mute = connect(PORT, 'localhost'); mute.write(`GET /ws HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ${Buffer.alloc(16).toString('base64')}\r\nSec-WebSocket-Version: 13\r\n\r\n`); await once(mute, 'data');
  const text = Buffer.from(JSON.stringify({ token: moved.token })); mute.write(Buffer.concat([Buffer.from([0x81, 0x80 | text.length, 0, 0, 0, 0]), text])); await once(mute, 'data'); mute.on('error', () => {});
  const back = await api('join', { room: code, name: 'ISA' }); assert.equal(back.id, isa.id); mute.destroy();
});
test('se puede sacar a alguien mientras se prepara el juego sin perder la partida', async () => {
  for (const game of ['pigs', 'faces']) { const r = await room('ANA', 'BETO', 'ISA'); await r.ANA.act('start', { game, free: false }); let s = await r.ANA.act('kick', { playerId: r.ISA.id }); assert.equal(s.game, game); assert.equal(names(s.players), 'ANA,BETO');
    if (game === 'pigs') for (const p of [r.ANA, r.BETO]) await p.act('character', { character: 'gato' });
    s = await r.ANA.act('begin'); assert.equal(s.g.phase, 'playing'); assert.equal(s.g.players.length, 2); }
});
test('cerditos guiado: sacar a quien abría la ronda no atasca el turno y entra quien esperaba', async () => {
  const r = await room(...Array.from({ length: 16 }, (_, i) => `K${i}`)); await r.K0.act('start', { game: 'pigs', free: false }); await r.K0.act('restart', { first: r.K8.id });
  let s = await r.K0.act('kick', { playerId: r.K8.id }); assert.equal(s.players.length, 8); assert.equal(s.players.at(-1).name, 'K0');
  for (const p of s.players) await r[p.name].act('character', { character: 'gato' });
  s = await r.K9.act('begin'); assert.equal(s.g.current, r.K9.id); await r.K9.act('roll');
});
test('uno libre: deshacer no devuelve el turno a quien se retiró', async () => {
  const r = await room('ANA', 'BETO', 'CARLA'); await r.ANA.act('start', { game: 'colors', free: true }); await r.ANA.act('pass'); await r.ANA.act('draw'); await r.BETO.act('watch'); const s = await r.ANA.act('undo'); assert.equal(s.g.turn, 2);
});
test('una ausencia larga retira a la persona y la partida sigue', async () => {
  const slow = spawn(process.execPath, ['server.mjs'], { cwd: new URL('..', import.meta.url), env: { ...process.env, PORT: PORT + 20000, IDLE_MS: 700 }, windowsHide: true }); await once(slow.stdout, 'data');
  try {
    const call = async (path, body) => (await fetch(`http://localhost:${PORT + 20000}/api/${path}`, { method: 'POST', body: JSON.stringify(body) })).json();
    const [a, b] = [await call('join', { room: 'X', name: 'ANA' }), await call('join', { room: 'X', name: 'BETO' })]; await call('join', { room: 'X', name: 'CARLA' });
    await call('action', { token: a.token, a: { type: 'start', game: 'colors', free: false } }); let s;
    for (let i = 0; i < 5; i += 1) { await new Promise((done) => { setTimeout(done, 250); }); s = await call('state', { token: a.token }); await call('state', { token: b.token }); }
    assert.equal(s.game, 'colors'); assert.equal(s.out.length, 1); assert.equal(s.players.length, 3);
  } finally { slow.kill(); }
});
for (const [game, free] of [['pigs', true], ['pigs', false], ['colors', true], ['colors', false], ['flip', true], ['flip', false], ['tiles', true], ['race', true], ['domino', true], ['barrios', true], ['islas', true], ['botiquin', true], ['domino', false], ['barrios', false], ['islas', false], ['botiquin', false], ['trio', true], ['trio', false], ['pairs', true], ['pairs', false], ['faces', true], ['faces', false]]) test(`${game} ${free ? 'libre' : 'guiado'}: sale el anfitrión y la partida sigue`, async () => {
  for (const begun of ['pigs', 'faces'].includes(game) && !(game === 'pigs' && free) ? [false, true] : [true]) {
    const r = await room('ANA', 'BETO', 'CARLA'); await r.ANA.act('start', { game, free });
    if (begun && game === 'pigs' && !free) for (const p of [r.ANA, r.BETO, r.CARLA]) await p.act('character', { character: 'gato' });
    if (begun && (game === 'faces' || (game === 'pigs' && !free))) await r.ANA.act('begin');
    await r.ANA.act('leave'); let s = await r.BETO.see();
    assert.equal(s.game, game); assert.equal(s.host, r.BETO.id); assert.ok(s.g); await r.CARLA.see();
    if (game === 'pigs' && !free && begun) assert.equal(s.g.current, r.BETO.id);
    if (['colors', 'flip'].includes(game)) { assert.equal(s.g.turn, 1); await r.BETO.act('draw'); }
    await r.CARLA.act('leave'); s = await r.BETO.see(); assert.equal(s.game, game); // queda una sola persona
    s = await r.BETO.act('lobby'); assert.equal(s.game, null); await r.BETO.act('leave'); await assert.rejects(r.BETO.see(), /Sesión/);
  }
});
test('uno: decirlo a tiempo protege; sin decirlo, cualquiera hace comer dos', async () => {
  const { init, action, view } = await import('../games/colors.mjs'); const players = [{ id: 'a', name: 'ANA' }, { id: 'b', name: 'BETO' }, { id: 'c', name: 'CARLA' }];
  for (const free of [true, false]) {
    const s = init(players, free, undefined, PLAIN); const act = (id, a) => action(s, id, a, players); const cut = (id, n) => { s.deck.unshift(...s.hands[id].splice(n)); };
    assert.throws(() => act('a', { type: 'uno' }), /una o dos/); assert.throws(() => act('b', { type: 'catch', playerId: 'a' }), /una carta/);
    cut('b', 1); act('c', { type: 'catch', playerId: 'b' }); assert.equal(s.hands.b.length, 3); assert.throws(() => act('c', { type: 'catch', playerId: 'b' }), /una carta/);
    cut('b', 2); act('b', { type: 'uno' }); cut('b', 1); assert.throws(() => act('a', { type: 'catch', playerId: 'b' }), /sí dijo/); assert.deepEqual(view(s, 'a').uno, ['b']);
    assert.throws(() => act('b', { type: 'catch', playerId: 'b' }), /una carta/);
    s.turn = 1; s.pending = null; act('b', { type: 'draw' }); assert.deepEqual(s.uno, []); cut('b', 1); act('a', { type: 'catch', playerId: 'b' }); assert.equal(s.hands.b.length, 3); if (free) assert.equal(s.turn, 1);
    if (free) { act('a', { type: 'undo' }); assert.equal(s.hands.b.length, 1); }
  }
});
test('imagen de perfil: se elige en la sala o mirando, la ven todos y vuelve al reentrar', async () => {
  const r = await room('ANA', 'BETO'); await r.ANA.act('avatar', { avatar: 'emoji:🦊' }); await r.ANA.act('start', { game: 'race', free: true }); const C = await r.join('CARLA'); await C.act('avatar', { avatar: 'casco' });
  const s = await r.BETO.see(); assert.deepEqual(s.avatars, { [r.ANA.id]: 'emoji:🦊', [C.id]: 'casco' });
  for (const avatar of ['toString', '<b>', '', 7, {}, undefined]) await assert.rejects(r.BETO.act('avatar', { avatar }), /modelo o un emoji/);
  await C.act('avatar', { avatar: null }); assert.equal((await r.BETO.see()).avatars[C.id], undefined);
  const code = s.room; assert.equal((await api('join', { room: code, name: 'BETO', take: true, avatar: 'perro' })).avatars[r.BETO.id], 'perro'); assert.equal((await api('join', { room: code, name: 'DANI', avatar: 'emoji:<b>' })).avatars[r.BETO.id], 'perro');
});
test('memorama: un catálogo con fotos grandes llega por el socket sin cortar la conexión', async () => {
  const code = `T${++serial}`; const { token } = await api('join', { room: code, name: 'ANA' }); await api('action', { token, a: { type: 'start', game: 'pairs', free: true } });
  const ws = new WebSocket(`ws://localhost:${PORT}/ws`); await once(ws, 'open'); ws.send(JSON.stringify({ token })); await once(ws, 'message');
  const cards = Array.from({ length: 24 }, (_, i) => ({ name: `Foto ${i}`, image: `data:image/jpeg;base64,/9j/${'A'.repeat(70000)}` }));
  ws.send(JSON.stringify({ a: { type: 'setup', theme: 'mazo', pairs: 24, layout: 'cuadro', deck: { name: 'Familia', cards } } }));
  const [event] = await Promise.race([once(ws, 'message'), once(ws, 'close').then(() => { throw new Error('se cortó'); })]); const s = JSON.parse(event.data); assert.deepEqual(s.g.catalog, { name: 'Familia', size: 24 }); assert.equal(s.g.cards.length, 48); ws.close();
});

// «Reiniciar turno» y «Quién empieza» no resucitan a nadie, no enseñan cartas y no dejan la mesa sin turno.
test('reiniciar turno: mirar, cambiar los turnos o salir quien creó la sala lo cancelan', async () => {
  const r = await room('ANA', 'BETO', 'CARLA'); await r.ANA.act('start', { game: 'trio', free: true }); await r.ANA.act('place', { index: 0, value: 'X' });
  let s = await r.ANA.see(); assert.equal(s.canRewind, true); await r.BETO.act('watch'); s = await r.ANA.see(); assert.equal(s.canRewind, false);
  await r.ANA.act('place', { index: 1, value: 'X' }); s = await r.ANA.act('turns', { value: true }); assert.equal(s.canRewind, false); assert.ok(s.turn);
  const q = await room('ANA', 'BETO', 'CARLA'); await q.ANA.act('start', { game: 'barrios', free: true }); await q.ANA.act('watch'); await q.BETO.act('roll'); await q.ANA.act('leave').catch(() => {});
  s = await q.BETO.see(); assert.equal(s.canRewind, false); assert.equal(s.host, s.g.host);
});
test('uno guiado: un +2 que hace comer no se puede regresar; quien salió no se queda con el turno', async () => {
  const traps = { traps: { claro: { ...PLAIN.traps.claro, mas2: 8 } }, chain: false }; const r = await room('ANA', 'BETO', 'CARLA'); let hit = false;
  for (let i = 0; i < 60 && !hit; i++) {
    let s = await r.ANA.act('start', { game: 'colors', free: false, config: traps }); if (s.players[s.g.turn].id !== r.ANA.id || s.g.chain) continue;
    const card = s.g.hand.find((each) => each.kind === 'mas2' && s.g.playable.includes(each.id)); if (!card) continue; hit = true;
    s = await r.ANA.act('play', { cardId: card.id }); if (s.g.chain) s = await r.BETO.act('draw'); s = await r.ANA.see(); assert.equal(s.g.hands[r.BETO.id], 9); assert.equal(s.canRewind, false);
  }
  assert.ok(hit); await r.ANA.act('start', { game: 'colors', free: false }); await r.ANA.act('kick', { playerId: r.BETO.id }); let s = await r.ANA.act('watch'); s = await r.ANA.see(); assert.equal(s.out.includes(r.ANA.id), true);
});
test('uno guiado: si salió quien abría, se puede elegir a otra persona', async () => {
  const r = await room('ANA', 'BETO', 'CARLA', 'DANI'); await r.ANA.act('start', { game: 'colors', free: false }); await r.ANA.act('watch');
  const s = await r.ANA.act('first', { id: r.CARLA.id }); assert.equal(s.players[s.g.turn].id, r.CARLA.id); await skip(r.CARLA);
});
test('adivina quién guiado: elegir quién empieza mueve el turno de la ronda', async () => {
  const r = await room('ANA', 'BETO'); await r.ANA.act('start', { game: 'faces', free: false }); let s = await r.ANA.act('begin'); if (s.g.phase !== 'playing') return;
  s = await r.ANA.act('first', { id: r.BETO.id }); assert.equal(s.g.turn, r.BETO.id); assert.equal(s.starter, r.BETO.id);
});
test('cerditos por turnos: solo quien tiene el turno o creó la sala reparte de nuevo', async () => {
  const r = await room('ANA', 'BETO', 'CARLA'); await r.ANA.act('start', { game: 'pigs', free: true, turns: true }); await assert.rejects(r.BETO.act('deal', { count: 3 }), /Le toca a ANA/); await r.ANA.act('endturn'); await r.ANA.act('deal', { count: 3 }); await r.BETO.act('deal', { count: 4 });
});
