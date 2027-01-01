import test from 'node:test';
import assert from 'node:assert/strict';
import * as paw from '../games/paw.mjs';
import * as pigs from '../games/pigs.mjs';
import * as race from '../games/race.mjs';
import { isAnimal } from '../public/fichas.js';
const players = [{id:'a',name:'Ana'}, {id:'b',name:'Beto'}];
test('Eevee se puede elegir y colocar en ambos tableros de huella', () => {
  assert.ok(isAnimal('eevee'));
  const free = paw.init(players);
  paw.action(free,'a',{type:'select_animal',animal:'eevee'},players);
  paw.action(free,'a',{type:'place',spot:2},players);
  assert.equal(free.pieces.find(p=>p.owner==='a' && p.spot===2).animal,'eevee');
  const game = pigs.init(players);
  for (const p of players) pigs.action(game,p.id,{type:'character',character:'eevee'},players);
  pigs.action(game,'a',{type:'begin'},players);
  pigs.action(game,'a',{type:'place',value:1},players);
  assert.equal(game.corrals[0][0].character,'eevee');
});
test('Eevee en carrera respeta propiedad y reinicio', () => {
  const game = race.init(players);
  race.action(game,'a',{type:'figure',player:0,figure:'eevee'});
  assert.equal(race.view(game,'b').players[0].figure,'eevee');
  assert.throws(()=>race.action(game,'b',{type:'figure',player:0,figure:null}));
  assert.equal(race.view(race.init(players,true,game),'a').players[0].figure,'eevee');
});
