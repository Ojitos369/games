// Barrios: mesa, mano de títulos, subasta y tratos. Las reglas viven en games/barrios.mjs; la escena 3D en tres/barrios.js.
import { h, mount, icon, iconButton, toolbar, segmented, stepper, playersBar, avatar, tint, dialog, confirmAction, showHistory, dieFace, animalIcon } from './ui.js';
import { frameOf } from './zoom.js';
import { board3d } from './tres.js';

/** Color de cada grupo: ocho de calles, estaciones y servicios. */
export const GROUPS = ['#2f8f88', '#d98a1f', '#8a5fb0', '#5d9a3a', '#d4577a', '#3b76c6', '#bf4a2b', '#2d3654', '#59656f', '#8b7a52'];
/** Trazos propios de 24×24; los usan la mesa plana y las texturas 3D. */
export const ICONS = {
  salida: 'M4 12h13M12 6l6 6-6 6M20 4v16', carcel: 'M5 5h14v14H5zM9 5v14M12 5v14M15 5v14', descanso: 'M12 4c-5 0-7 4-5 7h10c2-3 0-7-5-7zM12 11v9M5 20h14', redada: 'M4 15h16v3H4zM6 15v-3a6 6 0 0 1 12 0v3M12 3v2M4 6l2 1M20 6l-2 1',
  azar: 'M13 3 5 14h6l-1 7 9-12h-7z', vecinos: 'M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM16 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 19c0-3 2-5 5-5 2 0 3 1 4 2 1-1 2-2 4-2 3 0 5 2 5 5', impuesto: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6',
  estacion: 'M6 4h12v12H6zM6 11h12M9 16l-3 4M15 16l3 4M9 7h6', sol: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2', agua: 'M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z', casa: 'M4 11l8-7 8 7v9H4zM10 20v-5h4v5', hotel: 'M6 21V3h12v18M9 7h2M13 7h2M9 11h2M13 11h2M10 21v-5h4v5',
  mazo: 'M14 4l6 6M12 6l6 6-3 3-6-6zM10 11l-7 7 3 3 7-7', trato: 'M3 8h13l-3-3M21 16H8l3 3', billete: 'M3 6h18v12H3zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 9v0M18 15v0',
};
export const iconOf = (place) => ICONS[place.icon] || ICONS[place.kind] || null;
const draw = (d) => `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
/** Centro de una casilla en unidades del tablero (12×12, centro en 0) y cuartos de giro de su texto. El recorrido sube por la izquierda. */
export function spotOf(at, dx = 0, dz = 0) {
  const step = at % 10; const turns = (Math.floor(at / 10) + 1) % 4; let x = (step ? 5 - step : 5.25) + dx; let z = 5.25 + dz; for (let k = 0; k < turns; k++) [x, z] = [-z, x]; return { x, z, turns };
}
/** Lugar de la ficha número n de count en su casilla. */
export const seatIn = (at, n, count) => (at % 10 === 0 && count > 1 ? spotOf(at, (n % 3 - 1) * 0.46, (Math.floor(n / 3) - 1) * 0.44 + (count < 4 ? 0.44 : count < 7 ? 0.22 : 0)) : count < 2 ? spotOf(at, 0, 0.12) : spotOf(at, n % 2 ? 0.24 : -0.24, 0.5 - Math.floor(n / 2) * (count > 4 ? 0.34 : 0.5)));
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const cashText = (n) => `$${Number(n).toLocaleString('es-MX')}`;
const TIME = { dice: 1150, jump: 600, pay: 350, card: 1700, deed: 250 };
/** Reparte en el tiempo lo que pasó en la última jugada. */
function planOf(events) { let at = 0; const list = events.map((event) => { const steps = event.k === 'walk' ? Math.abs(event.back ? (event.from - event.to + 40) % 40 : (event.to - event.from + 40) % 40 || 40) : 0; const ms = calm() ? 0 : event.k === 'walk' ? Math.min(1900, 160 * steps + 120) : TIME[event.k]; const item = { ...event, steps, at, ms }; at += ms; return item; }); return { list, total: at }; }
/** Casillas que pisa una ficha, destino incluido. */
export const pathOf = ({ from, steps, back }) => Array.from({ length: steps }, (_, i) => (from + (back ? -1 : 1) * (i + 1) + 40) % 40);

const local = new WeakMap();
const btn = (key, label, run, look = '', html) => h('button', { type: 'button', class: `btn ${look}`, 'data-k': key, html, onclick: run }, h('span', {}, label));
const indexOf = (g, id) => g.players.findIndex((p) => p.id === id);
const nameOf = (g, ctx, id) => (id === ctx.id ? 'Tú' : id ? g.players[indexOf(g, id)]?.name : 'el banco');

/** Título de propiedad: la misma carta en la mesa, el diálogo y la subasta. */
function deedCard(g, ctx, at, ...foot) {
  const place = g.board[at]; const deed = g.deeds[at]; const row = (name, value, on) => h('tr', { class: on ? 'on' : '' }, h('th', { scope: 'row' }, name), h('td', {}, value)); let rows = [];
  const full = deed && place.build && g.board.every((other, index) => other.group !== place.group || (deed.owner && g.deeds[index].owner === deed.owner)); const count = deed?.owner ? g.deeds.filter((other, index) => other?.owner === deed.owner && g.board[index].group === place.group).length : 0;
  if (place.kind === 'calle') rows = [row('Terreno', cashText(place.rent[0]), deed.owner && !full && !deed.houses), row('Grupo completo', cashText(place.rent[0] * 2), full && !deed.houses), ...[1, 2, 3, 4].map((n) => row(h('span', { class: 'b-mini', 'aria-label': `${n} ${n > 1 ? 'casas' : 'casa'}`, html: draw(ICONS.casa).repeat(n) }), cashText(place.rent[n]), deed.houses === n)), row(h('span', { class: 'b-mini hotel', 'aria-label': 'Hotel', html: draw(ICONS.hotel) }), cashText(place.rent[5]), deed.houses === 5), row('Cada casa', cashText(place.build))];
  if (place.kind === 'estacion') rows = place.rent.map((rent, n) => row(`${n + 1} ${n ? 'estaciones' : 'estación'}`, cashText(rent), count === n + 1));
  if (place.kind === 'servicio') rows = place.rent.map((rent, n) => row(`${n + 1} ${n ? 'servicios' : 'servicio'}`, `${rent} × dados`, count === n + 1));
  if (deed) rows.push(row('Hipoteca', cashText(place.price / 2)));
  return h('article', { class: `b-deed${deed?.mortgaged ? ' mortgaged' : ''}`, style: `--g:${GROUPS[place.group] || '#6b5b45'}` },
    h('header', {}, iconOf(place) ? h('i', { html: draw(iconOf(place)) }) : null, h('strong', {}, place.name), deed ? h('b', {}, cashText(place.price)) : place.amount ? h('b', {}, cashText(place.amount)) : null),
    deed?.owner ? h('p', { class: 'b-owner', style: tint(indexOf(g, deed.owner)) }, h('i', {}), nameOf(g, ctx, deed.owner), deed.mortgaged ? ' · hipotecada' : '') : null,
    rows.length ? h('table', {}, h('tbody', {}, rows)) : null, ...foot);
}

/** Mesa plana: nodos persistentes, para que fichas y dados se animen entre dibujos. */
function createFlat() {
  const layer = h('div', { class: 'b-tokens' }); const dice = h('button', { type: 'button', class: 'b-dice', 'data-k': 'flat-dice', 'aria-label': 'Dados' }, h('span', {}), h('span', {})); const decks = ['azar', 'vecinos'].map((deck) => h('button', { type: 'button', class: `b-deck ${deck}`, 'aria-label': deck === 'azar' ? 'Golpe de suerte' : 'Junta vecinal', html: draw(ICONS[deck]) }));
  const plaza = h('div', { class: 'b-plaza' }, h('strong', { 'aria-hidden': 'true' }, 'BARRIOS'), ...decks, dice); const node = h('div', { class: 'b-flat', role: 'group', 'aria-label': 'Tablero de Barrios' }, plaza, layer); const tokens = new Map(); let tiles = null; let seen = null; let model = null;
  const pos = ({ x, z }) => ({ left: `${((x + 6) / 12) * 100}%`, top: `${((z + 6) / 12) * 100}%` });
  dice.onclick = () => model.roll?.(); decks.forEach((deck, n) => { deck.onclick = () => model.draw?.(['azar', 'vecinos'][n]); });
  return { node, update(next) {
    model = next; const { g } = model; const fresh = seen !== null && seen !== model.seq; seen = model.seq;
    tiles ||= g.board.map((place, at) => { const spot = spotOf(at); const tile = h('button', { type: 'button', class: `b-tile ${place.kind}${at % 10 ? '' : ' corner'}`, 'data-k': `t-${at}`, style: `left:${((spot.x + 6) / 12) * 100}%;top:${((spot.z + 6) / 12) * 100}%;--t:${spot.turns * 90}deg;--g:${GROUPS[place.group] || 'transparent'}`, onclick: () => model.open(at) },
      h('span', { class: 'b-band' }), h('span', { class: 'b-name' }, place.name), iconOf(place) ? h('i', { html: draw(iconOf(place)) }) : null, place.price || place.amount ? h('span', { class: 'b-price' }, `$${place.price || place.amount}`) : null, h('span', { class: 'b-mark' })); plaza.before(tile); return tile; });
    tiles.forEach((tile, at) => { const place = g.board[at]; const deed = g.deeds[at]; const owner = deed?.owner ? indexOf(g, deed.owner) : -1; tile.classList.toggle('owned', owner >= 0); tile.classList.toggle('mortgaged', Boolean(deed?.mortgaged)); tile.classList.toggle('focus', model.focus === at); if (owner >= 0) tile.style.setProperty('--p', `var(--p${owner % 12})`);
      tile.setAttribute('aria-label', model.describe(at)); const band = tile.firstChild; const look = deed ? deed.houses : 0; if (band.dataset.n !== String(look)) { band.dataset.n = look; band.innerHTML = look === 5 ? draw(ICONS.hotel) : draw(ICONS.casa).repeat(look); } void place; });
    const roll = fresh ? model.plan.list.find((item) => item.k === 'dice') : null; dice.classList.toggle('can', Boolean(model.roll)); dice.setAttribute('aria-label', model.roll ? 'Tirar dados' : g.dice ? `Dados: ${g.dice.join(' y ')}` : 'Dados'); decks.forEach((deck) => { deck.disabled = !model.draw; });
    [...dice.children].forEach((die, n) => { const value = g.dice?.[n] || 5 - n; if (!roll || calm()) { die.innerHTML = dieFace(value); return; } let k = 0; const spin = setInterval(() => { die.innerHTML = dieFace(k++ < 9 ? 1 + ((value + k * 2 + n) % 6) : value); if (k > 9) clearInterval(spin); }, 85); die.animate([{ transform: `translate(${n ? 130 : -130}%, -160%) rotate(${n ? 500 : -420}deg)` }, { transform: 'translate(0, 0) rotate(0)', offset: 0.75 }, { transform: 'translate(0, -14%)', offset: 0.87 }, { transform: 'none' }], { duration: 950, easing: 'ease-out' }); });
    const groups = Map.groupBy(g.players.filter((p) => !p.out), (p) => p.position);
    for (const [id, token] of tokens) if (!g.players.some((p) => p.id === id && !p.out)) { token.remove(); tokens.delete(id); }
    g.players.forEach((p, index) => { if (p.out) return; let token = tokens.get(p.id); if (!token) { token = h('span', { class: 'b-token' }); tokens.set(p.id, token); layer.append(token); }
      if (token.dataset.piece !== p.piece) { token.dataset.piece = p.piece; token.replaceChildren(animalIcon(p.piece)); } token.style.setProperty('--p', `var(--p${index % 12})`); token.classList.toggle('active', p.id === g.turn); const mates = groups.get(p.position); const end = pos(seatIn(p.position, mates.indexOf(p), mates.length)); token.classList.toggle('many', mates.length > 2); const old = { left: token.style.left, top: token.style.top }; Object.assign(token.style, end);
      if (!old.left || calm()) return; const moves = fresh ? model.plan.list.filter((item) => item.id === p.id && ['walk', 'jump'].includes(item.k)) : []; if (!moves.length) { if (old.left !== end.left || old.top !== end.top) token.animate([old, end], { duration: 220 }); return; }
      const last = moves.at(-1).at + moves.at(-1).ms; const frames = [{ ...old, offset: 0 }]; for (const move of moves) { const way = move.k === 'walk' ? pathOf(move) : [move.to]; frames.push({ ...frames.at(-1), offset: move.at / last }); way.forEach((at, n) => frames.push({ ...pos(seatIn(at, 0, 1)), offset: (move.at + (move.ms * (n + 1)) / way.length) / last })); } Object.assign(frames.at(-1), end); token.animate(frames, { duration: last }); });
  } };
}

function build(el) {
  const st = { bar: h('div', { class: 'b-bar' }), fx: h('div', { class: 'b-fx' }), panel: h('div', { class: 'b-panel' }), act: h('section', { class: 'b-act', 'aria-label': 'Acciones' }), hand: h('section', { class: 'b-hand', 'aria-label': 'Tus propiedades' }), flat: createFlat(), seq: null, until: 0, hidden: null, bid: 10, boxes: new Map() };
  st.frame = frameOf(el, (board, zoom) => { board.style.transform = `scale(${zoom.k}) translate(${(0.5 - zoom.x) * 100}%, ${(0.5 - zoom.y) * 100}%)`; });
  st.stage = h('div', { class: 'b-stage' }, st.frame.node, h('div', { class: 'b-zoom' }, st.frame.tools()), st.fx, st.panel); st.root = h('div', { class: 'b-root' }, st.bar, st.stage, h('div', { class: 'b-side' }, st.act, st.hand)); local.set(el, st); return st;
}
/** Carta que se voltea y dinero que viaja: se ven igual en las dos mesas. */
function play(st, g, ctx, plan) {
  for (const item of plan.list) setTimeout(() => {
    if (!st.root.isConnected) return;
    if (item.k === 'card') { st.fx.querySelector('.b-flip')?.remove(); const card = h('button', { type: 'button', class: `b-flip ${item.deck}`, 'aria-label': `${item.text} Cerrar`, onclick: () => card.remove() }, h('span', { class: 'b-flip-in' }, h('span', { class: 'b-back', html: draw(ICONS[item.deck]) }), h('span', { class: 'b-face' }, h('i', { html: draw(ICONS[item.deck]) }), h('small', {}, item.deck === 'azar' ? 'Golpe de suerte' : 'Junta vecinal'), h('b', {}, item.text), h('small', {}, nameOf(g, ctx, item.by))))); st.fx.append(card); setTimeout(() => card.remove(), 4800); }
    if (item.k === 'pay' && !calm()) { const spot = (id) => { const box = st.stage.getBoundingClientRect(); const at = id ? st.bar.querySelectorAll('.player')[indexOf(g, id)]?.getBoundingClientRect() : null; return at ? [at.left + at.width / 2 - box.left, at.top + at.height / 2 - box.top] : [box.width / 2, box.height / 2]; };
      const [[x, y], [u, v]] = [spot(item.from), spot(item.to)]; const bill = h('span', { class: 'b-bill' }, cashText(item.amount)); st.fx.append(bill); const at = (a, b, k) => `translate(${a}px, ${b}px) translate(-50%, -50%) scale(${k})`; bill.animate([{ transform: at(x, y, 0.5), opacity: 0 }, { transform: at(x, y, 1), opacity: 1, offset: 0.15 }, { transform: at((x + u) / 2, (y + v) / 2, 1.35), offset: 0.55 }, { transform: at(u, v, 1), opacity: 1, offset: 0.9 }, { transform: at(u, v, 0.5), opacity: 0 }], { duration: 1300, easing: 'ease-in-out' }).finished.then(() => bill.remove(), () => bill.remove()); }
  }, item.at);
}

/** Diálogos vivos: se vuelven a dibujar con cada jugada. */
function live(st, key, title, draw) { st.boxes.get(key)?.box.close(); const body = h('div', { class: 'b-dialog' }); const box = dialog(title, body); box.classList.add('b-box'); st.boxes.set(key, { box, draw: () => draw(body, box) }); box.addEventListener('close', () => { if (st.boxes.get(key)?.box === box) st.boxes.delete(key); }); draw(body, box); }
function openDeed(st, at) {
  live(st, 'deed', st.g.board[at].name, (body, box) => {
    const { g, ctx } = st; const deed = g.deeds[at]; const place = g.board[at]; const me = g.players.find((p) => p.id === ctx.id && !p.out); const acts = []; const act = (key, name, label, type, off, look, extra) => acts.push(iconButton(key, off || label, () => { ctx.send({ type, at, ...extra }); if (type === 'move') box.close(); }, { label, disabled: Boolean(off), primary: look, html: ICONS[name] ? draw(ICONS[name]) : icon(name) }));
    const busy = g.phase === 'finished' || ctx.watch || !me;
    if (!busy && deed?.owner === ctx.id) {
      if (place.build && !deed.mortgaged) { act('build', deed.houses === 4 ? 'hotel' : 'casa', `${deed.houses === 4 ? 'Hotel' : 'Casa'} −$${place.build}`, 'build', ['auction', 'debt'].includes(g.phase) ? 'Ahora no se construye' : deed.noBuild, true); if (deed.houses) act('unbuild', 'minus', `Vender +$${place.build / 2}`, 'unbuild', deed.noSell); }
      if (deed.mortgaged) act('lift', 'up', `Levantar −$${place.price / 2 + Math.ceil(place.price / 20)}`, 'lift', null, true); else if (!deed.houses) act('mortgage', 'down', `Hipotecar +$${place.price / 2}`, 'mortgage');
      if (g.free) act('release', 'undo', 'Devolver', 'release');
    }
    if (!busy && g.free) { if (deed && !deed.owner) { act('buy', 'billete', `Comprar −$${place.price}`, 'buy', null, true); act('take', 'hand', 'Tomar gratis', 'buy', null, false, { price: 0 }); } if (deed?.owner && deed.owner !== ctx.id && deed.rent) acts.push(iconButton('rent', 'Pagar alquiler', () => ctx.send({ type: 'pay', to: deed.owner, amount: deed.rent }), { label: `Alquiler −$${deed.rent}`, primary: true, html: draw(ICONS.billete) })); if (place.amount) acts.push(iconButton('tax', 'Pagar', () => ctx.send({ type: 'pay', to: null, amount: place.amount }), { label: `Pagar $${place.amount}`, html: draw(ICONS.billete) })); if (me.position !== at) act('move', 'figure', 'Mover mi ficha aquí', 'move', null, false, { to: at }); }
    mount(body, deedCard(g, ctx, at), acts.length ? h('div', { class: 'b-acts' }, acts) : null);
  });
}
function openPiece(st) { live(st, 'piece', 'Tu ficha', (body, box) => { const { g, ctx } = st; mount(body, h('div', { class: 'b-pieces' }, g.pieces.map((piece) => { const index = g.players.findIndex((p) => p.piece === piece); const mine = index >= 0 && g.players[index].id === ctx.id; return h('button', { type: 'button', 'data-k': piece, 'aria-pressed': String(mine), disabled: index >= 0 && !mine, style: index >= 0 ? tint(index) : undefined, onclick: () => { ctx.send({ type: 'piece', piece }); box.close(); } }, animalIcon(piece)); }))); }); }
function openRules(st) { live(st, 'rules', 'Ajustes', (body) => { const { g, ctx } = st; const set = (config) => ctx.send({ type: 'config', config }); mount(body, g.started ? null : h('label', { class: 'b-field' }, h('span', {}, 'Dinero inicial'), stepper('Dinero inicial', g.config.cash, 500, 5000, (cash) => set({ cash }), 250)), h('div', { class: 'b-field' }, h('span', {}, 'Termina'), segmented('Termina', [[0, 'Al quebrar'], [15, '15 rondas'], [30, '30 rondas']].map(([value, label]) => ({ value, label, tip: value ? 'Gana el mayor patrimonio' : 'Gana la última persona en pie', html: ' ' })), g.config.rounds, (rounds) => set({ rounds }))), h('div', { class: 'b-field' }, h('span', {}, 'Subastas'), segmented('Subastas', [{ value: true, label: 'Sí', tip: 'Lo que no se compra se subasta', html: ' ' }, { value: false, label: 'No', tip: 'Lo que no se compra se queda en el banco', html: ' ' }], g.config.auctions, (auctions) => set({ auctions })))); }); }
const cashInput = (key, value, oninput) => h('input', { type: 'number', inputmode: 'numeric', min: 0, step: 1, value: value || '', placeholder: '0', 'data-k': key, 'aria-label': 'Cantidad', class: 'b-cash', oninput: (event) => oninput(Math.max(0, Math.floor(Number(event.target.value)) || 0)) });
function openMoney(st) { const form = { to: null, amount: 0 }; live(st, 'money', 'Dinero', (body, box) => { const { g, ctx } = st; const others = g.players.filter((p) => p.id !== ctx.id && !p.out); const again = () => st.boxes.get('money')?.draw(); const go = (type) => { if (form.amount) { ctx.send(type === 'pay' ? { type, to: form.to, amount: form.amount } : { type, amount: form.amount }); box.close(); } };
  mount(body, h('div', { class: 'b-who' }, h('button', { type: 'button', 'data-k': 'w-bank', 'aria-pressed': String(form.to === null), onclick: () => { form.to = null; again(); } }, h('span', { class: 'b-bank', html: draw(ICONS.billete) }), 'Banco'), others.map((p) => h('button', { type: 'button', 'data-k': `w-${p.id}`, 'aria-pressed': String(form.to === p.id), onclick: () => { form.to = p.id; again(); } }, avatar(p, indexOf(g, p.id)), p.name))), cashInput('amount', form.amount, (n) => { form.amount = n; }), h('div', { class: 'b-acts' }, btn('pay', 'Pagar', () => go('pay'), 'primary', icon('up')), form.to === null ? btn('collect', 'Cobrar', () => go('collect'), '', icon('down')) : null)); }); }
const chip = (g, at, props = {}) => h(props.onclick ? 'button' : 'span', { type: props.onclick ? 'button' : undefined, class: 'b-chip', style: `--g:${GROUPS[g.board[at].group]}`, ...props }, g.board[at].name, g.deeds[at].mortgaged ? h('i', { html: icon('down'), 'aria-label': 'hipotecada' }) : null);
function openTrade(st) {
  const first = st.g.players.find((p) => p.id !== st.ctx.id && !p.out); if (!first) return; const form = { to: first.id, give: { cash: 0, deeds: [], cards: 0 }, want: { cash: 0, deeds: [], cards: 0 } };
  live(st, 'trade', 'Trato', (body, box) => { const { g, ctx } = st; const again = () => st.boxes.get('trade')?.draw();
    const side = (key, id, title) => { const part = form[key]; const p = g.players.find((x) => x.id === id); const lands = g.deeds.flatMap((deed, at) => (deed?.owner === id && !g.board.some((place, index) => place.group === g.board[at].group && g.deeds[index].houses) ? [at] : [])); part.deeds = part.deeds.filter((at) => lands.includes(at)); part.cards = Math.min(part.cards, p.cards);
      return h('fieldset', {}, h('legend', {}, title), h('label', { class: 'b-field' }, h('span', { html: draw(ICONS.billete) }), cashInput(`c-${key}`, part.cash, (n) => { part.cash = n; }), h('small', {}, `de ${cashText(p.cash)}`)), h('div', { class: 'b-chips' }, lands.map((at) => chip(g, at, { 'data-k': `${key}-${at}`, 'aria-pressed': String(part.deeds.includes(at)), onclick: () => { part.deeds = part.deeds.includes(at) ? part.deeds.filter((x) => x !== at) : [...part.deeds, at]; again(); } }))), p.cards ? h('div', { class: 'b-field' }, h('span', {}, 'Salir de la cárcel'), stepper(`Cartas ${title}`, part.cards, 0, p.cards, (n) => { part.cards = n; again(); })) : null); };
    mount(body, h('div', { class: 'b-who' }, g.players.filter((p) => p.id !== ctx.id && !p.out).map((p) => h('button', { type: 'button', 'data-k': `w-${p.id}`, 'aria-pressed': String(form.to === p.id), onclick: () => { form.to = p.id; form.want = { cash: 0, deeds: [], cards: 0 }; again(); } }, avatar(p, indexOf(g, p.id)), p.name))), side('give', ctx.id, 'Das'), side('want', form.to, 'Recibes'), btn('send', 'Proponer', () => { ctx.send({ type: 'offer', ...form }); box.close(); }, 'primary', icon('send'))); });
}
function tradeView(g, ctx, trade) {
  const list = (side) => h('div', { class: 'b-chips' }, side.cash ? h('span', { class: 'b-chip money' }, cashText(side.cash)) : null, side.deeds.map((at) => chip(g, at)), side.cards ? h('span', { class: 'b-chip' }, `Salir de la cárcel ×${side.cards}`) : null, !side.cash && !side.deeds.length && !side.cards ? h('span', { class: 'b-chip none' }, 'Nada') : null); const mine = trade.to === ctx.id; const other = mine ? trade.from : trade.to;
  return h('article', { class: 'b-trade', 'data-m': `trade-${trade.id}` }, h('header', {}, avatar(g.players[indexOf(g, other)], indexOf(g, other)), h('b', {}, mine ? `${nameOf(g, ctx, trade.from)} propone` : `Esperas a ${nameOf(g, ctx, trade.to)}`)), h('div', { class: 'b-swap' }, h('span', {}, 'Recibes'), list(mine ? trade.give : trade.want), h('span', {}, 'Das'), list(mine ? trade.want : trade.give)),
    h('div', { class: 'b-acts' }, mine ? btn(`ok-${trade.id}`, 'Aceptar', () => ctx.send({ type: 'accept', id: trade.id }), 'primary', icon('check')) : null, btn(`no-${trade.id}`, mine ? 'Rechazar' : 'Retirar', () => ctx.send({ type: 'reject', id: trade.id }), '', icon('close'))));
}

export function render(el, g, ctx) {
  const st = local.get(el) || build(el); if (st.root.parentNode !== el) el.replaceChildren(st.root);
  const fresh = st.seq !== null && st.seq !== g.seq; if (st.seq !== g.seq) { st.plan = fresh ? planOf(g.events) : { list: [], total: 0 }; if (fresh) st.before = st.g.players; st.seq = g.seq; st.until = performance.now() + st.plan.total; st.hidden = null; }
  st.g = g; st.ctx = ctx; const again = () => { if (st.root.isConnected) render(el, st.g, st.ctx); }; if (fresh) play(st, g, ctx, st.plan);
  const wait = st.until - performance.now(); const busy = wait > 20; clearTimeout(st.timer); if (busy) st.timer = setTimeout(again, wait);
  const me = ctx.watch ? null : g.players.find((p) => p.id === ctx.id && !p.out); const my = me && g.turn === ctx.id && !busy; const over = g.phase === 'finished'; const jailed = me?.jail > 0; const send = (type, extra) => ctx.send({ type, ...extra });
  const canRoll = me && !busy && (g.free || (my && g.phase === 'roll')); const spot = g.offer ?? g.auction?.at ?? null;
  const describe = (at) => { const deed = g.deeds[at]; const place = g.board[at]; return [place.name, deed ? (deed.owner ? `de ${nameOf(g, ctx, deed.owner)}` : `libre, ${cashText(place.price)}`) : null, deed?.houses ? (deed.houses === 5 ? 'hotel' : `${deed.houses} casas`) : null, deed?.mortgaged ? 'hipotecada' : null].filter(Boolean).join(', '); };
  const model = { g, seq: g.seq, plan: st.plan, focus: busy ? null : spot, describe, open: (at) => openDeed(st, at), roll: canRoll ? () => send('roll') : null, draw: me && g.free ? (deck) => send('draw', { deck }) : null };
  const board = ctx.tres ? board3d(el, 'barrios', model, 'Tablero de Barrios') : st.flat.node; if (!ctx.tres) st.flat.update(model); if (st.frame.node.firstElementChild !== board) st.frame.node.replaceChildren(board); st.frame.apply();

  const shown = busy && st.before ? st.before : g.players;
  mount(st.bar, playersBar(g.players, { me: ctx.id, turn: g.turn, winner: g.winner, meta: (p, index) => h('span', { class: p.out ? 'b-out' : '' }, p.out ? 'Fuera' : cashText(shown[index]?.id === p.id ? shown[index].cash : p.cash), p.jail ? h('i', { html: draw(ICONS.carcel), 'aria-label': 'en la cárcel' }) : null) }));

  // Panel sobre la mesa: compra, subasta o final.
  let panel = null; const buying = g.phase === 'buy' && !busy; const buttons = () => h('div', { class: 'b-acts' }, btn('buy', `Comprar ${cashText(g.board[g.offer].price)}`, () => send('buy'), `primary${me.cash < g.board[g.offer].price ? ' off' : ''}`, draw(ICONS.billete)), btn('decline', g.config.auctions ? 'Subastar' : 'Pasar', () => send('decline'), '', draw(ICONS.mazo)));
  if (buying && st.hidden !== g.seq) panel = h('div', { class: 'b-pop', 'data-m': `offer-${g.offer}` }, iconButton('close', 'Ver el tablero', () => { st.hidden = g.seq; again(); }), deedCard(g, ctx, g.offer, my ? buttons() : h('p', { class: 'b-wait' }, `${nameOf(g, ctx, g.turn)} decide`)));
  if (g.phase === 'auction' && !busy) { const { at, bid, by, out } = g.auction; st.bid = Math.max(bid + 1, st.lot === at ? st.bid : bid + 10); st.lot = at; const inside = me && by !== ctx.id && !out.includes(ctx.id); const place = g.board[at]; const more = (n) => btn(`bid${n}`, `+${n}`, () => send('bid', { amount: bid + n }), `b-plus${me.cash < bid + n ? ' off' : ''}`);
    panel = h('div', { class: 'b-pop b-auction', 'data-m': `lot-${at}` }, h('header', { style: `--g:${GROUPS[place.group]}` }, h('i', { html: draw(ICONS.mazo) }), h('strong', {}, place.name), iconButton('eye', 'Ver el título', () => openDeed(st, at))), h('p', { class: 'b-high' }, by ? avatar(g.players[indexOf(g, by)], indexOf(g, by)) : null, h('b', {}, bid ? cashText(bid) : 'Sin ofertas'), h('small', {}, by ? nameOf(g, ctx, by) : `Precio ${cashText(place.price)}`)),
      inside ? h('div', { class: 'b-acts' }, more(10), more(50), more(100), btn('pass', 'Retirarme', () => send('pass'), '', icon('close'))) : h('p', { class: 'b-wait' }, by === ctx.id ? 'Llevas la oferta más alta' : out.includes(ctx.id) ? 'Te retiraste' : 'Mirando'), g.host === ctx.id && me ? iconButton('hammer', by ? `Cerrar: se la queda ${nameOf(g, ctx, by)}` : 'Cerrar sin venta', () => send('hammer'), { label: 'Cerrar subasta', html: draw(ICONS.mazo) }) : null); }
  if (over && !busy && !st.closed) panel = h('div', { class: 'b-pop b-end', 'data-m': 'end' }, iconButton('close', 'Ver el tablero', () => { st.closed = true; again(); }), h('strong', {}, g.winner ? (g.winner === ctx.id ? '¡Ganaste!' : `Ganó ${nameOf(g, ctx, g.winner)}`) : 'Fin de la partida'), h('ol', {}, [...g.players].sort((a, b) => (b.id === g.winner) - (a.id === g.winner) || b.worth - a.worth).map((p) => h('li', {}, avatar(p, indexOf(g, p.id)), h('span', {}, nameOf(g, ctx, p.id)), h('b', {}, p.out ? 'Fuera' : cashText(p.worth)))))); if (!over) st.closed = false;
  mount(st.panel, panel);

  // Acciones de este momento.
  const main = []; const debt = g.debt; const host = g.host === ctx.id;
  if (me && !busy) {
    if (debt?.from === ctx.id) main.push(h('p', { class: 'b-debt' }, h('b', {}, `Debes ${cashText(debt.amount)}`), ` a ${nameOf(g, ctx, debt.to)} · ${debt.why}`, h('meter', { min: 0, max: debt.amount, value: Math.min(me.cash, debt.amount), 'aria-label': 'Dinero reunido' }), me.cash < debt.amount && debt.can >= debt.amount ? h('small', {}, 'Toca tus títulos para vender o hipotecar') : null), me.cash >= debt.amount ? btn('settle', `Pagar ${cashText(debt.amount)}`, () => send('settle'), 'primary', draw(ICONS.billete)) : debt.can < debt.amount ? btn('broke', 'Declararme en quiebra', () => confirmAction('¿Salir de la partida?', 'leave', 'Quebrar', () => send('bankrupt')), 'b-broke', icon('leave')) : null);
    else if (canRoll) { main.push(btn('roll', jailed && !g.free ? 'Buscar dobles' : g.again ? 'Tirar otra vez' : 'Tirar', () => send('roll'), 'primary b-main', dieFace(5))); if (jailed && !g.free) { main.push(btn('bail', 'Fianza $50', () => send('bail'), me.cash < 50 ? 'off' : '', draw(ICONS.billete))); if (me.cards) main.push(btn('card', 'Usar carta', () => send('card'), '', draw(ICONS.carcel))); } }
    else if (my && g.phase === 'end') main.push(btn('end', 'Terminar turno', () => send('end'), 'primary b-main', icon('passturn')));
    else if (buying && my && st.hidden === g.seq) main.push(buttons());
  }
  if (!busy && debt && debt.from !== ctx.id) main.push(h('p', { class: 'b-wait' }, `${nameOf(g, ctx, debt.from)} junta ${cashText(debt.amount)}`));
  const trades = me ? g.trades.filter((trade) => [trade.to, trade.from].includes(ctx.id)) : []; const others = g.players.some((p) => p.id !== ctx.id && !p.out);
  mount(st.act, ...trades.map((trade) => tradeView(g, ctx, trade)), me ? h('div', { class: 'b-purse' }, h('span', { html: draw(ICONS.billete) }), h('b', {}, cashText(shown.find((p) => p.id === ctx.id)?.cash ?? me.cash)), me.cards ? h('span', { class: 'b-free', tip: 'Carta para salir de la cárcel', html: draw(ICONS.carcel) }, `×${me.cards}`) : null, g.config.rounds && !g.free ? h('small', {}, `Ronda ${Math.min(g.round, g.config.rounds)}/${g.config.rounds}`) : null) : null, main.length ? h('div', { class: 'b-now' }, main) : null, h('p', { class: 'status', role: 'status' }, busy ? '' : g.message || (g.free ? 'Mesa libre' : '')),
    toolbar(me && !over && others ? iconButton('trade', 'Proponer un trato', () => openTrade(st), { label: 'Trato', html: draw(ICONS.trato) }) : null, me && g.free ? iconButton('money', 'Pagar o cobrar', () => openMoney(st), { label: 'Dinero', html: draw(ICONS.billete) }) : null, me && g.free ? iconButton('undo', 'Deshacer', () => send('undo'), { disabled: !g.canUndo }) : null, me ? iconButton('figure', 'Elegir ficha', () => openPiece(st)) : null, host && me && !over ? iconButton('settings', 'Ajustes', () => openRules(st)) : null, iconButton('history', 'Movimientos', () => showHistory(g.log))));

  const lands = me ? g.deeds.flatMap((deed, at) => (deed?.owner === ctx.id ? [at] : [])) : [];
  mount(st.hand, ...[...Map.groupBy(lands, (at) => g.board[at].group)].sort(([a], [b]) => a - b).map(([group, list]) => { const size = g.board.filter((place) => place.group === group).length; return h('div', { class: `b-pile${list.length === size ? ' full' : ''}`, style: `--g:${GROUPS[group]}` }, list.map((at) => { const deed = g.deeds[at]; return h('button', { type: 'button', class: `b-title${deed.mortgaged ? ' mortgaged' : ''}`, 'data-k': `d-${at}`, 'data-m': `d-${at}`, 'aria-label': describe(at), onclick: () => openDeed(st, at) }, h('span', { class: 'b-band', html: deed.houses === 5 ? draw(ICONS.hotel) : deed.houses ? draw(ICONS.casa).repeat(deed.houses) : iconOf(g.board[at]) ? draw(iconOf(g.board[at])) : '' }), h('b', {}, g.board[at].name), h('small', {}, deed.mortgaged ? 'Hipoteca' : g.board[at].kind === 'servicio' ? `${g.board[at].rent[list.length - 1]} × dados` : cashText(deed.rent))); }), h('i', { class: 'b-count' }, `${list.length}/${size}`)); }));
  for (const { draw: redraw } of [...st.boxes.values()]) redraw(); if (over) for (const key of ['trade', 'money']) st.boxes.get(key)?.box.close();
}
