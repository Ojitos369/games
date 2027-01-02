// Catán: la isla 3D a pantalla completa, los recursos en la mano y las acciones en las orillas.
// El motor dice qué lugares valen (g.spots); aquí se eligen tocando la isla.
import { avatar, dialog, dieFace, h, icon, iconButton, mount, stepper, tint } from './ui.js';
import { ART, COST, DEV, LAND, RES, TONE, islandMap } from './tres/islas-mapa.js';
import { board3d } from './tres.js';
import { frameOf } from './zoom.js';
import { sortable } from './arrastre.js';
import { edge, hud, rule, toggle } from './marco.js';

const local = new WeakMap();
const PIECE = { road: 'Camino', town: 'Pueblo', city: 'Ciudad', dev: 'Carta' };
const AID = { knight: 'Mueve al ladrón y roba una carta', point: 'Vale un punto; se cuenta sola', roads: 'Pon dos caminos gratis', plenty: 'Toma dos recursos del banco', monopoly: 'Todos te dan el recurso que elijas' };
const cap = (text) => text[0].toUpperCase() + text.slice(1);
const draw = (shapes, size = 24) => `<svg viewBox="0 0 ${size} ${size}" aria-hidden="true">${shapes}</svg>`;
const inkline = (shapes) => `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${shapes}</svg>`;
const art = (r) => draw(ART[r].map(([color, path]) => `<path fill="${color}" d="${path}"/>`).join(''));
const MARKS = {
  road: '<path d="M3.500 17.500 18 5l3 3.500L6.500 21z"/>', town: '<path d="M4 21V11l8-7 8 7v10z"/>', city: '<path d="M2 21V8.500L7.500 3 13 8.500V12h9v9z"/>', dev: '<rect x="5" y="2.500" width="14" height="19" rx="2.500"/><path class="isl-star" d="m12 7 1.500 3.200 3.500.4-2.600 2.400.7 3.500-3.100-1.700-3.100 1.700.7-3.500L7 10.600l3.500-.4z"/>',
  knight: '<path d="M12 2.500 20 5v6c0 5-3.300 8.700-8 10.500C7.300 19.700 4 16 4 11V5z"/><path class="isl-star" d="M11 6.500h2V10h3.500v2H13v5h-2v-5H7.500v-2H11z"/>', robber: '<circle cx="12" cy="6.500" r="4"/><path d="M8.500 10.500h7L18 21H6z"/>', point: '<path d="m12 2.500 2.900 6 6.600.9-4.800 4.600 1.200 6.500L12 17.400l-5.900 3.100 1.200-6.500L2.500 9.400l6.600-.9z"/>',
  roads: '<path d="M2.500 12 13 3l2.500 3L5 15z"/><path d="M8.500 18 19 9l2.500 3L11 21z"/>', plenty: '<path d="M4 10h16l-2 11H6z"/><path d="M8 8a4 4 0 0 1 8 0h-2a2 2 0 0 0-4 0z"/><circle class="isl-star" cx="12" cy="15.500" r="2.600"/>', monopoly: '<path d="M3 8l4.500 4L12 4l4.500 8L21 8l-2 12H5z"/>', cards: '<rect x="3" y="5" width="11" height="15" rx="2"/><path d="M16 4.500 20.500 6 17 19z"/>',
};
const mark = (name) => draw(`<g fill="currentColor">${MARKS[name]}</g>`);
const swap = inkline('<path d="M4 8h14m-4-4 4 4-4 4M20 16H6m4-4-4 4 4 4"/>');
const hammer = inkline('<path d="M13 7 5 15l4 4 8-8M11 5l8 8 2-3-7-7z"/>');
const total = (cards) => RES.reduce((sum, r) => sum + (cards[r] || 0), 0);
const only = (cards) => Object.fromEntries(Object.entries(cards).filter(([, n]) => n));
const covers = (cards, cost) => Object.entries(cost).every(([r, n]) => cards[r] >= n);
const bits = (cards, cls = 'isl-bits') => h('span', { class: cls, 'aria-label': Object.entries(cards).filter(([, n]) => n).map(([r, n]) => `${n} de ${r}`).join(', ') }, RES.filter((r) => cards[r]).map((r) => h('span', { class: 'isl-bit' }, h('i', { html: art(r) }), h('b', {}, String(cards[r])))));
const button = (key, cls, tip, run, html, text, off) => h('button', { type: 'button', class: `isl-btn ${cls}`, 'data-k': key, tip, html, 'aria-disabled': off ? 'true' : undefined, onclick: off ? undefined : run }, text ? h('span', {}, text) : null);

// --- Cartas que viajan ---
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
function fly(from, to, r, delay) {
  if (!from || !to || document.hidden || document.querySelectorAll('.isl-fly').length > 24) return; const node = h('div', { class: 'isl-fly', style: `--c:${r ? TONE[r] : '#7b4fa3'}`, 'aria-hidden': 'true', html: r ? art(r) : mark('cards') }); document.body.append(node); const at = ([x, y], scale) => `translate(${x - 17}px, ${y - 23}px) scale(${scale})`;
  const done = node.animate([{ transform: at(from, 0.3), opacity: 0 }, { transform: at([from[0], from[1] - 22], 1.15), opacity: 1, offset: 0.25 }, { transform: at([from[0], from[1] - 22], 1.1), opacity: 1, offset: 0.4 }, { transform: at(to, 0.55), opacity: 0.9 }], { duration: 950, delay, easing: 'cubic-bezier(.4,.1,.3,1)', fill: 'both' }); done.onfinish = done.oncancel = () => node.remove();
}
function replay(el, st, g, me) {
  const fresh = st.tick !== undefined && g.tick > st.tick; st.tick = g.tick; if (!fresh || calm()) return;
  const middle = (node) => { if (!node) return null; const r = node.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  const seat = (id, r) => middle((id === me && r && el.querySelector(`[data-res="${r}"]`)) || el.querySelector(`[data-seat="${id}"]`)); const bank = middle(st.frame.node); let wait = g.events.some((event) => event.type === 'roll') ? 850 : 0;
  const pile = (cards, from, to) => { for (const [r, n] of Object.entries(cards)) for (let i = 0; i < Math.min(n, 4); i++) { fly(from(r), to(r), r, wait); wait += 70; } };
  for (const event of g.events) {
    if (event.type === 'gain') for (const { hex, id, r, n } of event.gains) for (let i = 0; i < n; i++) { fly(st.link.at?.(hex), seat(id, r), r, wait); wait += 90; }
    if (event.type === 'pay') pile(event.cards, (r) => seat(event.id, r), () => bank); if (event.type === 'take') pile(event.cards, () => bank, (r) => seat(event.id, r)); if (event.type === 'move') pile(event.cards, (r) => seat(event.from, r), (r) => seat(event.to, r));
    if (event.type === 'steal') fly(seat(event.from, event.r), seat(event.to, event.r), event.r, wait + 500); if (event.type === 'buy') fly(bank, seat(event.id), null, wait);
  }
}

// --- Diálogos ---
/** Fila de recursos que se tocan para sumar; el menos quita. cards se modifica y redraw repinta. */
const picker = (title, cards, limit, note, redraw) => h('section', { class: 'isl-pick', 'aria-label': title }, h('h3', {}, title), h('div', { class: 'isl-five' }, RES.map((r) => h('div', { class: 'isl-choice' },
  h('button', { type: 'button', class: `isl-card${cards[r] ? ' on' : ''}`, style: `--c:${TONE[r]}`, 'data-k': `${title}+${r}`, 'aria-label': `${title}: añadir ${r}`, 'aria-disabled': cards[r] >= limit(r) ? 'true' : undefined, onclick: () => { if (cards[r] < limit(r)) { cards[r] += 1; redraw(); } } }, h('i', { html: art(r) }), h('b', {}, String(cards[r]))),
  note ? h('small', {}, note(r)) : null, h('button', { type: 'button', class: 'isl-less', html: icon('minus'), 'data-k': `${title}-${r}`, 'aria-label': `${title}: quitar ${r}`, 'aria-disabled': cards[r] ? undefined : 'true', onclick: () => { if (cards[r]) { cards[r] -= 1; redraw(); } } })))));
const zero = () => Object.fromEntries(RES.map((r) => [r, 0]));
/** Libre «Por turnos»: le toca a otra persona en la sala. */
const waits = (g, ctx) => g.free && ctx.turns && Boolean(ctx.turn) && ctx.turn !== ctx.id;
function trade(g, ctx) {
  const give = zero(); const get = zero(); const body = h('div', { class: 'isl-trade' }); const box = dialog(g.free ? 'Recursos' : 'Comerciar', body); const others = g.players.filter((p) => p.id !== ctx.id && !p.out);
  const go = (action) => { box.close(); ctx.send(action); }; const wait = waits(g, ctx);
  const redraw = () => {
    const out = total(give); const back = total(get); const fair = out && back && RES.every((r) => give[r] % g.rates[r] === 0) && RES.reduce((sum, r) => sum + give[r] / g.rates[r], 0) === back;
    mount(body, picker('Doy', give, (r) => (get[r] && !g.free ? 0 : g.cards[r]), (r) => (g.free ? `${g.cards[r]}` : `${g.rates[r]}:1`), redraw), picker('Recibo', get, (r) => (give[r] && !g.free ? 0 : g.free ? g.bank[r] : g.size === 3 ? 38 : 19), null, redraw),
      g.free ? h('div', { class: 'isl-row' }, button('bank', 'primary', wait ? 'Devolver al banco; tomar, en tu turno' : 'Devolver y tomar del banco', () => go(out && back ? { type: 'bank', give: only(give), get: only(get) } : out ? { type: 'return', cards: only(give) } : { type: 'take', cards: only(get) }), icon('home'), 'Banco', wait ? !out || back : !out && !back), others.map((p) => h('button', { type: 'button', class: 'isl-btn', 'data-k': `to-${p.id}`, tip: `Darle a ${p.name}`, 'aria-disabled': out && !back ? undefined : 'true', onclick: () => { if (out && !back) go({ type: 'give', to: p.id, cards: only(give) }); } }, avatar(p, g.players.indexOf(p)), h('span', {}, p.name))))
        : h('div', { class: 'isl-row' }, button('bank', fair ? 'primary' : '', 'Cambiar con el banco', () => go({ type: 'bank', give: only(give), get: only(get) }), icon('home'), 'Banco', !fair || !covers(g.bank, get)), others.length ? button('offer', out && back && !fair ? 'primary' : '', 'Ofrecer a los demás', () => go({ type: 'offer', give: only(give), get: only(get) }), icon('users'), 'Ofrecer', !out || !back) : null));
  };
  redraw();
}
function cardDialog(kind, g, ctx, ready) {
  const cards = zero(); let res = null; const body = h('div', { class: 'isl-trade' }); const box = dialog(DEV[kind], body); const due = Math.min(2, total(g.bank));
  const redraw = () => { const ok = ready && (kind === 'monopoly' ? res : kind === 'plenty' ? total(cards) === due : true);
    mount(body, h('div', { class: `isl-big ${kind}`, html: mark(kind) }), h('p', {}, AID[kind]), kind === 'plenty' && ready ? picker('Tomo', cards, (r) => (total(cards) >= due ? 0 : g.bank[r]), null, redraw) : null,
      kind === 'monopoly' && ready ? h('div', { class: 'isl-five' }, RES.map((r) => h('button', { type: 'button', class: `isl-card${res === r ? ' on' : ''}`, style: `--c:${TONE[r]}`, 'data-k': `m-${r}`, 'aria-label': cap(r), 'aria-pressed': String(res === r), onclick: () => { res = r; redraw(); } }, h('i', { html: art(r) })))) : null,
      kind === 'point' ? null : button('play', 'primary wide', ready ? 'Jugar la carta' : g.played ? 'Ya jugaste una carta este turno' : 'Se juega en tu turno, y no en el que la compras', () => { box.close(); ctx.send({ type: 'dev', card: kind, ...(kind === 'plenty' ? { cards: only(cards) } : {}), ...(kind === 'monopoly' ? { res } : {}) }); }, icon('play'), 'Jugar', !ok)); };
  redraw();
}

// --- Mesa ---
const PROMPT = { place: (g) => (g.step === 'town' ? 'Pon tu pueblo' : 'Pon tu camino'), roll: () => 'Tira los dados', robber: () => 'Mueve al ladrón', steal: () => '¿A quién le robas?', roads: (g) => `Pon ${g.roadsLeft === 1 ? 'un camino' : 'dos caminos'} gratis`, special: () => 'Construye antes del siguiente turno', main: () => 'Construye o comercia' };
const WAIT = { place: (g) => (g.step === 'town' ? 'elige su pueblo' : 'elige su camino'), roll: () => 'va a tirar', robber: () => 'mueve al ladrón', steal: () => 'elige a quién robar', roads: () => 'pone caminos', special: () => 'construye', discard: () => 'espera los descartes' };
const SHORT = { knight: 'Caballero', point: 'Punto', roads: 'Caminos', plenty: 'Cosecha', monopoly: 'Monopolio' };
const ORDER = 'sobremesa-islas-orden'; // orden propio de los recursos, de este dispositivo
const order = () => { const saved = (localStorage.getItem(ORDER) || '').split(','); return saved.length === RES.length && RES.every((r) => saved.includes(r)) ? saved : RES; };
const figure = (name, n, tip, cls = '') => h('span', { class: `tally isl-tally ${cls}`, title: tip, html: mark(name) }, h('b', {}, String(n)));
const costOf = (kind) => h('span', { class: 'isl-cost', 'aria-label': Object.entries(COST[kind]).map(([r, n]) => `${n} de ${r}`).join(', ') }, Object.entries(COST[kind]).flatMap(([r, n]) => Array.from({ length: n }, () => h('i', { html: art(r) }))));
export function render(el, g, ctx) {
  let st = local.get(el);
  if (!st) { st = { tool: null, open: null, pay: false, drop: zero(), link: {}, frame: frameOf(el) }; local.set(el, st); st.frame.node.addEventListener('click', () => { if (st.open) { st.open = null; render(el, ...st.last); } }); } // tocar la isla cierra el panel
  const map = islandMap(g.size); const me = g.players.findIndex((p) => p.id === ctx.id); const own = ctx.watch || me < 0 || g.players[me].out ? null : g.players[me]; const name = (id) => g.players.find((p) => p.id === id)?.name || ''; const over = Boolean(g.winner) && !g.free;
  const mine = own && !over && (g.free ? !waits(g, ctx) : g.turn === ctx.id); const again = () => render(el, ...st.last); st.last = [g, ctx]; const send = (action) => { st.tool = st.open = null; ctx.send(action); };
  const owed = own && g.owed[ctx.id] && !over ? g.owed[ctx.id] : 0; if (!owed || RES.some((r) => st.drop[r] > g.cards[r])) st.drop = zero();

  // Qué se pone al tocar la isla: solo lo de la fase, o la herramienta elegida.
  const building = mine && (g.free || ['main', 'special'].includes(g.phase)); const can = (kind) => building && (kind === 'dev' ? g.deck > 0 : g.spots[kind].length > 0) && (g.free && !st.pay || covers(g.cards, COST[kind]));
  if (st.tool && !(st.tool === 'hex' || st.tool === 'remove' ? mine && g.free : can(st.tool))) st.tool = null;
  const shape = !mine ? null : g.phase === 'place' ? g.step : g.phase === 'roads' ? 'road' : g.phase === 'robber' ? 'hex' : st.tool;
  if (owed || (shape && !st.tool)) st.open = null; // primero lo que pide la fase: nada tapa la isla
  const about = (hexes) => hexes.map((i) => `${LAND[g.hexes[i].t]}${g.hexes[i].n ? ` ${g.hexes[i].n}` : ''}`).join(', ');
  const spots = !shape ? [] : shape === 'hex' ? map.hexes.flatMap((_, i) => (i === g.robber ? [] : [{ t: 'hex', i, label: `Ladrón a ${about([i])}`, run: () => send({ type: 'robber', hex: i }) }]))
    : shape === 'remove' ? [...Object.entries(g.edges).filter(([, id]) => id === ctx.id).map(([i]) => ({ t: 'edge', i: Number(i), label: 'Quitar camino', run: () => ctx.send({ type: 'remove', on: 'edge', at: Number(i) }) })), ...Object.entries(g.nodes).filter(([, node]) => node.p === ctx.id).map(([i]) => ({ t: 'node', i: Number(i), label: 'Quitar edificio', run: () => ctx.send({ type: 'remove', on: 'node', at: Number(i) }) }))]
      : g.spots[shape].map((i) => ({ t: shape === 'road' ? 'edge' : 'node', i, label: `${PIECE[shape]}: ${about(map[shape === 'road' ? 'edges' : 'nodes'][i].hexes)}`, run: () => { if (g.free) ctx.send({ type: 'build', kind: shape, at: i, pay: st.pay }); else send({ type: 'build', kind: shape, at: i }); } }));
  const canRoll = mine && (g.free || g.phase === 'roll'); const roll = canRoll ? () => send({ type: 'roll' }) : null;
  st.frame.show(board3d(el, 'islas', { variant: String(g.size), g, map, me: Math.max(0, me), spots, shape, roll, link: st.link }, 'Isla'));

  const note = over ? undefined : owed ? `Descarta ${owed}` : shape === 'remove' ? 'Toca una pieza tuya' : g.free && shape === 'hex' ? 'Mueve al ladrón' : st.tool ? `Toca dónde va: ${PIECE[st.tool].toLowerCase()}` : g.free && g.winner ? `${g.winner === ctx.id ? 'Llegaste' : `${name(g.winner)} llegó`} a ${g.target} puntos` : mine && PROMPT[g.phase] ? PROMPT[g.phase](g) : !g.free && WAIT[g.phase] ? `${name(g.turn)} ${WAIT[g.phase](g)}` : undefined;
  const rolled = st.tick !== undefined && g.tick > st.tick && g.events.some((event) => event.type === 'roll');
  const dice = canRoll || g.dice ? h('button', { type: 'button', class: `isl-dice${rolled ? ' rolled' : ''}${canRoll && !g.free ? ' ask' : ''}`, 'data-k': 'roll', tip: canRoll ? 'Tirar los dados' : `Salió ${g.dice[0] + g.dice[1]}`, 'aria-disabled': canRoll ? undefined : 'true', onclick: roll || undefined },
    (g.dice || [3, 4]).map((value) => h('i', { html: dieFace(value) })), g.dice ? h('b', { class: `edge-badge${g.dice[0] + g.dice[1] === 7 ? ' seven' : ''}`, 'aria-label': `Salió ${g.dice[0] + g.dice[1]}` }, String(g.dice[0] + g.dice[1])) : null) : null;

  const hand = own && g.cards ? h('div', { class: 'isl-five isl-hand', role: 'group', 'aria-label': 'Tus recursos' }, order().map((r) => { const n = g.cards[r] - st.drop[r]; const look = { class: `isl-card${n ? '' : ' none'}${st.drop[r] ? ' on' : ''}`, style: `--c:${TONE[r]}`, 'data-res': r, 'data-card': r, 'data-k': `h-${r}`, tip: owed ? `Descartar ${r}` : cap(r), 'aria-label': `${cap(r)}: ${n}` }; const inside = [h('i', { html: art(r) }), h('b', {}, String(n)), st.drop[r] ? h('em', {}, `−${st.drop[r]}`) : null];
    return owed ? h('button', { ...look, type: 'button', onclick: () => { if (n && total(st.drop) < owed) { st.drop[r] += 1; again(); } else if (st.drop[r]) { st.drop[r] = 0; again(); } } }, ...inside) : h('div', look, ...inside); })) : null;
  if (hand) for (const node of hand.children) sortable(node, { root: hand, item: '[data-card]', done: () => { localStorage.setItem(ORDER, [...hand.children].map((each) => each.dataset.card).join()); again(); } });

  // Paneles que se abren sobre las esquinas: construir (derecha) y cartas de desarrollo (izquierda).
  const panel = (side, label, ...cells) => h('div', { class: `isl-panel ${side}`, role: 'group', 'aria-label': label }, ...cells);
  const cell = (key, html, text, tip, run, { ok = true, cost, pressed, badge } = {}) => h('button', { type: 'button', class: 'isl-cell', 'data-k': key, tip, 'aria-pressed': pressed === undefined ? undefined : String(pressed), 'aria-disabled': ok ? undefined : 'true', onclick: ok ? run : undefined }, h('i', { class: 'isl-mark', html }), h('span', {}, text), cost ? costOf(cost) : null, badge ? h('b', { class: 'edge-badge' }, badge) : null);
  const flip = (which) => () => { st.open = st.open === which || (which === 'build' && st.tool) ? null : which; st.tool = null; again(); };
  const use = (tool) => () => { st.tool = tool; st.open = null; again(); };
  const why = (kind, stock) => (!stock ? 'Ya no quedan' : building && !can(kind) && covers(g.cards, COST[kind]) ? 'No hay dónde ponerla' : `${PIECE[kind]} · quedan ${stock}`);
  const shop = st.open === 'build' ? panel('right', 'Construir', ['road', 'town', 'city'].map((kind) => cell(`b-${kind}`, mark(kind), PIECE[kind], why(kind, own?.left[kind]), use(kind), { ok: can(kind), cost: kind })), g.free ? [cell('t-hex', mark('robber'), 'Ladrón', 'Mover al ladrón', use('hex'), { ok: mine }), cell('t-remove', icon('eraser'), 'Quitar', 'Quitar una pieza tuya', use('remove'), { ok: mine })] : null) : null;
  const playable = ({ kind, all }) => mine && kind !== 'point' && (g.free || (!g.played && ['roll', 'main'].includes(g.phase) && all.some((card) => !card.fresh)));
  const kinds = Object.keys(DEV).map((kind) => ({ kind, all: g.hand.filter((card) => card.k === kind) })).filter(({ all }) => all.length);
  const devs = st.open === 'dev' ? panel('left', 'Cartas de desarrollo', cell('b-dev', icon('plus'), 'Comprar', g.deck ? `Carta al azar · quedan ${g.deck}` : 'Ya no quedan', () => send({ type: 'buy', ...(g.free ? { pay: st.pay } : {}) }), { ok: can('dev'), cost: 'dev' }),
    kinds.map((item) => { const node = cell(`d-${item.kind}`, mark(item.kind), SHORT[item.kind], DEV[item.kind], () => { st.open = null; again(); cardDialog(item.kind, g, ctx, playable(item)); }, { badge: item.all.length > 1 ? `×${item.all.length}` : null }); node.classList.add('isl-dev', item.kind); node.classList.toggle('ready', Boolean(playable(item))); return node; })) : null;

  const { offer } = g; const deal = offer && !over ? h('div', { class: 'isl-offer', role: 'group', 'aria-label': 'Oferta' },
    h('div', { class: 'isl-terms' }, h('span', { class: 'isl-side' }, h('small', {}, offer.by === ctx.id ? 'Das' : `${name(offer.by)} da`), bits(offer.give)), h('i', { html: swap }), h('span', { class: 'isl-side' }, h('small', {}, offer.by === ctx.id ? 'Recibes' : 'Pide'), bits(offer.get))),
    h('div', { class: 'isl-row' }, offer.by === ctx.id ? [...g.players.filter((p) => p.id !== ctx.id && !p.out).map((p) => { const yes = offer.answers[p.id]; return h('button', { type: 'button', class: `isl-btn${yes ? ' primary' : ''}`, 'data-k': `deal-${p.id}`, tip: yes ? `Cerrar trato con ${p.name}` : yes === false ? `${p.name} no quiere` : `${p.name} lo piensa`, 'aria-disabled': yes ? undefined : 'true', onclick: () => { if (yes) send({ type: 'deal', with: p.id }); } }, avatar(p, g.players.indexOf(p)), h('i', { html: icon(yes ? 'check' : yes === false ? 'close' : 'history') })); }), button('cancel', '', 'Retirar la oferta', () => send({ type: 'cancel' }), icon('trash'))]
      : own ? [button('no', offer.answers[ctx.id] === false ? 'picked' : '', 'Rechazar', () => ctx.send({ type: 'answer', yes: false }), icon('close'), 'No'), button('yes', offer.answers[ctx.id] ? 'picked' : 'primary', covers(g.cards, offer.get) ? 'Aceptar' : 'No tienes lo que pide', () => ctx.send({ type: 'answer', yes: true }), icon('check'), offer.answers[ctx.id] ? 'Aceptaste' : 'Aceptar', !covers(g.cards, offer.get))] : null)) : null;
  const robbing = mine && (g.phase === 'steal' || (g.free && g.loot)) ? g.victims.filter((id) => id !== ctx.id) : [];
  const call = [deal, owed ? button('discard', 'primary', `Descarta ${owed}`, () => ctx.send({ type: 'discard', cards: only(st.drop) }), icon('collect'), `Descartar ${total(st.drop)}/${owed}`, total(st.drop) !== owed) : null,
    robbing.length ? h('div', { class: 'isl-ask' }, h('b', {}, '¿A quién le robas?')) : null, robbing.map((id) => { const i = g.players.findIndex((p) => p.id === id); return h('button', { type: 'button', class: 'isl-btn primary', 'data-k': `rob-${id}`, tip: `Robarle a ${name(id)}`, onclick: () => send({ type: 'steal', from: id }) }, avatar(g.players[i], i), h('span', {}, name(id)), figure('cards', g.players[i].count)); })];

  const playing = own && !over && g.phase !== 'place'; const trades = g.free || (mine && g.phase === 'main' && !offer); const reserved = g.reserve.includes(ctx.id); const later = playing && !g.free && !mine && !owed && g.players.length > 4; const ends = mine && !g.free && ['main', 'special', 'roads'].includes(g.phase); const worth = ['road', 'town', 'city'].some(can);
  const setup = own && g.host === ctx.id && (g.fresh || g.free); const piece = (p, kind) => h('span', { class: 'tally isl-tally', title: PIECE[kind], html: mark(kind) }, h('b', {}, String(p.left[kind])));
  hud(el, ctx, { frame: st.frame, players: g.players, winner: g.winner, note, hand, handName: 'recursos', call, center: dice,
    count: (p) => [figure('point', p.points, `${p.points} de ${g.target} puntos`, 'gold'), figure('cards', p.count, 'Recursos')],
    badge: (p) => [p.largest ? h('i', { class: 'isl-prize', title: 'Mayor ejército', html: mark('knight') }) : null, p.longest ? h('i', { class: 'isl-prize', title: 'Camino más largo', html: mark('road') }) : null],
    detail: (p, i) => [rule('Puntos', `${p.points} de ${g.target}`), rule('Recursos', String(p.count)), rule('Cartas de desarrollo', String(p.dev)), rule('Caballeros', `${p.knights}${p.largest ? ' · mayor ejército' : ''}`), rule('Camino', `${p.road}${p.longest ? ' · el más largo' : ''}`), rule('Piezas restantes', h('span', { class: 'isl-left', style: tint(i) }, ['road', 'town', 'city'].map((kind) => piece(p, kind)))),
      own && !over && !p.out && p.id !== ctx.id && trades ? button(`deal-with-${p.id}`, 'primary', g.free ? 'Darle recursos' : 'La oferta la ven todos', () => { document.querySelector('.person')?.closest('dialog').close(); trade(g, ctx); }, swap, g.free ? 'Dar recursos' : 'Proponer trato') : null],
    rules: () => [rule('Puntos para ganar', setup ? stepper('puntos para ganar', g.target, 8, 14, (value) => ctx.send({ type: 'target', value })) : String(g.target)),
      setup && g.fresh ? rule('Mapa', iconButton('shuffle', 'Otra isla al azar', () => ctx.send({ type: 'board' }), { label: 'Otra isla' })) : null, own && g.free ? toggle('Construir cobra su costo', st.pay, (value) => { st.pay = value; again(); }) : null],
    history: () => g.log,
    over: over ? [h('h2', {}, g.winner === ctx.id ? '¡Ganaste!' : `Ganó ${name(g.winner)}`), figure('point', g.players.find((p) => p.id === g.winner).points, 'Puntos', 'gold big'), ctx.room.restart ? iconButton('restart', 'Otra partida', () => ctx.send({ type: 'restart' }), { primary: true, label: 'Otra partida' }) : null] : null,
    left: playing ? [edge('trade', g.free ? 'Tomar, devolver o dar recursos' : 'Comerciar', () => { st.open = null; again(); trade(g, ctx); }, { html: swap, disabled: !trades }), edge('dev', 'Cartas de desarrollo', flip('dev'), { html: mark('dev'), pressed: st.open === 'dev', badge: g.hand.length || null }), devs] : null,
    right: [mine && (g.free || g.canUndo) ? edge('undo', 'Deshacer', () => ctx.send({ type: 'undo' }), { disabled: !g.canUndo }) : null,
      later ? edge('reserve', reserved ? 'Construirás al acabar este turno' : 'Construir al acabar este turno, sin esperar el tuyo', () => ctx.send({ type: 'reserve', value: !reserved }), { html: hammer, pressed: reserved }) : playing ? edge('build', st.tool ? 'Dejar de construir' : 'Construir', flip('build'), { html: hammer, pressed: st.open === 'build' || Boolean(st.tool), primary: !st.open && !st.tool && worth && !g.free }) : null,
      playing && !g.free ? edge('passturn', g.phase === 'roads' ? 'Terminar de poner caminos' : 'Terminar turno', () => send({ type: 'done' }), { disabled: !ends, primary: ends && !worth }) : null, later ? null : shop] });
  if (owed && !el.querySelector('.isl-hand')) el.querySelector('[data-k=i-show]')?.click(); // hay que elegir ahí: se muestra sola
  replay(el, st, g, ctx.id);
}
