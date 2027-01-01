import {el,button,frame,scores,winners} from './ui.js';
const css=`.game-trio .trio-board{display:grid;grid-template-columns:repeat(auto-fit,minmax(78px,1fr));gap:10px}.game-trio .trio-card{display:grid;place-items:center;align-content:center;min-height:90px;background:white;color:#252239;padding:8px;gap:3px}.game-trio .trio-card.chosen{background:#eee8ff;outline:3px solid #7146ed}.game-trio .shape{font-size:1.3rem;line-height:1}`;
let chosen=[], signature='';
export function render(root,g,ctx) {
  const sig=JSON.stringify(g.board);
  if(sig!==signature) { chosen=[]; signature=sig; }
  const box=frame(root,'trio','Tríos de formas','Suma los códigos de forma, color y cantidad por separado. Cada suma debe dejar resto 1 al dividir entre 3.',css);
  const board=el('div',null,'trio-board');
  const shapes=['●','◆','▲'], colors=['#b52d48','#247b57','#7146ed'];
  g.board.forEach(([shape,color,count],i)=>{
    const card=button('',()=>{
      if(chosen.includes(i)) chosen=chosen.filter(x=>x!==i);
      else if(chosen.length<3) chosen.push(i);
      render(root,g,ctx);
    },g.finished,'trio-card'+(chosen.includes(i)?' chosen':''));
    card.append(el('small',[shape,color,count].join(' · ')));
    card.setAttribute('aria-label','Carta '+(i+1)+', códigos '+[shape,color,count].join(', '));
    for(let k=0;k<=count;k++) { const s=el('span',shapes[shape],'shape'); s.style.color=colors[color]; card.append(s); }
    board.append(card);
  });
  box.append(board);
  const row=el('div',null,'actions');
  row.append(button('Validar trío',()=>{ctx.send({type:'claim',indexes:chosen,board:sig}); chosen=[];},chosen.length!==3||g.finished),
    button('Añadir cartas',()=>ctx.send({type:'more'}),!g.remaining||g.finished,'secondary'));
  box.append(row,el('p',g.message||'Los códigos son forma · color · cantidad. Ejemplo de suma válida: 0 + 0 + 1 = 1.','notice'));
  scores(box,ctx,g.scores);
  if(g.finished) winners(box,ctx,g.winners);
}
