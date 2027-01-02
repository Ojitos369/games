// node --test test/  — turno inicial, orden global y «Reiniciar turno», contra un servidor real.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
const PORT = 20000 + (process.pid % 20000); let server; let serial = 0;
before(async () => { server = spawn(process.execPath, ['server.mjs'], { cwd: new URL('..', import.meta.url), env: { ...process.env, PORT }, windowsHide: true }); await once(server.stdout, 'data'); });
after(() => server.kill());
const api = async (path, body) => { const data = await (await fetch(`http://localhost:${PORT}/api/${path}`, { method: 'POST', body: JSON.stringify(body) })).json(); if (data.error) throw new Error(data.error); return data; };
async function room(...names) {
  const code = `I${++serial}`; const people = {};
  for (const name of names) { const { token, id } = await api('join', { room: code, name }); people[name] = { id, act: (type, more) => api('action', { token, a: { type, ...more } }), see: () => api('state', { token }) }; }
  return people;
}
const turnOf = (s) => (typeof s.g.turn === 'number' ? s.players[s.g.turn].id : s.turn ?? s.g.turn ?? s.g.current);

test('sin elegir, el primer turno es al azar', async () => {
  const { ANA } = await room('ANA', 'BETO', 'CARLA'); const seen = new Set();
  for (let i = 0; i < 40 && seen.size < 3; i++) seen.add((await ANA.act('start', { game: 'race', free: true, turns: true })).turn);
  assert.equal(seen.size, 3);
});
for (const game of ['colors', 'flip', 'domino', 'barrios', 'islas', 'botiquin', 'trio', 'pairs', 'pigs', 'faces']) test(`${game} guiado: abre quien se elige en la sala o en la mesa`, async () => {
  const { ANA, BETO, CARLA } = await room('ANA', 'BETO', 'CARLA'); await assert.rejects(BETO.act('first', { id: BETO.id }), /anfitriona/); await assert.rejects(ANA.act('first', { id: 'x' }), /no está/);
  const traps = { claro: Object.fromEntries(['mas1', 'mas2', 'reversa', 'salta', 'saltatodos', 'flip', 'comodin', 'comodin2', 'comodin4', 'cambiomano'].map((kind) => [kind, 0])) };
  let s = await ANA.act('first', { id: CARLA.id }); assert.equal(s.next, CARLA.id); s = await ANA.act('start', { game, free: false, config: game === 'islas' || game === 'barrios' ? undefined : { traps } }); assert.equal(s.next, null);
  if (game !== 'faces') { assert.equal(turnOf(s), CARLA.id); s = await ANA.act('first', { id: BETO.id }); assert.equal(turnOf(s), BETO.id); assert.equal(s.starter, BETO.id); }
  if (game === 'pigs') { for (const who of [ANA, BETO, CARLA]) await who.act('character', { character: 'gato' }); s = await ANA.act('begin'); assert.equal(s.g.current, BETO.id); }
  if (game === 'faces') { s = await ANA.act('begin'); assert.equal(s.g.turn, CARLA.id); }
  if (game === 'islas') assert.equal(s.g.turn, BETO.id);
});
test('después de la primera jugada ya no se cambia quién abre en guiado', async () => {
  const { ANA, BETO } = await room('ANA', 'BETO'); await ANA.act('start', { game: 'trio', free: false, first: ANA.id }); await ANA.act('place', { index: 0 }); await assert.rejects(ANA.act('first', { id: BETO.id }), /ya empezó/);
});
test('uno: la carta inicial castiga a quien abre, también si se cambia', async () => {
  const { ANA, BETO, CARLA } = await room('ANA', 'BETO', 'CARLA'); const only = { traps: { claro: Object.fromEntries(['reversa', 'salta', 'comodin', 'comodin2', 'comodin4', 'cambiomano'].map((kind) => [kind, 0]).concat([['mas2', 40]])) } };
  let hit = false; for (let i = 0; i < 40 && !hit; i++) { let s = await ANA.act('start', { game: 'colors', free: false, config: only, first: ANA.id }); if (s.g.hands[ANA.id] !== 9) continue; hit = true; assert.equal(turnOf(s), BETO.id); s = await ANA.act('first', { id: BETO.id }); assert.equal(s.g.hands[BETO.id], 9); assert.equal(s.g.hands[ANA.id], 7); assert.equal(turnOf(s), CARLA.id); }
  assert.ok(hit);
});
test('el orden de la sala vale para todos los juegos', async () => {
  const { ANA, BETO, CARLA } = await room('ANA', 'BETO', 'CARLA'); const ids = [CARLA.id, ANA.id, BETO.id]; await ANA.act('order', { ids });
  for (const game of ['colors', 'tiles', 'race', 'pigs']) { const s = await ANA.act('start', { game, free: true }); assert.deepEqual(s.order, ids); assert.deepEqual(s.players.map((p) => p.id), ids); await ANA.act('lobby'); }
});
test('reiniciar turno: regresa todas las jugadas seguidas de una persona, y solo ella puede', async () => {
  const { ANA, BETO } = await room('ANA', 'BETO'); let s = await ANA.act('start', { game: 'race', free: true }); assert.equal(s.canRewind, false); await assert.rejects(ANA.act('rewind'), /No hay jugadas/);
  await BETO.act('move', { player: 1, piece: 0, to: 3 }); await ANA.act('move', { player: 0, piece: 0, to: 2 }); s = await ANA.act('move', { player: 0, piece: 1, to: 6 }); assert.equal(s.canRewind, true); assert.equal(s.actor, ANA.id);
  await assert.rejects(BETO.act('rewind'), /No hay jugadas/); s = await ANA.act('rewind'); assert.deepEqual(s.g.pieces[0].slice(0, 2), [-1, -1]); assert.equal(s.g.pieces[1][0], 3); assert.equal(s.canRewind, false);
});
test('reiniciar turno: al terminarlo ya no, y en guiado no repite el azar', async () => {
  const { ANA, BETO } = await room('ANA', 'BETO'); await ANA.act('start', { game: 'tiles', free: true, turns: true, first: ANA.id }); await ANA.act('draw'); let s = await ANA.act('rewind'); assert.equal(s.g.hand.length, 14); await ANA.act('draw'); await ANA.act('endturn'); await assert.rejects(ANA.act('rewind'), /No hay jugadas/);
  await ANA.act('start', { game: 'barrios', free: false, first: BETO.id }); s = await BETO.act('roll'); assert.equal(s.canRewind, false); await assert.rejects(BETO.act('rewind'), /No hay jugadas/);
});
