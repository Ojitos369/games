// Memorama: las cartas llenan la pantalla y las acciones van en las orillas.
import { again, h, icon, iconButton, stepper } from './ui.js';
import { edge, hud, rule, tally } from './marco.js';
import { board3d } from './tres.js';
import { frameOf } from './zoom.js';
import { LAYOUTS, PAIRS, THEMES, places } from './memorama.js';
import { listDecks, ORIGINALS } from './mazos-guardados.js';
import { DECKS } from './temas.js';

const cardsOf = (list) => list.map(([name, image]) => ({ name, image }));
/** Cartas del catálogo en juego: se leen del mazo que manda el servidor (valores '#i'). */
const faceOf = (g, value) => (/^#\d+$/.test(value) ? g.deck?.[Number(value.slice(1))] : null);
/** Formulario de las reglas: temas, catálogos base y guardados en este dispositivo; el catálogo de la mesa va aparte, «(en uso)», porque otro puede llamarse igual. */
function form(g, ctx) {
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
  return h('div', { class: 'mesa-options' },
    h('label', {}, 'Tema', theme), h('label', {}, 'Parejas', pairs), h('label', {}, 'Acomodo', layout),
    iconButton('check', 'Repartir de nuevo', () => ctx.send({ type: 'setup', pairs: Number(pairs.value), layout: layout.value, ...sent.get(theme.value).payload }), { primary: true, label: 'Repartir de nuevo' }));
}
const forms = new WeakMap(); // el formulario vive entre dibujos: conserva lo elegido hasta que se reparte
function formOf(el, g, ctx) { const key = `${ctx.deal}-${g.hand}`; let st = forms.get(el); if (st?.key !== key) { st = { key, node: form(g, ctx) }; forms.set(el, st); } return st.node; }

const NAMES = { A: 'círculo', B: 'cuadro', C: 'estrella', D: 'triángulo', E: 'rombo', F: 'corazón', G: 'cruz', H: 'luna' };
const removing = new WeakSet(); // en libre, tocar retira la carta en vez de voltearla
/** Pantalla acostada y baja: «Seguir» va a un lado para no quitarle alto a la mesa. */
const low = () => innerHeight <= 480 && innerWidth > innerHeight;
/** Proporción aproximada del hueco libre, ya contada la inclinación de la cámara. */
const hole = () => 0.9 * (innerWidth - (innerWidth > innerHeight ? 190 : 16)) / (innerHeight - (low() ? 76 : 150));
let last = null; // para acomodar otra vez las cartas al girar la pantalla
export function render(el, g, ctx) {
  const free = g.free && !ctx.watch; const mine = g.turn === ctx.id && !ctx.watch; const blocked = g.mismatch.length > 0; const solo = !g.free && g.players.length === 1; const remove = free && removing.has(el);
  const setup = !ctx.watch && ctx.host === ctx.id && (g.free || g.finished || (!g.started && !g.cards.some((card) => card.open || card.found)));
  const redraw = again(el, render, g, ctx); const points = (player) => (g.free ? player.score : player.pairs); const person = (id) => g.players.find((player) => player.id === id);
  const cards = g.cards.map((card) => ({ ...card,
    label: `Carta ${card.index + 1}${card.value ? `: ${faceOf(g, card.value)?.name || NAMES[card.value] || card.value}` : ''}`,
    disabled: card.removed || (!free && (card.found || card.open || !mine || blocked || g.finished)),
  }));
  const table = places(g.layout, cards.length, hole()); const variant = `${g.layout}-${g.pairs}-${table.width}`; last = { el, redraw, variant, count: cards.length, layout: g.layout, pairs: g.pairs };
  const frame = frameOf(el); frame.reset(variant);
  frame.show(board3d(el, 'pairs', { variant, deal: `${ctx.deal}-${g.hand}`, cards, ...table, deck: g.deck, pick: (index) => ctx.send({ type: remove ? 'remove' : 'flip', index }) }, 'Tablero'));
  // Su lugar queda reservado aunque no se vea: así la mesa no cambia de tamaño en cada turno.
  const next = g.free || g.finished || ctx.watch ? null : h('button', { type: 'button', class: 'btn primary', 'data-k': 'next', style: blocked && mine ? undefined : 'visibility:hidden', html: icon('right'), onclick: () => ctx.send({ type: 'continue' }) }, h('span', {}, 'Seguir'));
  const result = () => (!g.winner?.length ? 'Partida abandonada' : solo ? '¡Completo!' : g.winner.length > 1 ? 'Empate' : g.winner[0] === ctx.id ? '¡Ganaste!' : `Ganó ${person(g.winner[0])?.name}`);
  const tools = free ? [edge('cards', 'Ocultar todas', () => ctx.send({ type: 'hide' }), { disabled: !g.cards.some((card) => card.open && !card.removed) }), edge('trash', 'Retirar cartas al tocarlas', () => { if (remove) removing.delete(el); else removing.add(el); redraw(); }, { pressed: remove })] : null;
  const side = low() || (free && innerWidth > innerHeight); // en vertical van al centro: a la derecha taparían cartas
  hud(el, ctx, { frame, players: g.players, turn: g.free ? undefined : g.finished || solo ? null : g.turn, winner: g.winner || [],
    note: g.finished ? '' : blocked && mine ? 'Distintas' : solo && g.attempts ? `${g.attempts} ${g.attempts === 1 ? 'intento' : 'intentos'}` : remove ? 'Retirar' : undefined,
    count: (player) => tally('cards', points(player)),
    detail: (player) => rule(g.free ? 'Puntos' : 'Parejas', free ? stepper(`puntos de ${player.name}`, player.score, -Infinity, Infinity, (value) => ctx.send({ type: 'score', playerId: player.id, delta: value - player.score })) : String(points(player))),
    rules: () => (setup ? [formOf(el, g, ctx)] : [rule('Tema', g.catalog?.name || THEMES.find((theme) => theme.id === g.theme)?.name), rule('Parejas', String(g.pairs)), rule('Acomodo', LAYOUTS.find((layout) => layout.id === g.layout)?.name)]),
    over: g.finished ? [h('h2', {}, result()), solo ? h('p', {}, `${g.attempts} intentos`) : g.winner?.length ? tally('cards', person(g.winner[0])?.pairs) : null, ctx.room.restart ? iconButton('restart', 'Otra partida', () => ctx.send({ type: 'restart' }), { primary: true, label: 'Otra partida' }) : null] : null,
    center: side ? null : tools || next, right: side ? tools || next : null });
}
const shape = () => `${low()}${innerWidth > innerHeight}`; let was = shape();
addEventListener('resize', () => { if (!last?.el.isConnected) return; const { width } = places(last.layout, last.count, hole()); if (shape() !== was || `${last.layout}-${last.pairs}-${width}` !== last.variant) { was = shape(); last.redraw(); } });
