import { avatar, benched, dialog, h, icon, iconButton, mount, playersBar, showHistory, status, stepper } from './ui.js';
import { DECKS, MAX_DECKS, MAX_TRAP, NAMES, WILD, normalize, sizeOf } from './mazos.js';
import { organizer } from './mano.js';
import { board3d } from './tres.js';
import { frameOf } from './zoom.js';
import { paletteDialog, paletteKey } from './colores.js';
const skip = '<svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="4.5" aria-hidden="true"><circle cx="20" cy="20" r="16"/><path d="M9 31 31 9"/></svg>';
const line = (path) => `<svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
const SIGNS = { reversa: line('<path d="M12 30V11m-7 7 7-7 7 7M28 10v19m-7-7 7 7 7-7"/>'), saltatodos: line('<path d="M33 14A15 15 0 1 0 35 22M34 5v10H24M12 28 28 14"/>'), flip: line('<rect x="5" y="8" width="15" height="22" rx="3"/><path d="M26 11h6a3 3 0 0 1 3 3v15a3 3 0 0 1-3 3H19m5-5-5 5 5 5"/>') };
const TEXT = { mas1: '+1', mas2: '+2', mas5: '+5' };
const face = (card) => {
  if (SIGNS[card.kind]) return SIGNS[card.kind];
  if (!card.color) { const dark = card.kind === 'tomacolor' || card.side === 'oscuro'; const plus = { comodin2: '+2', comodin4: '+4', tomacolor: '+?', cambiomano: '⇄' }[card.kind]; return `<span class="color-wheel${dark ? ' dark' : ''}" aria-hidden="true">${plus ? `<i>${plus}</i>` : ''}</span>`; }
  if (card.kind === 'salta') return skip;
  const text = TEXT[card.kind] || String(card.value);
  return `<span class="rank" aria-hidden="true">${text}</span>`;
};
const KINDS = Object.keys(NAMES);
const sides = new WeakMap(); // último lado visto en Uno Flip, para animar la vuelta
const corner = (card) => card.kind === 'number' ? String(card.value) : '';
const describe = (card) => (card.kind === 'number' ? card.label : `${card.label}${card.color ? ` ${card.color}` : ''}`);
const cardProps = (card) => ({ class: `card${card.color ? '' : ' wild'}${card.side === 'oscuro' ? ' dark' : ''}`, 'data-c': card.color, html: face(card), 'aria-label': describe(card) });
/** Elegir barajas, trampas y cantidades. Se guarda en este dispositivo; onsave recibe la configuración. */
export function deckDialog(game, saved, label, onsave) {
  let config = normalize(game, saved); const body = h('div', { class: 'deck-setup' }); const { sides } = DECKS[game];
  const change = (next) => { config = next; paint(); };
  const trap = (side, kind) => { const count = config.traps[side][kind]; const set = (value) => change({ ...config, traps: { ...config.traps, [side]: { ...config.traps[side], [kind]: value } } });
    const card = { kind, side: game === 'flip' ? side : undefined, color: WILD.has(kind) ? null : sides[side].colors[KINDS.indexOf(kind) % 4], label: NAMES[kind] };
    return h('li', { class: count ? '' : 'off' }, h('button', { type: 'button', class: 'deck-trap', 'data-k': `${side}-${kind}`, 'aria-pressed': String(count > 0), onclick: () => set(count ? 0 : sides[side].traps[kind] * config.decks || 4) }, h('span', { ...cardProps(card), 'aria-label': undefined, 'aria-hidden': 'true' }), h('span', {}, NAMES[kind])),
      stepper(`${NAMES[kind]} ${side}`, count, 0, MAX_TRAP, set, WILD.has(kind) ? 1 : 4)); };
  const decks = (value) => change({ ...config, decks: value, traps: Object.fromEntries(Object.entries(config.traps).map(([side, traps]) => [side, Object.fromEntries(Object.entries(traps).map(([kind, count]) => [kind, count === sides[side].traps[kind] * config.decks ? Math.min(MAX_TRAP, sides[side].traps[kind] * value) : count]))])) });
  function paint() {
    mount(body, h('div', { class: 'deck-row' }, h('b', {}, 'Barajas'), stepper('barajas', config.decks, 1, MAX_DECKS, decks)),
      h('label', { class: 'deck-row' }, h('b', {}, 'Encadenar castigos'), h('input', { type: 'checkbox', 'data-k': 'chain', checked: config.chain, onchange: (event) => change({ ...config, chain: event.target.checked }) })),
      ...Object.keys(sides).flatMap((side) => [game === 'flip' ? h('h3', {}, `Lado ${side}`) : null, h('ul', {}, Object.keys(sides[side].traps).map((kind) => trap(side, kind)))]),
      h('div', { class: 'deck-foot' }, iconButton('restart', 'Volver a las barajas completas', () => change(normalize(game))), h('span', { role: 'status' }, `${sizeOf(game, config)} cartas`),
        h('button', { type: 'button', class: 'btn primary', 'data-k': 'deck-save', onclick: () => { localStorage.setItem(`sobremesa-mazo-${game}`, JSON.stringify(config)); box.close(); onsave(config); } }, label)));
  }
  paint(); const box = dialog('Mazo y trampas', body);
}
export function render(el, g, ctx) {
  const flip = Boolean(g.side); const sided = (card, side = g.side) => (flip ? { ...card, side } : card); const behind = g.side === 'claro' ? 'oscuro' : 'claro';
  const turned = flip && sides.has(el) && sides.get(el) !== `${ctx.deal}-${g.side}` && sides.get(el).startsWith(`${ctx.deal}-`); if (flip) sides.set(el, `${ctx.deal}-${g.side}`);
  const turn = ctx.players[g.turn]?.id; const over = Boolean(g.winner); const { pending, chain } = g; const canDraw = g.canDraw && !ctx.watch; const solving = pending?.by === ctx.id && !ctx.watch;
  const mine = organizer(el, { key: `${ctx.id}-${ctx.deal}`, items: g.hand.map((card) => sided(card)), suit: (card) => (card.color ? g.colors.indexOf(card.color) : 9), rank: (card) => (card.kind === 'number' ? card.value : 20 + KINDS.indexOf(card.kind)), redraw: () => render(el, g, ctx), className: 'hand',
    card: (card, edit) => { const ok = Boolean(edit) || (!ctx.watch && g.playable.includes(card.id)); const props = cardProps(card);
      return h('button', { ...props, type: 'button', class: `${props.class}${ok ? '' : ' dim'}`, 'data-k': card.id, 'data-m': card.id, 'data-from': '[data-k=deck]', 'aria-pressed': edit ? String(edit.pressed) : undefined, 'aria-disabled': ok ? undefined : 'true', onclick: edit ? edit.onclick : () => ok && ctx.send({ type: 'play', cardId: card.id }) }, h('b', {}, corner(card))); } });
  const count = (player) => g.hands[player.id] ?? 0; const said = (id) => g.uno.includes(id);
  const own = !ctx.watch && !over && g.hand.length <= 2 && g.hand.length > 0 && !said(ctx.id);
  const silent = ctx.watch || over ? [] : ctx.players.filter((player) => player.id !== ctx.id && count(player) === 1 && !said(player.id) && !benched.has(player.id));
  const left = (player) => h('span', { class: `cards-left${count(player) !== 1 ? '' : said(player.id) ? ' said' : ' last'}`, 'aria-label': `${count(player)} ${count(player) === 1 ? 'carta' : 'cartas'}${said(player.id) ? ', dijo uno' : ''}` }, said(player.id) && count(player) === 1 ? '¡Uno!' : String(count(player)));
  // Encabezado de la mesa: de quién es el turno o, al terminar, quién ganó y cuántas le quedaron a cada quien.
  const seat = ctx.players.findIndex((player) => player.id === (over ? g.winner : turn)); const shown = ctx.players[seat]; const you = shown?.id === ctx.id;
  const champion = over && flip && g.scores[g.winner] >= g.goal;
  const head = h('div', { class: 'uno-turn', role: 'status' }, avatar(shown, seat), h('b', {}, over ? (champion ? (you ? '¡Ganaste la partida!' : `¡${shown.name} ganó la partida!`) : you ? '¡Ganaste!' : `¡Ganó ${shown.name}!`) : you ? 'Te toca' : `Le toca a ${shown.name}`), chain ? h('span', { class: 'uno-chain' }, `+${chain.n || ''}${chain.hunts ? '?' : ''}`) : null);
  const score = over ? h('ol', { class: 'uno-score', 'aria-label': 'Cartas que le quedaron a cada quien' }, ctx.players.map((player, index) => ({ player, index })).filter(({ player }) => player.id === g.winner || !benched.has(player.id)).sort((a, b) => count(a.player) - count(b.player))
    .map(({ player, index }) => h('li', {}, avatar(player, index), h('span', {}, player.id === ctx.id ? 'Tú' : player.name), h('b', {}, `${count(player)} ${count(player) === 1 ? 'carta' : 'cartas'}`), flip ? h('em', {}, player.id === g.winner ? `+${g.gain}` : `${g.points[player.id]} pts`) : null, flip ? h('strong', { 'aria-label': `Total ${g.scores[player.id]} de ${g.goal}` }, String(g.scores[player.id])) : null))) : null;
  const act = (key, text, action, { primary, disabled } = {}) => h('button', { type: 'button', class: `btn${primary ? ' primary' : ''}`, 'data-k': key, 'aria-disabled': disabled ? 'true' : undefined, onclick: () => { if (!disabled) ctx.send(action); } }, text);
  const nameOf = (id) => ctx.players.find((player) => player.id === id)?.name;
  // Lo que pide la última carta: color, con quién cambiar la mano o si se reta el comodín.
  const solve = over || ctx.watch ? null : solving && pending.kind === 'color' ? h('div', { class: 'swatches' }, g.colors.map((color) => h('button', { type: 'button', class: 'swatch', 'data-c': color, tip: `Cambiar a ${color}`, 'aria-label': color, onclick: () => ctx.send({ type: 'effect', color }) })))
    : solving ? h('div', { class: 'uno-calls', role: 'group', 'aria-label': 'Cambiar tu mano con' }, ctx.players.filter((player) => player.id !== ctx.id && !benched.has(player.id)).map((player) => act(`swap-${player.id}`, `⇄ ${player.name} (${count(player)})`, { type: 'swap', playerId: player.id })))
      : canDraw && chain?.from ? h('div', { class: 'uno-calls' }, act('doubt', `Retar a ${nameOf(chain.from)}`, { type: 'challenge' })) : null;
  const eatText = !chain ? 'Comer' : chain.hunts ? `Comer hasta ${g.color}${chain.n ? ` y ${chain.n} más` : ''}` : `Comer ${chain.n}`;
  const showBacks = () => dialog('Reverso de las manos', h('div', { class: 'uno-backs' }, ctx.players.map((player, index) => h('section', {}, h('p', {}, avatar(player, index), player.id === ctx.id ? 'Tú' : player.name), h('div', {}, g.backs[player.id].map((card) => h('div', { ...cardProps(sided(card, behind)), role: 'img' }, h('b', {}, corner(card)))))))));
  const openMore = () => { const item = (key, name, text, run) => h('button', { type: 'button', class: 'btn', 'data-k': key, html: icon(name), onclick: () => { box.close(); run(); } }, h('span', {}, text));
    const box = dialog('Opciones', h('div', { class: 'access' }, g.canUndo && !ctx.watch ? item('undo', 'undo', 'Deshacer', () => ctx.send({ type: 'undo' })) : null, g.free && !ctx.watch && !over && !pending && !chain && g.discardCount ? item('shuffle', 'shuffle', 'Revolver el descarte en la pila', () => ctx.send({ type: 'reshuffle' })) : null,
      flip ? item('backs', 'eye', 'Ver el reverso de las manos', showBacks) : null, item('drop', 'drop', 'Colores', () => paletteDialog(Object.values(DECKS[flip ? 'flip' : 'colors'].sides).flatMap((each) => each.colors), () => { if (el.isConnected) render(el, g, ctx); })), item('history', 'history', 'Movimientos', () => showHistory([...g.history].reverse())),
      ctx.host === ctx.id && !ctx.watch ? item('deck-setup', 'settings', 'Mazo y trampas', () => deckDialog(flip ? 'flip' : 'colors', g.config, 'Repartir de nuevo', (config) => ctx.send({ type: 'restart', config }))) : null)); };
  const again = over && flip && ctx.host === ctx.id ? act('next-round', champion ? 'Partida nueva' : 'Siguiente ronda', { type: 'restart' }) : null;
  const back = g.deckBack ? cardProps(sided(g.deckBack, behind)) : null; const eat = () => canDraw && ctx.send({ type: 'draw' });
  const board = ctx.tres ? board3d(el, 'colors', { variant: paletteKey(), side: g.side, deckBack: g.deckBack, deckCount: g.deckCount, discardCount: g.discardCount, discardTop: g.discardTop, color: g.color, ready: canDraw, hands: g.hands, me: ctx.id, players: ctx.players, deal: ctx.deal, draw: eat }, 'Tablero')
    : h('div', { class: 'cards-table' },
      h('button', { ...back, type: 'button', class: back ? `${back.class} deck` : 'card back', 'aria-label': undefined, 'data-k': 'deck', tip: eatText, 'aria-disabled': canDraw ? undefined : 'true', onclick: eat }, h('b', { class: back ? 'deck-count' : undefined }, String(g.deckCount))),
      h('div', { class: 'discard', 'data-c': g.color }, h('div', { ...cardProps(sided(g.discardTop)), 'data-m': g.discardTop.id, role: 'img' }, h('b', {}, corner(g.discardTop)))));
  const frame = frameOf(el); frame.show(board);
  mount(el,
    playersBar(ctx.players, { me: ctx.id, turn: over ? null : turn, winner: over ? g.winner : null, meta: left }),
    own || silent.length ? h('div', { class: 'uno-calls' }, own ? act('uno', '¡Uno!', { type: 'uno' }, { primary: g.hand.length === 1 }) : null,
      silent.map((player) => h('button', { type: 'button', class: 'btn danger', 'data-k': `catch-${player.id}`, onclick: () => ctx.send({ type: 'catch', playerId: player.id }) }, `${player.name} no dijo uno: +2`))) : '',
    h('div', { class: `uno-table${flip && g.side === 'oscuro' ? ' dark' : ''}${turned ? ' turned' : ''}${!over && !ctx.watch && turn === ctx.id ? ' mine' : ''}${over ? ' over' : ''}`, 'data-c': g.color || undefined }, h('div', { class: 'uno-more' }, iconButton('settings', 'Opciones', openMore)), head, score, again,
      frame.node, h('div', { class: 'zoom-corner' }, frame.tools())),
    solve,
    ctx.watch ? '' : mine.hand,
    ctx.watch || mine.editing || over ? '' : h('div', { class: 'uno-actions' }, iconButton('takecard', eatText, eat, { disabled: !canDraw, primary: canDraw && Boolean(chain), label: chain ? `+${chain.n || ''}${chain.hunts ? '?' : ''}` : undefined }), iconButton('passturn', 'Pasar', () => ctx.send({ type: 'pass' }), { disabled: !g.canPass })),
    ctx.watch ? '' : mine.bar,
    status(over ? '' : g.message),
  );
}
