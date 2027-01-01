import { randomInt } from 'node:crypto';

export function init(players) {
  return {turn:0, scores:players.map(()=>0), pot:0, die:null, winner:null};
}
export function action(s,id,a,players) {
  if (s.winner !== null) throw new Error('La partida terminó.');
  if (players[s.turn].id !== id) throw new Error('Espera tu turno.');
  if (a.type === 'roll') {
    s.die=randomInt(1,7);
    if (s.die === 1) { s.pot=0; s.turn=(s.turn+1)%players.length; }
    else s.pot+=s.die;
  } else if (a.type === 'hold' && s.pot > 0) {
    s.scores[s.turn]+=s.pot; s.pot=0;
    if (s.scores[s.turn] >= 50) s.winner=id;
    else s.turn=(s.turn+1)%players.length;
  } else throw new Error('Acción inválida.');
}
export function view(s) { return s; }
