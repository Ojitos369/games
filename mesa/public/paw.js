import { h, iconButton, mount, playersBar, status, stepper, toolbar } from './ui.js';
import { animalPicker, boardDialog, die, pawBoard } from './pawboard.js';
const picked = new WeakMap(); const taking = new WeakSet();
export function render(el, g, ctx) {
  const index = new Map(g.players.map((player, i) => [player.id, i]));
  const pieces = g.pieces.map((piece) => ({ ...piece, mine: piece.owner === ctx.id && !ctx.watch, owner: index.get(piece.owner) }));
  const inHand = (id) => g.pieces.filter((piece) => piece.owner === id && piece.spot === 'hand').length;
  const chosen = pieces.find((piece) => piece.id === picked.get(el) && piece.mine && piece.spot !== 'hand');
  const pick = (id) => { picked.set(el, id); render(el, g, ctx); };
  const drop = (spot) => { picked.delete(el); ctx.send({ type: 'move', pieceId: chosen.id, spot }); };
  const hand = inHand(ctx.id); const me = g.players.find((player) => player.id === ctx.id); const onBoard = g.pieces.some((piece) => piece.spot !== 'hand' && piece.spot !== 6);
  // Tomar un número: se resaltan los corrales con fichas y se toca uno en el tablero.
  if (!onBoard || chosen || ctx.watch) taking.delete(el);
  const take = taking.has(el); const filled = [1, 2, 3, 4, 5].filter((spot) => g.pieces.some((piece) => piece.spot === spot));
  const toggleTake = () => { if (take) taking.delete(el); else { taking.add(el); picked.delete(el); } render(el, g, ctx); };
  const onZone = (spot) => { if (take) { taking.delete(el); ctx.send({ type: 'eat_spot', spot }); } else if (chosen) drop(spot); else ctx.send({ type: 'place', spot }); };
  const frame = pawBoard({ el, tres: ctx.tres, variant: g.board, pieces, players: g.players, selected: chosen?.id, highlight: take, active: take ? filled : !ctx.watch && (chosen || hand) ? [1, 2, 3, 4, 5, 6] : [], onZone, onPiece: take ? undefined : (piece) => pick(piece.id === chosen?.id ? null : piece.id) });
  mount(el,
    playersBar(g.players, { me: ctx.id, meta: (player) => String(inHand(player.id)) }),
    h('div', { class: 'paw-stage' }, frame.node, h('div', { class: 'zoom-corner' }, frame.tools())),
    h('div', { class: 'paw-controls' },
      die(g.die?.value, ctx.watch ? 'Dado' : 'Tirar dado', () => ctx.send({ type: 'roll' }), ctx.watch),
      ctx.watch ? null : toolbar(iconButton('hand', 'Devolver la ficha elegida a tu mano', () => drop('hand'), { disabled: !chosen }),
        iconButton('collect', 'Tomar todas las fichas de un número', toggleTake, { disabled: !onBoard, pressed: take }),
        iconButton('undo', 'Deshacer', () => ctx.send({ type: 'undo' }), { disabled: !g.canUndo }),
        iconButton('board', 'Cambiar tablero', () => boardDialog(g.board, (board) => ctx.send({ type: 'board', board }))))),
    take ? status('Toca el número que vas a tomar') : null,
    ctx.watch ? null : h('div', { class: 'paw-controls' }, animalPicker(g.selected[ctx.id], (animal) => ctx.send({ type: 'select_animal', animal })), stepper('tus fichas', me.count, 0, 100, (count) => ctx.send({ type: 'set_pieces', playerId: ctx.id, count }))),
  );
}
