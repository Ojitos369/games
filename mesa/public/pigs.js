// Cerditos guiado: primero cada quien elige su ficha; después el juego lleva turnos y reglas.
import { again, animalIcon, h, icon, iconButton, stepper } from './ui.js';
import { animalPicker, boardDialog, boardName, die, figureDialog, pawBoard } from './pawboard.js';
import { edge, hud, rule, tally } from './marco.js';
import { figureButton } from './paw.js';
const local = new WeakMap();
export function render(el, g, ctx) {
  const st = local.get(el) || { count: null, real: false }; local.set(el, st);
  const redraw = again(el, render, g, ctx); const setup = g.phase === 'setup'; const playing = g.phase === 'playing'; const host = ctx.host === ctx.id || g.players[0].id === ctx.id;
  const mine = playing && g.current === ctx.id; const winner = g.players.find((player) => player.id === g.winner); const index = new Map(g.players.map((player, i) => [player.id, i])); const count = st.count ?? g.initialPieces;
  const ownerOf = (piece) => index.get(piece.player ?? piece.playerId ?? piece.owner) ?? Math.max(0, g.players.findIndex((player) => player.name === piece.playerName));
  const place = (list, spot) => list.map((piece, i) => ({ id: `${spot}-${i}`, spot, owner: ownerOf(piece), animal: piece.character }));
  const pieces = [...g.corrals.flatMap((list, i) => place(list, i + 1)), ...place(g.exit, 6)]; const real = st.real && g.canRoll; const waiting = g.players.filter((player) => !player.character);
  const frame = pawBoard({ el, variant: g.board, pieces, players: g.players, active: real ? [1, 2, 3, 4, 5, 6] : g.canPlace ? [g.pending] : [], onZone: (value) => { st.real = false; ctx.send({ type: 'place', value, corral: value }); } });
  const admin = ctx.host === ctx.id && !ctx.watch; const choose = (character) => ctx.send({ type: 'character', character });
  hud(el, ctx, { frame, players: g.players, turn: playing ? g.current : null, winner: g.winner,
    note: winner ? undefined : setup ? (!ctx.watch && !g.me?.character ? 'Elige tu ficha' : waiting.length ? `Falta ${waiting.map((player) => player.name).join(', ')}` : host ? 'Listos' : 'Espera a que empiece') : real ? 'Toca el número que salió' : mine && g.canPlace ? `Coloca en el ${g.pending}` : mine && g.maxRolls ? `Tirada ${Math.min(g.rolls + 1, g.maxRolls)} de ${g.maxRolls}` : undefined,
    count: (player) => (setup ? (player.character ? animalIcon(player.character) : h('span', {}, '…')) : tally('pieces', player.handCount)),
    detail: (player) => [player.character ? rule('Ficha', animalIcon(player.character)) : null, setup ? null : rule('En la mano', String(player.handCount))],
    rules: () => [!admin ? rule('Tablero', boardName(g.board)) : rule('Tablero', iconButton('board', 'Elegir tablero', () => boardDialog(g.board, (board) => ctx.send({ type: 'board', board })), { label: 'Elegir' })),
      rule('Fichas iniciales por jugador', setup && admin ? stepper('fichas por jugador', count, 1, 60, (value) => { st.count = value; redraw(); }) : String(g.initialPieces))],
    over: winner ? [h('h2', {}, winner.id === ctx.id ? '¡Ganaste!' : `Ganó ${winner.name}`), animalIcon(winner.character), ctx.room.restart ? iconButton('restart', 'Otra partida', () => ctx.send({ type: 'restart' }), { primary: true, label: 'Otra partida' }) : null] : setup && !ctx.watch && !g.me?.character ? animalPicker(null, choose) : null,
    left: setup && !ctx.watch && g.me?.character ? figureButton(g.me.character, () => figureDialog(g.me.character, choose)) : null,
    center: setup ? (host && g.me?.character ? h('button', { type: 'button', class: 'btn primary', 'data-k': 'begin', html: icon('play'), 'aria-disabled': waiting.length ? 'true' : undefined, onclick: () => !waiting.length && ctx.send({ type: 'begin', initialPieces: count }) }, h('span', {}, 'Empezar')) : null)
      : playing ? die(g.pending ?? g.lastDie, 'Tirar dado', () => ctx.send({ type: 'roll' }), !g.canRoll) : null,
    right: playing && !ctx.watch ? [edge('real', 'Usé un dado real: toca su número', () => { st.real = !st.real; redraw(); }, { disabled: !g.canRoll, pressed: real }), edge('passturn', 'Pasar', () => ctx.send({ type: 'pass' }), { disabled: !g.canPass })] : null });
}
