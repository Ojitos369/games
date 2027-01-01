import {el,button,frame,turnInfo,winners,nameOf} from './ui.js';
const css=`.game-tiles .chain,.game-tiles .hand{display:flex;flex-wrap:wrap;gap:9px;align-items:center}.game-tiles .chain{background:#eee8ff;min-height:85px}.game-tiles .tile{display:inline-flex;border:2px solid #252239;border-radius:9px;background:#fffaf0;color:#252239;font-size:1.25rem;font-weight:850;padding:8px;gap:6px}.game-tiles .tile span+span{border-left:2px solid #252239;padding-left:6px}.game-tiles .option{display:grid;gap:7px;justify-items:center}`;
function tile(t) {
  const n=el('span',null,'tile'); n.append(el('span',t.a),el('span',t.b)); return n;
}
export function render(root,g,ctx) {
  const box=frame(root,'tiles','Cadena de fichas','Conecta números iguales a cualquiera de los extremos. Gana quien vacíe su mano.',css);
  const chain=el('div',null,'panel chain');
  for(const t of g.chain) chain.append(tile(t));
  box.append(chain,el('p','Extremos · '+g.left+' y '+g.right+' · Bolsa: '+g.bag,'chip'));
  if(g.finished) winners(box,ctx,g.winners);
  const mine=turnInfo(box,ctx,g.turn) && !g.finished;
  const hand=el('div',null,'panel stack'); hand.append(el('h2','Tu mano'));
  const row=el('div',null,'hand');
  let playable=false;
  for(const t of g.hand) {
    const item=el('div',null,'option'); item.append(tile(t));
    for(const side of ['left','right']) if(t.a===g[side]||t.b===g[side]) {
      playable=true;
      item.append(button(side==='left'?'Izquierda':'Derecha',()=>ctx.send({type:'place',tile:t.id,side}),!mine,'secondary'));
    }
    row.append(item);
  }
  hand.append(row);
  const actions=el('div',null,'actions');
  actions.append(button('Robar ficha',()=>ctx.send({type:'draw'}),!mine||playable||!g.bag),
    button('Pasar',()=>ctx.send({type:'pass'}),!mine||playable||!!g.bag,'secondary'));
  hand.append(actions); box.append(hand);
  box.append(el('p',ctx.players.map(p=>p.name+' · '+g.counts[p.id]).join(' | '),'muted'));
}
