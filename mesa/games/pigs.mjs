export function init(players) {
  return { players, phase: 'setup' };
}

export function action(state, id, a, players) {
  if (!state || !a || !players.some((player) => player.id === id)) throw new Error('Jugador inválido.');
  return state;
}

export function view(state, id) {
  return { ...state, id };
}
