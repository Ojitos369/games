import { h, iconButton, mount, playersBar, status, toolbar } from './ui.js';

const local = new WeakMap();
const PIP_CELLS = { 0: [], 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const pips = (value) => h('span', { class: 'pips', 'aria-label': String(value) }, Array.from({ length: 9 }, (_, index) => h('i', { class: PIP_CELLS[value].includes(index) ? 'pip on' : 'pip' })));
const domino = (item, onclick, selected = false, recover = false) => {
  const a = item.flipped ? item.b : item.a; const b = item.flipped ? item.a : item.b;
  return h('button', { type: 'button', class: `domino-tile${selected ? ' selected' : ''}${recover ? ' on-table' : ''}`, 'aria-label': `${a} y ${b}`, 'aria-pressed': String(selected), 'data-k': `d-${item.id}`, onclick }, h('span', { class: 'half' }, pips(a)), h('span', { class: 'divider' }), h('span', { class: 'half' }, pips(b)));
};

export function render(el, g, ctx) {
  const state = local.get(el) || { selected: null, help: false }; local.set(el, state);
  const redraw = () => render(el, g, ctx);
  const play = (side) => state.selected && ctx.send({ type: 'play', tileId: state.selected, side });
  const own = g.hand || [];
  const selected = own.find((item) => item.id === state.selected);
  const table = g.chain || [];
  const byId = new Map(g.players.map((player) => [player.id, player]));
  const spectator = Boolean(ctx.watch);
  mount(el,
    playersBar(g.players, { me: ctx.id, meta: (player) => `${player.handCount} fichas` }),
    h('div', { class: 'domino-head' }, h('h2', {}, g.title || 'Dominó'), h('button', { type: 'button', class: 'help-btn', 'aria-expanded': String(state.help), onclick: () => { state.help = !state.help; redraw(); } }, '¿Cómo se juega?')),
    state.help ? h('p', { class: 'domino-help' }, g.help) : null,
    h('section', { class: 'domino-board', 'aria-label': 'Mesa de dominó' }, table.length ? table.map((item) => domino(item, () => !spectator && item.mine && ctx.send({ type: 'recover', tileId: item.id }), false, item.mine)) : h('p', { class: 'empty-board' }, 'Elige una ficha para iniciar la mesa')),
    h('div', { class: 'domino-ends' }, h('span', {}, table.length ? `Extremo izquierdo: ${table[0].a}` : 'Izquierda'), h('span', {}, table.length ? `Extremo derecho: ${table.at(-1).b}` : 'Derecha')),
    spectator ? null : h('div', { class: 'domino-actions' }, toolbar(
      iconButton('left', 'Colocar a la izquierda', () => play('left'), { disabled: !selected, label: 'Izquierda' }),
      iconButton('right', 'Colocar a la derecha', () => play('right'), { disabled: !selected, label: 'Derecha' }),
      iconButton('shuffle', 'Voltear la ficha seleccionada', () => selected && ctx.send({ type: 'flip', tileId: selected.id }), { disabled: !selected, label: 'Voltear' }),
      iconButton('draw', `Robar del pozo (${g.boneyardCount})`, () => ctx.send({ type: 'draw' }), { disabled: !g.boneyardCount, label: `Pozo ${g.boneyardCount}` }),
      iconButton('skip', 'Pasar', () => ctx.send({ type: 'pass' }), { label: 'Pasar' }),
      iconButton('undo', 'Deshacer último movimiento', () => ctx.send({ type: 'undo' }), { disabled: !g.canUndo, label: 'Deshacer' })
    )),
    h('h3', {}, 'Tu mano'),
    h('div', { class: 'domino-hand', 'aria-label': spectator ? 'Mano oculta' : 'Tu mano' }, spectator ? h('p', {}, 'Estás mirando esta partida.') : own.length ? own.map((item) => domino(item, () => { state.selected = state.selected === item.id ? null : item.id; redraw(); }, state.selected === item.id)) : h('p', {}, 'Sin fichas.')),
    g.passes.length ? status(`Pasaron: ${g.passes.map((id) => byId.get(id)?.name || id).join(', ')}`) : status(selected ? `Seleccionada: ${selected.a}–${selected.b}. Elige un extremo.` : 'Selecciona una ficha para jugarla.')
  );
}
