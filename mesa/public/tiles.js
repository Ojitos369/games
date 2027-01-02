import { h, icon, iconButton, mount, playersBar, toolbar } from './ui.js';
import { organizer } from './mano.js';
import { board3d } from './tres.js';
import { frameOf } from './zoom.js';
import { paletteDialog, paletteKey } from './colores.js';
const ORDER = ['amarillo', 'rojo', 'verde', 'azul', 'comodín']; const local = new WeakMap();
const byNumber = (a, b) => (a.number ?? 99) - (b.number ?? 99) || ORDER.indexOf(a.color) - ORDER.indexOf(b.color);
/** Ordena una jugada; en una escalera el comodín ocupa el hueco. */
export function arrange(tiles) {
  const jokers = tiles.filter((tile) => tile.joker); const rest = tiles.filter((tile) => !tile.joker).sort(byNumber);
  if (rest.length < 2 || rest.every((tile) => tile.number === rest[0].number)) return [...rest, ...jokers];
  const out = [rest[0]];
  for (const tile of rest.slice(1)) { let gap = tile.number - out.findLast((item) => !item.joker).number - 1; while (gap-- > 0 && jokers.length) out.push(jokers.shift()); out.push(tile); }
  return [...out, ...jokers];
}
export function render(el, g, ctx) {
  const st = local.get(el) || { picked: new Set() }; local.set(el, st);
  const byId = new Map([...g.tiles, ...g.hand].map((tile) => [tile.id, tile])); const inHand = new Set(g.hand.map((tile) => tile.id));
  st.picked = new Set([...st.picked].filter((id) => byId.has(id))); // alguien pudo llevarse una ficha elegida
  const redraw = () => render(el, g, ctx); const picked = [...st.picked].map((id) => byId.get(id)); const fromTable = picked.filter((tile) => !inHand.has(tile.id));
  const toggle = (id) => { if (ctx.watch) return; if (!st.picked.delete(id)) st.picked.add(id); redraw(); };
  const play = (group) => { const ids = new Set([...(group?.tileIds || []), ...st.picked]); st.picked.clear(); redraw(); ctx.send({ type: 'play', tileIds: arrange([...ids].map((id) => byId.get(id))).map((tile) => tile.id), groupId: group?.id }); };
  const tile = (item, pressed = st.picked.has(item.id), onclick = () => toggle(item.id)) => h('button', { type: 'button', class: `tile t-${item.joker ? 'joker' : item.color}`, 'data-k': item.id, 'data-m': item.id, 'data-from': inHand.has(item.id) ? '[data-k=i-plus]' : undefined, 'aria-pressed': String(pressed), 'aria-label': item.joker ? 'Comodín' : `${item.number} ${item.color}`, onclick }, item.joker ? '★' : String(item.number));
  const counts = Object.fromEntries(g.players.map((player) => [player.id, player.handCount]));
  const mine = organizer(el, { key: `${ctx.id}-${ctx.deal}`, items: g.hand, suit: (item) => ORDER.indexOf(item.color), rank: (item) => item.number ?? 99, redraw, className: 'rack',
    card: (item, edit) => (edit ? tile(item, edit.pressed, edit.onclick) : tile(item)) });
  if (mine.editing) { st.picked.clear(); picked.length = 0; }
  const board = ctx.tres ? board3d(el, 'tiles', {
    variant: paletteKey(),
    groups: g.groups.map((group) => ({ id: group.id, tileIds: group.tileIds, tiles: group.tileIds.map((id) => byId.get(id)).filter(Boolean) })),
    picked: new Set(picked.map((item) => item.id)),
    toggle,
    play,
  }, 'Mesa') : h('div', { class: 'melds', role: 'group', 'aria-label': 'Mesa' },
    g.groups.map((group) => h('div', { class: 'meld' }, group.tileIds.map((id) => byId.get(id)).filter(Boolean).map((item) => tile(item)),
      picked.some((item) => !group.tileIds.includes(item.id)) ? h('button', { type: 'button', class: 'meld-add', 'data-k': `a${group.id}`, tip: 'Añadir aquí', html: icon('plus'), onclick: () => play(group) }) : null)),
    picked.length ? h('button', { type: 'button', class: 'meld-new', 'data-k': 'new', tip: 'Nueva jugada', html: icon('plus'), onclick: () => play() }) : g.groups.length || ctx.watch ? null : h('p', { class: 'status' }, 'Elige fichas para bajar'));
  const frame = frameOf(el); frame.show(board);
  mount(el,
    playersBar(ctx.players, { me: ctx.id, meta: (player) => String(counts[player.id] ?? 0) }),
    frame.node,
    ctx.watch ? null : mine.hand,
    mine.editing ? null : ctx.watch ? frame.tools() : toolbar(iconButton('plus', `Robar una ficha. Quedan ${g.bagCount}`, () => ctx.send({ type: 'draw' }), { disabled: !g.bagCount, label: String(g.bagCount) }),
      iconButton('hand', 'Llevar a tu mano', () => { const tileIds = fromTable.map((item) => item.id); st.picked.clear(); ctx.send({ type: 'take', tileIds }); }, { disabled: !fromTable.length }),
      iconButton('close', 'Quitar selección', () => { st.picked.clear(); redraw(); }, { disabled: !picked.length }), iconButton('undo', 'Deshacer', () => ctx.send({ type: 'undo' }), { disabled: !g.canUndo }),
      iconButton('drop', 'Cambiar colores', () => paletteDialog(ORDER.slice(0, 4), () => { if (el.isConnected) redraw(); }))),
    ctx.watch ? null : h('div', { class: 'bar-pair' }, mine.bar, frame.tools()),
  );
}
