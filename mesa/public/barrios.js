import { h, iconButton, mount, playersBar, status, toolbar } from './ui.js';
import { dieFace } from './ui.js';
const local = new WeakMap();
const money = (n) => `${Number(n || 0).toLocaleString('es-MX')} ¤`;
export function render(el, g, ctx) {
  const st = local.get(el) || { steps: 1, amount: '', to: 'bank' }; local.set(el, st);
  const me = g.me; const mine = new Set(g.properties.filter((p) => p.owner === ctx.id).map((p) => p.id));
  const redraw = () => render(el, g, ctx);
  const send = (action) => { ctx.send(action); };
  const board = h('div', { class: 'barrios-board', role: 'group', 'aria-label': 'Mapa de Monopoly' }, g.board.map((spot) => {
    const prop = g.properties.find((p) => p.at === spot.at); const occupants = g.players.filter((p) => p.position === spot.at); const owner = prop?.owner ? g.players.find((p) => p.id === prop.owner) : null;
    return h('article', { class: `b-spot${spot.special ? ' special' : ''}${prop?.owner === ctx.id ? ' mine' : ''}`, 'data-at': spot.at },
      h('small', {}, String(spot.at + 1).padStart(2, '0')), h('strong', {}, spot.name), prop ? h('span', { class: 'b-price' }, money(prop.price)) : h('span', { class: 'b-special' }, spot.label),
      prop ? h('span', { class: 'b-owner', style: owner ? `--owner:${g.players.findIndex((p) => p.id === owner.id)}` : undefined }, owner ? `Dueño: ${owner.id === ctx.id ? 'Tú' : owner.name}` : 'Disponible') : null,
      h('div', { class: 'b-pawns' }, occupants.map((p) => h('span', { style: `--p:var(--p${g.players.findIndex(x=>x.id===p.id)})`, class: `b-pawn p${g.players.findIndex((x) => x.id === p.id)}`, title: p.name, 'aria-label': p.name }, p.id === ctx.id ? '●' : '•'))));
  }));
  const selected = g.pending?.by === ctx.id; const current = g.properties.find((p) => p.at === me?.position); const canBuy = current && !current.owner && me?.cash >= current.price;
  if (g.pending && st.pending !== g.message) { st.steps = g.pending.steps; st.pending = g.message; }
  if (!g.pending) st.pending = null;
  const owned = g.properties.filter((p) => mine.has(p.id));
  const controls = ctx.watch ? null : h('section', { class: 'barrios-controls', 'aria-label': 'Acciones' },
    h('div', { class: 'b-dice' }, h('span', { class: 'b-die', html: dieFace(g.dice?.values?.[0] || 5) }), h('span', { class: 'b-die', html: dieFace(g.dice?.values?.[1] || 5) })),
    h('button', { type: 'button', class: 'btn primary', 'data-k': 'roll', onclick: () => send({ type: 'roll' }) }, 'Tirar dados'),
    h('label', { class: 'b-field' }, 'Avanzar', h('input', { type: 'number', min: 1, max: g.board.length, value: st.steps, 'data-k': 'steps', oninput: (e) => { st.steps = Number(e.target.value); } }), h('button', { type: 'button', class: 'btn primary', onclick: () => send({ type: 'move', steps: st.steps }) }, 'Mover')),
    canBuy ? h('button', { type: 'button', class: 'btn', onclick: () => send({ type: 'buy', propertyId: current.id }) }, `Comprar ${current.name} · ${money(current.price)}`) : null,
    owned.length ? h('div', { class: 'b-owned' }, h('b', {}, 'Tus barrios'), owned.map((p) => h('button', { type: 'button', class: 'btn small', onclick: () => send({ type: 'build', propertyId: p.id }), 'aria-label': `Construir en ${p.name}` }, `＋ ${p.name} (${p.buildings}/4)`))) : null,
    h('div', { class: 'b-pay' }, h('input', { type: 'number', min: 1, placeholder: 'Importe', value: st.amount, 'data-k': 'amount', oninput: (e) => { st.amount = e.target.value; } }), h('select', { 'data-k': 'to', onchange: (e) => { st.to = e.target.value; } }, h('option', { value: 'bank' }, 'Banco'), ...g.players.filter((p) => p.id !== ctx.id).map((p) => h('option', { value: p.id, selected: p.id === st.to ? 'selected' : undefined }, p.name))), h('button', { type: 'button', class: 'btn', onclick: () => Number(st.amount) > 0 && send({ type: 'pay', to: st.to, amount: Number(st.amount) }) }, 'Pagar')),
    toolbar(iconButton('undo', 'Deshacer última acción', () => send({ type: 'undo' }), { disabled: !g.canUndo }), null),
  );
  const props = h('section', { class: 'barrios-properties' }, h('h3', {}, 'Propiedades'), ...g.properties.map((p) => h('div', { class: `b-row${p.owner === ctx.id ? ' mine' : ''}` }, h('span', {}, p.name), h('span', {}, p.owner ? (p.owner === ctx.id ? 'Tú' : g.players.find((x) => x.id === p.owner)?.name || '?') : 'Banco'), h('span', {}, `Alq. ${money(p.rent + p.buildings * p.buildCost)}`), p.owner === ctx.id && !ctx.watch ? h('button', { type: 'button', class: 'btn small', onclick: () => send({ type: 'sell', propertyId: p.id }) }, 'Vender') : null)));
  mount(el, h('header', { class: 'barrios-head' }, h('div', {}, h('h2', {}, 'Monopoly'), status(g.message)), h('span', { class: 'b-bank' }, `Banco: ${money(g.bank)}`)), playersBar(g.players, { me: ctx.id, meta: (p) => { const item = g.players.find((x) => x.id === p.id); return item ? money(item.cash) : ''; } }), controls, board, props, h('details', { class: 'barrios-help' }, h('summary', {}, 'Ayuda breve'), h('p', {}, 'Tira dos dados, elige manualmente cuántas casillas avanzas y compra barrios libres. Los alquileres se cobran al caer. Construye hasta cuatro edificios, vende o paga a cualquier persona o al banco. No hay turnos obligatorios.')));
}
