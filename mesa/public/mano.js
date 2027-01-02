// Mano privada: ordenar, agrupar y arrastrar. Todo ocurre en este dispositivo; nunca se envía al servidor.
import { h, icon, iconButton, menu, toolbar } from './ui.js';
import { sortable } from './arrastre.js';
import { edge } from './marco.js';
const local = new WeakMap(); const STORE = 'sobremesa-mano';
const restore = (key) => { try { const saved = JSON.parse(sessionStorage.getItem(STORE)); return saved?.key === key ? saved : null; } catch { return null; } };
const swap = (list, a, b) => { [list[a], list[b]] = [list[b], list[a]]; };

/** Ajusta grupos y orden a la mano actual: quita lo que ya no está y añade al final lo recién llegado. */
export function sync(st, ids) {
  const now = new Set(ids); const known = new Set(st.order); const arrived = known.size ? ids.filter((id) => !known.has(id)) : [];
  st.groups = st.groups.map((group) => group.filter((id) => now.has(id))).filter((group) => group.length);
  st.order = [...st.order.filter((id) => now.has(id)), ...ids.filter((id) => !known.has(id))];
  st.sel = new Set([...st.sel].filter((id) => now.has(id)));
  const at = Date.now(); st.fresh = new Map([...(st.fresh || []), ...arrived.map((id) => [id, at])].filter(([id, since]) => now.has(id) && at - since < SHOW_MS));
}
const SHOW_MS = 2800; // lo que dura el borde de lo recién robado; igual que fresh-out en manos.css
/** Mueve lo elegido: un grupo completo cambia de lugar entre grupos; una sola carta, dentro de su grupo o de la mano. */
export function shift(st, loose, delta, dry = false) {
  const has = (id) => st.sel.has(id); const whole = st.groups.findIndex((group) => group.length === st.sel.size && group.every(has));
  const [id] = st.sel; const inside = st.groups.find((group) => group.includes(id));
  const list = whole >= 0 ? st.groups : st.sel.size !== 1 ? null : inside || [...loose]; if (!list) return false;
  const from = whole >= 0 ? whole : list.indexOf(id); const to = from + delta; if (to < 0 || to >= list.length) return false;
  if (dry) return true;
  swap(list, from, to);
  if (whole < 0 && !inside) { st.order = [...list, ...st.groups.flat()]; st.sort = 'mine'; }
  return true;
}
export const detach = (st, ids) => { st.groups = st.groups.map((group) => group.filter((id) => !ids.has(id))).filter((group) => group.length); };

/** Guarda el orden y los grupos tal como quedaron en pantalla tras arrastrar: desde ahí manda el orden personalizado. */
export function adopt(st, groups, loose) { st.groups = groups.filter((group) => group.length); st.order = [...loose, ...st.groups.flat()]; st.sort = 'mine'; }
/** card(item, edit) crea el botón; edit trae {pressed,onclick} al organizar. Cada carta se arrastra para cambiarla de lugar; out(item, x, y) la recibe si se suelta fuera de la mano y over(x, y) avisa mientras va fuera (null al volver).
 *  Devuelve {hand, order (botón con el menú de orden), bar (herramientas al agrupar, o null), editing}. */
export function organizer(el, { key, items, suit, rank, card, redraw, className, out, over }) {
  let st = local.get(el);
  if (st?.key !== key) { const saved = restore(key); st = { key, sort: saved?.sort || st?.sort || 'color', groups: saved?.groups || [], order: saved?.order || [], edit: false, sel: new Set() }; local.set(el, st); }
  const byId = new Map(items.map((item) => [item.id, item]));
  sync(st, [...byId.keys()]);
  try { sessionStorage.setItem(STORE, JSON.stringify({ key, sort: st.sort, groups: st.groups, order: st.order })); } catch { /* sin almacenamiento: solo dura esta visita */ }
  const grouped = new Set(st.groups.flat()); const place = new Map(st.order.map((id, index) => [id, index]));
  const sorts = { color: (a, b) => suit(a) - suit(b) || rank(a) - rank(b), number: (a, b) => rank(a) - rank(b) || suit(a) - suit(b), mine: (a, b) => place.get(a.id) - place.get(b.id) };
  const loose = items.filter((item) => !grouped.has(item.id)).sort(sorts[st.sort]); const run = { color: suit, number: rank, mine: () => 0 }[st.sort];
  const change = (act) => () => { act(); redraw(); };
  const draw = (item) => {
    const node = card(item, st.edit ? { pressed: st.sel.has(item.id), onclick: change(() => { if (!st.sel.delete(item.id)) st.sel.add(item.id); }) } : null);
    // Recién robada: ya va en su lugar; el borde sigue donde iba aunque la mano se redibuje.
    if (st.fresh.has(item.id)) { node.classList.add('fresh'); node.style.setProperty('--since', `${st.fresh.get(item.id) - Date.now()}ms`); }
    node.dataset.card = item.id; return node;
  };
  const hand = h('div', { class: `${className} own-hand`, role: 'group', 'aria-label': 'Tu mano' },
    st.groups.map((group, index) => h('div', { class: 'hand-group', role: 'group', 'aria-label': `Grupo ${index + 1}` }, group.map((id) => draw(byId.get(id))),
      st.edit && [...st.sel].some((id) => !group.includes(id)) ? h('button', { type: 'button', class: 'meld-add', 'data-k': `hg${index}`, tip: 'Añadir a este grupo', html: icon('plus'), onclick: change(() => { const ids = new Set([...st.sel].filter((id) => !group.includes(id))); st.groups[index] = [...group, ...ids]; st.groups = st.groups.map((list, other) => (other === index ? list : list.filter((id) => !ids.has(id)))).filter((list) => list.length); st.sel.clear(); }) }) : null)),
    loose.map((item, index) => { const node = draw(item); if (index && run(item) !== run(loose[index - 1])) node.classList.add('run-start'); return node; }));
  const read = (root) => [...root.children].map((node) => node.dataset.card).filter(Boolean);
  for (const node of hand.querySelectorAll('[data-card]')) sortable(node, { root: hand, item: '[data-card]', done: change(() => adopt(st, [...hand.querySelectorAll('.hand-group')].map(read), read(hand))), over, out: out && ((x, y) => out(byId.get(node.dataset.card), x, y)) });
  const looseIds = loose.map((item) => item.id); const shown = [...st.groups.flat(), ...looseIds];
  const bar = st.edit
    ? toolbar(iconButton('group', 'Agrupar', change(() => { const ids = shown.filter((id) => st.sel.has(id)); detach(st, st.sel); st.groups.push(ids); st.sel.clear(); }), { disabled: !st.sel.size, primary: st.sel.size > 0 }),
      iconButton('ungroup', 'Sacar del grupo', change(() => { detach(st, st.sel); st.sel.clear(); }), { disabled: ![...st.sel].some((id) => grouped.has(id)) }),
      iconButton('left', 'Mover a la izquierda', change(() => shift(st, looseIds, -1)), { disabled: !shift(st, looseIds, -1, true) }), iconButton('right', 'Mover a la derecha', change(() => shift(st, looseIds, 1)), { disabled: !shift(st, looseIds, 1, true) }),
      iconButton('check', 'Listo', change(() => { st.edit = false; st.sel.clear(); }), {}))
    : null;
  const sorted = (value, name, label) => ({ icon: name, label, on: st.sort === value, run: change(() => { st.sort = value; }) });
  const order = edge('order', 'Ordenar la mano', (event) => menu(event.currentTarget, [sorted('color', 'palette', 'Por color'), sorted('number', 'numbers', 'Por número'), sorted('mine', 'hand', 'Personalizado'), { icon: 'group', label: 'Agrupar', run: change(() => { st.edit = true; }), off: items.length ? null : 'No tienes nada que agrupar' }]), { disabled: st.edit });
  return { hand, order, bar, editing: st.edit };
}
