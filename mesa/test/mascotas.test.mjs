import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ANIMALS } from '../public/fichas.js';
import * as race from '../games/race.mjs';
import * as pigs from '../games/pigs.mjs';

for (const id of ['gatoNegro','gatoBlanco','gatoAtigrado','salchichaNegra','salchichaCanela','perroMiel','cocker','gengar','squirtle']) {
  test(id + ' tiene miniatura y malla multicolor ligera y se sincroniza en ambos juegos', () => {
    const item = ANIMALS.find(x => x.id === id);
    const root = new URL('../public/', import.meta.url);
    assert.ok(readFileSync(new URL(item.src, root)).length);
    const data = readFileSync(new URL('tres/modelos/' + id + '.bin', root));
    const points = data.readUInt32LE(0), faces = data.readUInt32LE(4);
    assert.equal(data.length, 8 + 9 * points + 6 * faces);
    assert.ok(faces > 100 && data.length < 256000);
    for (let i=0; i<faces*3; i++) assert.ok(data.readUInt16LE(8+6*points+2*i) < points);
    const players = [{id:'a',name:'Ana'}, {id:'b',name:'Beto'}];
    const game = race.init(players);
    race.action(game,'a',{type:'figure',player:0,figure:id});
    assert.equal(race.view(game,'b').players[0].figure,id);
    const board = pigs.init(players);
    for (const p of players) pigs.action(board,p.id,{type:'character',character:id},players);
    pigs.action(board,'a',{type:'begin'},players);
    pigs.action(board,'a',{type:'place',value:1},players);
    assert.equal(board.corrals[0][0].character,id);
  });
}
