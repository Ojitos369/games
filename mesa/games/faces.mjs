import { randomInt } from 'node:crypto';

export const traits = ['Lleva sombrero','Usa gafas','Tiene bufanda','Lleva mochila','Tiene cabello rizado','Lleva una estrella'];
const names = ['Alba','Brisa','Ciro','Duna','Eco','Flora','Gael','Hiedra','Iris','Juno','Lino','Nube'];
const deck = () => names.map((name,i) => ({id:'p'+i,name,mask:[1,3,6,9,12,17,21,26,33,38,45,54][i],image:null}));
function begin(s,players) {
  s.target = s.deck[randomInt(s.deck.length)].id;
  s.keeper = players.length > 1 ? players[0].id : null;
  s.turn = players.length > 1 ? 1 : 0;
  s.asked = []; s.winner = null; s.finished = false;
}
export function init(players) {
  const s={deck:deck(),round:1};
  begin(s,players); return s;
}
export function action(s,id,a,players) {
  if (a.type === 'deck') {
    if (s.asked.length || s.finished) throw new Error('Prepara los personajes antes de jugar.');
    if (!Array.isArray(a.cards) || a.cards.length < 2 || a.cards.length > 24) throw new Error('Usa entre 2 y 24 personajes.');
    const cards=a.cards.map((c,i) => {
      if (!c || typeof c.name !== 'string' || !c.name.trim() || c.name.length > 32 || !Number.isInteger(c.mask) || c.mask < 0 || c.mask > 63) throw new Error('Personaje inválido.');
      const image=c.image || null;
      if (image && (typeof image !== 'string' || image.length > 180000 || !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(image) || !Buffer.from(image.split(',')[1],'base64').subarray(0,3).equals(Buffer.from([255,216,255])))) throw new Error('Usa una foto JPEG comprimida.');
      return {id:'p'+i,name:c.name.trim(),mask:c.mask,image};
    });
    if (new Set(cards.map(c=>c.name.toLowerCase())).size !== cards.length) throw new Error('Los nombres deben ser distintos.');
    s.deck=cards; begin(s,players); return;
  }
  if (a.type === 'next' && s.finished) {
    s.round++; begin(s,players);
    if (players.length > 1) {
      const keeper=(s.round-1)%players.length;
      s.keeper=players[keeper].id; s.turn=(keeper+1)%players.length;
    }
    return;
  }
  if (s.finished || players[s.turn]?.id !== id) throw new Error('Espera tu turno.');
  const target=s.deck.find(c=>c.id===s.target);
  if (a.type === 'ask') {
    if (!Number.isInteger(a.trait) || a.trait < 0 || a.trait >= traits.length || s.asked.some(q=>q.trait===a.trait)) throw new Error('Elige una pista nueva.');
    s.asked.push({trait:a.trait,yes:!!(target.mask & (1<<a.trait)),by:id});
  } else if (a.type === 'guess') {
    if (!s.deck.some(c=>c.id===a.cardId)) throw new Error('Personaje inválido.');
    if (a.cardId === s.target) { s.winner=id; s.finished=true; }
    else s.asked.push({wrong:a.cardId,by:id});
  } else throw new Error('Acción inválida.');
  if (!s.finished && players.length > 1) {
    do { s.turn=(s.turn+1)%players.length; } while (players[s.turn].id===s.keeper);
  }
}
export function view(s,id) {
  return {deck:s.deck,traits,round:s.round,keeper:s.keeper,turn:s.turn,asked:s.asked,
    finished:s.finished,winner:s.winner,target:s.finished || id===s.keeper ? s.target : null};
}
