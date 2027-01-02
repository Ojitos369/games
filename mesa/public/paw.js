// Cerditos libre: mesa completa, con las acciones en las orillas.
import { again, animalIcon, iconButton, stepper } from './ui.js';
import { boardDialog, boardName, die, figureDialog, pawBoard } from './pawboard.js';
import { edge, hud, rule, tally } from './marco.js';
const picked = new WeakMap(); const taking = new WeakSet(); const counts = new WeakMap();
/** Botón de la esquina con la ficha que se usa. */
export function figureButton(id, run, tip = 'Elegir ficha') { const node = edge('figure', tip, run); if (id) { node.querySelector('.ico')?.remove(); node.prepend(animalIcon(id)); } return node; }
export function render(el, g, ctx) {
  const index = new Map(g.players.map((player, i) => [player.id, i]));
  const pieces = g.pieces.map((piece) => ({ ...piece, mine: piece.owner === ctx.id && !ctx.watch, owner: index.get(piece.owner) }));
  const inHand = (id) => g.pieces.filter((piece) => piece.owner === id && piece.spot === 'hand').length;
  const chosen = pieces.find((piece) => piece.id === picked.get(el) && piece.mine && piece.spot !== 'hand');
  const redraw = again(el, render, g, ctx); const pick = (id) => { picked.set(el, id); redraw(); };
  const move = (piece, spot) => { picked.delete(el); ctx.send({ type: 'move', pieceId: piece.id, spot }); };
  const hand = inHand(ctx.id); const filled = [1, 2, 3, 4, 5].filter((spot) => g.pieces.some((piece) => piece.spot === spot)); const full = (spot) => spot !== 6 && g.pieces.filter((piece) => piece.spot === spot).length >= spot;
  // Tomar un número: se resaltan los corrales con fichas y se toca uno. Si ya está lleno, basta con tocarlo.
  if (!filled.length || chosen || ctx.watch) taking.delete(el);
  const take = taking.has(el); const toggleTake = () => { if (take) taking.delete(el); else { taking.add(el); picked.delete(el); } redraw(); };
  const onZone = (spot) => { if (take || full(spot)) { taking.delete(el); picked.delete(el); ctx.send({ type: 'eat_spot', spot }); } else if (chosen) move(chosen, spot); else ctx.send({ type: 'place', spot }); };
  const onDrop = (piece, spot) => { if (spot !== piece.spot) move(piece, spot); };
  const active = ctx.watch ? [] : take ? filled : chosen || hand ? [1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5].filter(full);
  const frame = pawBoard({ el, variant: g.board, pieces, players: g.players, selected: chosen?.id, highlight: take, active, onZone, onDrop, onPiece: take ? undefined : (piece) => (full(piece.spot) ? onZone(piece.spot) : pick(piece.id === chosen?.id ? null : piece.id)) });
  const admin = ctx.host === ctx.id && !ctx.watch;
  const set = (player, count) => ctx.send({ type: 'set_pieces', playerId: player.id, count }); const start = counts.get(el) ?? g.initial;
  hud(el, ctx, { frame, players: g.players, note: take ? 'Toca el número que vas a tomar' : undefined,
    count: (player) => tally('pieces', inHand(player.id)),
    detail: (player) => [rule('Ficha', animalIcon(g.selected[player.id])), rule('En la mano', String(inHand(player.id))), ctx.watch ? null : rule('Fichas en total', admin ? stepper(`fichas de ${player.name}`, player.count, 0, 100, (count) => set(player, count)) : String(player.count))],
    rules: () => !admin ? [rule('Tablero', boardName(g.board)), rule('Fichas iniciales por jugador', String(g.initial))] : [rule('Tablero', iconButton('board', 'Elegir tablero', () => boardDialog(g.board, (board) => ctx.send({ type: 'board', board })), { label: 'Elegir' })),
      rule('Fichas iniciales por jugador', stepper('fichas iniciales', start, 1, g.maxInitial, (count) => { counts.set(el, count); redraw(); }), iconButton('check', 'Repartir esa cantidad a cada jugador', () => { counts.delete(el); ctx.send({ type: 'deal', count: start }); }, { primary: start !== g.initial, label: 'Repartir' }))],
    left: ctx.watch ? null : [chosen ? edge('hand', 'Regresar la ficha a tu mano', () => move(chosen, 'hand')) : null, figureButton(g.selected[ctx.id], () => figureDialog(g.selected[ctx.id], (animal) => ctx.send({ type: 'select_animal', animal })))],
    center: die(g.die?.value, ctx.watch ? 'Dado' : 'Tirar dado', () => ctx.send({ type: 'roll' }), ctx.watch),
    right: ctx.watch ? null : [edge('collect', 'Tomar todas las fichas de un número', toggleTake, { disabled: !filled.length, pressed: take }), edge('undo', 'Deshacer', () => ctx.send({ type: 'undo' }), { disabled: !g.canUndo })] });
}
