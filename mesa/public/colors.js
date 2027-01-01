import { h, icon, iconButton, mount, playersBar, showHistory, status, toolbar } from './ui.js';
import { organizer } from './organizador.js';
const COLORS = ['rojo', 'amarillo', 'verde', 'azul'];
const skip = '<svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="4.5" aria-hidden="true"><circle cx="20" cy="20" r="16"/><path d="M9 31 31 9"/></svg>';
const face = (card) => {
  if (card.kind === 'salta') return skip;
  if (card.kind === 'cambia') return '<span class="color-wheel" aria-hidden="true"></span>';
  const text = card.kind === 'roba2' ? '+2' : String(card.value);
  return `<span class="rank" aria-hidden="true">${text}</span>`;
};
// Rangos para ordenar: los números, luego las acciones y al final las cartas sin color.
const ACTIONS = { roba2: 10, salta: 11, cambia: 12 };
const rankColor = (card) => (card.color ? COLORS.indexOf(card.color) : COLORS.length);
const rankNumber = (card) => card.value ?? ACTIONS[card.kind];
const corner = (card) => card.kind === 'number' ? String(card.value) : '';
const describe = (card) => (card.kind === 'number' ? card.label : `${card.label}${card.color ? ` ${card.color}` : ''}`);
const cardProps = (card) => ({ class: `card${card.color ? '' : ' wild'}`, 'data-c': card.color, html: face(card), 'aria-label': describe(card) });
export function render(el, g, ctx) {
  const turn = ctx.players[g.turn]?.id; const over = Boolean(g.winner) && !g.free; const mine = !over && (g.free || turn === ctx.id); const pending = g.pending; const ready = mine && (g.free || !pending);
  const fits = (card) => g.free || !card.color || card.color === g.color || (card.kind === 'number' && card.value === g.value);
  const does = (action, disabled = !ready) => ({ run: () => ctx.send(action), options: { disabled } });
  const tool = (name, tip, action, disabled) => { const item = does(action, disabled); return iconButton(name, tip, item.run, item.options); };
  const winner = ctx.players.find((player) => player.id === g.winner);
  const hand = organizer(el, g.hand, { className: 'hand', sort: 'arrival', fresh: g.history.length === 1, color: rankColor, number: rankNumber, redraw: () => render(el, g, ctx),
    draw: (card, edit) => { const ok = edit || (ready && fits(card)); const props = cardProps(card);
      return h('button', { ...props, type: 'button', class: `${props.class}${ok ? '' : ' dim'}`, 'data-k': card.id, 'aria-pressed': edit?.pressed, 'aria-disabled': ok ? undefined : 'true', onclick: edit?.onclick || (() => ok && ctx.send({ type: 'play', cardId: card.id })) }, h('b', {}, corner(card))); } });
  mount(el,
    playersBar(ctx.players, { me: ctx.id, turn: over ? null : turn, winner: over ? g.winner : null, meta: (player) => String(g.hands[player.id] ?? 0) }),
    h('div', { class: 'cards-table' },
      h('button', { type: 'button', class: 'card back', 'data-k': 'deck', tip: 'Robar una carta', 'aria-disabled': ready ? undefined : 'true', onclick: () => ready && ctx.send({ type: 'draw' }) }, h('b', {}, String(g.deckCount))),
      h('div', { class: 'discard', 'data-c': g.color }, h('div', { ...cardProps(g.discardTop), role: 'img' }, h('b', {}, corner(g.discardTop))))),
    pending && mine ? h('div', { class: 'swatches' }, pending.kind === 'color'
      ? COLORS.map((color) => h('button', { type: 'button', class: 'swatch', 'data-c': color, tip: `Cambiar a ${color}`, 'aria-label': color, onclick: () => ctx.send({ type: 'effect', color }) }))
      : h('button', { type: 'button', class: 'btn primary', 'data-k': 'effect', html: pending.kind === 'roba2' ? '+2' : skip, onclick: () => ctx.send({ type: 'effect' }) }, h('span', {}, pending.kind === 'roba2' ? 'Dar dos cartas' : 'Saltar turno'))) : '',
    hand.zone,
    hand.editing ? '' : toolbar(tool('draw3', 'Robar tres', { type: 'draw', amount: 3 }), tool('collect', 'Recoger el descarte', { type: 'collect' }, !ready || !g.discardCount), tool('skip', 'Pasar', { type: 'pass' }), tool('undo', 'Deshacer', { type: 'undo' }, !g.canUndo || !mine), iconButton('history', 'Movimientos', () => showHistory([...g.history].reverse()))),
    status(over ? (winner?.id === ctx.id ? 'Ganaste' : `Ganó ${winner?.name}`) : g.message),
  );
}
