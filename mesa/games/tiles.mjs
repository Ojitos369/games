import { randomInt } from 'node:crypto';
function shuffle(a) {
  for(let i=a.length-1;i>0;i--) { const j=randomInt(i+1); [a[i],a[j]]=[a[j],a[i]]; }
  return a;
}
export function init(players) {
  const bag=[];
  for(let a=0;a<6;a++) for(let b=a;b<6;b++) bag.push({id:'t'+a+'-'+b,a,b});
  shuffle(bag);
  const hands=Object.fromEntries(players.map(p=>[p.id,[]]));
  const count=Math.min(5,Math.floor(23/players.length));
  for(let n=0;n<count;n++) for(const p of players) hands[p.id].push(bag.pop());
  const first=bag.pop();
  return {bag,hands,chain:[first],left:first.a,right:first.b,turn:0,finished:false,winners:[]};
}
const fits=(t,v)=>t.a===v||t.b===v;
function end(s,players,winners) { s.finished=true; s.winners=winners; }
export function action(s,id,a,players) {
  if(s.finished || players[s.turn]?.id!==id) throw new Error('Espera tu turno.');
  const hand=s.hands[id];
  if(a.type==='draw') {
    if(hand.some(t=>fits(t,s.left)||fits(t,s.right)) || !s.bag.length) throw new Error('No puedes robar.');
    hand.push(s.bag.pop());
    return;
  }
  if(a.type==='pass') {
    if(s.bag.length || hand.some(t=>fits(t,s.left)||fits(t,s.right))) throw new Error('Todavía puedes jugar.');
  } else if(a.type==='place') {
    const i=hand.findIndex(t=>t.id===a.tile);
    const side=a.side;
    if(i<0 || !['left','right'].includes(side)) throw new Error('Ficha o lado inválido.');
    const t=hand[i], edge=s[side];
    if(!fits(t,edge)) throw new Error('La ficha no coincide con ese extremo.');
    hand.splice(i,1);
    const other=t.a===edge?t.b:t.a;
    if(side==='left') s.chain.unshift({id:t.id,a:other,b:edge});
    else s.chain.push({id:t.id,a:edge,b:other});
    s[side]=other;
    if(!hand.length) { end(s,players,[id]); return; }
  } else throw new Error('Acción inválida.');
  s.turn=(s.turn+1)%players.length;
  if(!s.bag.length && players.every(p=>!s.hands[p.id].some(t=>fits(t,s.left)||fits(t,s.right)))) {
    const totals=players.map(p=>s.hands[p.id].reduce((n,t)=>n+t.a+t.b,0));
    end(s,players,players.filter((p,i)=>totals[i]===Math.min(...totals)).map(p=>p.id));
  }
}
export function view(s,id) {
  return {chain:s.chain,left:s.left,right:s.right,turn:s.turn,bag:s.bag.length,hand:s.hands[id],
    counts:Object.fromEntries(Object.entries(s.hands).map(([k,v])=>[k,v.length])),finished:s.finished,winners:s.winners};
}
