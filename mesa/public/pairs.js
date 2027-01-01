import { dialog, h, icon, iconButton, mount, playersBar, segmented, status, toolbar } from './ui.js';
import { board3d, zoom3d } from './tres.js';
import { zoomable, zoomTo } from './zoom.js';
import { LAYOUTS, PAIRS, THEMES, places } from './memorama.js';
import { isPicture, listDecks, ORIGINALS } from './mazos-guardados.js';
import { DECKS } from './temas.js';

const cardsOf = (list) => list.map(([name, image]) => ({ name, image }));
/** Cartas del catálogo en juego: se leen del mazo que manda el servidor (valores '#i'). */
const faceOf = (g, value) => (/^#\d+$/.test(value) ? g.deck?.[Number(value.slice(1))] : null);
const catalogFace = (card) => (card.image
  ? h('span', { class: 'pair-face' }, h('span', { class: 'pair-picture' }, isPicture(card.image) ? h('img', { src: card.image, alt: '' }) : card.image), h('span', { class: 'pair-name' }, card.name))
  : h('span', { class: 'pair-word' }, card.name));

/** Tablero: temas, catálogos base y guardados en este dispositivo; el catálogo de la mesa va aparte, «(en uso)», porque otro puede llamarse igual. */
function configure(g, ctx) {
  const theme = h('select'); const layout = h('select', {}, LAYOUTS.map((l) => new Option(l.name, l.id)));
  const pairs = h('select');
  const sent = new Map(); // valor del selector -> { count, payload } que se envía al repartir
  const option = (value, label, count, payload) => { sent.set(value, { count, payload }); return new Option(label, value); };
  const base = [{ value: 'o', name: 'Originales', cards: cardsOf(ORIGINALS) }, ...DECKS.map((deck) => ({ value: `t:${deck.id}`, name: deck.name, cards: cardsOf(deck.cards) }))];
  const deckOption = (deck) => option(deck.value, deck.name, deck.cards.length, { theme: 'mazo', deck: { name: deck.name, cards: deck.cards } });
  function limits(all = false) {
    const max = Math.min(PAIRS[1], sent.get(theme.value)?.count ?? PAIRS[1]);
    const selected = all ? max : Math.min(max, Number(pairs.value) || g.pairs);
    pairs.replaceChildren();
    for (let n = PAIRS[0]; n <= max; n++) pairs.add(new Option(n === max ? `${n} · todo` : n, n));
    pairs.value = selected;
  }
  // Se llama otra vez al llegar los guardados: conserva lo elegido si sigue en la lista.
  function fill(saved = []) {
    const mine = saved.map((deck) => ({ value: `s:${deck.name}`, name: deck.name, cards: deck.cards }));
    const prev = theme.value; sent.clear();
    theme.replaceChildren(...[
      h('optgroup', { label: 'Temas' }, THEMES.map((t) => option(t.id, `${t.icon} ${t.name}`, t.values.length, { theme: t.id }))),
      h('optgroup', { label: 'Catálogos' }, g.catalog ? option('mazo', `${g.catalog.name} (en uso)`, g.catalog.size, { theme: 'mazo' }) : null, base.map(deckOption)),
      mine.length ? h('optgroup', { label: 'Guardados' }, mine.map(deckOption)) : null,
    ].filter(Boolean));
    theme.value = sent.has(prev) ? prev : (g.catalog ? 'mazo' : g.theme);
    limits();
  }
  layout.value = g.layout;
  fill();
  theme.addEventListener('change', () => limits(true)); // otro catálogo entra completo
  listDecks().then(fill, () => {});
  const box = dialog('Tablero', h('div', { class: 'mesa-options' },
    h('label', {}, 'Tema', theme), h('label', {}, 'Parejas', pairs), h('label', {}, 'Acomodo', layout),
    iconButton('check', 'Repartir de nuevo', () => {
      box.close(); ctx.send({ type: 'setup', pairs: Number(pairs.value), layout: layout.value, ...sent.get(theme.value).payload });
    }, { primary: true })));
}

// Figura y color distintos por pareja: se reconocen también sin distinguir colores.
const SHAPES = {
  A: ['#c93648', '<circle cx="12" cy="12" r="9"/>'], B: ['#2f62c9', '<rect x="4" y="4" width="16" height="16" rx="3"/>'], C: ['#b87a05', '<path d="m12 2 3 6.5 7 .8-5.2 4.8 1.4 7L12 17.6 5.8 21l1.4-7L2 9.300l7-.8z"/>'], D: ['#2f7d43', '<path d="M12 3 22 20H2z"/>'],
  E: ['#7a45b5', '<path d="m12 2 9 10-9 10-9-10z"/>'], F: ['#b02f6b', '<path d="M12 21C5 16 2 12.5 2 8.500A5 5 0 0 1 12 6a5 5 0 0 1 10 2.500c0 4-3 7.5-10 12.500z"/>'], G: ['#0f7386', '<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/>'], H: ['#5b5470', '<path d="M17 3a9.5 9.5 0 1 0 4 13A8 8 0 0 1 17 3z"/>'],
};
const NAMES = { A: 'círculo', B: 'cuadro', C: 'estrella', D: 'triángulo', E: 'rombo', F: 'corazón', G: 'cruz', H: 'luna' };
const shape = (value) => `<svg viewBox="0 0 24 24" fill="${SHAPES[value][0]}" aria-hidden="true">${SHAPES[value][1]}</svg>`;
const tools = new WeakMap();
const frames = new WeakMap(); // marco con zoom: vive entre dibujos para no cortar un gesto a medias
function frameOf(el) {
  let st = frames.get(el); if (st) return st;
  st = { zoom: { k: 1, x: 0.5, y: 0.5 }, node: h('div', { class: 'pairs-view' }) }; frames.set(el, st);
  st.apply = () => {
    const { k, x, y } = st.zoom; const board = st.node.firstElementChild; st.node.classList.toggle('near', k > 1);
    if (board.classList.contains('pairs-board')) Object.assign(board.style, { width: `${k * 100}%`, height: `${k * 100}%`, left: `${(0.5 - x * k) * 100}%`, top: `${(0.5 - y * k) * 100}%` }); else zoom3d(st.zoom);
    st.out?.setAttribute('aria-disabled', String(k <= 1)); st.in?.setAttribute('aria-disabled', String(k >= 4));
  };
  zoomable(st.node, st.zoom, () => { const board = st.node.firstElementChild; return (board.classList.contains('pairs-board') ? st.node : board).getBoundingClientRect(); }, st.apply);
  return st;
}
export function render(el, g, ctx) {
  const tool = tools.get(el) || 'flip'; const free = g.free && !ctx.watch; const mine = g.turn === ctx.id && !ctx.watch; const blocked = g.mismatch.length > 0;
  const step = (player, delta) => h('button', { type: 'button', class: 'step', html: icon(delta > 0 ? 'plus' : 'minus'), tip: `${delta > 0 ? 'Sumar' : 'Restar'} un punto`, 'aria-label': `${delta > 0 ? 'Sumar' : 'Restar'} un punto a ${player.name}`, 'data-k': `${player.id}${delta}`, onclick: () => ctx.send({ type: 'score', playerId: player.id, delta }) });
  const setup = !ctx.watch && (g.free || g.finished || (!g.started && !g.cards.some((card) => card.open || card.found)));
  const pick = (index) => ctx.send({ type: free ? tool : 'flip', index });
  const cards = g.cards.map((card) => ({ ...card, face: faceOf(g, card.value),
    label: `Carta ${card.index + 1}${card.value ? `: ${faceOf(g, card.value)?.name || NAMES[card.value] || card.value}` : ''}`,
    disabled: card.removed || (!free && (card.found || card.open || !mine || blocked || g.finished)),
  }));
  const { spots, width, depth } = places(g.layout, cards.length);
  const variant = `${g.layout}-${g.pairs}`; const st = frameOf(el); const near = (factor) => { zoomTo(st.zoom, st.zoom.k * factor); st.apply(); };
  if (st.variant !== variant) { st.variant = variant; zoomTo(st.zoom, 1); }
  st.out = iconButton('zoomout', 'Alejar', () => near(1 / 1.5)); st.in = iconButton('zoomin', 'Acercar', () => near(1.5));
  st.node.style.cssText = ctx.tres ? '' : `width:min(100%, ${Math.min(720, Math.max(520, width * 64))}px);aspect-ratio:${width}/${depth}`;
  const board = ctx.tres ? board3d(el, 'pairs', { variant, deal: `${ctx.deal}-${g.hand}`, cards, spots, width, depth, deck: g.deck, pick }, 'Tablero')
    : h('div', { class: 'pairs-board', style: `--side:${100 / width}%` }, cards.map((card) => {
      const [x, z] = spots[card.index];
      return h('button', {
        type: 'button', 'data-k': `c${card.index}`, 'data-m': `c${card.index}${card.value || ''}`, 'data-enter': 'flip',
        class: `pair${card.value ? ' open' : ''}${card.found ? ' found' : ''}${card.removed ? ' removed' : ''}`,
        style: `left:${50 + (x - 0.5) * 100 / width}%;top:${50 + (z - 0.5) * 100 / depth}%`,
        html: SHAPES[card.value] ? shape(card.value) : '', 'aria-label': card.label,
        disabled: card.disabled, onclick: () => pick(card.index),
      }, card.face ? catalogFace(card.face) : card.value && !SHAPES[card.value] ? h('span', {}, card.value) : null);
    }));
  if (st.node.firstElementChild !== board) mount(st.node, board); st.apply();
  mount(el,
    playersBar(g.players, { me: ctx.id, turn: g.free || g.finished ? null : g.turn, winner: g.winner || [], meta: (player) => (free ? [step(player, -1), String(player.score), step(player, 1)] : String(g.free ? player.score : player.pairs)) }),
    st.node, cards.length > 30 ? toolbar(st.out, st.in) : null,
    setup ? toolbar(free ? segmented('Al tocar', [{ value: 'flip', icon: 'eye', tip: 'Tocar voltea la carta' }, { value: 'remove', icon: 'trash', tip: 'Tocar retira la carta' }], tool, (value) => { tools.set(el, value); render(el, g, ctx); }) : null, free ? iconButton('hide', 'Ocultar todas', () => ctx.send({ type: 'hide' })) : null,
      iconButton('board', 'Configurar tablero', () => configure(g, ctx)))
      : blocked && mine ? h('button', { type: 'button', class: 'btn primary', 'data-k': 'next', html: icon('right'), onclick: () => ctx.send({ type: 'continue' }) }, h('span', {}, 'Seguir')) : '',
    g.finished ? status(!g.winner?.length ? 'Partida abandonada.' : g.players.length === 1 ? `${g.attempts} intentos` : g.winner.length > 1 ? 'Empate' : g.winner[0] === ctx.id ? 'Ganaste' : `Ganó ${g.players.find((player) => player.id === g.winner[0])?.name}`) : '',
  );
}
