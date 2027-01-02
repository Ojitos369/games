// Catán: mesa 3D o plana, mano y acciones. El motor dice qué lugares valen (g.spots); aquí se eligen tocando la isla.
import { avatar, dialog, dieFace, h, icon, iconButton, mount, ownAvatar, showHistory, stepper, table, tint } from './ui.js';
import { ART, COST, DEV, LAND, RES, TONE, islandMap, pipsOf } from './tres/islas-mapa.js';
import { board3d } from './tres.js';
import { frameOf } from './zoom.js';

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

// --- Mesa plana ---
const S = 100; const point = (n) => Math.round(n * S);
const corners = (x, z, r) => Array.from({ length: 6 }, (_, i) => `${point(x + r * Math.cos(Math.PI / 6 + (i * Math.PI) / 3))},${point(z + r * Math.sin(Math.PI / 6 + (i * Math.PI) / 3))}`).join(' ');
const DECOR = {
  madera: [[-50, -18, 1], [-26, -42, 1.1], [26, -42, 1.1], [0, -62, 1], [0, -26, 1.25], [50, -18, 1]], mineral: [[-38, -12, 0.85], [38, -14, 0.9], [0, -28, 1.25]], arcilla: [[-32, -28, 1], [32, -24, 1.1], [0, -50, 0.9]], lana: [[-34, -30, 1], [34, -26, 1], [0, -48, 0.9]],
  trigo: [-48, -32, -16, 0, 16, 32, 48].flatMap((x) => [[x, -16 - (48 - Math.abs(x)) / 3, 0.9], [x, 4 - (48 - Math.abs(x)) * 0.9, 0.9]]), desierto: [[-26, -26, 1], [30, -14, 0.75]],
};
const GLYPH = {
  madera: '<path fill="#5b3a20" d="M-3 12h6v10h-6z"/><path fill="#1c5530" d="M0-26 18 14h-36z"/><path fill="#2f7c47" d="M0-26 13 2h-26z"/>', mineral: '<path fill="#5f6b79" d="M-34 22-4-32 34 22z"/><path fill="#8b97a6" d="M-4-32 34 22H4z"/><path fill="#fff" d="M-15-12-4-32 9-13 2-9-4-15-9-8z"/>',
  arcilla: '<path fill="#8f3a19" d="M-28 18h56v-10h-56z"/><path fill="#b9542a" d="M-22 8h44v-10h-44z"/><path fill="#dc7c50" d="M-14-2h28v-9h-28z"/>', lana: '<path fill="#3b3a3f" d="M-9 8h4v9h-4zM6 8h4v9H6z"/><ellipse fill="#fff" cx="1" rx="18" ry="12"/><circle fill="#fff" cx="-8" cy="-7" r="8"/><circle fill="#fff" cx="6" cy="-8" r="9"/><ellipse fill="#3b3a3f" cx="-19" cy="-3" rx="7" ry="6"/>',
  trigo: '<path stroke="#8a6410" stroke-width="2.500" d="M0 14V-4"/><ellipse fill="#ffe07a" cy="-8" rx="5" ry="11"/><path stroke="#c98f12" stroke-width="1.500" d="M0-16V2"/>', desierto: '<path fill="#4b8a47" d="M-5 20v-38a5 5 0 0 1 10 0v38zM5 4h7v-12a4 4 0 0 1 8 0V4a7 7 0 0 1-7 7H5zM-5 8h-6v-8a4 4 0 0 0-8 0v8a7 7 0 0 0 7 7h7z"/>',
};
const pieceShape = (kind) => ({ road: '<rect x="-34" y="-8.500" width="68" height="17" rx="4"/>', town: '<path d="M-19 15V-5L0-22 19-5V15z"/><path class="isl-shade" d="M0-22 19-5V15H0z"/>', city: '<path d="M-29 17V-18L-14-33 1-18V-4H29V17z"/><path class="isl-shade" d="M-14-33 1-18V-4H29V17H-14z"/>' })[kind];
function paper(map, g) { // mar, terrenos, números y puertos: solo cambian con un tablero nuevo
  const sea = Math.sqrt(3) * map.n + 1.95; const rim = (r) => Array.from({ length: 6 }, (_, i) => `${point(r * Math.cos((i * Math.PI) / 3))},${point(r * Math.sin((i * Math.PI) / 3))}`).join(' ');
  const tiles = g.hexes.map((hex, i) => { const { x, z } = map.hexes[i]; return `<polygon points="${corners(x, z, 0.9)}" fill="${TONE[hex.t]}"/><polygon points="${corners(x, z, 0.9)}" fill="url(#isl-light)"/>${DECOR[hex.t].map(([dx, dz, k]) => `<g transform="translate(${point(x) + dx} ${point(z) + dz}) scale(${k})">${GLYPH[hex.t]}</g>`).join('')}`; });
  const chips = g.hexes.map((hex, i) => { if (!hex.n) return ''; const { x, z } = map.hexes[i]; const dots = pipsOf(hex.n); return `<g transform="translate(${point(x)} ${point(z) + 34})" class="isl-chip${hex.n === 6 || hex.n === 8 ? ' red' : ''}"><circle r="34" cy="3" fill="#0004"/><circle r="33" fill="#fbf0d6" stroke="#a98753" stroke-width="3"/><text y="6">${hex.n}</text>${Array.from({ length: dots }, (_, d) => `<circle cx="${(d - (dots - 1) / 2) * 7.500}" cy="19" r="2.800"/>`).join('')}</g>`; });
  const ports = g.ports.map(({ edge, kind }) => { const { x, z, a, b } = map.edges[edge]; const { out } = map.coast.find((side) => side.edge === edge); const [u, v] = [point(x + out[0] * 0.72), point(z + out[1] * 0.72)]; return `${[a, b].map((n) => `<path d="M${u} ${v}L${point(map.nodes[n].x)} ${point(map.nodes[n].z)}" stroke="#7a532d" stroke-width="11" stroke-dasharray="9 2.500"/>`).join('')}<g transform="translate(${u} ${v})"><circle r="39" fill="#6b4526"/><circle r="34" fill="${kind === 'any' ? '#fff7e6' : TONE[kind]}"/>${kind === 'any' ? '<text class="isl-rate" y="2">3:1</text>' : `<g transform="translate(-18 -31) scale(1.500)">${ART[kind].map(([color, path]) => `<path fill="${color}" d="${path}"/>`).join('')}</g><text class="isl-rate small" y="18">2:1</text>`}</g>`; });
  return `<defs><radialGradient id="isl-sea"><stop offset=".55" stop-color="#58c0d2"/><stop offset="1" stop-color="#1f77a6"/></radialGradient><linearGradient id="isl-light" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#fff" stop-opacity=".22"/><stop offset="1" stop-color="#000" stop-opacity=".12"/></linearGradient></defs><polygon points="${rim(sea + 0.24)}" fill="#a97c49"/><polygon points="${rim(sea + 0.1)}" fill="#c79a62"/><polygon points="${rim(sea)}" fill="url(#isl-sea)"/>${map.hexes.map(({ x, z }) => `<polygon points="${corners(x, z, 1.14)}" fill="#bfeaf0" opacity=".5"/>`).join('')}${ports.join('')}${map.hexes.map(({ x, z }) => `<polygon points="${corners(x, z, 1.03)}" fill="#f0d9a0"/>`).join('')}${tiles.join('')}${chips.join('')}`;
}
const NS = 'http://www.w3.org/2000/svg';
const group = (html, attrs = {}) => { const node = document.createElementNS(NS, 'g'); for (const [key, value] of Object.entries(attrs)) if (value !== undefined) node.setAttribute(key, value); node.innerHTML = html; return node; };
function flatBoard(st, model) {
  const { map, g, spots } = model; const key = JSON.stringify([g.hexes, g.ports]); const reach = (Math.sqrt(3) * map.n + 2.2) * S;
  if (!st.svg || st.paper !== key) {
    st.svg = document.createElementNS(NS, 'svg'); st.svg.setAttribute('class', 'isl-flat'); st.svg.setAttribute('role', 'group'); st.svg.setAttribute('aria-label', 'Isla'); st.svg.append(group(paper(map, g)), group('')); st.paper = key; st.drawn = null;
    st.svg.addEventListener('pointerup', (event) => { event.used = st.model.spots.length > 0; }); // al construir, dos toques seguidos no acercan
    st.svg.addEventListener('click', (event) => { const at = new DOMPoint(event.clientX, event.clientY).matrixTransform(st.svg.getScreenCTM().inverse()); let best = null; let least = st.model.spots[0]?.t === 'hex' ? 95 : 80; for (const spot of st.model.spots) { const [x, z] = where(st.model.map, spot); const far = Math.hypot(at.x - x * S, at.y - z * S); if (far < least) { least = far; best = spot; } } best?.run(); });
  }
  st.model = model; st.reach = reach; const layer = st.svg.lastChild; const nodes = []; const now = new Set(); const index = (id) => g.players.findIndex((p) => p.id === id);
  const put = (k, kind, id, x, z, turn = 0) => { now.add(`${k}${kind}`); const node = group(`<g class="isl-piece">${pieceShape(kind)}</g>`, { transform: `translate(${point(x)} ${point(z)}) rotate(${(-turn * 180) / Math.PI})`, style: tint(index(id)) }); if (st.drawn && !st.drawn.has(`${k}${kind}`)) node.firstChild.classList.add('new'); nodes.push(node); };
  for (const [at, id] of Object.entries(g.edges)) { const e = map.edges[at]; put(`e${at}`, 'road', id, e.x, e.z, e.turn); }
  for (const [at, { p, city }] of Object.entries(g.nodes)) put(`n${at}`, city ? 'city' : 'town', p, map.nodes[at].x, map.nodes[at].z);
  if (st.tick !== undefined && g.tick > st.tick) { const late = g.events.some((event) => event.type === 'roll'); for (const event of g.events) if (event.type === 'gain') for (const i of event.hexes) nodes.push(group(`<polygon points="${corners(0, 0, 0.92)}"/>`, { class: 'isl-glow', style: `animation-delay:${late ? 0.8 : 0}s`, transform: `translate(${point(map.hexes[i].x)} ${point(map.hexes[i].z)})` })); }
  const den = map.hexes[g.robber]; nodes.push(group('<ellipse cy="22" rx="20" ry="6" fill="#0005"/><path d="M-9-4h18l8 26h-34z"/><circle cy="-12" r="12"/>', { class: 'isl-robber', transform: `translate(${point(den.x) + 44} ${point(den.z) + 8})` }));
  st.drawn = now;
  for (const spot of spots) {
    const [x, z] = where(map, spot); const turn = spot.t === 'edge' ? (-map.edges[spot.i].turn * 180) / Math.PI : 0;
    const shape = spot.t === 'hex' ? `<polygon points="${corners(0, 0, 0.84)}"/>` : spot.t === 'edge' ? '<rect x="-31" y="-10" width="62" height="20" rx="8"/>' : `<circle r="${model.shape === 'city' ? 36 : 17}"/>`;
    const node = group(shape, { class: `isl-spot ${spot.t}${model.shape === 'city' ? ' ring' : ''}`, transform: `translate(${point(x)} ${point(z)}) rotate(${turn})`, style: tint(model.me), role: 'button', tabindex: 0, 'aria-label': spot.label, 'data-k': `${spot.t}${spot.i}` });
    node.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); spot.run(); } }); nodes.push(node);
  }
  const held = layer.contains(document.activeElement) ? document.activeElement.dataset.k : null; layer.replaceChildren(...nodes); if (held) [...layer.children].find((node) => node.dataset.k === held)?.focus({ preventScroll: true });
  model.link.at = (i) => { const p = new DOMPoint(map.hexes[i].x * S, map.hexes[i].z * S).matrixTransform(st.svg.getScreenCTM()); return [p.x, p.y]; };
  return st.svg;
}
const where = (map, { t, i }) => { const { x, z } = map[t === 'edge' ? 'edges' : t === 'hex' ? 'hexes' : 'nodes'][i]; return [x, z]; };
const magnify = (st) => (node, { k, x, y }) => { const w = (st.reach * 2) / k; const t = (st.reach * 1.8) / k; node.setAttribute('viewBox', `${(x * 2 - 1) * st.reach - w / 2} ${(y * 2 - 1) * st.reach * 0.9 - t / 2} ${w} ${t}`); };

// --- Cartas que viajan ---
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
function fly(from, to, r, delay) {
  if (!from || !to || document.hidden || document.querySelectorAll('.isl-fly').length > 24) return; const node = h('div', { class: 'isl-fly', style: `--c:${r ? TONE[r] : '#7b4fa3'}`, 'aria-hidden': 'true', html: r ? art(r) : mark('cards') }); document.body.append(node); const at = ([x, y], scale) => `translate(${x - 17}px, ${y - 23}px) scale(${scale})`;
  const done = node.animate([{ transform: at(from, 0.3), opacity: 0 }, { transform: at([from[0], from[1] - 22], 1.15), opacity: 1, offset: 0.25 }, { transform: at([from[0], from[1] - 22], 1.1), opacity: 1, offset: 0.4 }, { transform: at(to, 0.55), opacity: 0.9 }], { duration: 950, delay, easing: 'cubic-bezier(.4,.1,.3,1)', fill: 'both' }); done.onfinish = done.oncancel = () => node.remove();
}
function replay(el, st, g, me) {
  const fresh = st.tick !== undefined && g.tick > st.tick; st.tick = g.tick; if (!fresh || calm()) return;
  const middle = (node) => { if (!node) return null; const r = node.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  const seat = (id, r) => middle((id === me && r && el.querySelector(`[data-res="${r}"]`)) || el.querySelector(`[data-p="${id}"]`)); const bank = middle(st.frame.node); let wait = g.events.some((event) => event.type === 'roll') ? 850 : 0;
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
const waits = (g, ctx) => g.free && Boolean(table.turn) && table.turn !== ctx.id;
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
export function render(el, g, ctx) {
  let st = local.get(el); if (!st) { st = { tool: null, pay: false, drop: zero(), link: {} }; local.set(el, st); st.frame = frameOf(el, magnify(st)); }
  const map = islandMap(g.size); const me = g.players.findIndex((p) => p.id === ctx.id); const own = ctx.watch || me < 0 || g.players[me].out ? null : g.players[me]; const name = (id) => g.players.find((p) => p.id === id)?.name || ''; const over = Boolean(g.winner) && !g.free;
  const mine = own && !over && (g.free ? !waits(g, ctx) : g.turn === ctx.id); const again = () => render(el, st.last[0], st.last[1]); st.last = [g, ctx]; const send = (action) => { st.tool = null; ctx.send(action); }; st.frame.reset(`${g.size}`);
  const owed = own && g.owed[ctx.id] && !over ? g.owed[ctx.id] : 0; if (!owed) st.drop = zero();

  // Qué se pone al tocar la isla: solo lo de la fase, o la herramienta elegida.
  const building = mine && (g.free || ['main', 'special'].includes(g.phase)); const can = (kind) => building && (kind === 'dev' ? g.deck > 0 : g.spots[kind].length > 0) && (g.free && !st.pay || covers(g.cards, COST[kind]));
  if (st.tool && !(st.tool === 'hex' || st.tool === 'remove' ? mine && g.free : can(st.tool))) st.tool = null;
  const shape = !mine ? null : g.phase === 'place' ? g.step : g.phase === 'roads' ? 'road' : g.phase === 'robber' ? 'hex' : st.tool;
  const about = (hexes) => hexes.map((i) => `${LAND[g.hexes[i].t]}${g.hexes[i].n ? ` ${g.hexes[i].n}` : ''}`).join(', ');
  const spots = !shape ? [] : shape === 'hex' ? map.hexes.flatMap((_, i) => (i === g.robber ? [] : [{ t: 'hex', i, label: `Ladrón a ${about([i])}`, run: () => send({ type: 'robber', hex: i }) }]))
    : shape === 'remove' ? [...Object.entries(g.edges).filter(([, id]) => id === ctx.id).map(([i]) => ({ t: 'edge', i: Number(i), label: 'Quitar camino', run: () => ctx.send({ type: 'remove', on: 'edge', at: Number(i) }) })), ...Object.entries(g.nodes).filter(([, node]) => node.p === ctx.id).map(([i]) => ({ t: 'node', i: Number(i), label: 'Quitar edificio', run: () => ctx.send({ type: 'remove', on: 'node', at: Number(i) }) }))]
      : g.spots[shape].map((i) => ({ t: shape === 'road' ? 'edge' : 'node', i, label: `${PIECE[shape]}: ${about(map[shape === 'road' ? 'edges' : 'nodes'][i].hexes)}`, run: () => { if (g.free) ctx.send({ type: 'build', kind: shape, at: i, pay: st.pay }); else send({ type: 'build', kind: shape, at: i }); } }));
  const canRoll = mine && (g.free || g.phase === 'roll'); const roll = canRoll ? () => send({ type: 'roll' }) : null;
  const model = { variant: String(g.size), g, map, me: Math.max(0, me), spots, shape, roll, link: st.link };
  const board = ctx.tres ? board3d(el, 'islas', model, 'Isla') : flatBoard(st, model); if (st.frame.node.firstElementChild !== board) st.frame.node.replaceChildren(board); st.frame.apply();

  const people = h('ul', { class: 'isl-people', 'aria-label': 'Jugadores', style: `--n:${[5, 6].includes(g.players.length) ? 3 : g.players.length}` }, g.players.map((p, i) => h('li', { class: `${p.id === (g.turn ?? table.turn) ? 'now' : ''}${p.out ? ' out' : ''}${p.id === g.winner ? ' won' : ''}`, style: tint(i), 'data-p': p.id, 'aria-label': `${p.name}: ${p.points} puntos, ${p.count} cartas, ${p.knights} caballeros, camino de ${p.road}` },
    h('div', { class: 'isl-who' }, (p.id === ctx.id ? ownAvatar : avatar)(p, i), h('span', {}, p.id === ctx.id ? 'Tú' : p.name), h('b', { class: 'isl-points', tip: `${p.points} de ${g.target} puntos` }, String(p.points))),
    h('div', { class: 'isl-stats' }, h('span', { tip: 'Recursos', html: mark('cards') }, String(p.count)), h('span', { tip: 'Cartas de desarrollo', html: mark('dev') }, String(p.dev)), h('span', { class: p.largest ? 'prize' : '', tip: p.largest ? 'Mayor ejército: 2 puntos' : 'Caballeros jugados', html: mark('knight') }, String(p.knights)), h('span', { class: p.longest ? 'prize' : '', tip: p.longest ? 'Camino más largo: 2 puntos' : 'Camino más largo', html: mark('road') }, String(p.road))))));

  const rolled = st.tick !== undefined && g.tick > st.tick && g.events.some((event) => event.type === 'roll');
  const dice = !ctx.tres && g.dice ? h('div', { class: `isl-dice${rolled ? ' rolled' : ''}`, role: 'img', 'aria-label': `Dados: ${g.dice.join(' y ')}` }, g.dice.map((value) => h('i', { html: dieFace(value) }))) : null;
  const sum = g.dice ? h('b', { class: `isl-sum${rolled ? ' rolled' : ''}${g.dice[0] + g.dice[1] === 7 ? ' seven' : ''}`, 'aria-label': `Salió ${g.dice[0] + g.dice[1]}` }, String(g.dice[0] + g.dice[1])) : null;
  const text = over ? (g.winner === ctx.id ? '¡Ganaste!' : `Ganó ${name(g.winner)}`) : g.winner ? `${g.winner === ctx.id ? 'Llegaste' : `${name(g.winner)} llegó`} a ${g.target} puntos` : owed ? `Descarta ${owed}: llevas ${total(st.drop)}` : shape === 'remove' ? 'Toca una pieza tuya' : g.free && shape === 'hex' ? 'Mueve al ladrón' : st.tool ? `Toca dónde va: ${PIECE[st.tool].toLowerCase()}` : mine && PROMPT[g.phase] ? PROMPT[g.phase](g) : !g.free && WAIT[g.phase] ? `${name(g.turn)} ${WAIT[g.phase](g)}` : g.log[0] || '';

  const five = own && g.cards ? h('div', { class: 'isl-five isl-hand', role: 'group', 'aria-label': 'Tus recursos' }, RES.map((r) => { const n = g.cards[r] - st.drop[r]; const look = { class: `isl-card${n ? '' : ' none'}${st.drop[r] ? ' on' : ''}`, style: `--c:${TONE[r]}`, 'data-res': r, 'data-k': `h-${r}`, tip: owed ? `Descartar ${r}` : cap(r), 'aria-label': `${cap(r)}: ${n}` }; const inside = [h('i', { html: art(r) }), h('b', {}, String(n)), st.drop[r] ? h('em', {}, `−${st.drop[r]}`) : null];
    return owed ? h('button', { ...look, type: 'button', onclick: () => { if (n && total(st.drop) < owed) { st.drop[r] += 1; again(); } else if (st.drop[r]) { st.drop[r] = 0; again(); } } }, ...inside) : h('div', look, ...inside); })) : null;
  const kinds = Object.keys(DEV).map((kind) => ({ kind, all: g.hand.filter((card) => card.k === kind) })).filter(({ all }) => all.length);
  const playable = ({ kind, all }) => mine && kind !== 'point' && (g.free || (!g.played && ['roll', 'main'].includes(g.phase) && all.some((card) => !card.fresh)));
  const hand = kinds.length ? h('div', { class: 'isl-devs', role: 'group', 'aria-label': 'Tus cartas de desarrollo' }, kinds.map((item) => h('button', { type: 'button', class: `isl-dev ${item.kind}${playable(item) ? ' ready' : ''}`, 'data-k': `d-${item.kind}`, 'aria-label': `${DEV[item.kind]}${item.all.length > 1 ? `, ${item.all.length}` : ''}`, onclick: () => cardDialog(item.kind, g, ctx, playable(item)) }, h('i', { html: mark(item.kind) }), h('span', {}, { knight: 'Caballero', point: 'Punto', roads: 'Caminos', plenty: 'Cosecha', monopoly: 'Monopolio' }[item.kind]), item.all.length > 1 ? h('b', {}, `×${item.all.length}`) : null))) : null;

  const shop = own && !over && g.phase !== 'place' ? h('div', { class: `isl-shop${canRoll && !g.free ? ' later' : ''}`, role: 'group', 'aria-label': 'Construir' }, ['road', 'town', 'city', 'dev'].map((kind) => { const ok = can(kind); const stock = kind === 'dev' ? g.deck : own.left[kind];
    return h('button', { type: 'button', class: 'isl-build', style: tint(me), 'data-k': `b-${kind}`, 'aria-pressed': kind === 'dev' ? undefined : String(st.tool === kind), 'aria-disabled': ok ? undefined : 'true', tip: !stock ? 'Ya no quedan' : `${PIECE[kind]} · quedan ${stock}`, onclick: () => { if (!ok) return; if (kind === 'dev') send({ type: 'buy', ...(g.free ? { pay: st.pay } : {}) }); else { st.tool = st.tool === kind ? null : kind; again(); } } },
      h('i', { class: 'isl-mark', html: mark(kind) }), h('span', { class: 'isl-cost', 'aria-label': Object.entries(COST[kind]).map(([r, n]) => `${n} de ${r}`).join(', ') }, Object.entries(COST[kind]).flatMap(([r, n]) => Array.from({ length: n }, () => h('i', { html: art(r) }))))); })) : null;

  const { offer } = g; const deal = offer && !over ? h('div', { class: 'isl-offer', role: 'group', 'aria-label': 'Oferta' },
    h('div', { class: 'isl-terms' }, h('span', { class: 'isl-side' }, h('small', {}, offer.by === ctx.id ? 'Das' : `${name(offer.by)} da`), bits(offer.give)), h('i', { html: swap }), h('span', { class: 'isl-side' }, h('small', {}, offer.by === ctx.id ? 'Recibes' : 'Pide'), bits(offer.get))),
    h('div', { class: 'isl-row' }, offer.by === ctx.id ? [...g.players.filter((p) => p.id !== ctx.id && !p.out).map((p) => { const yes = offer.answers[p.id]; return h('button', { type: 'button', class: `isl-btn${yes ? ' primary' : ''}`, 'data-k': `deal-${p.id}`, tip: yes ? `Cerrar trato con ${p.name}` : yes === false ? `${p.name} no quiere` : `${p.name} lo piensa`, 'aria-disabled': yes ? undefined : 'true', onclick: () => { if (yes) send({ type: 'deal', with: p.id }); } }, avatar(p, g.players.indexOf(p)), h('i', { html: icon(yes ? 'check' : yes === false ? 'close' : 'history') })); }), button('cancel', '', 'Retirar la oferta', () => send({ type: 'cancel' }), icon('trash'))]
      : own ? [button('no', offer.answers[ctx.id] === false ? 'picked' : '', 'Rechazar', () => ctx.send({ type: 'answer', yes: false }), icon('close'), 'No'), button('yes', offer.answers[ctx.id] ? 'picked' : 'primary', covers(g.cards, offer.get) ? 'Aceptar' : 'No tienes lo que pide', () => ctx.send({ type: 'answer', yes: true }), icon('check'), offer.answers[ctx.id] ? 'Aceptaste' : 'Aceptar', !covers(g.cards, offer.get))] : null)) : null;

  const robbing = mine && (g.phase === 'steal' || (g.free && g.loot)) && g.victims.some((id) => id !== ctx.id); const reserved = g.reserve.includes(ctx.id);
  const acts = own && !over ? [
    owed ? [button('discard', 'primary wide', `Descarta ${owed}`, () => ctx.send({ type: 'discard', cards: only(st.drop) }), icon('collect'), `Descartar ${total(st.drop)}/${owed}`, total(st.drop) !== owed)] : null,
    robbing ? g.victims.filter((id) => id !== ctx.id).map((id) => { const i = g.players.findIndex((p) => p.id === id); return h('button', { type: 'button', class: 'isl-btn primary', 'data-k': `rob-${id}`, tip: `Robarle a ${name(id)}`, onclick: () => send({ type: 'steal', from: id }) }, avatar(g.players[i], i), h('span', {}, name(id))); }) : null,
    canRoll ? button('roll', g.free ? '' : 'primary wide', 'Tirar los dados', roll, dieFace(5), 'Tirar') : null,
    g.free || (mine && g.phase === 'main') ? button('trade', '', g.free ? 'Tomar, devolver o dar recursos' : 'Con el banco, tus puertos o los demás', () => trade(g, ctx), swap, g.free ? 'Recursos' : 'Comerciar', Boolean(offer)) : null,
    mine && !g.free && ['main', 'special', 'roads'].includes(g.phase) ? button('done', 'primary', g.phase === 'main' ? 'Terminar turno' : 'Terminar', () => send({ type: 'done' }), icon('check'), 'Terminar') : null,
    !g.free && !mine && !owed && g.players.length > 4 && g.phase !== 'place' ? button('reserve', reserved ? 'picked' : '', 'Construir al acabar este turno, sin esperar el tuyo', () => ctx.send({ type: 'reserve', value: !reserved }), hammer, reserved ? 'Apartado' : 'Construir después') : null,
    mine && g.free ? [['hex', 'robber', 'Mover al ladrón'], ['remove', null, 'Quitar una pieza tuya']].map(([tool, look, tip]) => h('button', { type: 'button', class: 'isl-btn', 'data-k': `t-${tool}`, tip, 'aria-pressed': String(st.tool === tool), html: look ? mark(look) : icon('eraser'), onclick: () => { st.tool = st.tool === tool ? null : tool; again(); } })) : null,
    mine && g.free ? h('button', { type: 'button', class: 'isl-btn', 'data-k': 'pay', tip: st.pay ? 'Construir cobra su costo' : 'Construir es gratis', 'aria-pressed': String(st.pay), html: mark('cards'), onclick: () => { st.pay = !st.pay; again(); } }, h('span', {}, 'Cobrar')) : null,
    mine && (g.free || g.canUndo) ? button('undo', '', 'Deshacer', () => ctx.send({ type: 'undo' }), icon('undo'), null, !g.canUndo) : null,
  ].flat().filter(Boolean) : [];
  const moves = hand || acts.length ? h('div', { class: `isl-moves${hand && kinds.length < 4 && acts.length < 3 ? ' tight' : ''}` }, hand, acts.length ? h('div', { class: 'isl-row isl-acts' }, ...acts) : null) : null; // tight: en el teléfono caben en una fila
  const setup = own && g.host === ctx.id && (g.fresh || g.free) ? h('div', { class: 'isl-setup' }, h('span', { tip: 'Puntos para ganar', html: mark('point') }), stepper('puntos para ganar', g.target, 8, 14, (value) => ctx.send({ type: 'target', value })), g.fresh ? button('board', '', 'Otra isla al azar', () => ctx.send({ type: 'board' }), icon('shuffle'), 'Otra isla') : null) : null;

  const tools = st.frame.tools(); const past = iconButton('history', 'Movimientos', () => showHistory(st.last[0].log)); past.classList.add('isl-past');
  mount(el, h('div', { class: 'isl' }, people, h('div', { class: 'isl-table' }, st.frame.node, dice, sum, past, tools),
    h('div', { class: 'isl-dock' }, h('p', { class: `isl-say${mine || owed ? ' mine' : ''}${over ? ' won' : ''}`, role: 'status' }, text), g.free ? null : setup, deal, five, g.free ? [shop, moves, setup] : [moves, shop])));
  replay(el, st, g, ctx.id);
}
