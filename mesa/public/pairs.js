import {el,button,frame,turnInfo,scores,winners} from './ui.js';
const css=`.game-pairs .pair-board{display:grid;grid-template-columns:repeat(auto-fit,minmax(65px,1fr));gap:10px}.game-pairs .pair{min-height:72px;font-size:2rem;background:#7146ed;color:white}.game-pairs .pair.open{background:#fff1bf;color:#252239}.game-pairs .pair.matched{background:#d9f3dc;color:#255d36;opacity:.8}`;
export function render(root,g,ctx) {
  const box=frame(root,'pairs','Pares ocultos','Voltea dos fichas. Si coinciden, sumas un punto y repites turno.',css);
  const mine=turnInfo(box,ctx,g.turn);
  const board=el('div',null,'pair-board');
  g.cards.forEach((v,i)=>{
    const matched=g.matched.includes(i), open=v!==null;
    const b=button(open?g.symbols[v]:'◈',()=>ctx.send({type:'flip',index:i}),!mine||g.finished||g.waiting||open,
      'pair'+(matched?' matched':open?' open':''));
    b.setAttribute('aria-label','Ficha '+(i+1)+(matched?', pareja':open?', descubierta':', oculta'));
    board.append(b);
  });
  box.append(board);
  if(g.waiting) box.append(button('Ocultar y pasar turno',()=>ctx.send({type:'continue'}),!mine));
  scores(box,ctx,g.scores);
  if(g.finished) winners(box,ctx,g.winners);
}
