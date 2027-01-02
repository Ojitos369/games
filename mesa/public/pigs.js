import { animalIcon, h, icon, iconButton, mount, playersBar, status, stepper, toolbar } from './ui.js';
import { animalPicker, boardDialog, die, pawBoard } from './pawboard.js';
const local = new WeakMap();
export function render(el, g, ctx) {
  const st = local.get(el) || { count: null, real: false }; local.set(el, st);
  const redraw = () => render(el, g, ctx);
  const boardButton = () => iconButton('board', 'Cambiar tablero', () => boardDialog(g.board, (board) => ctx.send({ type: 'board', board })));
  if (g.phase === 'setup') {
    const host = g.players[0].id === ctx.id; const waiting = g.players.filter((player) => !player.character); const count = st.count ?? g.initialPieces;
    mount(el,
      playersBar(g.players, { me: ctx.id, meta: (player) => (player.character ? animalIcon(player.character) : '…') }),
      ctx.watch ? null : animalPicker(g.me?.character, (character) => ctx.send({ type: 'character', character })),
      ctx.watch ? null : h('div', { class: 'paw-controls' }, boardButton()),
      host ? h('div', { class: 'paw-controls' }, stepper('fichas por jugador', count, 1, 60, (value) => { st.count = value; redraw(); }),
        h('button', { type: 'button', class: 'btn primary', 'data-k': 'begin', html: icon('play'), 'aria-disabled': waiting.length ? 'true' : undefined, onclick: () => !waiting.length && ctx.send({ type: 'begin', initialPieces: count }) }, h('span', {}, 'Empezar'))) : '',
      status(!ctx.watch && !g.me?.character ? 'Elige tu ficha' : waiting.length ? `Falta ${waiting.map((player) => player.name).join(', ')}` : host ? '' : `${g.players[0].name} empieza la partida`),
    );
    return;
  }
  const playing = g.phase === 'playing'; const mine = playing && g.current === ctx.id; const winner = g.players.find((player) => player.id === g.winner);
  const index = new Map(g.players.map((player, i) => [player.id, i]));
  const ownerOf = (piece) => index.get(piece.player ?? piece.playerId ?? piece.owner) ?? Math.max(0, g.players.findIndex((player) => player.name === piece.playerName));
  const place = (list, spot) => list.map((piece, i) => ({ id: `${spot}-${i}`, spot, owner: ownerOf(piece), animal: piece.character }));
  const pieces = [...g.corrals.flatMap((list, i) => place(list, i + 1)), ...place(g.exit, 6)];
  const real = st.real && g.canRoll;
  const frame = pawBoard({ el, tres: ctx.tres, variant: g.board, pieces, players: g.players, active: real ? [1, 2, 3, 4, 5, 6] : g.canPlace ? [g.pending] : [], onZone: (value) => { st.real = false; ctx.send({ type: 'place', value, corral: value }); } });
  mount(el,
    playersBar(g.players, { me: ctx.id, turn: playing ? g.current : null, winner: g.winner, meta: (player) => String(player.handCount) }),
    h('div', { class: 'paw-stage' }, frame.node, h('div', { class: 'zoom-corner' }, frame.tools())),
    playing ? h('div', { class: 'paw-controls' }, die(g.pending ?? g.lastDie, 'Tirar dado', () => ctx.send({ type: 'roll' }), !g.canRoll),
      ctx.watch ? null : toolbar(iconButton('real', 'Usé un dado real: toca su número', () => { st.real = !st.real; redraw(); }, { disabled: !g.canRoll, pressed: real }), iconButton('skip', 'Pasar', () => ctx.send({ type: 'pass' }), { disabled: !g.canPass }), boardButton())) : '',
    status(winner ? (winner.id === ctx.id ? 'Ganaste' : `Ganó ${winner.name}`) : real ? 'Toca el número que salió' : mine && g.canPlace ? `Coloca en el ${g.pending}` : mine && g.maxRolls ? `Tirada ${Math.min(g.rolls + 1, g.maxRolls)} de ${g.maxRolls}` : g.message),
  );
}
