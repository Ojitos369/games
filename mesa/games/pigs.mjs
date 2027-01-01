const TARGET = 100;

function check(s, id) {
  if (s.finished) throw Error('La partida ya terminó.');
  if (s.turn !== id) throw Error('No es tu turno.');
  const p = s.players.find((x) => x.id === id);
  if (!p) throw Error('Usuario no válido.');
  return p;
}

export function init(players) {
  if (!Array.isArray(players) || players.length < 1 || players.length > 8) throw Error('La sala debe tener entre 1 y 8 usuarios.');
  return { game: 'pigs', target: TARGET, players: players.map((p) => ({ id: p.id, name: p.name, score: 0 })), turn: players[0].id, round: 0, dice: [], pending: 0, message: 'Tira los dados o guarda tus puntos.', finished: false, winner: null };
}

export function action(s, id, a, players) {
  if (!a || typeof a.type !== 'string') throw Error('Acción no válida.');
  const p = check(s, id);
  if (a.type === 'roll') {
    if (s.dice.length) throw Error('Debes guardar tus puntos antes de volver a tirar.');
    const dice = [1 + Math.floor(Math.random() * 6), 1 + Math.floor(Math.random() * 6)];
    s.dice = dice;
    if (dice.includes(1)) {
      s.pending = 0;
      s.message = `${p.name} sacó ${dice.join(' y ')}: ¡se fueron los puntos de la ronda!`;
      s.dice = [];
      s.round += 1;
      s.turn = s.players[(s.players.findIndex((x) => x.id === id) + 1) % s.players.length].id;
    } else {
      s.pending += dice[0] + dice[1] + (dice[0] === dice[1] ? dice[0] : 0);
      s.message = `${p.name} puede arriesgar otra tirada o guardar ${s.pending} puntos.`;
    }
    return s;
  }
  if (a.type === 'save') {
    if (!s.pending) throw Error('Primero tira los dados.');
    p.score += s.pending;
    const gained = s.pending;
    s.pending = 0; s.dice = []; s.round += 1;
    if (p.score >= TARGET) { s.finished = true; s.winner = p.id; s.message = `${p.name} ganó con ${p.score} puntos.`; return s; }
    s.turn = s.players[(s.players.findIndex((x) => x.id === id) + 1) % s.players.length].id;
    s.message = `${p.name} guardó ${gained} puntos.`;
    return s;
  }
  throw Error('Acción desconocida.');
}

export function view(s, id) { return { ...s, you: id, players: s.players.map((p) => ({ ...p })) }; }
