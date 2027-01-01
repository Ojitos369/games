export function render(el, game, ctx) {
  el.replaceChildren(document.createTextNode(game?.phase === 'setup' ? 'Cerditos' : 'Cerditos en juego'));
}
