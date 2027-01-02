import { avatar, benched, h, icon, iconButton, mount, playersBar, showHistory, status, table, tint, toast, toolbar } from './ui.js';
import { board3d } from './tres.js';
import { frameOf } from './zoom.js';
import { backSVG, cardSVG, glyphSVG, helpOf, nameOf } from './tres/botiquin-arte.js';

const local = new WeakMap();
const pictures = new Map();
/** Cada cara se codifica una vez; las cartas de la página son imágenes ligeras. */
const picture = (card) => {
  const key = card ? `${card.kind}-${card.color}` : 'reverso';
  if (!pictures.has(key)) pictures.set(key, `data:image/svg+xml,${encodeURIComponent(card ? cardSVG(card) : backSVG)}`);
  return h('img', { src: pictures.get(key), alt: '', draggable: 'false' });
};
const LOCK = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11.5" fill="#ffd23f" stroke="#6b4a00"/><path d="M8.500 11V9a3.500 3.500 0 0 1 7 0v2" fill="none" stroke="#6b4a00" stroke-width="2"/><rect x="7" y="10.500" width="10" height="7.500" rx="2" fill="#6b4a00"/></svg>';
const STATES = { libre: 'sano', infectado: 'infectado', vacunado: 'vacunado', inmune: 'protegido para siempre' };
/** Turno del juego (guiado) o de la sala («Por turnos»); null si cualquiera puede jugar. */
const turnOf = (g) => g.turn ?? (g.free ? table.turn : null);
const myTurn = ({ g, ctx }) => !ctx.watch && (turnOf(g) === ctx.id || (g.free && !turnOf(g)));
const loose = (st) => st.g.free && myTurn(st) && !st.card && !st.marking; // libre: se puede levantar lo que hay en la mesa
const clear = (st) => { st.card = null; st.first = null; st.moves = []; st.lifted = null; st.marking = false; st.marked = new Set(); };

/** Qué se puede tocar ahora y qué hace cada toque; lo usan igual la mesa plana y la 3D. */
function targetsOf(st) {
  const { g, ctx } = st; const none = { organs: new Set(), bodies: new Set(), picked: new Set(), ghost: null, discard: false, deck: false };
  if (!myTurn(st)) return { ...none, hint: '' };
  const send = (action) => { clear(st); ctx.send(action); }; const again = () => draw(st);
  const deck = g.free && g.deck + g.discard.count ? () => send({ type: 'draw' }) : null;
  if (st.marking) return { ...none, hint: st.marked.size ? 'Toca el descarte' : 'Marca las cartas que tiras', discard: st.marked.size ? () => send({ type: 'discard', cards: [...st.marked] }) : null };
  if (st.lifted) { // libre: una carta de la mesa en el aire
    const { card, whole, organ } = st.lifted; const everyone = g.players.flatMap((player) => player.body.map((item) => item.id)).filter((id) => id !== organ);
    return { ...none, picked: new Set([organ]), lifted: card.id, hint: `${nameOf(card)}: elige a dónde va`, discard: () => send({ type: 'move', card: card.id, to: 'descarte' }),
      bodies: new Set(whole ? g.players.filter((player) => !player.body.some((item) => item.id === organ)).map((player) => player.id) : []), organs: new Set(whole ? [] : everyone), ghost: card,
      onBody: (player) => send({ type: 'move', card: card.id, to: 'cuerpo', player }), onOrgan: (target) => send({ type: 'move', card: card.id, to: 'organo', organ: target }) };
  }
  const card = g.hand.find((item) => item.id === st.card);
  if (!card) return { ...none, deck, hint: g.free ? 'Toca una carta tuya o de la mesa' : 'Elige una carta' };
  const options = g.options[card.id] || {}; const base = { ...none, deck, discard: () => send({ type: 'discard', cards: [card.id] }) }; const play = (extra) => send({ type: 'play', card: card.id, ...extra });
  if (options.bodies) {
    const hint = card.kind === 'organo' ? 'Ponlo en tu cuerpo' : card.color === 'guante' ? 'Toca a cualquiera: va para todos los demás' : 'Elige con quién cambias tu cuerpo';
    return { ...base, bodies: new Set(options.bodies), ghost: card.kind === 'organo' ? card : null, hint: options.bodies.length ? hint : card.kind === 'organo' ? 'Ya tienes ese órgano: puedes tirarlo' : 'No hay a quién: puedes tirarla', onBody: (player) => play({ player }) };
  }
  if (options.organs) return { ...base, organs: new Set(options.organs), ghost: card.kind === 'cuidado' ? null : card, hint: !options.organs.length ? 'No hay dónde usarla: puedes tirarla' : card.kind === 'virus' ? 'Elige qué órgano infectas' : card.kind === 'medicina' ? 'Elige qué órgano cuidas' : 'Elige qué órgano te llevas', onOrgan: (organ) => play({ organ }) };
  const pairs = options.pairs || {}; const spread = card.color === 'contagio'; const usedTo = st.moves.map((move) => move[1]); const usedFrom = st.moves.map((move) => move[0]);
  const left = (from) => (pairs[from] || []).filter((to) => !usedTo.includes(to)); const sources = Object.keys(pairs).filter((from) => !usedFrom.includes(from) && left(from).length);
  const first = st.first ?? (spread && sources.length === 1 ? sources[0] : null);
  const finish = (moves) => play({ moves });
  if (!first) return { ...base, organs: new Set(sources), picked: new Set(usedFrom), done: spread && st.moves.length ? () => finish(st.moves) : null, hint: !sources.length ? 'No hay dónde usarla: puedes tirarla' : spread ? 'Elige el virus que pasas' : 'Elige el primer órgano', onOrgan: (organ) => { st.first = organ; again(); } };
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

const hearts = (player, goal) => h('span', { class: 'bq-score', role: 'img', 'aria-label': `${player.healthy} de ${goal} órganos sanos` }, Array.from({ length: goal }, (_, i) => h('i', { class: i < player.healthy ? 'on' : '' })));
function flatOrgan(st, t, organ, player) {
  const live = t.organs.has(organ.id); const can = live || t.bodies.has(player.id) || t.picked.has(organ.id) || loose(st); const fx = st.fresh && st.g.event.organs?.includes(organ.id) ? ` fx-${st.g.event.kind}` : '';
  const seat = `[data-seat="${player.id}"]`; const by = `[data-seat="${st.g.event?.by}"]`;
  return h('button', { type: 'button', 'data-k': `o-${organ.id}`, disabled: !can, class: `bq-organ is-${organ.condition}${live ? ' live' : ''}${t.picked.has(organ.id) ? ' picked' : ''}${fx}`, 'aria-label': `${nameOf(organ.cards[0])} de ${player.name}, ${STATES[organ.condition]}`, onclick: (event) => { event.stopPropagation(); tapOrgan(st, t, organ.id, player.id); } },
    organ.cards.map((card, i) => h('span', { class: `bq-c${i ? ` on on${Math.min(i, 3)}` : ''}${t.lifted === card.id ? ' up' : ''}`, 'data-m': card.id, 'data-from': st.g.event ? by : seat }, picture(card))),
    live && t.ghost && t.ghost.kind !== 'organo' ? h('span', { class: `bq-c on on${Math.min(3, organ.cards.length)} ghost` }, picture(t.ghost)) : null,
    organ.condition === 'inmune' ? h('span', { class: 'bq-lock', html: LOCK }) : null);
}
function flatMat(st, t, player, mine) {
  const live = t.bodies.has(player.id); const { g, ctx } = st; const slots = Math.max(4, player.body.length + (live && t.ghost?.kind === 'organo' ? 1 : 0));
  return h('section', { class: `bq-mat${mine ? ' mine' : ''}${live ? ' live' : ''}${turnOf(g) === player.id ? ' turn' : ''}${g.winner === player.id ? ' winner' : ''}`, style: `${tint(seatOf(st, player.id))};--n:${slots}`, 'data-seat': player.id, 'aria-label': `Cuerpo de ${player.name}`, onclick: live ? () => t.onBody(player.id) : undefined },
    h('header', {}, live ? h('button', { type: 'button', class: 'bq-who', 'data-k': `b-${player.id}`, 'aria-label': `Elegir el cuerpo de ${player.name}`, onclick: (event) => { event.stopPropagation(); t.onBody(player.id); } }, avatar(player, seatOf(st, player.id)), h('b', {}, player.id === ctx.id ? 'Tú' : player.name)) : h('span', { class: 'bq-who' }, avatar(player, seatOf(st, player.id)), h('b', {}, player.id === ctx.id ? 'Tú' : player.name)),
      hearts(player, g.goal), h('span', { class: 'bq-held', 'aria-label': `${player.hand} cartas en la mano` }, h('i'), String(player.hand))),
    h('div', { class: 'bq-row' }, player.body.map((organ) => flatOrgan(st, t, organ, player)), Array.from({ length: slots - player.body.length }, (_, i) => h('span', { class: `bq-slot${!i && live && t.ghost?.kind === 'organo' ? ' next' : ''}` }, !i && live && t.ghost?.kind === 'organo' ? picture(t.ghost) : null))));
}
const seatOf = (st, id) => Math.max(0, st.ctx.players.findIndex((player) => player.id === id));
function flatTable(st, t, main) {
  const { g } = st; const rivals = g.players.filter((player) => player !== main);
  const pile = (key, label, run, ...inside) => h('button', { type: 'button', class: `bq-pile${run ? ' live' : ''}`, 'data-k': key, disabled: !run, 'aria-label': label, onclick: run || undefined }, ...inside);
  return h('div', { class: `bq-table${st.big ? ' big' : ''}${rivals.length === 1 ? ' duo' : ''}` },
    h('div', { class: 'bq-rivals' }, rivals.map((player) => flatMat(st, t, player, false))),
    h('div', { class: 'bq-piles' }, pile('deck', g.deck ? `Mazo: ${g.deck}` : 'Mazo vacío', t.deck, g.deck ? h('span', { class: 'bq-c' }, picture(null)) : h('span', { class: 'bq-hole' }, 'Mazo vacío'), h('b', {}, String(g.deck))),
      pile('discard', `Descarte: ${g.discard.count}`, t.discard, g.discard.top ? h('span', { class: 'bq-c', 'data-m': g.discard.top.id, 'data-from': `[data-seat="${g.event?.by}"]` }, picture(g.discard.top)) : h('span', { class: 'bq-hole', html: icon('trash') }), g.discard.count ? h('b', {}, String(g.discard.count)) : null)),
    main ? flatMat(st, t, main, true) : null);
}

function hand(st, t) {
  const { g } = st; const mine = myTurn(st);
  return h('div', { class: `bq-hand${mine ? '' : ' wait'}${g.hand.length > 3 ? ' many' : ''}`, role: 'group', 'aria-label': 'Tu mano' }, g.hand.map((card) => {
    const chosen = st.marking ? st.marked.has(card.id) : st.card === card.id; const usable = !mine || st.marking || Object.values(g.options[card.id] || {}).some((list) => (Array.isArray(list) ? list : Object.keys(list)).length);
    return h('button', { type: 'button', class: `bq-card${chosen ? ' chosen' : ''}${usable ? '' : ' idle'}${st.marking ? ' marking' : ''}`, 'data-k': `h-${card.id}`, 'data-m': card.id, 'data-from': '[data-k=deck]', 'aria-pressed': String(chosen), 'aria-label': `${nameOf(card)}. ${helpOf(card)}`, 'data-tip': helpOf(card), onclick: () => {
      if (!mine) { toast('Espera tu turno'); return; }
      if (st.marking) { if (!st.marked.delete(card.id)) { if (!g.free && st.marked.size >= 3) return; st.marked.add(card.id); } }
      else { const same = st.card === card.id; clear(st); if (!same) st.card = card.id; }
      draw(st);
    } }, picture(card), st.marking && chosen ? h('span', { class: 'bq-x', html: icon('trash') }) : null);
  }));
}
/** Al terminar, el cuerpo completo de quien ganó ocupa el lugar de la mano. */
function victory(st, player) {
  const { g, ctx } = st;
  return h('section', { class: 'bq-win', style: tint(seatOf(st, player.id)), 'aria-label': 'Resultado' }, h('h2', {}, avatar(player, seatOf(st, player.id)), player.id === ctx.id ? '¡Ganaste!' : `Ganó ${player.name}`),
    h('div', { class: 'bq-row', style: `--n:${Math.max(4, player.body.length)}` }, player.body.map((organ) => flatOrgan({ ...st, fresh: false, ctx: { ...ctx, watch: true } }, { organs: new Set(), bodies: new Set(), picked: new Set() }, organ, player))),
    g.host === ctx.id && !g.free ? h('button', { type: 'button', class: 'btn primary', 'data-k': 'again', html: icon('restart'), onclick: () => ctx.send({ type: 'restart' }) }, h('span', {}, 'Otra partida')) : null);
}

function draw(st) {
  const { el, g, ctx } = st; const t = targetsOf(st); const mine = g.players.find((player) => player.id === ctx.id); const main = mine || g.players[0]; const ended = g.phase === 'won'; const act = !ended && myTurn(st);
  let board; let frame = null;
  if (ctx.tres) {
    board = board3d(el, 'botiquin', { g, turn: turnOf(g), me: ctx.id, main: main?.id, t, seats: g.players.map((player) => ({ ...player, index: seatOf(st, player.id), label: player.id === ctx.id ? 'Tú' : player.name })), tapOrgan: (organ, owner) => tapOrgan(st, t, organ, owner), loose: loose(st) }, 'Mesa de Virus');
    frame = frameOf(el); if (frame.node.firstElementChild !== board) frame.node.replaceChildren(board); frame.apply();
  } else board = flatTable(st, t, main);
  const scores = new Map(g.players.map((player) => [player.id, player])); const bar = playersBar(ctx.players, { me: ctx.id, turn: g.turn, winner: g.winner, hide: (player) => !scores.has(player.id) && !benched.has(player.id), meta: (player) => (scores.has(player.id) ? `${scores.get(player.id).healthy}/${g.goal}` : '') }); bar.classList.add('bq-players'); if (ctx.players.length > 3) bar.classList.add('tight');
  const tools = frame?.tools(); const zoom = tools ? [...tools.children] : g.players.length > 2 ? [iconButton(st.big ? 'zoomout' : 'zoomin', st.big ? 'Alejar' : 'Acercar', () => { st.big = !st.big; draw(st); })] : [];
  const fresh = st.card && g.hand.find((card) => card.id === st.card);
  const acts = [
    act && t.done ? iconButton('check', 'Terminar el contagio', t.done, { primary: true, label: 'Listo' }) : null,
    act && g.hand.length ? iconButton('trash', st.marking ? 'Tirar las marcadas' : st.card ? 'Tirar esta carta' : 'Tirar cartas', () => { if (st.marking && !st.marked.size) { clear(st); draw(st); } else if (t.discard) t.discard(); else { clear(st); st.marking = true; draw(st); } }, { primary: st.marking && st.marked.size > 0, pressed: st.marking && !st.marked.size ? true : undefined, label: st.marking && st.marked.size ? `Tirar ${st.marked.size}` : undefined }) : null,
    act && st.marking && st.marked.size ? iconButton('close', 'Cancelar', () => { clear(st); draw(st); }) : null,
    act && st.lifted ? iconButton('hand', 'A tu mano', () => { const { card } = st.lifted; clear(st); ctx.send({ type: 'move', card: card.id, to: 'mano' }); }) : null,
    act && g.free ? [iconButton('takecard', 'Robar', () => ctx.send({ type: 'draw' })), iconButton('shuffle', 'Barajar el descarte', () => ctx.send({ type: 'reshuffle' }), { disabled: !g.discard.count }), iconButton('undo', 'Deshacer', () => { clear(st); ctx.send({ type: 'undo' }); }, { disabled: !g.canUndo })] : null,
  ];
  const scrolls = ['.bq-rivals', '.bq-hand'].map((name) => { const node = el.querySelector(name); return [name, node?.scrollTop, node?.scrollLeft]; });
  mount(el, bar, h('div', { class: 'bq-board' }, frame?.node || board),
    h('div', { class: 'bq-dock' },
      h('div', { class: 'bq-say' }, fresh ? h('span', { class: 'bq-icon', html: glyphSVG(fresh) }) : null, status((act && t.hint) || g.log[0] || ''), toolbar(...acts)),
      h('div', { class: 'bq-play' }, ended && g.winner ? victory(st, scores.get(g.winner)) : !ctx.watch && mine ? hand(st, t) : null,
        toolbar(...zoom, iconButton('history', 'Movimientos', () => showHistory(g.log))))));
  for (const [name, top, left] of scrolls) { const node = el.querySelector(name); if (node && top !== undefined) { node.scrollTop = top; node.scrollLeft = left; } }
  st.fresh = false;
}
export function render(el, g, ctx) {
  let st = local.get(el); if (!st) { st = { el, big: false, seen: g.event?.n ?? 0 }; clear(st); local.set(el, st); }
  const body = new Map(g.players.flatMap((player) => player.body.map((organ) => [organ.id, organ.cards]))); const cards = new Set(g.hand.map((card) => card.id));
  if (st.card && !cards.has(st.card)) clear(st);
  if ([st.first, ...st.moves.flat()].some((id) => id && !body.has(id)) || (st.lifted && !body.get(st.lifted.organ)?.some((card) => card.id === st.lifted.card.id)) || !myTurn({ g, ctx })) clear(st);
  st.marked = new Set([...st.marked].filter((id) => cards.has(id)));
  st.fresh = Boolean(g.event) && g.event.n !== st.seen; st.seen = g.event?.n ?? 0; st.g = g; st.ctx = ctx; draw(st);
}
