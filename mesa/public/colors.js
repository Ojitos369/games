import { avatar, benched, dialog, h, icon, iconButton, mount, playersBar, showHistory, status, toolbar } from './ui.js';
import { organizer } from './mano.js';
import { board3d } from './tres.js';
const COLORS = ['rojo', 'amarillo', 'verde', 'azul'];
const skip = '<svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="4.5" aria-hidden="true"><circle cx="20" cy="20" r="16"/><path d="M9 31 31 9"/></svg>';
const line = (path) => `<svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
const SIGNS = { reversa: line('<path d="M12 30V11m-7 7 7-7 7 7M28 10v19m-7-7 7 7 7-7"/>'), saltatodos: line('<path d="M33 14A15 15 0 1 0 35 22M34 5v10H24M12 28 28 14"/>'), flip: line('<rect x="5" y="8" width="15" height="22" rx="3"/><path d="M26 11h6a3 3 0 0 1 3 3v15a3 3 0 0 1-3 3H19m5-5-5 5 5 5"/>') };
const TEXT = { roba2: '+2', mas1: '+1', mas5: '+5' };
const face = (card) => {
  if (SIGNS[card.kind]) return SIGNS[card.kind];
  if (!card.color) { const dark = card.kind === 'tomacolor' || card.side === 'oscuro'; const plus = { comodin2: '+2', tomacolor: '+?' }[card.kind]; return `<span class="color-wheel${dark ? ' dark' : ''}" aria-hidden="true">${plus ? `<i>${plus}</i>` : ''}</span>`; }
  if (card.kind === 'salta') return skip;
  const text = TEXT[card.kind] || String(card.value);
  return `<span class="rank" aria-hidden="true">${text}</span>`;
};
const KINDS = ['salta', 'roba2', 'cambia', 'mas1', 'mas5', 'reversa', 'saltatodos', 'flip', 'comodin', 'comodin2', 'tomacolor'];
const sides = new WeakMap(); // último lado visto en Uno Flip, para animar la vuelta
const corner = (card) => card.kind === 'number' ? String(card.value) : '';
const describe = (card) => (card.kind === 'number' ? card.label : `${card.label}${card.color ? ` ${card.color}` : ''}`);
const cardProps = (card) => ({ class: `card${card.color ? '' : ' wild'}${card.side === 'oscuro' ? ' dark' : ''}`, 'data-c': card.color, html: face(card), 'aria-label': describe(card) });
export function render(el, g, ctx) {
  const flip = Boolean(g.side); const colors = g.colors || COLORS; const sided = (card, side = g.side) => (flip ? { ...card, side } : card); const behind = g.side === 'claro' ? 'oscuro' : 'claro';
  const turned = flip && sides.has(el) && sides.get(el) !== `${ctx.deal}-${g.side}` && sides.get(el).startsWith(`${ctx.deal}-`); if (flip) sides.set(el, `${ctx.deal}-${g.side}`);
  const turn = ctx.players[g.turn]?.id; const over = Boolean(g.winner); const myTurn = !over && !ctx.watch && (g.free || turn === ctx.id); const pending = g.pending; const ready = myTurn && (flip ? !pending : g.free || !pending);
  const fits = (card) => flip ? g.playable.includes(card.id) : g.free || !card.color || card.color === g.color || (card.kind === 'number' && card.value === g.value);
  const does = (action, disabled = !ready) => ({ run: () => ctx.send(action), options: { disabled } });
  const tool = (name, tip, action, disabled) => { const item = does(action, disabled); return iconButton(name, tip, item.run, item.options); };
  const mine = organizer(el, { key: `${ctx.id}-${ctx.deal}`, items: g.hand.map((card) => sided(card)), suit: (card) => (card.color ? colors.indexOf(card.color) : 9), rank: (card) => (card.kind === 'number' ? card.value : 20 + KINDS.indexOf(card.kind)), redraw: () => render(el, g, ctx), className: 'hand',
    card: (card, edit) => { const ok = Boolean(edit) || (ready && fits(card)); const props = cardProps(card);
      return h('button', { ...props, type: 'button', class: `${props.class}${ok ? '' : ' dim'}`, 'data-k': card.id, 'data-m': card.id, 'data-from': '[data-k=deck]', 'aria-pressed': edit ? String(edit.pressed) : undefined, 'aria-disabled': ok ? undefined : 'true', onclick: edit ? edit.onclick : () => ok && ctx.send({ type: 'play', cardId: card.id }) }, h('b', {}, corner(card))); } });
  const count = (player) => g.hands[player.id] ?? 0; const said = (id) => g.uno.includes(id);
  const own = !ctx.watch && !over && g.hand.length <= 2 && g.hand.length > 0 && !said(ctx.id);
  const silent = ctx.watch || over ? [] : ctx.players.filter((player) => player.id !== ctx.id && count(player) === 1 && !said(player.id) && !benched.has(player.id));
  const left = (player) => h('span', { class: `cards-left${count(player) !== 1 ? '' : said(player.id) ? ' said' : ' last'}`, 'aria-label': `${count(player)} ${count(player) === 1 ? 'carta' : 'cartas'}${said(player.id) ? ', dijo uno' : ''}` }, said(player.id) && count(player) === 1 ? '¡Uno!' : String(count(player)));
  // Encabezado de la mesa: de quién es el turno o, al terminar, quién ganó y cuántas le quedaron a cada quien.
  const seat = ctx.players.findIndex((player) => player.id === (over ? g.winner : turn)); const shown = ctx.players[seat]; const you = shown?.id === ctx.id;
  const champion = over && flip && g.scores[g.winner] >= g.goal;
  const head = h('div', { class: 'uno-turn', role: 'status' }, avatar(shown, seat), h('b', {}, over ? (champion ? (you ? '¡Ganaste la partida!' : `¡${shown.name} ganó la partida!`) : you ? '¡Ganaste!' : `¡Ganó ${shown.name}!`) : you ? 'Te toca' : `Le toca a ${shown.name}`));
  const score = over ? h('ol', { class: 'uno-score', 'aria-label': 'Cartas que le quedaron a cada quien' }, ctx.players.map((player, index) => ({ player, index })).filter(({ player }) => player.id === g.winner || !benched.has(player.id)).sort((a, b) => count(a.player) - count(b.player))
    .map(({ player, index }) => h('li', {}, avatar(player, index), h('span', {}, player.id === ctx.id ? 'Tú' : player.name), h('b', {}, `${count(player)} ${count(player) === 1 ? 'carta' : 'cartas'}`), flip ? h('em', {}, player.id === g.winner ? `+${g.gain}` : `${g.points[player.id]} pts`) : null, flip ? h('strong', { 'aria-label': `Total ${g.scores[player.id]} de ${g.goal}` }, String(g.scores[player.id])) : null))) : null;
  const act = (key, text, action, primary) => h('button', { type: 'button', class: `btn${primary ? ' primary' : ''}`, 'data-k': key, onclick: () => ctx.send(action) }, text);
  const nameOf = (id) => ctx.players.find((player) => player.id === id)?.name; const mineToSolve = pending?.by === ctx.id && !ctx.watch;
  const swatches = (list) => list.map((color) => h('button', { type: 'button', class: 'swatch', 'data-c': color, tip: `Cambiar a ${color}`, 'aria-label': color, onclick: () => ctx.send({ type: 'effect', color }) }));
  const solve = !flip || !pending || over ? null : !mineToSolve ? null : h('div', { class: 'swatches' }, pending.kind === 'color' ? swatches(colors)
    : [act('accept', pending.then === 'comodin2' ? 'Tomar 2' : `Tomar hasta ${g.color}`, { type: 'challenge', doubt: false }, true), act('doubt', `Retar a ${nameOf(pending.from)}`, { type: 'challenge', doubt: true })]);
  const showBacks = () => dialog('Reverso de las manos', h('div', { class: 'uno-backs' }, ctx.players.map((player, index) => h('section', {}, h('p', {}, avatar(player, index), player.id === ctx.id ? 'Tú' : player.name), h('div', {}, g.backs[player.id].map((card) => h('div', { ...cardProps(sided(card, behind)), role: 'img' }, h('b', {}, corner(card)))))))));
  const pass = () => tool('skip', 'Pasar', { type: 'pass' }, flip && !g.free ? !ready || !g.drawn : undefined); const past = () => iconButton('history', 'Movimientos', () => showHistory([...g.history].reverse())); const eye = flip ? iconButton('eye', 'Ver el reverso de las manos', showBacks) : null;
  const again = over && flip && ctx.host === ctx.id ? act('next-round', champion ? 'Partida nueva' : 'Siguiente ronda', { type: 'restart' }) : null;
  mount(el,
    playersBar(ctx.players, { me: ctx.id, turn: over ? null : turn, winner: over ? g.winner : null, meta: left }),
    own || silent.length ? h('div', { class: 'uno-calls' }, own ? h('button', { type: 'button', class: `btn${g.hand.length === 1 ? ' primary' : ''}`, 'data-k': 'uno', onclick: () => ctx.send({ type: 'uno' }) }, '¡Uno!') : null,
      silent.map((player) => h('button', { type: 'button', class: 'btn danger', 'data-k': `catch-${player.id}`, onclick: () => ctx.send({ type: 'catch', playerId: player.id }) }, `${player.name} no dijo uno: +2`))) : '',
    h('div', { class: `uno-table${flip && g.side === 'oscuro' ? ' dark' : ''}${turned ? ' turned' : ''}${!over && !ctx.watch && turn === ctx.id ? ' mine' : ''}${over ? ' over' : ''}`, 'data-c': g.color || undefined }, head, score, again, ctx.tres ? board3d(el, 'colors', { side: g.side, deckBack: g.deckBack, deckCount: g.deckCount, discardCount: g.discardCount, discardTop: g.discardTop, color: g.color, ready, hands: g.hands, me: ctx.id, players: ctx.players, deal: ctx.deal, draw: () => ready && ctx.send({ type: 'draw' }) }, 'Tablero')
      : h('div', { class: 'cards-table' },
        h('button', { ...(g.deckBack ? cardProps(sided(g.deckBack, behind)) : {}), type: 'button', class: g.deckBack ? `${cardProps(sided(g.deckBack, behind)).class} deck` : 'card back', 'aria-label': undefined, 'data-k': 'deck', tip: 'Robar una carta', 'aria-disabled': ready ? undefined : 'true', onclick: () => ready && ctx.send({ type: 'draw' }) }, h('b', { class: g.deckBack ? 'deck-count' : undefined }, String(g.deckCount))),
        h('div', { class: 'discard', 'data-c': g.color }, h('div', { ...cardProps(sided(g.discardTop)), 'data-m': g.discardTop.id, role: 'img' }, h('b', {}, corner(g.discardTop)))))),
    flip ? solve : pending && myTurn ? h('div', { class: 'swatches' }, pending.kind === 'color'
      ? swatches(COLORS)
      : h('button', { type: 'button', class: 'btn primary', 'data-k': 'effect', html: pending.kind === 'roba2' ? '+2' : skip, onclick: () => ctx.send({ type: 'effect' }) }, h('span', {}, pending.kind === 'roba2' ? 'Dar dos cartas' : 'Saltar turno'))) : '',
    ctx.watch ? '' : mine.hand,
    ctx.watch ? toolbar(eye, past()) : mine.editing ? '' : flip && !g.free ? toolbar(pass(), eye, past()) : toolbar(tool('draw3', 'Robar tres', { type: 'draw', amount: 3 }), tool('collect', 'Recoger el descarte', { type: 'collect' }, !ready || !g.discardCount), tool('shuffle', 'Revolver el descarte en la pila', { type: 'reshuffle' }, !ready || !g.discardCount), pass(), tool('undo', 'Deshacer', { type: 'undo' }, !g.canUndo), eye, past()),
    ctx.watch ? '' : mine.bar,
    status(over ? '' : g.message),
  );
}
