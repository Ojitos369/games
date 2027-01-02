import { avatar, benched, dialog, h, iconButton, menu, mount, stepper, toast } from './ui.js';
import { DECKS, MAX_DECKS, MAX_TRAP, NAMES, WILD, normalize, sizeOf } from './mazos.js';
import { organizer } from './mano.js';
import { edge, hud, rule, tally } from './marco.js';
import { board3d, under3d } from './tres.js';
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
const latest = new WeakMap(); // última partida recibida: un diálogo abierto redibuja con ella
const landing = {}; // lo llena tres/colors.js: {lift(sí/no), table: [medio ancho, medio fondo]}; at: dónde se soltó una carta
const BOLT = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M13 2.500 5 13.500h6l-1 8 8-11h-6z"/></svg>';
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
  latest.set(el, [g, ctx]); const redraw = () => { if (el.isConnected) render(el, ...latest.get(el)); };
  const flip = Boolean(g.side); const sided = (card, side = g.side) => (flip ? { ...card, side } : card); const behind = g.side === 'claro' ? 'oscuro' : 'claro'; const game = flip ? 'flip' : 'colors';
  const turned = flip && sides.has(el) && sides.get(el) !== `${ctx.deal}-${g.side}` && sides.get(el).startsWith(`${ctx.deal}-`); if (flip) sides.set(el, `${ctx.deal}-${g.side}`);
  const turn = ctx.players[g.turn]?.id; const over = Boolean(g.winner); const { pending, chain } = g; const live = !ctx.watch && !over; const canDraw = g.canDraw && live; const myTurn = live && turn === ctx.id; const solving = live && pending?.by === ctx.id;
  const nameOf = (id) => ctx.players.find((player) => player.id === id)?.name; const count = (player) => g.hands[player.id] ?? 0; const said = (id) => g.uno.includes(id);
  const canPlay = (card) => live && g.playable.includes(card.id); const play = (card) => ctx.send({ type: 'play', cardId: card.id }); const eat = () => canDraw && ctx.send({ type: 'draw' });
  const onTable = (x, y) => { const hit = under3d(x, y)?.point; if (!hit || !landing.table) return null; const at = { x: hit.x, z: hit.z - landing.shift() }; return Math.abs(at.x) < landing.table[0] + 0.5 && Math.abs(at.z) < landing.table[1] + 0.5 ? at : null; };
  const mine = organizer(el, { key: `${ctx.id}-${ctx.deal}`, items: g.hand.map((card) => sided(card)), suit: (card) => (card.color ? g.colors.indexOf(card.color) : 9), rank: (card) => (card.kind === 'number' ? card.value : 20 + KINDS.indexOf(card.kind)), redraw, className: `uno-hand${turned ? ' turned' : ''}`,
    card: (card, edit) => { const ok = Boolean(edit) || canPlay(card); const props = cardProps(card);
      return h('button', { ...props, type: 'button', class: `${props.class}${ok ? '' : ' dim'}`, 'data-k': card.id, 'data-m': card.id, 'aria-pressed': edit ? String(edit.pressed) : undefined, 'aria-disabled': ok ? undefined : 'true', onclick: edit ? edit.onclick : () => ok && play(card) }, h('b', {}, corner(card))); },
    over: (x, y) => landing.lift?.(x !== null && Boolean(onTable(x, y))),
    out: (card, x, y) => { const at = onTable(x, y); if (!at) return; if (!canPlay(card)) { toast(!live || myTurn || (ctx.free && !ctx.turns) ? 'Esa carta no se puede jugar ahora' : 'No es tu turno', true); return; } landing.at = at; play(card); } });
  mine.hand.style.setProperty('--n', g.hand.length); if (g.hand.length > 8 && !mine.hand.querySelector('.hand-group')) { mine.hand.classList.add('two'); mine.hand.style.setProperty('--cols', Math.ceil(g.hand.length / 2)); }
  const own = live && [1, 2].includes(g.hand.length) && !said(ctx.id); const silent = live ? ctx.players.filter((player) => player.id !== ctx.id && count(player) === 1 && !said(player.id) && !benched.has(player.id)) : [];
  const act = (key, text, action, primary) => h('button', { type: 'button', class: `btn${primary ? ' primary' : ''}`, 'data-k': key, onclick: () => ctx.send(action) }, text);
  // Lo que pide la última carta: color, con quién cambiar la mano o si se reta el comodín.
  const ask = (label, ...nodes) => h('div', { class: 'uno-ask', role: 'group', 'aria-label': label }, h('b', {}, label), ...nodes);
  const solve = solving && pending.kind === 'color' ? ask('Elige el color', h('div', { class: 'uno-colors' }, g.colors.map((color) => h('button', { type: 'button', class: 'swatch', 'data-c': color, 'data-k': `color-${color}`, tip: `Cambiar a ${color}`, onclick: () => ctx.send({ type: 'effect', color }) }))))
    : solving ? ask('Cambia tu mano con', h('div', { class: 'uno-rivals' }, ctx.players.map((player, index) => (player.id === ctx.id || benched.has(player.id) ? null : h('button', { type: 'button', class: 'btn', 'data-k': `swap-${player.id}`, onclick: () => ctx.send({ type: 'swap', playerId: player.id }) }, avatar(player, index), h('span', {}, player.name), tally('cards', count(player)))))))
      : canDraw && chain?.from ? act('doubt', `Retar a ${nameOf(chain.from)}`, { type: 'challenge' }) : null;
  const plus = chain ? `+${chain.n || ''}${chain.hunts ? '?' : ''}` : undefined;
  const eatText = !chain ? 'Comer' : chain.hunts ? `Comer hasta ${g.color}${chain.n ? ` y ${chain.n} más` : ''}` : `Comer ${chain.n}`;
  const backsOf = (player) => h('div', { class: 'uno-backs', role: 'group', 'aria-label': 'Reverso de su mano' }, g.backs[player.id].map((card) => h('div', { ...cardProps(sided(card, behind)), role: 'img' }, h('b', {}, corner(card)))));
  const showBacks = () => dialog('Reverso de las manos', ...ctx.players.map((player, index) => h('section', { class: 'uno-back' }, h('p', {}, avatar(player, index), player.id === ctx.id ? 'Tú' : player.name), backsOf(player))));
  const rush = !ctx.watch && ctx.room.endTurn && !ctx.room.endTurn.mine ? ctx.room.endTurn : null; // quien creó la sala destraba a quien no está
  const extras = ctx.watch ? [] : [...silent.map((player) => ({ icon: 'target', label: `${player.name} no dijo uno: +2`, run: () => ctx.send({ type: 'catch', playerId: player.id }), danger: true })),
    g.free ? { icon: 'undo', label: 'Deshacer', run: () => ctx.send({ type: 'undo' }), off: !g.canUndo ? 'No hay nada que deshacer' : ctx.turns && turn !== ctx.id && g.by !== ctx.id ? 'La última jugada es de otra persona' : null } : null,
    g.free && live ? { icon: 'shuffle', label: 'Revolver el descarte en la pila', run: () => ctx.send({ type: 'reshuffle' }), off: !pending && !chain && g.discardCount ? null : 'Ahora no se puede revolver' } : null,
    flip ? { icon: 'eye', label: 'Ver el reverso de las manos', run: showBacks } : null, rush ? { icon: 'passturn', label: rush.label, run: rush.run } : null].filter(Boolean);
  const more = extras.length ? edge('more', 'Acciones especiales', (event) => menu(event.currentTarget, extras), { html: BOLT, primary: silent.length > 0, badge: silent.length ? '!' : undefined }) : null; if (silent.length) more.classList.add('uno-alert');
  const shout = live && (own || !more) ? edge('uno', 'Decir ¡Uno!', () => ctx.send({ type: 'uno' }), { html: '<b class="uno-word">UNO</b>', primary: own, disabled: !own }) : null; if (own && g.hand.length === 1) shout.classList.add('uno-alert');
  const seat = ctx.players.findIndex((player) => player.id === g.winner); const champion = over && flip && g.scores[g.winner] >= g.goal; const you = g.winner === ctx.id;
  const result = over ? [h('div', { class: 'uno-won', role: 'status' }, avatar(ctx.players[seat], seat), h('b', {}, champion ? (you ? '¡Ganaste la partida!' : `¡${nameOf(g.winner)} ganó la partida!`) : you ? '¡Ganaste!' : `¡Ganó ${nameOf(g.winner)}!`)),
    h('ol', { class: 'uno-score', 'aria-label': 'Cartas que le quedaron a cada quien' }, ctx.players.map((player, index) => ({ player, index })).filter(({ player }) => player.id === g.winner || !benched.has(player.id)).sort((a, b) => (b.player.id === g.winner) - (a.player.id === g.winner) || count(a.player) - count(b.player))
      .map(({ player, index }) => h('li', {}, avatar(player, index), h('span', {}, player.id === ctx.id ? 'Tú' : player.name), tally('cards', count(player)), flip ? h('em', {}, player.id === g.winner ? `+${g.gain}` : `${g.points[player.id]} pts`) : null, flip ? h('strong', { 'aria-label': `Total ${g.scores[player.id]} de ${g.goal}` }, String(g.scores[player.id])) : null))),
    ctx.host === ctx.id ? act('next-round', !flip ? 'Otra partida' : champion ? 'Partida nueva' : 'Siguiente ronda', { type: 'restart' }, true) : null] : null;
  const frame = frameOf(el); frame.show(board3d(el, 'colors', { variant: paletteKey(), side: g.side, deckBack: g.deckBack, deckCount: g.deckCount, discardCount: g.discardCount, discardTop: g.discardTop, color: g.color, ready: canDraw, hands: g.hands, me: ctx.id, players: ctx.players, deal: ctx.deal, draw: eat, landing }, 'Mesa'));
  hud(el, ctx, { frame, turn: over ? null : turn, winner: g.winner, over: result, pass: false, tone: g.color ? (g.side === 'oscuro' ? `color-mix(in srgb, var(--k-${g.color}) 78%, #000)` : `var(--k-${g.color})`) : '#37423d',
    note: over ? '' : ctx.watch ? undefined : solving ? '' : myTurn ? (chain ? eatText : 'Te toca') : h('span', { class: 'uno-said' }, g.message),
    count: (player) => tally('cards', { n: count(player), tone: count(player) === 1 && !said(player.id) ? 'last' : '' }), badge: (player) => (count(player) === 1 && said(player.id) ? h('b', { class: 'uno-flag' }, '¡UNO!') : null),
    detail: (player) => [flip ? rule('Puntos', `${g.scores[player.id]} de ${g.goal}`) : null, flip && g.backs[player.id].length ? backsOf(player) : null],
    rules: () => [rule('Colores de las cartas', iconButton('drop', 'Cambiar los colores', () => paletteDialog(Object.values(DECKS[game].sides).flatMap((each) => each.colors), redraw), { label: 'Cambiar' })),
      ctx.host === ctx.id && !ctx.watch ? rule('Mazo y trampas', iconButton('settings', 'Mazo y trampas', () => deckDialog(game, g.config, 'Repartir de nuevo', (config) => ctx.send({ type: 'restart', config })), { label: 'Elegir' })) : null],
    history: () => [...g.history].reverse(),
    call: [solve, live ? mine.bar : null], hand: live ? mine.hand : null,
    left: live ? [mine.order, edge('takecard', eatText, eat, { disabled: !canDraw, primary: canDraw && Boolean(chain), badge: chain && myTurn ? plus : undefined })] : null,
    right: [more, shout, live ? edge('passturn', 'Pasar', () => ctx.send({ type: 'pass' }), { disabled: !g.canPass, primary: g.canPass }) : null] });
}
