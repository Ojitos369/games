import { h, icon, iconButton, mount, playersBar, showHistory, status, toolbar } from './ui.js';
const draw = (body) => `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${body}</svg>`;
const FRUIT = {
  rojo: draw('<path d="M12 7c5-2 9 0 8.5 4.500C20 16.5 15 22 12 22S4 16.5 3.5 11.500C3 7 7 5 12 7z"/><path d="M12 7C9 7 7 5 7 3c2 0 4 .5 5 2 1-1.5 3-2 5-2 0 2-2 4-5 4z" opacity=".55"/>'),
  naranja: draw('<circle cx="12" cy="14" r="8.5"/><path d="M12 5.500C12 3 14 1.5 17 1.500c0 3-2 4.5-5 4z" opacity=".55"/>'),
  verde: draw('<path d="M12 8c2-2 9-2.5 9 5 0 5-3.5 9-6 9-1.2 0-2-.7-3-.7s-1.8.7-3 .7c-2.5 0-6-4-6-9 0-7.5 7-7 9-5z"/><path d="M11.5 6.500C11.5 4 13 2 16 2c0 3-1.5 4.5-4.5 4.500z" opacity=".55"/>'),
  morado: draw('<circle cx="7" cy="10" r="3.5"/><circle cx="17" cy="10" r="3.5"/><circle cx="12" cy="10" r="3.5"/><circle cx="9.5" cy="15" r="3.5"/><circle cx="14.5" cy="15" r="3.5"/><circle cx="12" cy="19.5" r="3"/><path d="M12 7c0-3 1.5-5 4.5-5 0 3-1.5 5-4.5 5z" opacity=".55"/>'),
};
const COLORS = ['rojo', 'naranja', 'verde', 'morado'];
const face = (card) => (card.kind === 'number' ? FRUIT[card.color] : card.kind === 'salta' ? icon('skip') : card.kind === 'roba2' ? icon('draw3') : icon('palette'));
const corner = (card) => (card.kind === 'number' ? String(card.value) : card.kind === 'roba2' ? '+2' : '');
const describe = (card) => (card.kind === 'number' ? card.label : `${card.label}${card.color ? ` ${card.color}` : ''}`);
const cardProps = (card) => ({ class: `card${card.color ? '' : ' wild'}`, 'data-c': card.color, html: face(card), 'aria-label': describe(card) });
export function render(el, g, ctx) {
  const turn = ctx.players[g.turn]?.id; const over = Boolean(g.winner) && !g.free; const mine = !over && (g.free || turn === ctx.id); const pending = g.pending; const ready = mine && (g.free || !pending);
  const fits = (card) => g.free || !card.color || card.color === g.color || (card.kind === 'number' && card.value === g.value);
  const does = (action, disabled = !ready) => ({ run: () => ctx.send(action), options: { disabled } });
  const tool = (name, tip, action, disabled) => { const item = does(action, disabled); return iconButton(name, tip, item.run, item.options); };
  const winner = ctx.players.find((player) => player.id === g.winner);
  mount(el,
    playersBar(ctx.players, { me: ctx.id, turn: over ? null : turn, winner: over ? g.winner : null, meta: (player) => String(g.hands[player.id] ?? 0) }),
    h('div', { class: 'cards-table' },
      h('button', { type: 'button', class: 'card back', 'data-k': 'deck', tip: 'Robar una carta', 'aria-disabled': ready ? undefined : 'true', onclick: () => ready && ctx.send({ type: 'draw' }) }, h('b', {}, String(g.deckCount))),
      h('div', { class: 'discard', 'data-c': g.color }, h('div', { ...cardProps(g.discardTop), role: 'img' }, h('b', {}, corner(g.discardTop))))),
    pending && mine ? h('div', { class: 'swatches' }, pending.kind === 'color'
      ? COLORS.map((color) => h('button', { type: 'button', class: 'swatch', 'data-c': color, tip: `Cambiar a ${color}`, html: FRUIT[color], onclick: () => ctx.send({ type: 'effect', color }) }))
      : h('button', { type: 'button', class: 'btn primary', 'data-k': 'effect', html: icon(pending.kind === 'roba2' ? 'draw3' : 'skip'), onclick: () => ctx.send({ type: 'effect' }) }, h('span', {}, pending.kind === 'roba2' ? 'Dar dos cartas' : 'Saltar turno'))) : '',
    h('div', { class: 'hand', role: 'group', 'aria-label': 'Tu mano' }, g.hand.map((card) => { const ok = ready && fits(card); const props = cardProps(card);
      return h('button', { ...props, type: 'button', class: `${props.class}${ok ? '' : ' dim'}`, 'data-k': card.id, 'aria-disabled': ok ? undefined : 'true', onclick: () => ok && ctx.send({ type: 'play', cardId: card.id }) }, h('b', {}, corner(card))); })),
    toolbar(tool('draw3', 'Robar tres', { type: 'draw', amount: 3 }), tool('collect', 'Recoger el descarte', { type: 'collect' }, !ready || !g.discardCount), tool('skip', 'Pasar', { type: 'pass' }), tool('undo', 'Deshacer', { type: 'undo' }, !g.canUndo || !mine), iconButton('history', 'Movimientos', () => showHistory([...g.history].reverse()))),
    status(over ? (winner?.id === ctx.id ? 'Ganaste' : `Ganó ${winner?.name}`) : g.message),
  );
}
