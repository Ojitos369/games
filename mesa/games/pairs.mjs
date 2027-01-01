import { randomInt } from 'node:crypto';
export const symbols=['☀','☾','★','◆','♥','♣','✿','▲'];
export function init(players) {
  const cards=symbols.flatMap((_,i)=>[i,i]);
  for(let i=cards.length-1;i>0;i--) { const j=randomInt(i+1); [cards[i],cards[j]]=[cards[j],cards[i]]; }
  return {cards,matched:[],open:[],turn:0,scores:Object.fromEntries(players.map(p=>[p.id,0])),waiting:false,finished:false,winners:[]};
}
export function action(s,id,a,players) {
  if(s.finished || players[s.turn]?.id!==id) throw new Error('Espera tu turno.');
  if(a.type==='continue' && s.waiting) {
    s.open=[]; s.waiting=false; s.turn=(s.turn+1)%players.length; return;
  }
  if(a.type!=='flip' || s.waiting || !Number.isInteger(a.index) || a.index<0 || a.index>=s.cards.length || s.matched.includes(a.index) || s.open.includes(a.index)) throw new Error('Elige una ficha boca abajo.');
  s.open.push(a.index);
  if(s.open.length===2) {
    const [x,y]=s.open;
    if(s.cards[x]===s.cards[y]) {
      s.matched.push(x,y); s.open=[]; s.scores[id]++;
      if(s.matched.length===s.cards.length) {
        s.finished=true;
        const best=Math.max(...Object.values(s.scores));
        s.winners=players.filter(p=>s.scores[p.id]===best).map(p=>p.id);
      }
    } else s.waiting=true;
  }
}
export function view(s) {
  return {cards:s.cards.map((v,i)=>s.open.includes(i)||s.matched.includes(i)?v:null),
    matched:s.matched,open:s.open,turn:s.turn,scores:s.scores,waiting:s.waiting,finished:s.finished,winners:s.winners,symbols};
}
