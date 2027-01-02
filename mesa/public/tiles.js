// Rummi: mesa completa. La mano se arrastra a la mesa, la mesa se reacomoda y regresa a la mano.
import { again, h, iconButton, toast } from './ui.js';
import { organizer } from './mano.js';
import { board3d, under3d } from './tres.js';
import { frameOf } from './zoom.js';
import { paletteDialog, paletteKey } from './colores.js';
import { edge, hud, rule, tally } from './marco.js';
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
let ghost = null; // copia de la ficha: sobre la mano, la del lienzo queda tapada
/** ¿El punto cae en la mano? La ilumina y enseña ahí la ficha (copy la crea); sin punto, apaga todo. */
function overHand(copy, x, y) {
  const zone = x === undefined ? null : document.elementFromPoint(x, y)?.closest('.hud-hand, [data-k=i-show], [data-k=i-hand]'); const old = document.querySelector('.drop-here');
  if (old !== zone) { old?.classList.remove('drop-here'); zone?.classList.add('drop-here'); }
  if (!zone) { ghost?.remove(); ghost = null; } else { if (!ghost) { ghost = copy(); ghost.classList.add('drag-ghost'); zone.closest('.game').append(ghost); } Object.assign(ghost.style, { left: `${x - 22}px`, top: `${y - 25}px` }); }
  return Boolean(zone);
}
export function render(el, g, ctx) {
  const st = local.get(el) || { picked: new Set(), table: {} }; local.set(el, st);
  const byId = new Map([...g.tiles, ...g.hand].map((tile) => [tile.id, tile])); const inHand = new Set(g.hand.map((tile) => tile.id));
  st.picked = new Set([...st.picked].filter((id) => byId.has(id))); // alguien pudo llevarse una ficha elegida
  const redraw = again(el, render, g, ctx); const fromTable = (ids) => ids.filter((id) => byId.has(id) && !inHand.has(id)); const unpick = (ids) => { ids.forEach((id) => st.picked.delete(id)); redraw(); };
  const waiting = Boolean(ctx.turns && ctx.turn && ctx.turn !== ctx.id); const idle = () => { if (waiting) toast('No es tu turno', true); return waiting; };
  const toggle = (id) => { if (ctx.watch) return; if (!st.picked.delete(id)) st.picked.add(id); redraw(); };
  const take = (ids) => { const tileIds = fromTable(ids); if (!tileIds.length || idle()) return false; st.taken = new Set(tileIds); unpick(tileIds); ctx.send({ type: 'take', tileIds }); return true; };
  // into: grupo que las recibe; index: lugar del grupo nuevo (sin él, al final). Devuelve si algo cambia.
  const drop = (ids, { into, index }) => {
    const moved = ids.filter((id) => byId.has(id)); const group = g.groups.find((item) => item.id === into); if (!moved.length || (into && (!group || moved.every((id) => group.tileIds.includes(id)))) || idle()) return false;
    const tileIds = arrange([...new Set([...(group?.tileIds || []), ...moved])].map((id) => byId.get(id))).map((tile) => tile.id); unpick(moved); ctx.send({ type: 'play', tileIds, groupId: group?.id, index: group ? undefined : index }); return true;
  };
  st.act = { drop }; // un arrastre puede durar más que un dibujo: al soltar manda lo último que se sabe de la mesa
  const along = (item) => (st.picked.has(item.id) ? [...st.picked] : [item.id]);
  const tile = (item, pressed = st.picked.has(item.id), onclick = () => toggle(item.id)) => h('button', { type: 'button', class: `tile t-${item.joker ? 'joker' : item.color}`, 'data-k': item.id, 'data-m': item.id, 'data-from': st.taken?.has(item.id) ? '[data-k=i-hand]' : '[data-k=i-takecard]', 'data-many': pressed && st.picked.size > 1 ? st.picked.size : undefined, 'aria-pressed': String(pressed), 'aria-label': item.joker ? 'Comodín' : `${item.number} ${item.color}`, onclick }, item.joker ? '★' : String(item.number));
  const mine = organizer(el, { key: `${ctx.id}-${ctx.deal}`, items: g.hand, suit: (item) => ORDER.indexOf(item.color), rank: (item) => item.number ?? 99, redraw, className: 'rack',
    card: (item, edit) => (edit ? tile(item, edit.pressed, edit.onclick) : tile(item)),
    over: (x, y) => { st.table.over?.(x === null ? null : under3d(x, y)?.point); },
    out(item, x, y) { const point = under3d(x, y)?.point; const ids = along(item); const found = st.table.over?.(point); st.table.over?.(null); if (!found) return; st.table.landed = { ids, point }; st.act.drop(ids, found); } });
  if (mine.editing) st.picked.clear();
  const picked = [...st.picked]; const counts = Object.fromEntries(g.players.map((player) => [player.id, player.handCount])); const draw = () => { if (idle()) return; st.taken = null; ctx.send({ type: 'draw' }); };
  const frame = frameOf(el); frame.show(board3d(el, 'tiles', { variant: paletteKey(), watch: ctx.watch, bag: g.bagCount, picked: new Set(picked), table: st.table, head: Math.ceil(ctx.players.length / 2) * 46 - 46,
    groups: g.groups.map((group) => ({ id: group.id, tileIds: group.tileIds, tiles: group.tileIds.map((id) => byId.get(id)).filter(Boolean) })),
    toggle, take, drop, draw, hand: (x, y, id) => overHand(() => { const node = tile(byId.get(id)); for (const name of ['data-k', 'data-m', 'aria-pressed']) node.removeAttribute(name); return node; }, x, y), arrange: (groupId, index) => { if (idle()) return false; ctx.send({ type: 'arrange', groupId, index }); return true; } }, 'Mesa'));
  const out = ctx.players.find((player) => counts[player.id] === 0);
  hud(el, ctx, { frame, winner: ctx.players.filter((player) => counts[player.id] === 0).map((player) => player.id), note: out ? `${out.id === ctx.id ? 'Te quedaste' : `${out.name} se quedó`} sin fichas` : undefined,
    count: (player) => tally('pieces', counts[player.id] ?? 0), detail: (player) => rule('Fichas en la mano', String(counts[player.id] ?? 0)),
    rules: () => [rule('Colores de las fichas', iconButton('drop', 'Cambiar colores', () => paletteDialog(ORDER.slice(0, 4), () => { if (el.isConnected) redraw(); }), { label: 'Cambiar' }))],
    hand: ctx.watch ? null : mine.hand, handName: 'fichas', call: ctx.watch ? null : mine.bar,
    left: ctx.watch ? null : [mine.order, edge('takecard', 'Tomar ficha de la pila', draw, { disabled: waiting || !g.bagCount, badge: g.bagCount })],
    center: picked.length ? edge('close', 'Quitar selección', () => { st.picked.clear(); redraw(); }) : null,
    right: ctx.watch ? null : [edge('undo', 'Deshacer', () => ctx.send({ type: 'undo' }), { disabled: waiting || !g.canUndo }), edge('hand', 'Tomar las fichas seleccionadas', () => take(picked), { disabled: waiting || !fromTable(picked).length, primary: !waiting && fromTable(picked).length > 0 })] });
}
