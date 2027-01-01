import { confirmAction, dialog, h, iconButton, mount, playersBar, status, stepper, toolbar } from './ui.js';
import { animalPicker, die, pawBoard } from './pawboard.js';
const picked = new WeakMap();
export function render(el, g, ctx) {
  const index = new Map(g.players.map((player, i) => [player.id, i]));
  const pieces = g.pieces.map((piece) => ({ ...piece, mine: piece.owner === ctx.id && !ctx.watch, owner: index.get(piece.owner) }));
  const inHand = (id) => g.pieces.filter((piece) => piece.owner === id && piece.spot === 'hand').length;
  const chosen = pieces.find((piece) => piece.id === picked.get(el) && piece.mine && piece.spot !== 'hand');
  const pick = (id) => { picked.set(el, id); render(el, g, ctx); };
  const drop = (spot) => { picked.delete(el); ctx.send({ type: 'move', pieceId: chosen.id, spot }); };
  const hand = inHand(ctx.id); const me = g.players.find((player) => player.id === ctx.id); const onBoard = g.pieces.some((piece) => piece.spot !== 'hand' && piece.spot !== 6);
  const eatAll = () => confirmAction('¿Comer todo el tablero?', 'eat', 'Comer todo', () => { picked.delete(el); ctx.send({ type: 'eat_all' }); });
  const takeSpot = () => {
    const take = (spot) => {
      box.close();
      picked.delete(el);
      ctx.send({ type: 'eat_spot', spot });
    };
    const options = [1, 2, 3, 4, 5].map(spot => {
      const count = pieces.filter(p => p.spot === spot).length;
      if (!count) return null;
      return h('button', { type: 'button', class: 'btn', 'data-k': 'eat-' + spot, onclick: () => take(spot) },
        'Corral ' + spot + ' · ' + count + (count === 1 ? ' ficha' : ' fichas'));
    });
    const box = dialog('¿De qué número?', h('div', { class: 'access' }, ...options));
  };
  mount(el,
    playersBar(g.players, { me: ctx.id, meta: (player) => String(inHand(player.id)) }),
    pawBoard({ el, tres: ctx.tres, pieces, players: g.players, selected: chosen?.id, active: !ctx.watch && (chosen || hand) ? [1, 2, 3, 4, 5, 6] : [], onZone: (spot) => (chosen ? drop(spot) : ctx.send({ type: 'place', spot })), onPiece: (piece) => pick(piece.id === chosen?.id ? null : piece.id) }),
    h('div', { class: 'paw-controls' },
      die(g.die?.value, ctx.watch ? 'Dado' : 'Tirar dado', () => ctx.send({ type: 'roll' }), ctx.watch),
      ctx.watch ? null : toolbar(iconButton('hand', 'Devolver la ficha elegida a tu mano', () => drop('hand'), { disabled: !chosen }),
        iconButton('collect', 'Tomar todas las fichas de un número', takeSpot, { disabled: !onBoard }),
        iconButton('eat', 'Comer todo el tablero', eatAll, { disabled: !onBoard }),
        iconButton('undo', 'Deshacer', () => ctx.send({ type: 'undo' }), { disabled: !g.canUndo }))),
    ctx.watch ? null : h('div', { class: 'paw-controls' }, animalPicker(g.selected[ctx.id], (animal) => ctx.send({ type: 'select_animal', animal })), stepper('tus fichas', me.count, 0, 100, (count) => ctx.send({ type: 'set_pieces', playerId: ctx.id, count }))),
  );
}
