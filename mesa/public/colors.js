import {el,button,frame,scores,winners,nameOf} from './ui.js';
const css=`.game-colors .swatches{display:grid;grid-template-columns:1fr 1fr;gap:12px}.game-colors .swatch{height:clamp(90px,20vw,165px);border:2px solid #252239;border-radius:18px}.game-colors .slider{display:grid;grid-template-columns:75px 1fr 40px;gap:8px;align-items:center}.game-colors input[type=range]{width:100%;accent-color:#7146ed;padding:0;border:0}.game-colors .mix-panel{display:grid;gap:14px}`;
let draft=[50,50,50], lastRound=0;
const rgb=v=>'rgb('+v.join(',')+')';
export function render(root,g,ctx) {
  if(lastRound!==g.round) { draft=[50,50,50]; lastRound=g.round; }
  const box=frame(root,'colors','Mezcla de luz','Ajusta rojo, verde y azul hasta igualar la muestra. Cinco rondas.',css);
  const sw=el('div',null,'swatches'), goal=el('div',null,'swatch'), preview=el('div',null,'swatch');
  goal.style.background=rgb(g.target);
  const normalize=()=>draft.map(x=>Math.round(255*x/Math.max(1,...draft)));
  preview.style.background=rgb(g.own??normalize());
  for(const [label,node] of [['Objetivo',goal],['Tu mezcla',preview]]) {
    const item=el('div',null,'stack'); item.append(el('b',label),node); sw.append(item);
  }
  box.append(sw,el('p','Ronda '+g.round+' de 5 · '+g.submitted.length+'/'+ctx.players.length+' mezclas','notice'));
  if(!g.own && !g.reveal) {
    const panel=el('div',null,'panel mix-panel');
    ['Rojo','Verde','Azul'].forEach((label,i)=>{
      const row=el('label',null,'slider'), input=el('input'), val=el('span',draft[i]);
      input.type='range'; input.min='0'; input.max='100'; input.value=String(draft[i]);
      input.addEventListener('input',()=>{draft[i]=Number(input.value); val.textContent=input.value; preview.style.background=rgb(normalize());});
      row.append(el('span',label),input,val); panel.append(row);
    });
    panel.append(button('Enviar mezcla',()=>ctx.send({type:'mix',values:draft}))); box.append(panel);
  }
  if(g.reveal) {
    for(const p of ctx.players) {
      const line=el('div',p.name,'chip'); line.style.borderLeft='18px solid '+rgb(g.entries[p.id]); box.append(line);
    }
    if(g.finished) {
      const best=Math.max(...Object.values(g.scores)); winners(box,ctx,ctx.players.filter(p=>g.scores[p.id]===best).map(p=>p.id));
    } else box.append(button('Siguiente ronda',()=>ctx.send({type:'next'})));
  }
  scores(box,ctx,g.scores);
}
