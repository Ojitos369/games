import { el, button } from './ui.js';

const entry=document.querySelector('#entry'), lobby=document.querySelector('#lobby');
const game=document.querySelector('#game'), tools=document.querySelector('#room-tools');
const error=document.querySelector('#error');
const catalogue=[
  ['pigs','Dados al corral','⚄','Acumula puntos y decide cuándo guardarlos.'],
  ['faces','Personajes ocultos','◉','Descubre un personaje mediante sus pistas.'],
  ['colors','Mezcla de luz','✦','Combina tres luces para igualar el color.'],
  ['tiles','Cadena de fichas','▣','Une extremos y vacía tu mano.'],
  ['trio','Tríos de formas','△','Encuentra tres cartas con patrones comunes.'],
  ['pairs','Pares ocultos','◈','Recuerda las fichas y encuentra parejas.']
];
let token=sessionStorage.getItem('mesa-token'), current=null, busy=false, renderer=null, renderedRev=-1;
async function request(route,body) {
  const r=await fetch('/api/'+route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const data=await r.json();
  if(!r.ok) throw new Error(data.error || 'No se pudo conectar.');
  return data;
}
function remember(t) {
  token=t;
  if(t) { sessionStorage.setItem('mesa-token',t); localStorage.setItem('mesa-recuperable',t); }
  else {
    sessionStorage.removeItem('mesa-token');
    localStorage.removeItem('mesa-recuperable');
  }
}
function reset() {
  remember(null); current=null; renderer=null; renderedRev=-1;
  entry.hidden=false; lobby.hidden=true; game.hidden=true; tools.replaceChildren(); recovery();
}
function recovery() {
  document.querySelector('#recover')?.remove();
  const saved=localStorage.getItem('mesa-recuperable');
  if(saved && !token) {
    const b=button('Recuperar sesión anterior',async()=>{
      if(busy) return;
      busy=true;
      try { const s=await request('state',{token:saved}); remember(saved); await display(s); error.textContent=''; }
      catch(e) { localStorage.removeItem('mesa-recuperable'); error.textContent=e.message; recovery(); }
      finally { busy=false; }
    },false,'secondary');
    b.id='recover'; entry.append(b);
  }
}
async function display(s) {
  const changed=!current || s.rev!==renderedRev || s.game!==current.game;
  current=s; entry.hidden=true; lobby.hidden=!!s.game; game.hidden=!s.game;
  if(!changed) return;
  renderedRev=s.rev;
  tools.replaceChildren(el('span','Sala · '+s.room,'chip'));
  const host=s.host===s.id;
  if(host && s.game) {
    tools.append(button('Reiniciar',()=>send({type:'restart'}),false,'secondary'),
      button('Volver al salón',()=>send({type:'lobby'}),false,'secondary'));
  }
  tools.append(button('Salir',()=>send({type:'leave'}),false,'secondary'));
  if(!s.game) {
    lobby.replaceChildren();
    const people=el('div',null,'panel stack');
    people.append(el('div','SALA ABIERTA','eyebrow'),el('h1',s.room),el('p','Comparte el nombre de la sala para invitar a otros.'));
    const row=el('div',null,'score-row');
    for(const p of s.players) row.append(el('span',p.name+(p.id===s.host?' · anfitrión':''),'chip'));
    people.append(row); lobby.append(people,el('h2',host?'Elige un juego':'Esperando al anfitrión'));
    const list=el('div',null,'game-list');
    for(const [id,title,art,desc] of catalogue) {
      const card=el('article',null,'game-card');
      card.append(el('div',art,'art'),el('h3',title),el('p',desc));
      if(host) card.append(button('Jugar',()=>send({type:'start',game:id})));
      list.append(card);
    }
    lobby.append(list); renderer=null;
  } else {
    if(!renderer || renderer.id!==s.game) {
      const module=await import('/'+s.game+'.js');
      renderer={id:s.game,render:module.render};
    }
    renderer.render(game,s.g,{id:s.id,players:s.players,host:s.host,send});
  }
}
async function send(a) {
  if(busy || !token) return;
  busy=true; error.textContent='';
  try {
    const s=await request('action',{token,a});
    if(a.type==='leave') { reset(); return; }
    await display(s);
  } catch(e) { error.textContent=e.message; }
  finally { busy=false; }
}
document.querySelector('#join').addEventListener('submit',async e=>{
  e.preventDefault(); if(busy) return;
  busy=true; error.textContent='';
  const form=new FormData(e.currentTarget);
  try {
    const joined=await request('join',{name:form.get('name'),room:form.get('room')});
    remember(joined.token);
    await display(await request('state',{token}));
  } catch(e) { error.textContent=e.message; }
  finally { busy=false; }
});
async function poll() {
  if(!token || busy) return;
  busy=true;
  try {
    await display(await request('state',{token}));
    error.textContent='';
  } catch(e) {
    error.textContent=e.message;
    if(/Sesión inválida|caducó/.test(e.message)) reset();
  } finally { busy=false; }
}
recovery(); await poll(); setInterval(poll,3500);
