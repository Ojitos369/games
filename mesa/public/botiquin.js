// Virus: mesa 3D a pantalla completa, mano propia abajo y acciones en las orillas.
import { avatar, h, icon, iconButton, menu, tint, toast } from './ui.js';
import { board3d, under3d } from './tres.js';
import { frameOf } from './zoom.js';
import { edge, hud, rule } from './marco.js';
import { sortable } from './arrastre.js';
import { adopt, sync } from './mano.js';
import { backSVG, cardSVG, helpOf, nameOf } from './tres/botiquin-arte.js';

const local = new WeakMap(); const STORE = 'sobremesa-virus';
const pictures = new Map();
/** Cada cara se codifica una vez; las cartas de la página son imágenes ligeras. */
const picture = (card) => {
  const key = card ? `${card.kind}-${card.color}` : 'reverso';
  if (!pictures.has(key)) pictures.set(key, `data:image/svg+xml,${encodeURIComponent(card ? cardSVG(card) : backSVG)}`);
  return h('img', { src: pictures.get(key), alt: '', draggable: 'false' });
};
const HEART = '<svg class="ico" viewBox="0 0 24 24" fill="#e4405f" aria-hidden="true"><path d="M12 20.500C5 15.500 2.500 12 2.500 8.500a4.800 4.800 0 0 1 9.500-1.300 4.800 4.800 0 0 1 9.500 1.300c0 3.500-2.500 7-9.500 12z"/></svg>';
const STATES = { libre: 'Sano', infectado: 'Infectado', vacunado: 'Vacunado', inmune: 'Protegido para siempre' };
const COLORS = ['corazon', 'estomago', 'cerebro', 'hueso', 'comodin']; const KINDS = ['organo', 'medicina', 'virus', 'cuidado'];
/** Turno del juego (guiado) o de la sala («Por turnos»); null si cualquiera puede jugar. */
const turnOf = ({ g, ctx }) => g.turn ?? (ctx.turns ? ctx.turn : null);
const myTurn = (st) => !st.ctx.watch && st.g.phase !== 'won' && (turnOf(st) === st.ctx.id || (st.g.free && !turnOf(st)));
const loose = (st) => st.g.free && myTurn(st) && !st.card && !st.marking; // libre: se puede levantar lo que hay en la mesa
const clear = (st) => { st.card = null; st.first = null; st.moves = []; st.lifted = null; st.marking = false; st.marked = new Set(); };

/** Qué se puede tocar ahora y qué hace cada toque. */
function targetsOf(st) {
  const { g, ctx } = st; const none = { organs: new Set(), bodies: new Set(), picked: new Set(), ghost: null, discard: false, deck: false };
  if (!myTurn(st)) return { ...none, hint: null };
  const send = (action) => { clear(st); ctx.send(action); }; const again = () => draw(st);
  const deck = g.free && g.deck + g.discard.count ? () => send({ type: 'draw' }) : null;
  if (st.marking) return { ...none, hint: st.marked.size ? 'Toca el descarte' : 'Marca las cartas que tiras', discard: st.marked.size ? () => send({ type: 'discard', cards: [...st.marked] }) : null };
  if (st.lifted) { // libre: una carta de la mesa en el aire
    const { card, whole, organ } = st.lifted; const everyone = g.players.flatMap((player) => player.body.map((item) => item.id)).filter((id) => id !== organ);
    return { ...none, picked: new Set([organ]), lifted: card.id, hint: `¿A dónde va ${nameOf(card)}?`, discard: () => send({ type: 'move', card: card.id, to: 'descarte' }),
      bodies: new Set(whole ? g.players.filter((player) => !player.body.some((item) => item.id === organ)).map((player) => player.id) : []), organs: new Set(whole ? [] : everyone), ghost: card,
      onBody: (player) => send({ type: 'move', card: card.id, to: 'cuerpo', player }), onOrgan: (target) => send({ type: 'move', card: card.id, to: 'organo', organ: target }) };
  }
  const card = g.hand.find((item) => item.id === st.card);
  if (!card) return { ...none, deck, hint: null };
  const options = g.options[card.id] || {}; const base = { ...none, deck, discard: () => send({ type: 'discard', cards: [card.id] }) }; const play = (extra) => send({ type: 'play', card: card.id, ...extra });
  if (options.bodies) {
    const hint = card.kind === 'organo' ? (g.free ? '¿En qué cuerpo?' : 'Ponlo en tu cuerpo') : card.color === 'guante' ? 'Va para todos los demás' : '¿Con quién cambias tu cuerpo?';
    return { ...base, bodies: new Set(options.bodies), ghost: card.kind === 'organo' ? card : null, hint: options.bodies.length ? hint : card.kind === 'organo' ? 'Ya lo tienes: puedes tirarlo' : 'No hay a quién', onBody: (player) => play({ player }) };
  }
  if (options.organs) return { ...base, organs: new Set(options.organs), ghost: card.kind === 'cuidado' ? null : card, hint: !options.organs.length ? 'No hay dónde usarla' : card.kind === 'virus' ? '¿Qué órgano infectas?' : card.kind === 'medicina' ? '¿Qué órgano cuidas?' : '¿Qué órgano te llevas?', onOrgan: (organ) => play({ organ }) };
  const pairs = options.pairs || {}; const spread = card.color === 'contagio'; const usedTo = st.moves.map((move) => move[1]); const usedFrom = st.moves.map((move) => move[0]);
  const left = (from) => (pairs[from] || []).filter((to) => !usedTo.includes(to)); const sources = Object.keys(pairs).filter((from) => !usedFrom.includes(from) && left(from).length);
  const first = st.first ?? (spread && sources.length === 1 ? sources[0] : null);
  const finish = (moves) => play({ moves });
  if (!first) return { ...base, organs: new Set(sources), picked: new Set(usedFrom), done: spread && st.moves.length ? () => finish(st.moves) : null, hint: !sources.length ? 'No hay dónde usarla' : spread ? 'Elige el virus que pasas' : 'Elige el primer órgano', onOrgan: (organ) => { st.first = organ; again(); } };
  return { ...base, organs: new Set(left(first)), picked: new Set([first, ...usedFrom]), done: spread && st.moves.length ? () => finish(st.moves) : null, hint: spread ? '¿A quién se lo pasas?' : '¿Por cuál lo cambias?',
    onPicked: (organ) => { if (organ === st.first) { st.first = null; again(); } },
    onOrgan: (organ) => {
      if (!spread) { play({ organ: first, other: organ }); return; }
      st.moves.push([first, organ]); st.first = null; const to = [...usedTo, organ]; const from = [...usedFrom, first];
      if (Object.keys(pairs).some((id) => !from.includes(id) && pairs[id].some((item) => !to.includes(item)))) again(); else finish(st.moves);
    } };
}
/** Libre: cada toque en un órgano baja por su montón, de la carta de encima al órgano completo. */
function lift(st, organ) {
  const { cards } = st.g.players.flatMap((player) => player.body).find((item) => item.id === organ); const at = st.lifted?.organ === organ ? cards.findIndex((card) => card.id === st.lifted.card.id) : cards.length;
  st.lifted = at > 0 ? { organ, card: cards[at - 1], whole: at === 1 } : null; draw(st);
}
function tapOrgan(st, t, organ, owner) {
  if (t.organs.has(organ)) t.onOrgan(organ); else if (t.bodies.has(owner)) t.onBody(owner); else if (t.onPicked && t.picked.has(organ)) t.onPicked(organ); else if (loose(st)) lift(st, organ);
}

const seatOf = (st, id) => Math.max(0, st.ctx.players.findIndex((player) => player.id === id));
const labelOf = (st, player) => (player.id === st.ctx.id ? 'Tú' : player.name);
/** La mesa se puede volver a pintar sola: mientras se arrastra una carta, la mano no se toca. */
function paintTable(st, t) {
  const { el, g, ctx } = st; const main = g.players.find((player) => player.id === ctx.id) || g.players[0];
  return board3d(el, 'botiquin', { g, turn: turnOf(st), me: ctx.id, main: main?.id, t, drag: st.drag, hot: st.hot, seats: g.players.map((player) => ({ ...player, index: seatOf(st, player.id), label: labelOf(st, player) })), tapOrgan: (organ, owner) => tapOrgan(st, t, organ, owner), loose: loose(st) }, 'Mesa de Virus');
}

/** Lo que recibe una carta soltada en la mesa: {organ, owner}, {body}, {pile} o null. Un cuerpo con un solo órgano posible vale por ese órgano. */
function landing(st, t, key) {
  const { players } = st.g; if (key === 'discard') return t.discard ? { pile: true } : null;
  if (key?.startsWith('o-')) { const organ = key.slice(2).split('.')[0]; const owner = players.find((player) => player.body.some((item) => item.id === organ))?.id; if (t.bodies.has(owner)) return { body: owner }; if (t.organs.has(organ)) return { organ, owner }; key = `b-${owner}`; }
  if (!key?.startsWith('b-')) return null; const id = key.slice(2); if (t.bodies.has(id)) return { body: id };
  const fits = (players.find((player) => player.id === id)?.body || []).filter((organ) => t.organs.has(organ.id)); return fits.length === 1 ? { organ: fits[0].id, owner: id } : null;
}
/** Una carta de la mano va por encima de la mesa: se iluminan sus destinos y el que recibiría la carta. */
function dragOver(st, card, x, y) {
  if (st.marking) return; // se están marcando cartas para tirar
  const say = (text) => { const note = st.el.querySelector('.hud-note'); if (note) note.textContent = text || ''; };
  st.el.querySelector('.bq-hand')?.classList.toggle('away', x !== null);
  if (x === null) { if (st.drag) { clear(st); st.drag = false; st.hot = null; paintTable(st, targetsOf(st)); say(st.note); } return; }
  if (!myTurn(st)) return; const start = !st.drag; if (start) { clear(st); st.card = card.id; st.drag = true; paintTable(st, targetsOf(st)); }
  const t = targetsOf(st); const spot = landing(st, t, under3d(x, y)?.key); const hot = spot && (spot.pile ? 'discard' : spot.body || spot.organ); if (start) say(t.hint);
  if (hot !== st.hot) { st.hot = hot; paintTable(st, t); }
}
function dropCard(st, card, x, y) {
  if (st.marking) return;
  if (!myTurn(st)) { toast('Espera tu turno'); draw(st); return; }
  clear(st); st.card = card.id; st.drag = true; const t = targetsOf(st); paintTable(st, t); const key = under3d(x, y)?.key; const spot = landing(st, t, key); st.drag = false; st.hot = null;
  if (spot?.pile) t.discard(); else if (spot?.body) t.onBody(spot.body); else if (spot) t.onOrgan(spot.organ); else if (!key) clear(st); // sobre un cuerpo con varias opciones, la carta queda elegida
  draw(st);
}

function hand(st) {
  const { g, ctx } = st; const mine = myTurn(st); const key = `${ctx.id}-${ctx.deal}`;
  if (st.order?.key !== key) { let saved = null; try { saved = JSON.parse(sessionStorage.getItem(STORE)); } catch { /* sin almacenamiento */ } st.order = { key, sort: 'mine', order: [], ...(saved?.key === key ? saved : {}), groups: [], sel: new Set() }; }
  const o = st.order; sync(o, g.hand.map((card) => card.id)); try { sessionStorage.setItem(STORE, JSON.stringify({ key, sort: o.sort, order: o.order })); } catch { /* sin almacenamiento: dura esta visita */ }
  const suit = (card) => (card.kind === 'cuidado' ? 9 : COLORS.indexOf(card.color)); const kind = (card) => KINDS.indexOf(card.kind); const by = { color: (a, b) => suit(a) - suit(b) || kind(a) - kind(b), kind: (a, b) => kind(a) - kind(b) || suit(a) - suit(b), mine: (a, b) => o.order.indexOf(a.id) - o.order.indexOf(b.id) }[o.sort];
  const root = h('div', { class: `bq-hand own-hand${mine || g.phase === 'won' ? '' : ' wait'}`, role: 'group', 'aria-label': 'Tu mano' }, [...g.hand].sort(by).map((card) => {
    const chosen = st.marking ? st.marked.has(card.id) : st.card === card.id; const usable = !mine || st.marking || Object.values(g.options[card.id] || {}).some((list) => (Array.isArray(list) ? list : Object.keys(list)).length);
    const node = h('button', { type: 'button', class: `bq-card${chosen ? ' chosen' : ''}${usable ? '' : ' idle'}${st.marking ? ' marking' : ''}${o.fresh.has(card.id) ? ' fresh' : ''}`, 'data-k': `h-${card.id}`, 'data-m': card.id, 'data-card': card.id, 'aria-pressed': String(chosen), 'aria-label': `${nameOf(card)}. ${helpOf(card)}`, 'data-tip': helpOf(card), onclick: () => {
      if (!mine) { toast('Espera tu turno'); return; }
      if (st.marking) { if (!st.marked.delete(card.id)) st.marked.add(card.id); }
      else { const same = st.card === card.id; clear(st); if (!same) st.card = card.id; }
      draw(st);
    } }, picture(card), st.marking && chosen ? h('span', { class: 'bq-x', html: icon('trash') }) : null);
    if (o.fresh.has(card.id)) node.style.setProperty('--since', `${o.fresh.get(card.id) - Date.now()}ms`); return node;
  }));
  for (const node of root.children) { const card = g.hand.find((item) => item.id === node.dataset.card); sortable(node, { root, item: '[data-card]', done: () => { adopt(o, [], [...root.children].map((each) => each.dataset.card).filter(Boolean)); draw(st); }, over: (at, y) => (at === null ? dragOver(st, card, null) : dragOver(st, card, at, y)), out: (x, y) => dropCard(st, card, x, y) }); }
  return root;
}
const orderButton = (st) => { const o = st.order; const sorted = (value, name, label) => ({ icon: name, label, on: o.sort === value, run: () => { o.sort = value; draw(st); } }); return edge('order', 'Ordenar la mano', (event) => menu(event.currentTarget, [sorted('color', 'palette', 'Por color'), sorted('kind', 'cards', 'Por tipo'), sorted('mine', 'hand', 'Personalizado')])); };

/** Un órgano con lo que tiene encima, para el detalle y el resultado. */
const organView = (organ) => h('span', { class: `bq-organ is-${organ.condition}`, role: 'img', 'aria-label': `${nameOf(organ.cards[0])}: ${STATES[organ.condition]}` }, organ.cards.map((card) => h('span', { class: 'bq-c' }, picture(card))));
function victory(st, player) {
  const { g, ctx } = st;
  return [h('h2', { class: 'bq-won', style: tint(seatOf(st, player.id)) }, avatar(player, seatOf(st, player.id)), player.id === ctx.id ? '¡Ganaste!' : `Ganó ${player.name}`), h('div', { class: 'bq-row' }, player.body.map(organView)),
    g.free ? iconButton('check', 'Seguir en la mesa', () => { st.closed = true; draw(st); }, { label: 'Seguir' }) : ctx.room.restart ? iconButton('restart', 'Otra partida', () => ctx.send({ type: 'restart' }), { primary: true, label: 'Otra partida' }) : null];
}

function draw(st) {
  const { el, g, ctx } = st; const t = targetsOf(st); const act = myTurn(st); const scores = new Map(g.players.map((player) => [player.id, player])); const plays = !ctx.watch && scores.has(ctx.id); const again = () => draw(st);
  if (!g.winner) st.closed = false; const winner = !st.closed && scores.get(g.winner); const mine = plays && !winner && g.phase !== 'won' ? hand(st) : null;
  const trash = () => { if (t.discard) t.discard(); else if (st.marking) { clear(st); again(); } else { clear(st); st.marking = true; again(); } };
  st.note = winner ? '' : t.hint ?? (act && !g.free ? 'Te toca' : ctx.watch ? undefined : g.log[0] || '');
  hud(el, ctx, { frame: frameOf(el).show(paintTable(st, t)), turn: turnOf(st) ?? (g.phase === 'won' ? null : ctx.turn), winner: g.winner, note: st.note, history: () => g.log,
    count: (player) => { const seat = scores.get(player.id); return seat ? h('span', { class: 'tally', html: HEART, 'data-tip': 'Órganos sanos' }, h('b', { class: 'done' }, String(seat.healthy)), h('i', {}, '/'), h('b', {}, String(g.goal))) : null; },
    detail: (player) => { const seat = scores.get(player.id); return seat ? [rule('Cartas en la mano', String(seat.hand)), ...seat.body.map((organ) => h('div', { class: 'rule bq-line' }, organView(organ), h('b', {}, nameOf(organ.cards[0])), h('span', {}, STATES[organ.condition])))] : null; },
    hand: mine, over: winner ? victory(st, winner) : null,
    call: act && (t.done || st.marking || st.lifted) ? [t.done ? iconButton('check', 'Terminar el contagio', t.done, { primary: true, label: 'Listo' }) : null,
      st.lifted ? iconButton('hand', 'A tu mano', () => { const { card } = st.lifted; clear(st); ctx.send({ type: 'move', card: card.id, to: 'mano' }); }, { label: 'A tu mano' }) : null,
      st.marking ? iconButton('close', 'Cancelar', () => { clear(st); again(); }, { label: 'Cancelar' }) : null].filter(Boolean).map((node) => { node.classList.add('edge'); return node; }) : null,
    left: mine ? [orderButton(st), g.free ? edge('takecard', 'Robar', () => ctx.send({ type: 'draw' }), { disabled: !act || !(g.deck + g.discard.count) }) : null] : null,
    right: mine ? [g.free ? edge('undo', 'Deshacer o barajar', (event) => menu(event.currentTarget, [{ icon: 'undo', label: 'Deshacer', run: () => { clear(st); ctx.send({ type: 'undo' }); }, off: !act ? 'Espera tu turno' : g.canUndo ? null : 'No hay nada que deshacer' }, { icon: 'shuffle', label: 'Barajar el descarte', run: () => ctx.send({ type: 'reshuffle' }), off: !act ? 'Espera tu turno' : g.discard.count ? null : 'El descarte está vacío' }])) : null,
      edge('trash', st.marking && st.marked.size ? 'Tirar las marcadas' : st.card || st.lifted ? 'Tirar esta carta' : 'Tirar cartas', trash, { disabled: !act || !(g.hand.length || st.lifted), primary: Boolean(t.discard), pressed: st.marking && !st.marked.size ? true : undefined, badge: st.marking && st.marked.size ? st.marked.size : null })] : null });
  el.querySelector('.hud-players .active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); // en vertical la lista es un renglón que se desplaza
}
export function render(el, g, ctx) {
  let st = local.get(el); if (!st) { st = { el, closed: false, drag: false, hot: null }; clear(st); local.set(el, st); }
  st.g = g; st.ctx = ctx; const body = new Map(g.players.flatMap((player) => player.body.map((organ) => [organ.id, organ.cards]))); const cards = new Set(g.hand.map((card) => card.id));
  if ((st.card && !cards.has(st.card)) || [st.first, ...st.moves.flat()].some((id) => id && !body.has(id)) || (st.lifted && !body.get(st.lifted.organ)?.some((card) => card.id === st.lifted.card.id)) || !myTurn(st)) clear(st);
  st.marked = new Set([...st.marked].filter((id) => cards.has(id))); draw(st);
}
