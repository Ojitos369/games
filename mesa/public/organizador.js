// Organizador privado de la mano (Uno y Rummi): todo vive en este navegador, nunca se envía al servidor.
import { h, icon, iconButton, segmented } from './ui.js';
const local = new WeakMap();
const glyph = (body) => `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const ARRIVAL = glyph('<path d="M4 6h9M4 12h6M4 18h9M18 5v14m-3-3 3 3 3-3"/>');
const BY_COLOR = glyph('<rect x="3" y="3" width="18" height="18" rx="5"/><g fill="currentColor" stroke="none"><circle cx="8.5" cy="9" r="2.2"/><circle cx="15.5" cy="9" r="2.2"/><circle cx="12" cy="15.500" r="2.2"/></g>');
const BY_NUMBER = glyph('<rect x="3" y="3" width="18" height="18" rx="5"/><path d="m7 9.500 2-1.500v8M12.500 9.800a2 2 0 1 1 3.600 1.300L12.500 16h4"/>');
const EDIT = glyph('<path d="m4 20 1-4.500L16 4.500a2 2 0 0 1 2.800 0l.7.700a2 2 0 0 1 0 2.800L8.500 19zM14 6.500l3.500 3.500"/>');

/** Quita de la organización lo que ya no está en la mano; una partida nueva reutiliza ids y empieza limpia. */
function sync(st, hand, fresh) {
  const ids = new Set(hand.map((card) => card.id)); const has = (id) => ids.has(id);
  // Ninguna jugada suelta quita y añade a la vez: en el estado inicial eso solo ocurre al reiniciar.
  if (fresh && !st.known.every(has) && hand.some((card) => !st.known.includes(card.id))) Object.assign(st, { groups: [], order: [], editing: false, picked: new Set(), sort: st.sort === 'custom' ? 'arrival' : st.sort });
  st.known = [...ids];
  st.groups = st.groups.map((group) => group.filter(has)).filter((group) => group.length);
  st.order = st.order.filter(has); st.picked = new Set([...st.picked].filter(has));
}
function sortCards(cards, st, { color, number }) {
  const place = (card) => { const at = st.order.indexOf(card.id); return at < 0 ? st.order.length : at; }; // lo recién robado va al final
  const compare = {
    color: (a, b) => color(a) - color(b) || number(a) - number(b),
    number: (a, b) => number(a) - number(b) || color(a) - color(b),
    custom: (a, b) => place(a) - place(b),
  }[st.sort];
  return compare ? [...cards].sort(compare) : cards; // la mano del servidor ya viene en orden de llegada
}
/** Bloques visibles: grupos manuales, luego automáticos y al final lo suelto. */
function blocksOf(st, hand, keys) {
  const byId = new Map(hand.map((card) => [card.id, card])); const grouped = new Set(st.groups.flat());
  const manual = st.groups.map((group) => ({ manual: true, tray: true, cards: group.map((id) => byId.get(id)) }));
  const loose = sortCards(hand.filter((card) => !grouped.has(card.id)), st, keys);
  if (!st.auto) return [...manual, { cards: loose }];
  const sections = new Map();
  for (const card of loose) { const key = keys[st.auto](card); sections.set(key, [...(sections.get(key) || []), card]); }
  const auto = [...sections].sort(([a], [b]) => a - b).map(([, cards]) => ({ tray: cards.length > 1, cards }));
  return [...manual, ...auto.filter((block) => block.tray), ...auto.filter((block) => !block.tray)];
}
function shift(ids, picked, delta) {
  const out = delta < 0 ? [...ids] : [...ids].reverse();
  for (let at = 1; at < out.length; at++) if (picked.has(out[at]) && !picked.has(out[at - 1])) [out[at - 1], out[at]] = [out[at], out[at - 1]];
  return delta < 0 ? out : out.reverse();
}

/**
 * Mano con su barra. color y number dan el rango numérico de una carta; draw(card, edit) la dibuja,
 * con edit = { pressed, onclick } solo mientras se organiza. fresh indica una partida sin movimientos.
 */
export function organizer(el, hand, { className, sort = 'color', fresh, color, number, draw, redraw }) {
  const st = local.get(el) || { sort, auto: null, groups: [], order: [], picked: new Set(), editing: false, known: [] }; local.set(el, st);
  sync(st, hand, fresh);
  const keys = { color, number }; const blocks = blocksOf(st, hand, keys); const ids = (block) => block.cards.map((card) => card.id);
  const change = (run) => () => { run(); redraw(); };
  const without = (picked) => st.groups.map((group) => group.filter((id) => !picked.has(id)));
  const toggle = (id) => change(() => { if (!st.picked.delete(id)) st.picked.add(id); });
  const sortBy = (sort) => { st.sort = sort; st.groups = st.groups.map((group) => sortCards(hand.filter((card) => group.includes(card.id)), st, keys).map((card) => card.id)); redraw(); };
  const autoBy = (auto) => change(() => { st.auto = st.auto === auto ? null : auto; });
  const group = () => {
    const at = st.groups.findIndex((ids) => ids.some((id) => st.picked.has(id))); const fused = blocks.flatMap(ids).filter((id) => st.picked.has(id));
    const rest = without(st.picked); rest.splice(at < 0 ? rest.length : at, 0, fused);
    st.groups = rest.filter((ids) => ids.length); st.picked.clear();
  };
  const moved = (delta) => blocks.map((block) => shift(ids(block), st.picked, delta));
  const canMove = (delta) => moved(delta).some((list, at) => list.some((id, index) => id !== blocks[at].cards[index].id));
  const move = (delta) => {
    const next = moved(delta); const count = st.groups.length; const loose = next.slice(count).flat();
    st.groups = next.slice(0, count);
    if (loose.some((id, at) => id !== blocks.slice(count).flatMap(ids)[at])) { st.order = loose; st.sort = 'custom'; }
  };
  const edit = (card) => (st.editing ? { pressed: String(st.picked.has(card.id)), onclick: toggle(card.id) } : null);
  const switcher = (button) => { button.dataset.k = 'organize'; return button; }; // conserva el foco al entrar y salir
  const bar = st.editing
    ? [
      iconButton('left', 'Mover a la izquierda', change(() => move(-1)), { disabled: !canMove(-1) }),
      iconButton('right', 'Mover a la derecha', change(() => move(1)), { disabled: !canMove(1) }),
      iconButton('group', 'Agrupar lo elegido', change(group), { disabled: st.picked.size < 2 }),
      iconButton('ungroup', 'Sacar del grupo', change(() => { st.groups = without(st.picked).filter((ids) => ids.length); st.picked.clear(); }), { disabled: !st.groups.flat().some((id) => st.picked.has(id)) }),
      switcher(iconButton('check', 'Listo', change(() => { st.editing = false; st.picked.clear(); }), { primary: true })),
    ]
    : [
      segmented('Ordenar mano', [{ value: 'color', icon: 'palette', tip: 'Ordenar por color' }, { value: 'number', icon: 'numbers', tip: 'Ordenar por número' }, { value: 'arrival', html: ARRIVAL, tip: 'Orden de llegada' }], st.sort, sortBy),
      iconButton('', 'Agrupar por color', autoBy('color'), { html: BY_COLOR, pressed: st.auto === 'color' }),
      iconButton('', 'Agrupar por número', autoBy('number'), { html: BY_NUMBER, pressed: st.auto === 'number' }),
      switcher(iconButton('', 'Mover y agrupar a mano', change(() => { st.editing = true; }), { html: EDIT })),
    ];
  return { editing: st.editing, zone: h('div', { class: `hand-zone${st.editing ? ' organizing' : ''}` },
    h('div', { class: className, role: 'group', 'aria-label': 'Tu mano' }, blocks.flatMap((block, at) => {
      const cards = block.cards.map((card) => draw(card, edit(card)));
      return block.tray ? h('div', { class: `hand-group${block.manual ? ' manual' : ''}`, role: 'group', 'aria-label': `Grupo ${at + 1}` }, cards,
        block.manual && st.editing ? h('button', { type: 'button', class: 'hand-split', 'data-k': `split-${block.cards[0].id}`, tip: 'Deshacer grupo', html: icon('close'), onclick: change(() => { st.groups.splice(at, 1); }) }) : null) : cards;
    })),
    h('div', { class: 'hand-bar', role: 'toolbar', 'aria-label': 'Organizar mano' }, bar)) };
}
