export function init(players) {
  return { turn: players[0]?.id || null, round: 1, scores: Object.fromEntries(players.map((p) => [p.id, 0])), note: 'La partida está lista.' };
}
export function action(s, id, a, players) {
  if (a.type !== 'play') throw new Error('Acción de juego desconocida');
  if (id !== s.turn) throw new Error('Aún no es tu turno');
  const value = Number.isFinite(a.value) ? Math.max(0, Math.min(99, a.value)) : 1;
  s.scores[id] = (s.scores[id] || 0) + value;
  const index = players.findIndex((p) => p.id === id);
  s.turn = players[(index + 1) % players.length]?.id || id;
  s.round += 1; s.note = `Turno de ${players.find((p) => p.id === s.turn)?.name || 'alguien'}.`;
}
export function view(s, id) {
  return { ...s, you: id, scores: { ...s.scores } };
}
