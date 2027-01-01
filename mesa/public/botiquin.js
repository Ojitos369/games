import { dialog, h, mount, playersBar, status } from './ui.js';

const labels = { pet: 'Mascota', ailment: 'Dolencia', remedy: 'Remedio', protection: 'Protección', wild: 'Especial' };
const local = new WeakMap();
const button = (text, onclick, primary = false) => h('button', { type: 'button', class: `btn${primary ? ' primary' : ''}`, onclick }, text);
const card = (c, selected, onclick) => h('button', { type: 'button', class: `bot-card bot-${c.type}${selected ? ' selected' : ''}`, 'data-k': `card-${c.id}`, 'aria-pressed': String(selected), onclick, title: `${labels[c.type]}: ${c.name}` }, h('strong', {}, c.type === 'pet' ? c.name.split(' ')[0] : labels[c.type]), h('span', {}, c.name.replace(/^\S+\s/, '')));
const pet = (p, enabled, onclick) => h('button', { type: 'button', class: `bot-pet${p.ailment ? ' sick' : ''}${p.protected ? ' safe' : ''}`, 'data-k': `pet-${p.id}`, disabled: !enabled, onclick: enabled ? onclick : undefined }, h('b', {}, p.name), h('small', {}, p.ailment ? `🤒 ${p.ailment}` : p.protected ? '🛡️ Protegida' : '😊 Sana'));

export function render(el, g, ctx) {
  const st = local.get(el) || { selected: null, message: '' }; local.set(el, st);
  const me = g.players.find((p) => p.id === ctx.id); const ownPets = g.pets[ctx.id] || [];
  const rivalPets = Object.entries(g.pets).filter(([id]) => id !== ctx.id); const selected = g.hand.find((c) => c.id === st.selected);
  const targets = selected?.type === 'remedy' || selected?.type === 'protection' ? ownPets : rivalPets.flatMap(([, pets]) => pets);
  const help = () => dialog('Ayuda de Botiquín', h('div', { class: 'bot-help' }, h('p', {}, 'Gana quien adopte tres mascotas sanas.'), h('p', {}, 'Selecciona una carta y elige una acción. Las dolencias y el cambio de guardia van a rivales; los remedios y protecciones, a tus mascotas.'), h('p', {}, 'Puedes robar y descartar en cualquier orden.')));
  const draw = () => mount(el, ...build());
  const chooseCard = (c) => { st.selected = st.selected === c.id ? null : c.id; st.message = ''; draw(); };
  const chooseTarget = (petId) => { if (!selected) return; ctx.send({ type: 'play', cardId: selected.id, petId }); st.selected = null; };
  const act = () => {
    if (!selected) return;
    if (selected.type === 'pet') { ctx.send({ type: 'adopt', cardId: selected.id }); st.selected = null; return; }
    if (!targets.length) { st.message = selected.type === 'remedy' || selected.type === 'protection' ? 'No tienes mascotas que puedan recibir esta carta.' : 'No hay mascotas rivales disponibles como destino.'; draw(); return; }
    if (targets.length === 1) { chooseTarget(targets[0].id); return; }
    st.message = 'Elige la mascota de destino.'; draw();
  };
  const discard = () => { if (!selected) { st.message = 'Selecciona primero la carta que quieres descartar.'; draw(); return; } ctx.send({ type: 'discard', cardId: selected.id }); st.selected = null; };
  const build = () => [
    playersBar(g.players, { me: ctx.id, meta: (p) => `${g.handCount[p.id] || 0} cartas` }),
    h('div', { class: 'bot-top' }, h('div', { class: 'bot-title' }, h('h2', {}, '🩺 Botiquín'), h('p', {}, 'Cuida mascotas, protege las tuyas y complica a tus rivales.')), h('div', { class: 'bot-piles' }, h('span', {}, `Mazo ${g.deckCount}`), h('span', {}, `Descarte ${g.discard.length}`))),
    h('section', { class: 'bot-board' }, h('h3', {}, 'Mascotas en la mesa'), h('div', { class: 'bot-pets' }, ownPets.length ? h('div', { class: 'bot-home' }, h('h4', {}, `Tus mascotas (${me?.name || 'tú'})`), ownPets.map((p) => pet(p, Boolean(selected && (selected.type === 'remedy' || selected.type === 'protection')), () => chooseTarget(p.id)))) : h('p', { class: 'bot-empty' }, 'Adopta tu primera mascota.'), rivalPets.map(([id, pets]) => h('div', { class: 'bot-home rival' }, h('h4', {}, g.players.find((p) => p.id === id)?.name || 'Rival'), pets.length ? pets.map((p) => pet(p, Boolean(selected && (selected.type === 'ailment' || selected.type === 'wild')), () => chooseTarget(p.id))) : h('p', { class: 'bot-empty' }, 'Sin mascotas'))))),
    h('section', { class: 'bot-hand' }, h('div', { class: 'bot-hand-head' }, h('h3', {}, ctx.watch ? 'Mano oculta' : 'Tu mano'), h('span', {}, ctx.watch ? 'Estás mirando esta partida.' : 'Selecciona una carta')), h('div', { class: 'bot-cards' }, g.hand.length ? g.hand.map((c) => card(c, c.id === st.selected, () => chooseCard(c))) : h('p', { class: 'bot-empty' }, ctx.watch ? 'El espectador no recibe cartas.' : 'No tienes cartas.'))),
    ctx.watch ? null : h('section', { class: 'bot-actions', 'aria-label': 'Acciones' }, button('Robar carta', () => ctx.send({ type: 'draw' }), true), button('Jugar carta seleccionada', act, Boolean(selected)), button('Descartar carta seleccionada', discard, Boolean(selected))),
    ctx.watch ? null : h('button', { type: 'button', class: 'btn bot-help-button', onclick: help }, 'Ayuda'),
    status(st.message || (g.winner ? (g.winner === ctx.id ? '¡Ganaste el Botiquín!' : `Ganó ${g.players.find((p) => p.id === g.winner)?.name || 'otro jugador'}`) : g.message)), h('p', { class: 'bot-log' }, g.log[0] || ''),
  ];
  draw();
}
