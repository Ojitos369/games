export function el(tag, text, cls) {
  const n=document.createElement(tag);
  if(text!==undefined && text!==null) n.textContent=String(text);
  if(cls) n.className=cls;
  return n;
}
export function button(text, fn, disabled=false, cls='') {
  const b=el('button',text,cls); b.type='button'; b.disabled=disabled;
  b.addEventListener('click',fn); return b;
}
export function frame(root,id,title,description,css='') {
  root.replaceChildren();
  const key='style-'+id;
  if(!document.getElementById(key)) {
    const style=el('style'); style.id=key; style.textContent=css; document.head.append(style);
  }
  const box=el('section',null,'mesa-game game-'+id);
  const header=el('header',null,'game-head');
  header.append(el('div','MESA DE JUEGO','eyebrow'),el('h1',title),el('p',description));
  box.append(header); root.append(box); return box;
}
export const nameOf=(ctx,id)=>ctx.players.find(p=>p.id===id)?.name ?? 'Jugador';
export function turnInfo(box,ctx,turn) {
  const who=ctx.players[turn]?.id;
  box.append(el('p',who===ctx.id?'Es tu turno.':'Turno de '+nameOf(ctx,who)+'.','notice'));
  return who===ctx.id;
}
export function scores(box,ctx,values) {
  const row=el('div',null,'score-row');
  for(const p of ctx.players) row.append(el('span',p.name+' · '+(values[p.id]??0),'chip'));
  box.append(row);
}
export function winners(box,ctx,ids) {
  box.append(el('p','Resultado · '+ids.map(id=>nameOf(ctx,id)).join(', '),'notice'));
}
