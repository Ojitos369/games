import { randomInt } from 'node:crypto';
function valid(cards) {
  return [0,1,2].every(k=>cards.reduce((n,c)=>n+c[k],0)%3===1);
}
function exists(b) {
  for(let i=0;i<b.length;i++) for(let j=i+1;j<b.length;j++) for(let k=j+1;k<b.length;k++)
    if(valid([b[i],b[j],b[k]])) return true;
  return false;
}
function deal(s) { while(s.board.length<9 && s.deck.length) s.board.push(s.deck.pop()); }
function finish(s,players) {
  if(!s.deck.length && !exists(s.board)) {
    s.finished=true;
    const max=Math.max(...Object.values(s.scores));
    s.winners=players.filter(p=>s.scores[p.id]===max).map(p=>p.id);
  }
}
export function init(players) {
  const deck=[];
  for(let a=0;a<3;a++) for(let b=0;b<3;b++) for(let c=0;c<3;c++) deck.push([a,b,c]);
  for(let i=deck.length-1;i>0;i--) { const j=randomInt(i+1); [deck[i],deck[j]]=[deck[j],deck[i]]; }
  const s={deck,board:[],scores:Object.fromEntries(players.map(p=>[p.id,0])),finished:false,winners:[],message:''};
  deal(s); return s;
}
export function action(s,id,a,players) {
  if(s.finished) throw new Error('La partida terminó.');
  if(a.type==='claim') {
    if(a.board && a.board!==JSON.stringify(s.board)) throw new Error('La mesa cambió. Selecciona de nuevo.');
    if(!Array.isArray(a.indexes) || a.indexes.length!==3 || new Set(a.indexes).size!==3 || a.indexes.some(i=>!Number.isInteger(i)||i<0||i>=s.board.length)) throw new Error('Selecciona tres cartas distintas.');
    if(valid(a.indexes.map(i=>s.board[i]))) {
      s.scores[id]++;
      for(const i of [...a.indexes].sort((x,y)=>y-x)) s.board.splice(i,1);
      deal(s); s.message='¡Trío válido!';
    } else { s.scores[id]--; s.message='No forman un trío. Se resta un punto.'; }
  } else if(a.type==='more') {
    if(exists(s.board) || !s.deck.length) throw new Error('Todavía hay tríos en la mesa.');
    for(let i=0;i<3 && s.deck.length;i++) s.board.push(s.deck.pop());
    s.message='Se añadieron cartas.';
  } else throw new Error('Acción inválida.');
  finish(s,players);
}
export function view(s) {
  return {board:s.board,scores:s.scores,remaining:s.deck.length,finished:s.finished,winners:s.winners,message:s.message};
}
