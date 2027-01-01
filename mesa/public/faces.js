import {el,button,frame,nameOf} from './ui.js';
const css=`.game-faces .people-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:12px}.game-faces .person{display:grid;gap:7px;padding:12px;text-align:left;background:white;color:#252239;border:2px solid #252239;border-radius:16px;box-shadow:3px 3px 0 #252239}.game-faces .person.selected{outline:4px solid #7146ed}.game-faces .person.out{opacity:.42}.game-faces .portrait{height:78px;border-radius:12px;display:grid;place-items:center;background:#eee8ff;font-size:2.6rem;overflow:hidden}.game-faces img{width:100%;height:100%;object-fit:cover}.game-faces .traits{font-size:.77rem;font-weight:650}.game-faces .editor-row{display:grid;gap:6px;border-bottom:1px solid #d2c9e3;padding:10px 0}.game-faces .checks{display:flex;flex-wrap:wrap;gap:7px}.game-faces .checks label{display:flex;align-items:center;font-size:.8rem}.game-faces .checks input{accent-color:#7146ed}`;
let selected=null, discarded=new Set(), editing=false, draft=null;
const glyphs=['◕','◈','✦','◉','◒','✿','◆','☀'];
async function photo(file) {
  const img=await createImageBitmap(file);
  try {
    const c=document.createElement('canvas'); c.width=c.height=128;
    const scale=Math.max(128/img.width,128/img.height);
    c.getContext('2d').drawImage(img,(128-img.width*scale)/2,(128-img.height*scale)/2,img.width*scale,img.height*scale);
    return c.toDataURL('image/jpeg',.72);
  } finally { img.close(); }
}
export function render(root,g,ctx) {
  const box=frame(root,'faces','Personajes ocultos','La persona guardiana conoce el secreto. Los demás preguntan por rasgos y prueban nombres.',css);
  const mine=ctx.players[g.turn]?.id===ctx.id;
  const keeper=g.keeper===ctx.id;
  box.append(el('p',g.finished?'Ganó '+nameOf(ctx,g.winner)+'.':keeper?'Eres la persona guardiana.':mine?'Es tu turno.':'Turno de '+nameOf(ctx,ctx.players[g.turn]?.id)+'.','notice'));
  if(g.target) box.append(el('p','Secreto · '+g.deck.find(c=>c.id===g.target)?.name,'chip'));
  const grid=el('div',null,'people-grid');
  for(const [i,c] of g.deck.entries()) {
    const card=button('',()=>{selected=selected===c.id?null:c.id; redraw();},false,'person'+(selected===c.id?' selected':''));
    if(discarded.has(c.id)) card.classList.add('out');
    const portrait=el('div',null,'portrait');
    if(c.image) { const img=el('img'); img.src=c.image; img.alt=''; portrait.append(img); }
    else portrait.textContent=glyphs[i%glyphs.length];
    card.append(portrait,el('b',c.name),el('span',g.traits.filter((_,k)=>c.mask&(1<<k)).join(' · ')||'Sin rasgos', 'traits'));
    grid.append(card);
  }
  function redraw() { render(root,g,ctx); }
  box.append(grid);
  if(selected) {
    const row=el('div',null,'actions');
    row.append(button(discarded.has(selected)?'Recuperar tarjeta':'Descartar tarjeta',()=>{
      discarded.has(selected)?discarded.delete(selected):discarded.add(selected); redraw();
    },false,'secondary'));
    if(mine && !g.finished) row.append(button('Adivinar '+g.deck.find(c=>c.id===selected)?.name,()=>{
      ctx.send({type:'guess',cardId:selected}); selected=null;
    }));
    box.append(row);
  }
  if(mine && !g.finished) {
    const row=el('div',null,'actions');
    g.traits.forEach((trait,i)=>row.append(button('¿'+trait+'?',()=>ctx.send({type:'ask',trait:i}),g.asked.some(q=>q.trait===i),'secondary')));
    box.append(row);
  }
  const log=el('div',null,'panel stack'); log.append(el('h2','Pistas'));
  if(!g.asked.length) log.append(el('p','Aún no hay preguntas.'));
  for(const q of g.asked) log.append(el('p',q.wrong?'Intento incorrecto · '+g.deck.find(c=>c.id===q.wrong)?.name:g.traits[q.trait]+' · '+(q.yes?'Sí':'No')));
  if(g.finished) log.append(button('Nueva ronda',()=>ctx.send({type:'next'})));
  box.append(log);
  if(ctx.host===ctx.id && !g.asked.length && !g.finished) {
    box.append(button(editing?'Cerrar editor':'Preparar personajes',()=>{
      editing=!editing;
      if(editing) draft=g.deck.map(c=>({...c})); else draft=null;
      redraw();
    },false,'secondary'));
    if(editing && draft) {
      const panel=el('div',null,'panel stack'); panel.append(el('h2','Editor de personajes'));
      const upload=el('input'); upload.type='file'; upload.accept='image/*'; upload.multiple=true;
      const status=el('p','','muted');
      upload.addEventListener('change',async()=>{
        try {
          for(const f of [...upload.files].slice(0,24-draft.length)) {
            const image=await photo(f);
            draft.push({name:f.name.replace(/\.[^.]+$/,'').slice(0,32)||'Personaje',mask:0,image});
          }
          redraw();
        } catch { status.textContent='No se pudo leer la imagen.'; }
      });
      panel.append(el('p','Agrega fotos propias o edita los rasgos de las tarjetas.'),upload,status);
      draft.forEach((c,i)=>{
        const row=el('div',null,'editor-row'), input=el('input'); input.value=c.name; input.maxLength=32;
        input.setAttribute('aria-label','Nombre del personaje '+(i+1));
        input.addEventListener('input',()=>c.name=input.value); row.append(input);
        const checks=el('div',null,'checks');
        g.traits.forEach((t,k)=>{
          const l=el('label'), check=el('input'); check.type='checkbox'; check.checked=!!(c.mask&(1<<k));
          check.addEventListener('change',()=>{c.mask=check.checked?c.mask|(1<<k):c.mask&~(1<<k);});
          l.append(check,el('span',t)); checks.append(l);
        });
        row.append(checks,button('Quitar',()=>{draft.splice(i,1); redraw();},draft.length<=2,'secondary')); panel.append(row);
      });
      panel.append(button('Guardar personajes',()=>{
        if(draft.length<2 || draft.some(c=>!c.name.trim())) {status.textContent='Necesitas dos nombres válidos como mínimo.'; return;}
        ctx.send({type:'deck',cards:draft}); editing=false; draft=null;
      }));
      box.append(panel);
    }
  }
}
