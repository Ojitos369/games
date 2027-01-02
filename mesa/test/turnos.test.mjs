// node --test test/  — orden manual y modo «Por turnos», contra un servidor real.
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

const DO = { pigs: ['roll'], faces: ['ask', { text: '¿Tiene gorra?' }], colors: ['draw'], flip: ['draw'], tiles: ['draw'], race: ['roll'], trio: ['place', { index: 0, value: 'X' }], pairs: ['flip', { index: 0 }] };
for (const [game, [type, more]] of Object.entries(DO)) test(`${game} por turnos: solo juega quien tiene el turno y lo termina`, async () => {
  const { ANA, BETO, CARLA } = await room('ANA', 'BETO', 'CARLA'); let s = await ANA.act('start', { game, free: true, turns: true });
  if (game === 'faces') { assert.equal(s.turn, null); s = await ANA.act('begin'); }
  const play = (who, rival) => who.act(type, game === 'faces' ? { ...more, rivalId: rival.id } : more);
  assert.equal(s.turn, ANA.id); await assert.rejects(play(BETO, ANA), /Le toca a ANA/); await assert.rejects(BETO.act('endturn'), /Le toca a ANA/);
  await play(ANA, BETO); if (game === 'faces') { s = await BETO.see(); await BETO.act('answer', { questionId: s.g.question.id, answer: 'Sí' }); } // responder no necesita turno
  s = await ANA.act('endturn'); assert.equal(s.turn, BETO.id); await assert.rejects(play(ANA, BETO), /Le toca a BETO/);
  await play(BETO, ANA); s = await CARLA.see(); assert.equal(s.turn, BETO.id);
  s = await ANA.act('endturn'); assert.equal(s.turn, CARLA.id); // quien creó la sala puede saltar a una persona ausente
  s = await CARLA.act('endturn'); assert.equal(s.turn, ANA.id);
});
test('libre sigue sin turnos y guiado ignora «Por turnos»', async () => {
  const { ANA, BETO } = await room('ANA', 'BETO'); let s = await ANA.act('start', { game: 'race', free: true }); assert.equal(s.turn, null);
  await BETO.act('roll'); await ANA.act('roll'); await assert.rejects(ANA.act('endturn'), /no hay turnos/);
  s = await ANA.act('start', { game: 'trio', free: false, turns: true }); assert.equal(s.turns, false); await assert.rejects(ANA.act('turns', { value: true }), /sus propios turnos/);
});
test('se cambia entre libre y por turnos sin reiniciar; el reinicio lo conserva', async () => {
  const { ANA, BETO } = await room('ANA', 'BETO'); await ANA.act('start', { game: 'race', free: true }); const before = (await ANA.act('move', { player: 0, piece: 0, to: 5 })).g.pieces;
  await assert.rejects(BETO.act('turns', { value: true }), /anfitriona/); let s = await ANA.act('turns', { value: true }); assert.equal(s.turn, ANA.id); assert.deepEqual(s.g.pieces, before);
  await ANA.act('endturn'); s = await ANA.act('restart'); assert.equal(s.turns, true); assert.equal(s.turn, ANA.id); s = await ANA.act('turns', { value: false }); assert.equal(s.turn, null); await BETO.act('roll');
});
test('quien deja de jugar cede el turno', async () => {
  const { ANA, BETO, CARLA } = await room('ANA', 'BETO', 'CARLA'); await ANA.act('start', { game: 'tiles', free: true, turns: true }); await ANA.act('endturn');
  let s = await BETO.act('watch'); assert.equal(s.turn, CARLA.id); s = await CARLA.act('endturn'); assert.equal(s.turn, ANA.id); await ANA.act('endturn'); await ANA.act('kick', { playerId: CARLA.id }); s = await ANA.see(); assert.equal(s.turn, ANA.id);
  s = await ANA.act('endturn'); assert.equal(s.turn, ANA.id);
});
test('ordenar: valida, no cambia al anfitrión y decide quién empieza', async () => {
  const { ANA, BETO, CARLA } = await room('ANA', 'BETO', 'CARLA'); const ids = [CARLA.id, ANA.id, BETO.id];
  await assert.rejects(BETO.act('order', { ids }), /anfitriona/); for (const bad of [null, [ANA.id], [ANA.id, ANA.id, BETO.id], [ANA.id, BETO.id, 'x']]) await assert.rejects(ANA.act('order', { ids: bad }), /vuelve a ordenar/);
  let s = await ANA.act('order', { ids }); assert.equal(names(s.players), 'CARLA,ANA,BETO'); assert.equal(s.host, ANA.id);
  s = await ANA.act('start', { game: 'faces', free: false }); assert.equal(s.g.host, ANA.id); s = await ANA.act('begin'); assert.equal(s.g.turn, CARLA.id);
  await BETO.act('leave'); s = await ANA.see(); assert.equal(s.host, ANA.id); await ANA.act('leave'); s = await CARLA.see(); assert.equal(s.host, CARLA.id);
});
test('ordenar a media partida conserva de quién es el turno, las manos y las fichas', async () => {
  const { ANA, BETO, CARLA } = await room('ANA', 'BETO', 'CARLA'); const ids = [CARLA.id, BETO.id, ANA.id];
  for (const game of ['colors', 'flip']) {
    await ANA.act('order', { ids: [ANA.id, BETO.id, CARLA.id] }); await ANA.act('start', { game, free: true, turns: true }); await ANA.act('endturn'); const hand = (await BETO.see()).g.hand;
    let s = await ANA.act('order', { ids }); assert.equal(s.turn, BETO.id); assert.equal(s.players[s.g.turn].id, BETO.id); assert.equal(s.g.canUndo, false); assert.deepEqual((await BETO.see()).g.hand, hand); s = await BETO.act('endturn'); assert.equal(s.turn, ANA.id); s = await ANA.act('endturn'); assert.equal(s.turn, CARLA.id);
  }
  await ANA.act('order', { ids: [ANA.id, BETO.id, CARLA.id] }); await ANA.act('start', { game: 'trio', free: false }); await ANA.act('place', { index: 0 }); await ANA.act('order', { ids }); let s = await BETO.act('place', { index: 1 }); assert.equal(s.g.turn, ANA.id);
  await ANA.act('start', { game: 'race', free: true, turns: true }); s = await ANA.act('endturn'); const { players } = s.g; s = await ANA.act('order', { ids: [ANA.id, BETO.id, CARLA.id] }); assert.deepEqual(s.g.players, players); assert.equal(s.turn, BETO.id);
});
test('uno por turnos: deshace quien jugó o quien tiene el turno; sin nadie jugando no hay turno', async () => {
  const { ANA, BETO, CARLA } = await room('ANA', 'BETO', 'CARLA'); let s = await ANA.act('start', { game: 'colors', free: true, turns: true });
  const count = s.g.hand.length; await ANA.act('draw'); await ANA.act('endturn'); await assert.rejects(CARLA.act('undo'), /Le toca a BETO/);
  s = await ANA.act('undo'); assert.equal(s.turn, ANA.id); s = await ANA.act('undo'); assert.equal(s.g.hand.length, count);
  await ANA.act('watch'); await BETO.act('watch'); s = await CARLA.act('watch'); assert.equal(s.turn, null);
});
test('adivina quién por turnos: ordenar antes o durante la ronda cambia quién sigue', async () => {
  const { ANA, BETO, CARLA } = await room('ANA', 'BETO', 'CARLA'); await ANA.act('start', { game: 'faces', free: true, turns: true });
  await ANA.act('order', { ids: [BETO.id, ANA.id, CARLA.id] }); await ANA.act('first', { id: BETO.id }); let s = await ANA.act('begin'); assert.equal(s.turn, BETO.id);
  s = await ANA.act('order', { ids: [CARLA.id, BETO.id, ANA.id] }); assert.equal(names(s.g.players), 'CARLA,BETO,ANA'); s = await BETO.act('endturn'); assert.equal(s.turn, ANA.id);
  await ANA.act('start', { game: 'faces', free: false }); await ANA.act('begin'); const rival = (await ANA.see()).g.rival; s = await ANA.act('order', { ids: [ANA.id, BETO.id, CARLA.id] }); assert.equal(s.g.rival, rival);
});
