import { avatar, benched, h, icon, iconButton, mount, playersBar, showHistory, status, toolbar } from './ui.js';
import { organizer } from './mano.js';
import { board3d } from './tres.js';
const COLORS = ['rojo', 'amarillo', 'verde', 'azul'];
const skip = '<svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="4.5" aria-hidden="true"><circle cx="20" cy="20" r="16"/><path d="M9 31 31 9"/></svg>';
const face = (card) => {
  if (card.kind === 'salta') return skip;
  if (card.kind === 'cambia') return '<span class="color-wheel" aria-hidden="true"></span>';
  const text = card.kind === 'roba2' ? '+2' : String(card.value);
  return `<span class="rank" aria-hidden="true">${text}</span>`;
};
const KINDS = ['salta', 'roba2', 'cambia'];
const corner = (card) => card.kind === 'number' ? String(card.value) : '';
const describe = (card) => (card.kind === 'number' ? card.label : `${card.label}${card.color ? ` ${card.color}` : ''}`);
const cardProps = (card) => ({ class: `card${card.color ? '' : ' wild'}`, 'data-c': card.color, html: face(card), 'aria-label': describe(card) });
export function render(el, g, ctx) {
  const turn = ctx.players[g.turn]?.id; const over = Boolean(g.winner); const myTurn = !over && !ctx.watch && (g.free || turn === ctx.id); const pending = g.pending; const ready = myTurn && (g.free || !pending);
  const fits = (card) => g.free || !card.color || card.color === g.color || (card.kind === 'number' && card.value === g.value);
  const does = (action, disabled = !ready) => ({ run: () => ctx.send(action), options: { disabled } });
  const tool = (name, tip, action, disabled) => { const item = does(action, disabled); return iconButton(name, tip, item.run, item.options); };
  const mine = organizer(el, { key: `${ctx.id}-${ctx.deal}`, items: g.hand, suit: (card) => (card.color ? COLORS.indexOf(card.color) : 9), rank: (card) => (card.kind === 'number' ? card.value : 20 + KINDS.indexOf(card.kind)), redraw: () => render(el, g, ctx), className: 'hand',
    card: (card, edit) => { const ok = Boolean(edit) || (ready && fits(card)); const props = cardProps(card);
      return h('button', { ...props, type: 'button', class: `${props.class}${ok ? '' : ' dim'}`, 'data-k': card.id, 'data-m': card.id, 'data-from': '[data-k=deck]', 'aria-pressed': edit ? String(edit.pressed) : undefined, 'aria-disabled': ok ? undefined : 'true', onclick: edit ? edit.onclick : () => ok && ctx.send({ type: 'play', cardId: card.id }) }, h('b', {}, corner(card))); } });
  const count = (player) => g.hands[player.id] ?? 0; const said = (id) => g.uno.includes(id);
  const own = !ctx.watch && !over && g.hand.length <= 2 && g.hand.length > 0 && !said(ctx.id);
  const silent = ctx.watch || over ? [] : ctx.players.filter((player) => player.id !== ctx.id && count(player) === 1 && !said(player.id) && !benched.has(player.id));
  const left = (player) => h('span', { class: `cards-left${count(player) !== 1 ? '' : said(player.id) ? ' said' : ' last'}`, 'aria-label': `${count(player)} ${count(player) === 1 ? 'carta' : 'cartas'}${said(player.id) ? ', dijo uno' : ''}` }, said(player.id) && count(player) === 1 ? '¡Uno!' : String(count(player)));
  // Encabezado de la mesa: de quién es el turno o, al terminar, quién ganó y cuántas le quedaron a cada quien.
  const seat = ctx.players.findIndex((player) => player.id === (over ? g.winner : turn)); const shown = ctx.players[seat]; const you = shown?.id === ctx.id;
  const head = h('div', { class: 'uno-turn', role: 'status' }, avatar(shown, seat), h('b', {}, over ? (you ? '¡Ganaste!' : `¡Ganó ${shown.name}!`) : you ? 'Te toca' : `Le toca a ${shown.name}`));
  const score = over ? h('ol', { class: 'uno-score', 'aria-label': 'Cartas que le quedaron a cada quien' }, ctx.players.map((player, index) => ({ player, index })).filter(({ player }) => player.id === g.winner || !benched.has(player.id)).sort((a, b) => count(a.player) - count(b.player))
    .map(({ player, index }) => h('li', {}, avatar(player, index), h('span', {}, player.id === ctx.id ? 'Tú' : player.name), h('b', {}, `${count(player)} ${count(player) === 1 ? 'carta' : 'cartas'}`)))) : null;
  mount(el,
    playersBar(ctx.players, { me: ctx.id, turn: over ? null : turn, winner: over ? g.winner : null, meta: left }),
    own || silent.length ? h('div', { class: 'uno-calls' }, own ? h('button', { type: 'button', class: `btn${g.hand.length === 1 ? ' primary' : ''}`, 'data-k': 'uno', onclick: () => ctx.send({ type: 'uno' }) }, '¡Uno!') : null,
      silent.map((player) => h('button', { type: 'button', class: 'btn danger', 'data-k': `catch-${player.id}`, onclick: () => ctx.send({ type: 'catch', playerId: player.id }) }, `${player.name} no dijo uno: +2`))) : '',
    h('div', { class: `uno-table${!over && !ctx.watch && turn === ctx.id ? ' mine' : ''}${over ? ' over' : ''}`, 'data-c': g.color }, head, score, ctx.tres ? board3d(el, 'colors', { deckCount: g.deckCount, discardCount: g.discardCount, discardTop: g.discardTop, color: g.color, ready, hands: g.hands, me: ctx.id, players: ctx.players, deal: ctx.deal, draw: () => ready && ctx.send({ type: 'draw' }) }, 'Tablero')
      : h('div', { class: 'cards-table' },
        h('button', { type: 'button', class: 'card back', 'data-k': 'deck', tip: 'Robar una carta', 'aria-disabled': ready ? undefined : 'true', onclick: () => ready && ctx.send({ type: 'draw' }) }, h('b', {}, String(g.deckCount))),
        h('div', { class: 'discard', 'data-c': g.color }, h('div', { ...cardProps(g.discardTop), 'data-m': g.discardTop.id, role: 'img' }, h('b', {}, corner(g.discardTop)))))),
    pending && myTurn ? h('div', { class: 'swatches' }, pending.kind === 'color'
      ? COLORS.map((color) => h('button', { type: 'button', class: 'swatch', 'data-c': color, tip: `Cambiar a ${color}`, 'aria-label': color, onclick: () => ctx.send({ type: 'effect', color }) }))
      : h('button', { type: 'button', class: 'btn primary', 'data-k': 'effect', html: pending.kind === 'roba2' ? '+2' : skip, onclick: () => ctx.send({ type: 'effect' }) }, h('span', {}, pending.kind === 'roba2' ? 'Dar dos cartas' : 'Saltar turno'))) : '',
    ctx.watch ? '' : mine.hand,
    ctx.watch ? toolbar(iconButton('history', 'Movimientos', () => showHistory([...g.history].reverse()))) : mine.editing ? '' : toolbar(tool('draw3', 'Robar tres', { type: 'draw', amount: 3 }), tool('collect', 'Recoger el descarte', { type: 'collect' }, !ready || !g.discardCount), tool('shuffle', 'Revolver el descarte en la pila', { type: 'reshuffle' }, !ready || !g.discardCount), tool('skip', 'Pasar', { type: 'pass' }), tool('undo', 'Deshacer', { type: 'undo' }, !g.canUndo), iconButton('history', 'Movimientos', () => showHistory([...g.history].reverse()))),
    ctx.watch ? '' : mine.bar,
    status(over ? '' : g.message),
  );
}
