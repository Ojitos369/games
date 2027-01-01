import {el,button,frame,turnInfo,scores,winners} from './ui.js';
const css=`.game-pigs .die{font-size:clamp(5rem,18vw,9rem);line-height:1;color:#7146ed}.game-pigs .corral{display:grid;justify-items:center;gap:12px;text-align:center;background:#fff1bf}.game-pigs .pot{font-size:1.5rem;font-weight:900}`;
export function render(root,g,ctx) {
  const box=frame(root,'pigs','Dados al corral','Lanza para acumular. Guarda antes de sacar un uno y perder el turno.',css);
  const panel=el('div',null,'panel corral');
  panel.append(el('div',g.die?['','⚀','⚁','⚂','⚃','⚄','⚅'][g.die]:'⚄','die'),el('p','En juego · '+g.pot,'pot'));
  box.append(panel);
  const mine=turnInfo(box,ctx,g.turn);
  const row=el('div',null,'actions');
  row.append(button('Lanzar',()=>ctx.send({type:'roll'}),!mine||!!g.winner),
    button('Guardar puntos',()=>ctx.send({type:'hold'}),!mine||!g.pot||!!g.winner,'secondary'));
  box.append(row);
  scores(box,ctx,Object.fromEntries(ctx.players.map((p,i)=>[p.id,g.scores[i]])));
  if(g.winner) winners(box,ctx,[g.winner]);
  box.append(el('p','Gana quien llegue a 50 puntos guardados.','muted'));
}
