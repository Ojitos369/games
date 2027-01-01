import { randomInt } from 'node:crypto';

function target() {
  return [randomInt(10,101),randomInt(10,101),randomInt(10,101)];
}
const rgb = v => v.map(x=>Math.round(255*x/Math.max(1,...v)));
export function init(players) {
  return {round:1,target:target(),entries:{},scores:Object.fromEntries(players.map(p=>[p.id,0])),reveal:false,finished:false};
}
export function action(s,id,a,players) {
  if (a.type === 'next' && s.reveal && !s.finished) {
    s.round++; s.target=target(); s.entries={}; s.reveal=false; return;
  }
  if (a.type !== 'mix' || s.reveal || Object.hasOwn(s.entries,id)) throw new Error('No puedes enviar otra mezcla.');
  if (!Array.isArray(a.values) || a.values.length!==3 || a.values.some(x=>!Number.isInteger(x)||x<0||x>100) || !a.values.some(Boolean)) throw new Error('Ajusta los tres pigmentos.');
  const color=rgb(a.values);
  s.entries[id]=color;
  if (players.every(p=>Object.hasOwn(s.entries,p.id))) {
    const goal=rgb(s.target);
    for (const p of players) {
      const distance=Math.sqrt(s.entries[p.id].reduce((n,x,i)=>n+(x-goal[i])**2,0)/3);
      s.scores[p.id]+=Math.max(0,Math.round(100-distance*100/255));
    }
    s.reveal=true; s.finished=s.round>=5;
  }
}
export function view(s,id) {
  return {round:s.round,target:rgb(s.target),scores:s.scores,reveal:s.reveal,finished:s.finished,
    submitted:Object.keys(s.entries),entries:s.reveal?s.entries:{},own:s.entries[id]??null};
}
