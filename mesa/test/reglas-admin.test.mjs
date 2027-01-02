// Las reglas de cada juego y el orden de los turnos solo los cambia quien creó la sala, aunque otra persona abra la lista de turnos.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
const PORT = 20000 + ((process.pid + 7000) % 20000); let server; let serial = 0;
before(async () => { server = spawn(process.execPath, ['server.mjs'], { cwd: new URL('..', import.meta.url), env: { ...process.env, PORT }, windowsHide: true }); await once(server.stdout, 'data'); });
after(() => server.kill());
const api = async (path, body) => { const data = await (await fetch(`http://localhost:${PORT}/api/${path}`, { method: 'POST', body: JSON.stringify(body) })).json(); if (data.error) throw new Error(data.error); return data; };
async function table(game, free = true) {
  const room = `RA${++serial}`; const people = [];
  for (const name of ['ANA', 'BETO']) { const { token, id } = await api('join', { room, name }); people.push({ id, act: (type, more) => api('action', { token, a: { type, ...more } }) }); }
  const [ana, beto] = people; await ana.act('order', { ids: [beto.id, ana.id] }); await ana.act('start', { game, free, first: beto.id }); return people;
}
const no = (promise) => assert.rejects(promise, /anfitriona/);
const CASES = {
  pigs: [['board', { board: 'flor' }], ['deal', { count: 3 }], ['set_pieces', { count: 2 }]],
  race: [['size', { arms: 6 }], ['size', { side: 5 }], ['size', { track: 'flor' }], ['color', { player: 2, color: '#112233' }]],
  trio: [['setup', { size: 5, need: 4 }]], pairs: [['setup', { pairs: 6, theme: 'figuras', layout: 'cuadro' }]],
  islas: [['target', { value: 12 }], ['pay', { value: true }], ['board', {}]], barrios: [['config', { config: { rounds: 20 } }]], domino: [['config', { goal: 150 }]],
};
for (const [game, changes] of Object.entries(CASES)) test(`${game}: solo el admin cambia las reglas`, async () => {
  const [ana, beto] = await table(game); for (const [type, more] of changes) { await no(beto.act(type, more)); await ana.act(type, more); }
});
test('turnos y orden: solo el admin', async () => {
  const [ana, beto] = await table('race'); const ids = [ana.id, beto.id];
  await no(beto.act('order', { ids })); await no(beto.act('first', { id: beto.id })); await no(beto.act('turns', { value: true })); await ana.act('order', { ids });
});
test('deshacer no sirve para quitar un cambio de reglas del admin, pero sí una jugada', async () => {
  let [ana, beto] = await table('race'); await ana.act('size', { arms: 6 }); await no(beto.act('undo')); await beto.act('move', { player: 0, piece: 0, to: 3 }); await beto.act('undo'); await ana.act('undo');
  [ana, beto] = await table('pigs'); await ana.act('deal', { count: 3 }); await no(beto.act('undo')); await beto.act('place', { spot: 1 }); await beto.act('undo'); await ana.act('undo');
});
test('lo que no es regla sigue abierto: vaciar el gato, tu color y empezar cerditos sin cambiar la cantidad', async () => {
  let [ana, beto] = await table('trio'); await beto.act('setup', { size: 3, need: 3 });
  [ana, beto] = await table('race'); const s = await beto.act('roll'); await beto.act('color', { player: s.g.players.findIndex((p) => p.id === beto.id), color: '#112233' });
  [ana, beto] = await table('pigs', false); for (const who of [ana, beto]) await who.act('character', { character: 'gato' }); await no(beto.act('begin', { initialPieces: 1 })); await beto.act('begin');
});
test('Catán libre: construir cobra solo si el admin lo activa', async () => {
  const [ana, beto] = await table('islas'); await beto.act('build', { kind: 'town', at: 0 }); await ana.act('pay', { value: true }); await assert.rejects(beto.act('build', { kind: 'town', at: 10 }), /alcanza/);
});
