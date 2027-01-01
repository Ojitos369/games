// Mano privada: ordenar y agrupar. Todo ocurre en este dispositivo; nunca se envía al servidor.
import { h, icon, iconButton, segmented, settled, toolbar } from './ui.js';
const local = new WeakMap(); const STORE = 'sobremesa-mano';
const restore = (key) => { try { const saved = JSON.parse(sessionStorage.getItem(STORE)); return saved?.key === key ? saved : null; } catch { return null; } };
const swap = (list, a, b) => { [list[a], list[b]] = [list[b], list[a]]; };

/** Ajusta grupos y orden a la mano actual: quita lo que ya no está y añade al final lo recién llegado. */
export function sync(st, ids) {
  const now = new Set(ids); const known = new Set(st.order); const arrived = known.size ? ids.filter((id) => !known.has(id)) : [];
  st.groups = st.groups.map((group) => group.filter((id) => now.has(id))).filter((group) => group.length);
  st.order = [...st.order.filter((id) => now.has(id)), ...ids.filter((id) => !known.has(id))];
  st.sel = new Set([...st.sel].filter((id) => now.has(id)));
  st.fresh = [...(st.fresh || []).filter((id) => now.has(id) && !arrived.includes(id)), ...arrived];
  return arrived.length > 0;
}
const SHOW_MS = 2600; // lo que dura resaltado lo recién robado
/** Mueve lo elegido: un grupo completo cambia de lugar entre grupos; una sola carta, dentro de su grupo o de la mano. */
export function shift(st, loose, delta, dry = false) {
  const has = (id) => st.sel.has(id); const whole = st.groups.findIndex((group) => group.length === st.sel.size && group.every(has));
  const [id] = st.sel; const inside = st.groups.find((group) => group.includes(id));
  const list = whole >= 0 ? st.groups : st.sel.size !== 1 ? null : inside || [...loose]; if (!list) return false;
  const from = whole >= 0 ? whole : list.indexOf(id); const to = from + delta; if (to < 0 || to >= list.length) return false;
  if (dry) return true;
  st.fresh = [];
  swap(list, from, to);
  if (whole < 0 && !inside) { st.order = [...list, ...st.groups.flat()]; st.sort = 'mine'; }
  return true;
}
export const detach = (st, ids) => { st.groups = st.groups.map((group) => group.filter((id) => !ids.has(id))).filter((group) => group.length); };

/** card(item, edit) crea el botón; edit trae {pressed,onclick} al organizar. Devuelve {hand, bar, editing}. */
export function organizer(el, { key, items, suit, rank, card, redraw, className }) {
  let st = local.get(el);
  if (st?.key !== key) { const saved = restore(key); st = { key, sort: saved?.sort || st?.sort || 'color', groups: saved?.groups || [], order: saved?.order || [], edit: false, sel: new Set() }; local.set(el, st); }
  const byId = new Map(items.map((item) => [item.id, item])); st.redraw = redraw;
  if (sync(st, [...byId.keys()])) { clearTimeout(st.timer); st.timer = setTimeout(() => settled('hand', () => { st.fresh = []; if (el.isConnected && local.get(el) === st) st.redraw(); }), SHOW_MS); }
  try { sessionStorage.setItem(STORE, JSON.stringify({ key, sort: st.sort, groups: st.groups, order: st.order })); } catch { /* sin almacenamiento: solo dura esta visita */ }
  const grouped = new Set(st.groups.flat()); const place = new Map(st.order.map((id, index) => [id, index]));
  const sorts = { color: (a, b) => suit(a) - suit(b) || rank(a) - rank(b), number: (a, b) => rank(a) - rank(b) || suit(a) - suit(b), mine: (a, b) => place.get(a.id) - place.get(b.id) };
  const fresh = new Set(st.fresh.filter((id) => !grouped.has(id))); // recién robadas: aparte hasta que se incorporan
  const loose = items.filter((item) => !grouped.has(item.id) && !fresh.has(item.id)).sort(sorts[st.sort]); const run = { color: suit, number: rank, mine: () => 0 }[st.sort];
  const change = (act) => () => { act(); redraw(); };
  const draw = (item) => card(item, st.edit ? { pressed: st.sel.has(item.id), onclick: change(() => { if (!st.sel.delete(item.id)) st.sel.add(item.id); }) } : null);
  const hand = h('div', { class: `${className} own-hand`, role: 'group', 'aria-label': 'Tu mano' },
    st.groups.map((group, index) => h('div', { class: 'hand-group', role: 'group', 'aria-label': `Grupo ${index + 1}` }, group.map((id) => draw(byId.get(id))),
      st.edit && [...st.sel].some((id) => !group.includes(id)) ? h('button', { type: 'button', class: 'meld-add', 'data-k': `hg${index}`, tip: 'Añadir a este grupo', html: icon('plus'), onclick: change(() => { const ids = new Set([...st.sel].filter((id) => !group.includes(id))); st.groups[index] = [...group, ...ids]; st.groups = st.groups.map((list, other) => (other === index ? list : list.filter((id) => !ids.has(id)))).filter((list) => list.length); st.sel.clear(); }) }) : null)),
    loose.map((item, index) => { const node = draw(item); if (index && run(item) !== run(loose[index - 1])) node.classList.add('run-start'); return node; }),
    fresh.size ? h('div', { class: 'hand-fresh', role: 'group', 'aria-label': 'Recién robadas' }, [...fresh].map((id) => draw(byId.get(id)))) : null);
  const looseIds = [...loose.map((item) => item.id), ...fresh]; const shown = [...st.groups.flat(), ...looseIds];
  const bar = st.edit
    ? toolbar(iconButton('group', 'Agrupar', change(() => { const ids = shown.filter((id) => st.sel.has(id)); detach(st, st.sel); st.groups.push(ids); st.sel.clear(); }), { disabled: !st.sel.size, primary: st.sel.size > 0 }),
      iconButton('ungroup', 'Sacar del grupo', change(() => { detach(st, st.sel); st.sel.clear(); }), { disabled: ![...st.sel].some((id) => grouped.has(id)) }),
      iconButton('left', 'Mover a la izquierda', change(() => shift(st, looseIds, -1)), { disabled: !shift(st, looseIds, -1, true) }), iconButton('right', 'Mover a la derecha', change(() => shift(st, looseIds, 1)), { disabled: !shift(st, looseIds, 1, true) }),
      iconButton('check', 'Listo', change(() => { st.edit = false; st.sel.clear(); }), {}))
    : toolbar(segmented('Ordenar mano', [{ value: 'color', icon: 'palette', tip: 'Ordenar por color' }, { value: 'number', icon: 'numbers', tip: 'Ordenar por número' }, { value: 'mine', icon: 'order', tip: 'Mi orden' }], st.sort, (value) => { st.sort = value; redraw(); }),
      iconButton('group', 'Organizar a mano', change(() => { st.edit = true; }), { disabled: !items.length }));
  return { hand, bar, editing: st.edit };
}
