// Barrios: mesa, mano de títulos, subasta y tratos. Las reglas viven en games/barrios.mjs; la escena 3D en tres/barrios.js.
import { h, mount, icon, iconButton, segmented, settled, stepper, avatar, tint, dialog, confirmAction, dieFace, animalIcon } from './ui.js';
import { frameOf } from './zoom.js';
import { board3d, follows, spot3d } from './tres.js';
import { edge, hud, rule } from './marco.js';

/** Color de cada grupo: ocho de calles, estaciones y servicios. */
export const GROUPS = ['#2f8f88', '#d98a1f', '#8a5fb0', '#5d9a3a', '#d4577a', '#3b76c6', '#bf4a2b', '#2d3654', '#59656f', '#8b7a52'];
/** Trazos propios de 24×24; los usan los controles y las texturas 3D. */
export const ICONS = {
  salida: 'M4 12h13M12 6l6 6-6 6M20 4v16', carcel: 'M5 5h14v14H5zM9 5v14M12 5v14M15 5v14', descanso: 'M12 4c-5 0-7 4-5 7h10c2-3 0-7-5-7zM12 11v9M5 20h14', redada: 'M4 15h16v3H4zM6 15v-3a6 6 0 0 1 12 0v3M12 3v2M4 6l2 1M20 6l-2 1',
  azar: 'M13 3 5 14h6l-1 7 9-12h-7z', vecinos: 'M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM16 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 19c0-3 2-5 5-5 2 0 3 1 4 2 1-1 2-2 4-2 3 0 5 2 5 5', impuesto: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6',
  estacion: 'M6 4h12v12H6zM6 11h12M9 16l-3 4M15 16l3 4M9 7h6', sol: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2', agua: 'M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z', casa: 'M4 11l8-7 8 7v9H4zM10 20v-5h4v5', hotel: 'M6 21V3h12v18M9 7h2M13 7h2M9 11h2M13 11h2M10 21v-5h4v5',
  mazo: 'M14 4l6 6M12 6l6 6-3 3-6-6zM10 11l-7 7 3 3 7-7', trato: 'M3 8h13l-3-3M21 16H8l3 3', billete: 'M3 6h18v12H3zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 9v0M18 15v0',
};
export const iconOf = (place) => ICONS[place.icon] || ICONS[place.kind] || null;
const draw = (d) => `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
/** Centro de una casilla en unidades del tablero (12×12, centro en 0) y cuartos de giro de su texto. La Salida va abajo a la derecha y se avanza hacia la izquierda. */
export function spotOf(at, dx = 0, dz = 0) {
  const step = at % 10; const turns = Math.floor(at / 10) % 4; let x = (step ? 5 - step : 5.25) + dx; let z = 5.25 + dz; for (let k = 0; k < turns; k++) [x, z] = [-z, x]; return { x, z, turns };
}
/** Lugar de la ficha número n de count en su casilla. */
export const seatIn = (at, n, count) => (at % 10 === 0 && count > 1 ? spotOf(at, (n % 3 - 1) * 0.46, (Math.floor(n / 3) - 1) * 0.44 + (count < 4 ? 0.44 : count < 7 ? 0.22 : 0)) : count < 2 ? spotOf(at, 0, 0.12) : spotOf(at, n % 2 ? 0.24 : -0.24, 0.5 - Math.floor(n / 2) * (count > 4 ? 0.34 : 0.5)));
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const cashText = (n) => `$${Number(n).toLocaleString('es-MX')}`;
const TIME = { dice: 1150, jump: 600, pay: 350, card: 2700, deed: 250 };
const RIDE = { lead: 450, step: 200, most: 4500, tail: 950 }; // con la cámara detrás de la ficha: acercarse, cada casilla, tope del recorrido y regreso
/** Reparte en el tiempo lo que pasó en la última jugada. En walk, la ficha sale tras lead y camina durante go. */
function planOf(events) {
  let at = 0; const still = calm(); const ride = !still && follows();
  const list = events.map((event) => {
    const walk = event.k === 'walk'; const steps = walk ? Math.abs(event.back ? (event.from - event.to + 40) % 40 : (event.to - event.from + 40) % 40 || 40) : 0;
    const go = still ? 0 : walk ? (ride ? Math.min(RIDE.most, RIDE.step * steps) : Math.min(1900, 160 * steps + 120)) : TIME[event.k]; const lead = walk && ride ? RIDE.lead : 0;
    const ms = still ? 0 : walk && ride ? lead + go + RIDE.tail : go; const item = { ...event, steps, at, ms, go, lead, ride: walk && ride }; at += ms; return item;
  });
  return { list, total: at };
}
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

/** Carta que se voltea y dinero que viaja, encima de la mesa. */
function play(st, el, g, ctx) {
  const { list } = st.plan; if (list.some((item) => item.k === 'dice')) st.fx.querySelector('.b-flip')?.remove();
  for (const item of list) if (['card', 'pay'].includes(item.k)) st.waits.push(setTimeout(() => {
    if (!el.isConnected) return;
    if (item.k === 'card') {
      st.fx.querySelector('.b-flip')?.remove(); const card = h('button', { type: 'button', class: `b-flip ${item.deck}`, 'aria-label': `${item.text} Cerrar`, onclick: () => card.remove() }, h('span', { class: 'b-flip-in' }, h('span', { class: 'b-back', html: draw(ICONS[item.deck]) }), h('span', { class: 'b-face' }, h('i', { html: draw(ICONS[item.deck]) }), h('small', {}, item.deck === 'azar' ? 'Golpe de suerte' : 'Junta vecinal'), h('b', {}, item.text), h('small', {}, nameOf(g, ctx, item.by))))); st.fx.append(card);
      const next = list.find((other) => other.at > item.at && ['walk', 'jump'].includes(other.k)); st.waits.push(setTimeout(() => card.remove(), next ? next.at - item.at : 4800)); // si la carta mueve la ficha, deja ver el recorrido
    } else if (!calm()) {
      const spot = (id) => { const r = (id ? el.querySelector(`[data-seat="${CSS.escape(id)}"]`) : st.panel)?.getBoundingClientRect(); return r ? [r.left + r.width / 2, r.top + r.height / 2] : [innerWidth / 2, innerHeight / 2]; };
      const [[x, y], [u, v]] = [spot(item.from), spot(item.to)]; const bill = h('span', { class: 'b-bill' }, cashText(item.amount)); st.fx.append(bill); const at = (a, b, k) => `translate(${a}px, ${b}px) translate(-50%, -50%) scale(${k})`; bill.animate([{ transform: at(x, y, 0.5), opacity: 0 }, { transform: at(x, y, 1), opacity: 1, offset: 0.15 }, { transform: at((x + u) / 2, (y + v) / 2, 1.35), offset: 0.55 }, { transform: at(u, v, 1), opacity: 1, offset: 0.9 }, { transform: at(u, v, 0.5), opacity: 0 }], { duration: 1300, easing: 'ease-in-out' }).finished.then(() => bill.remove(), () => bill.remove());
    }
  }, item.at));
}

/** Diálogos vivos: se vuelven a dibujar con cada jugada. */
function live(st, key, title, draw) { st.boxes.get(key)?.box.close(); const body = h('div', { class: 'b-dialog' }); const box = dialog(title, body); box.classList.add('b-box'); st.boxes.set(key, { box, draw: () => draw(body, box) }); box.addEventListener('close', () => { if (st.boxes.get(key)?.box === box) st.boxes.delete(key); }); draw(body, box); }
/** En «Por turnos» el turno lo lleva la sala: estas jugadas esperan al tuyo. */
const waiting = (g, ctx) => Boolean(g.free && ctx.turns && ctx.turn !== ctx.id);
/** Lo que se puede hacer en una casilla; done() corre al elegir y move indica que se puede llevar la ficha ahí. */
function actsFor(st, at, done) {
    const { g, ctx } = st; const held = waiting(g, ctx) ? 'Espera tu turno' : null; const deed = g.deeds[at]; const place = g.board[at]; const me = g.players.find((p) => p.id === ctx.id && !p.out); const acts = []; const act = (key, name, label, type, why, look, extra) => { const off = ['mortgage', 'lift', 'release'].includes(type) ? why : held || why; acts.push(iconButton(key, off || label, () => { ctx.send({ type, at, ...extra }); done(type); }, { label, disabled: Boolean(off), primary: look, html: ICONS[name] ? draw(ICONS[name]) : icon(name) })); };
    const busy = g.phase === 'finished' || ctx.watch || !me;
    if (!busy && deed?.owner === ctx.id) {
      if (place.build && !deed.mortgaged) { act('build', deed.houses === 4 ? 'hotel' : 'casa', `${deed.houses === 4 ? 'Hotel' : 'Casa'} −$${place.build}`, 'build', ['auction', 'debt'].includes(g.phase) ? 'Ahora no se construye' : deed.noBuild, true); if (deed.houses) act('unbuild', 'minus', deed.houses === 5 && g.stock.houses < 4 ? (g.free ? 'Vender hotel' : 'Vender en el grupo') : `Vender +$${place.build / 2}`, 'unbuild', deed.noSell); }
      if (deed.mortgaged) act('lift', 'up', `Levantar −$${place.price / 2 + Math.ceil(place.price / 20)}`, 'lift', null, true); else if (!deed.houses) act('mortgage', 'down', `Hipotecar +$${place.price / 2}`, 'mortgage');
      if (g.free) act('release', 'undo', 'Devolver', 'release');
    }
    if (!busy && g.free) { if (deed && !deed.owner) { act('buy', 'billete', `Comprar −$${place.price}`, 'buy', null, true); act('take', 'hand', 'Tomar gratis', 'buy', null, false, { price: 0 }); } if (deed?.owner && deed.owner !== ctx.id && deed.rent) acts.push(iconButton('rent', 'Pagar alquiler', () => { ctx.send({ type: 'pay', to: deed.owner, amount: deed.rent }); done('pay'); }, { label: `Alquiler −$${deed.rent}`, primary: true, html: draw(ICONS.billete) })); if (place.amount) acts.push(iconButton('tax', 'Pagar', () => { ctx.send({ type: 'pay', to: null, amount: place.amount }); done('pay'); }, { label: `Pagar $${place.amount}`, html: draw(ICONS.billete) })); if (me.position === at && ['azar', 'vecinos'].includes(place.kind)) act('draw', place.kind, 'Tomar carta', 'draw', null, true, { deck: place.kind }); if (me.position !== at) act('move', 'figure', 'Mover mi ficha aquí', 'move', null, false, { to: at }); }
    return acts.length ? h('div', { class: 'b-acts' }, acts) : null;
}
function openDeed(st, at) { live(st, 'deed', st.g.board[at].name, (body, box) => mount(body, deedCard(st.g, st.ctx, at), actsFor(st, at, (type) => { if (type === 'move') box.close(); }))); }
function openPiece(st) { live(st, 'piece', 'Tu ficha', (body, box) => { const { g, ctx } = st; mount(body, h('div', { class: 'b-pieces' }, g.pieces.map((piece) => { const index = g.players.findIndex((p) => p.piece === piece); const mine = index >= 0 && g.players[index].id === ctx.id; return h('button', { type: 'button', 'data-k': piece, 'aria-pressed': String(mine), disabled: index >= 0 && !mine, style: index >= 0 ? tint(index) : undefined, onclick: () => { ctx.send({ type: 'piece', piece }); box.close(); } }, animalIcon(piece)); }))); }); }
const cashInput = (key, value, oninput) => h('input', { type: 'number', inputmode: 'numeric', min: 0, step: 1, value: value || '', placeholder: '0', 'data-k': key, 'aria-label': 'Cantidad', class: 'b-cash', oninput: (event) => oninput(Math.max(0, Math.floor(Number(event.target.value)) || 0)) });
function openMoney(st) { const form = { to: null, amount: 0 }; live(st, 'money', 'Dinero', (body, box) => { const { g, ctx } = st; if (form.to !== null && !g.players.some((p) => p.id === form.to && !p.out)) { box.close(); return; } const others = g.players.filter((p) => p.id !== ctx.id && !p.out); const again = () => st.boxes.get('money')?.draw(); const go = (type) => { if (form.amount) { ctx.send(type === 'pay' ? { type, to: form.to, amount: form.amount } : { type, amount: form.amount }); box.close(); } };
  mount(body, h('div', { class: 'b-who' }, h('button', { type: 'button', 'data-k': 'w-bank', 'aria-pressed': String(form.to === null), onclick: () => { form.to = null; again(); } }, h('span', { class: 'b-bank', html: draw(ICONS.billete) }), 'Banco'), others.map((p) => h('button', { type: 'button', 'data-k': `w-${p.id}`, 'aria-pressed': String(form.to === p.id), onclick: () => { form.to = p.id; again(); } }, avatar(p, indexOf(g, p.id)), p.name))), cashInput('amount', form.amount, (n) => { form.amount = n; }), h('div', { class: 'b-acts' }, btn('pay', 'Pagar', () => go('pay'), 'primary', icon('up')), form.to === null ? btn('collect', 'Cobrar', () => go('collect'), '', icon('down')) : null)); }); }
const chip = (g, at, props = {}) => h(props.onclick ? 'button' : 'span', { type: props.onclick ? 'button' : undefined, class: 'b-chip', style: `--g:${GROUPS[g.board[at].group]}`, ...props }, g.board[at].name, g.deeds[at].mortgaged ? h('i', { html: icon('down'), 'aria-label': 'hipotecada' }) : null);
function openTrade(st, to) {
  const first = st.g.players.find((p) => (to ? p.id === to : p.id !== st.ctx.id) && !p.out); if (!first) return; const form = { to: first.id, give: { cash: 0, deeds: [], cards: 0 }, want: { cash: 0, deeds: [], cards: 0 } };
  live(st, 'trade', 'Trato', (body, box) => { const { g, ctx } = st; if (!g.players.some((p) => p.id === form.to && !p.out)) { box.close(); return; } const again = () => st.boxes.get('trade')?.draw();
    const side = (key, id, title) => { const part = form[key]; const p = g.players.find((x) => x.id === id); const lands = g.deeds.flatMap((deed, at) => (deed?.owner === id && !(g.free ? deed.houses : g.board.some((place, index) => place.group === g.board[at].group && g.deeds[index].houses)) ? [at] : [])); part.deeds = part.deeds.filter((at) => lands.includes(at)); part.cards = Math.min(part.cards, p.cards);
      return h('fieldset', {}, h('legend', {}, title), h('label', { class: 'b-field' }, h('span', { html: draw(ICONS.billete) }), cashInput(`c-${key}`, part.cash, (n) => { part.cash = n; }), h('small', {}, `de ${cashText(p.cash)}`)), h('div', { class: 'b-chips' }, lands.map((at) => chip(g, at, { 'data-k': `${key}-${at}`, 'aria-pressed': String(part.deeds.includes(at)), onclick: () => { part.deeds = part.deeds.includes(at) ? part.deeds.filter((x) => x !== at) : [...part.deeds, at]; again(); } }))), p.cards ? h('div', { class: 'b-field' }, h('span', {}, 'Salir de la cárcel'), stepper(`Cartas ${title}`, part.cards, 0, p.cards, (n) => { part.cards = n; again(); })) : null); };
    mount(body, h('div', { class: 'b-who' }, g.players.filter((p) => p.id !== ctx.id && !p.out).map((p) => h('button', { type: 'button', 'data-k': `w-${p.id}`, 'aria-pressed': String(form.to === p.id), onclick: () => { form.to = p.id; form.want = { cash: 0, deeds: [], cards: 0 }; again(); } }, avatar(p, indexOf(g, p.id)), p.name))), side('give', ctx.id, 'Das'), side('want', form.to, 'Recibes'), btn('send', 'Proponer', () => { ctx.send({ type: 'offer', ...form }); box.close(); }, 'primary', icon('send'))); });
}
function tradeView(g, ctx, trade) {
  const list = (side) => h('div', { class: 'b-chips' }, side.cash ? h('span', { class: 'b-chip money' }, cashText(side.cash)) : null, side.deeds.map((at) => chip(g, at)), side.cards ? h('span', { class: 'b-chip' }, `Salir de la cárcel ×${side.cards}`) : null, !side.cash && !side.deeds.length && !side.cards ? h('span', { class: 'b-chip none' }, 'Nada') : null); const mine = trade.to === ctx.id; const other = mine ? trade.from : trade.to;
  return h('article', { class: 'b-trade', 'data-m': `trade-${trade.id}` }, h('header', {}, avatar(g.players[indexOf(g, other)], indexOf(g, other)), h('b', {}, mine ? `${nameOf(g, ctx, trade.from)} propone` : `Esperas a ${nameOf(g, ctx, trade.to)}`)), h('div', { class: 'b-swap' }, h('span', {}, 'Recibes'), list(mine ? trade.give : trade.want), h('span', {}, 'Das'), list(mine ? trade.want : trade.give)),
    h('div', { class: 'b-acts' }, mine ? btn(`ok-${trade.id}`, 'Aceptar', () => ctx.send({ type: 'accept', id: trade.id }), 'primary', icon('check')) : null, btn(`no-${trade.id}`, mine ? 'Rechazar' : 'Retirar', () => ctx.send({ type: 'reject', id: trade.id }), '', icon('close'))));
}

const pieceEdge = (piece, run) => { const node = edge('figure', 'Elegir ficha', run); node.querySelector('.ico').replaceWith(animalIcon(piece)); return node; };
const tradesOf = (g, ctx) => g.trades.filter((trade) => [trade.to, trade.from].includes(ctx.id));
function openDeals(st) { live(st, 'deals', 'Tratos', (body, box) => { const list = tradesOf(st.g, st.ctx); if (!list.length) { box.close(); return; } mount(body, ...list.map((trade) => tradeView(st.g, st.ctx, trade)), btn('new', 'Proponer otro', () => { box.close(); openTrade(st); }, '', draw(ICONS.trato))); }); }
const LOW = matchMedia('(max-height: 480px)'); // teléfono acostado: el último suceso va arriba y deja el alto al tablero
const ROUNDS = [[0, 'Al quebrar'], [15, '15 rondas'], [30, '30 rondas']];
function rulesOf(g, can, set) {
  const { cash, rounds, auctions } = g.config;
  return [rounds && !g.free ? rule('Ronda', `${Math.min(g.round, rounds)} de ${rounds}`) : null,
    rule('Dinero inicial', can && !g.started ? stepper('Dinero inicial', cash, 500, 5000, (value) => set({ cash: value }), 250) : cashText(cash)),
    rule('Termina', can ? segmented('Termina', ROUNDS.map(([value, label]) => ({ value, label, tip: value ? 'Gana el mayor patrimonio' : 'Gana la última persona en pie', html: ' ' })), rounds, (value) => set({ rounds: value })) : rounds ? `${rounds} rondas` : 'Al quebrar'),
    rule('Subastas', can ? segmented('Subastas', [{ value: true, label: 'Sí', tip: 'Lo que no se compra se subasta', html: ' ' }, { value: false, label: 'No', tip: 'Lo que no se compra se queda en el banco', html: ' ' }], auctions, (value) => set({ auctions: value })) : auctions ? 'Sí' : 'No')];
}
/** Propiedades de quien mira, en montones por color. */
function handOf(st, lands, describe) {
  const { g } = st; if (!lands.length) return null;
  return h('div', { class: 'b-hand', role: 'group', 'aria-label': 'Tus propiedades' }, [...Map.groupBy(lands, (at) => g.board[at].group)].sort(([a], [b]) => a - b).map(([group, list]) => {
    const size = g.board.filter((place) => place.group === group).length;
    return h('div', { class: `b-pile${list.length === size ? ' full' : ''}`, style: `--g:${GROUPS[group]}` }, list.map((at) => { const deed = g.deeds[at]; const place = g.board[at];
      return h('button', { type: 'button', class: `b-title${deed.mortgaged ? ' mortgaged' : ''}`, 'data-k': `d-${at}`, 'data-m': `d-${at}`, 'aria-label': describe(at), onclick: () => openDeed(st, at) }, h('span', { class: 'b-band', html: deed.houses === 5 ? draw(ICONS.hotel) : deed.houses ? draw(ICONS.casa).repeat(deed.houses) : iconOf(place) ? draw(iconOf(place)) : '' }, deed.houses || iconOf(place) ? null : h('i', {}, `${list.length}/${size}`)), h('b', {}, place.name), h('small', {}, deed.mortgaged ? 'Hipoteca' : place.kind === 'servicio' ? `${place.rent[list.length - 1]}× dados` : cashText(deed.rent))); }));
  }));
}

export function render(el, g, ctx) {
  let st = local.get(el); if (!st) { st = { seq: null, until: 0, plan: { list: [], total: 0 }, hidden: null, landed: null, seen: new Set(), waits: [], boxes: new Map(), fx: h('div', { class: 'b-fx' }), panel: h('div', { class: 'b-panel' }) }; local.set(el, st); el.after(st.panel, st.fx); new ResizeObserver(() => { st.place?.(); if (st.low !== undefined && st.low !== LOW.matches) st.again(); }).observe(el); }
  const now = performance.now(); const fresh = st.seq !== null && g.seq > st.seq; const back = st.seq !== null && g.seq < st.seq; // al reiniciar el turno la cuenta retrocede: nada se anima
  if (back) { st.waits.splice(0).forEach(clearTimeout); st.fx.replaceChildren(); Object.assign(st, { until: 0, landed: null, plan: { list: [], total: 0 } }); }
  const own = (item) => item.id === ctx.id;
  if (fresh) { if (st.until <= now) Object.assign(st, { before: st.g.players, faces: st.g.dice, own: false }); st.plan = planOf(g.events); st.own ||= st.plan.list.some(own); st.until = Math.max(st.until, now + st.plan.total); }
  if (st.seq !== g.seq) st.hidden = null; Object.assign(st, { seq: g.seq, g, ctx });
  const again = st.again = () => settled('barrios', () => { if (el.isConnected) render(el, st.g, st.ctx); }); if (fresh) play(st, el, g, ctx);
  const wait = st.until - now; const moving = wait > 20; clearTimeout(st.timer); if (moving) st.timer = setTimeout(again, wait);
  const busy = moving && (!g.free || st.own); // en libre, lo que hace otra persona no te detiene
  const ended = g.phase === 'finished'; const over = ended && !busy; if (!ended) st.closed = false; const me = ctx.watch ? null : g.players.find((p) => p.id === ctx.id && !p.out); const my = me && g.turn === ctx.id && !busy; const jailed = me?.jail > 0 && !g.free; const host = g.host === ctx.id;
  const send = (type, extra) => ctx.send({ type, ...extra }); const held = waiting(g, ctx); const canRoll = Boolean(me && !busy && !ended && (g.free ? !held : my && g.phase === 'roll')); const { debt } = g;
  const describe = (at) => { const deed = g.deeds[at]; const place = g.board[at]; return [place.name, deed ? (deed.owner ? `de ${nameOf(g, ctx, deed.owner)}` : `libre, ${cashText(place.price)}`) : null, deed?.houses ? (deed.houses === 5 ? 'hotel' : `${deed.houses} casas`) : null, deed?.mortgaged ? 'hipotecada' : null].filter(Boolean).join(', '); };
  st.place = () => { const [x, y] = spot3d(0, 0, 0) || [0.5, 0.45]; for (const node of [st.panel, st.fx]) { node.style.setProperty('--x', `${x * 100}%`); node.style.setProperty('--y', `${y * 100}%`); } };
  const frame = st.frame ||= frameOf(el);
  frame.show(board3d(el, 'barrios', { g, seq: g.seq, plan: st.plan, focus: busy ? null : g.offer ?? g.auction?.at ?? null, describe, open: (at) => openDeed(st, at), roll: canRoll ? () => send('roll') : null, draw: me && g.free && !held && !ended ? (deck) => send('draw', { deck }) : null, ready: () => st.place() }, 'Tablero de Barrios'));

  // Casilla donde caíste en libre: lo que se puede hacer queda sobre la mesa hasta cerrarlo, jugar en ella o moverte.
  if (fresh && st.plan.list.some((item) => own(item) && ['walk', 'jump'].includes(item.k))) st.landed = me?.position;
  if (!g.free || held || me?.position !== st.landed) st.landed = null;

  // Panel sobre la plaza: lo que toca decidir, sin tapar las calles.
  const lot = (at, close, ...rest) => h('div', { class: 'b-pop', 'data-m': `lot-${at}`, style: `--g:${GROUPS[g.board[at].group] || '#6b5b45'}` }, h('header', {}, iconOf(g.board[at]) ? h('i', { html: draw(iconOf(g.board[at])) }) : null, h('strong', {}, g.board[at].name), g.deeds[at] ? iconButton('eye', 'Ver el título', () => openDeed(st, at)) : null, close ? iconButton('close', 'Ver el tablero', () => { close(); again(); }) : null), ...rest);
  const trades = me ? tradesOf(g, ctx) : []; const asked = trades.filter((trade) => trade.to === ctx.id); const offered = asked.find((trade) => !st.seen.has(trade.id));
  const buying = my && g.phase === 'buy'; const price = buying ? g.board[g.offer].price : 0; const passText = g.config.auctions ? 'Subastar' : 'Pasar'; const here = g.board[st.landed]; const acts = here && !busy && !ended ? actsFor(st, st.landed, () => { st.landed = null; }) : null; let panel = null;
  if (buying && st.hidden !== g.seq) panel = lot(g.offer, () => { st.hidden = g.seq; }, h('p', { class: 'b-high' }, h('b', {}, cashText(price)), h('small', {}, `Alquiler ${g.board[g.offer].kind === 'servicio' ? `${g.board[g.offer].rent[0]} × dados` : cashText(g.board[g.offer].rent[0])}`)), h('div', { class: 'b-acts' }, btn('buy', 'Comprar', () => send('buy'), `primary${me.cash < price ? ' off' : ''}`, draw(ICONS.billete)), btn('decline', passText, () => send('decline'), '', draw(ICONS.mazo))));
  else if (g.phase === 'auction' && !busy) {
    const { at, bid, by, out } = g.auction; const inside = me && by !== ctx.id && !out.includes(ctx.id); const more = (n) => btn(`bid${n}`, `+${n}`, () => send('bid', { amount: bid + n }), `b-plus${me.cash < bid + n ? ' off' : ''}`);
    panel = lot(at, null, h('p', { class: 'b-high' }, by ? avatar(g.players[indexOf(g, by)], indexOf(g, by)) : null, h('b', {}, bid ? cashText(bid) : 'Sin ofertas'), h('small', {}, by ? nameOf(g, ctx, by) : `Precio ${cashText(g.board[at].price)}`)),
      inside ? h('div', { class: 'b-acts' }, [1, 10, 50, 100].filter((n) => n === 1 || me.cash >= bid + n).map(more)) : h('p', { class: 'b-wait' }, by === ctx.id ? 'Llevas la oferta más alta' : out.includes(ctx.id) ? 'Te retiraste' : 'Mirando'),
      h('div', { class: 'b-acts' }, inside && me.cash > bid + 1 ? btn('bidall', `Todo ${cashText(me.cash)}`, () => confirmAction('¿Ofrecer todo tu dinero?', 'check', `Ofrecer ${cashText(me.cash)}`, () => send('bid', { amount: me.cash })), 'b-plus') : null, inside ? btn('pass', 'Retirarme', () => send('pass'), '', icon('close')) : null, host && me ? iconButton('hammer', by ? `Cerrar: se la queda ${nameOf(g, ctx, by)}` : 'Cerrar sin venta', () => send('hammer'), { html: draw(ICONS.mazo) }) : null));
  } else if (me && !busy && debt?.from === ctx.id) panel = h('div', { class: 'b-pop', 'data-m': 'debt' }, h('div', { class: 'b-debt' }, h('b', {}, `Debes ${cashText(debt.amount)}`), h('span', {}, `${debt.to ? `a ${nameOf(g, ctx, debt.to)}` : 'al banco'} · ${debt.why}`), h('meter', { min: 0, max: debt.amount, value: Math.min(me.cash, debt.amount), 'aria-label': 'Dinero reunido' }), me.cash < debt.amount && debt.can >= debt.amount ? h('small', {}, 'Vende o hipoteca en tus propiedades') : null),
    me.cash >= debt.amount ? h('div', { class: 'b-acts' }, btn('settle', `Pagar ${cashText(debt.amount)}`, () => send('settle'), 'primary', draw(ICONS.billete))) : debt.can < debt.amount ? h('div', { class: 'b-acts' }, btn('broke', 'Declararme en quiebra', () => confirmAction('¿Salir de la partida?', 'leave', 'Quebrar', () => send('bankrupt')), 'b-broke', icon('leave'))) : null);
  else if (acts) panel = lot(st.landed, () => { st.landed = null; }, acts);
  else if (offered && !busy && !ended) panel = h('div', { class: 'b-pop', 'data-m': `ask-${offered.id}` }, iconButton('close', 'Verlo después', () => { st.seen.add(offered.id); again(); }), tradeView(g, ctx, offered));

  const before = busy && st.before ? new Map(st.before.map((p) => [p.id, p])) : null; const faces = (busy ? st.faces : g.dice) || [5, 3]; if (!busy) st.said = g.message;
  const others = g.players.some((p) => p.id !== ctx.id && !p.out); const lands = (id) => g.deeds.flatMap((deed, at) => (deed?.owner === id ? [at] : [])); const ending = Boolean(my && g.phase === 'end'); const bailing = jailed && canRoll;
  const rollTip = bailing ? 'Buscar dobles' : g.again && canRoll ? 'Tirar otra vez' : 'Tirar dados';
  const turn = ended || busy ? null : ctx.watch ? 'Miras; juegas en la siguiente ronda' : debt && debt.from !== ctx.id ? `${nameOf(g, ctx, debt.from)} junta ${cashText(debt.amount)}` : debt || g.phase === 'auction' ? null : g.phase === 'buy' && !my ? `${nameOf(g, ctx, g.turn)} decide` : bailing ? 'Estás en la cárcel' : my || (g.free && ctx.turns && !held) ? 'Te toca' : null;
  const say = [turn, st.said].filter(Boolean).join(' · '); st.low = LOW.matches; if (!busy && (panel || ended)) st.fx.querySelector('.b-flip')?.remove();
  hud(el, ctx, { frame, players: g.players, winner: g.winner, turn: ended ? null : debt?.from, chase: true, handName: 'propiedades',
    note: st.low ? say || '' : '',
    count: (p) => h('span', { class: 'tally' }, h('b', { class: p.out ? 'home' : undefined }, p.out ? 'Fuera' : cashText(before?.get(p.id)?.cash ?? p.cash))),
    badge: (p) => (p.jail ? h('i', { class: 'b-jail', html: draw(ICONS.carcel), role: 'img', 'aria-label': 'En la cárcel' }) : null),
    detail: (p) => [p.out ? null : rule('Patrimonio', cashText(p.worth)), p.jail ? rule('En la cárcel', `Intento ${Math.min(3, p.jail)} de 3`) : null, p.cards ? rule('Cartas para salir de la cárcel', String(p.cards)) : null, h('div', { class: 'b-chips' }, lands(p.id).map((at) => chip(g, at, { 'data-k': `own-${at}`, onclick: () => openDeed(st, at) }))),
      me && !ended && !p.out && p.id !== ctx.id ? btn('deal', 'Proponer trato', () => openTrade(st, p.id), '', draw(ICONS.trato)) : null],
    rules: () => rulesOf(g, me && host && !ended, (config) => send('config', { config })), history: () => g.log,
    over: over && !st.closed ? [h('h2', {}, g.winner ? (g.winner === ctx.id ? '¡Ganaste!' : `Ganó ${nameOf(g, ctx, g.winner)}`) : 'Fin de la partida'), h('ol', { class: 'b-end' }, [...g.players].sort((a, b) => (b.id === g.winner) - (a.id === g.winner) || b.worth - a.worth).map((p) => h('li', {}, avatar(p, indexOf(g, p.id)), h('span', {}, nameOf(g, ctx, p.id)), h('b', {}, p.out ? 'Fuera' : cashText(p.worth))))),
      h('div', { class: 'b-acts' }, ctx.room.restart ? iconButton('restart', 'Otra partida', () => send('restart'), { primary: true, label: 'Otra partida' }) : null, iconButton('eye', 'Ver el tablero', () => { st.closed = true; again(); }, { label: 'Tablero' }))] : null,
    left: me ? [others && !ended ? edge('trade', 'Tratos', () => (trades.length ? openDeals(st) : openTrade(st)), { html: draw(ICONS.trato), badge: asked.length || null }) : null, pieceEdge(me.piece, () => openPiece(st))] : null,
    call: say && !st.low ? h('p', { class: 'b-say', role: 'status' }, say) : null, hand: me ? handOf(st, lands(ctx.id), describe) : null,
    center: ended ? null : h('button', { type: 'button', class: `die b-roll${canRoll ? ' can' : ''}`, 'data-k': 'roll', tip: rollTip, html: faces.map(dieFace).join(''), 'aria-disabled': canRoll ? undefined : 'true', onclick: () => canRoll && send('roll') }),
    right: ended ? (over && st.closed ? edge('flag', 'Ver el resultado', () => { st.closed = false; again(); }) : null) : !me ? null : g.free
      ? [edge('money', 'Pagar o cobrar', () => openMoney(st), { html: draw(ICONS.billete) }), edge('undo', 'Deshacer', () => send('undo'), { disabled: !g.canUndo || held })]
      : [me.cards ? edge('card', bailing ? 'Usar tu carta y salir de la cárcel' : 'Tienes carta para salir de la cárcel', () => send('card'), { html: draw(ICONS.carcel), badge: me.cards, disabled: !bailing }) : null, bailing ? edge('bail', 'Pagar fianza de $50', () => send('bail'), { html: draw(ICONS.billete), badge: '$50', disabled: me.cash < 50 }) : null,
        ...(buying && !panel ? [edge('decline', passText, () => send('decline'), { html: draw(ICONS.mazo) }), edge('buy', `Comprar por ${cashText(price)}`, () => send('buy'), { html: draw(ICONS.billete), primary: me.cash >= price, disabled: me.cash < price })] : [edge('passturn', 'Terminar turno', () => send('end'), { primary: ending, disabled: !ending })])] });
  mount(st.panel, panel); st.place();
  for (const [key, { box, draw: redraw }] of [...st.boxes]) if ((['trade', 'money', 'deals'].includes(key) && (ended || !me)) || (key === 'piece' && !me)) box.close(); else redraw();
}
