import { isAnimal } from '../public/fichas.js';
import { isBoard } from '../public/corrales.js';
const SPOTS = new Set([1, 2, 3, 4, 5, 6]);

function copy(value) { return JSON.parse(JSON.stringify(value)); }
function player(s, id) {
  const found = s.players.find((item) => item.id === id);
  if (!found) throw Error('Usuario no encontrado.');
  return found;
}
function selectedAnimal(s, id) { return s.selected[id] || 'gato'; }
function message(s, text) { s.message = text; return s; }
function core(s) { const { history, ...rest } = s; return rest; }
function begin(s, text) { s.history.push(copy(core(s))); if(s.history.length>20)s.history.shift(); return message(s, text); }
function piece(s, id) {
  const found = s.pieces.find((item) => item.id === id);
  if (!found) throw Error('Ficha no encontrada.');
  return found;
}
function spotLabel(spot) { return spot === 'hand' ? 'la mano' : spot === 6 ? 'la salida central' : 'el corral ' + spot; }

/** Fichas por persona que caben en la sala (800 en total, 60 por persona). */
const maxInitial = (people) => Math.min(60, Math.floor(800 / people));
export function init(players, free, previous) {
  if (!Array.isArray(players) || players.length < 1) throw Error('La sala necesita al menos un usuario.');
  const clean = players.map((p) => ({ id: String(p.id), name: String(p.name || 'Usuario') }));
  const initial = Math.min(previous?.initial ?? Math.min(20, Math.floor(60 / clean.length)), maxInitial(clean.length));
  return {
    game: 'paw', initial, players: clean, board: previous?.board || 'huella',
    selected: Object.fromEntries(clean.map((p) => [p.id, previous?.selected?.[p.id] || 'gato'])),
    pieces: clean.flatMap((p,i) => Array.from({length:initial},(_,j)=>({id:'start-'+i+'-'+j, owner:p.id, animal:previous?.selected?.[p.id] || 'gato', spot:'hand'}))), die: null, passes: 0,
    message: 'Elige tu animal y ajusta tus fichas. Todo es libre.',
    history: [], nextPiece: 1
  };
}

export function action(s, id, a, players) {
  player(s, id);
  if (!a || typeof a !== 'object' || typeof a.type !== 'string') throw Error('Acción no válida.');
  if (Array.isArray(players)) s.players = players.map((p) => ({ id: String(p.id), name: String(p.name || 'Usuario') }));

  if (a.type === 'board') { if (!isBoard(a.board)) throw Error('Tablero no válido.'); s.board = a.board; return message(s, 'Tablero cambiado.'); }
  if (a.type === 'select_animal') {
    if (!isAnimal(a.animal)) throw Error('Animal no válido.');
    begin(s, 'Animal elegido: ' + a.animal + '.'); s.selected[id] = a.animal; for(const f of s.pieces) if(f.owner===id && f.spot==='hand') f.animal=a.animal; return s;
  }
  if (a.type === 'deal') { // la misma cantidad para cada persona, todas en la mano
    if (!Number.isInteger(a.count) || a.count < 1 || a.count > maxInitial(s.players.length)) throw Error('Esa cantidad de fichas no es válida.');
    begin(s, 'Cada persona empieza con ' + a.count + ' fichas.'); s.initial = a.count;
    s.pieces = s.players.flatMap((p) => Array.from({ length: a.count }, () => ({ id: 'f' + s.nextPiece++, owner: p.id, animal: selectedAnimal(s, p.id), spot: 'hand' }))); return s;
  }
  if (a.type === 'set_pieces') {
    const owner = a.playerId || id; player(s, owner);
    const count = Number(a.count);
    if (!Number.isInteger(count) || count < 0 || count > 100) throw Error('La cantidad debe ser un entero de 0 a 100.');
    begin(s, 'Fichas de ' + s.players.find((p) => p.id === owner).name + ': ' + count + '.');
    const owned = s.pieces.filter((p) => p.owner === owner);
    if (count > owned.length && s.pieces.length+count-owned.length>800) throw Error('Hay demasiadas fichas en la sala.'); if (count > owned.length) {
      for (let i = owned.length; i < count; i += 1) s.pieces.push({ id: 'f' + s.nextPiece++, owner, animal: selectedAnimal(s, owner), spot: 'hand' });
    } else if (count < owned.length) {
      const remove = new Set(owned.slice(count).map((p) => p.id));
      s.pieces = s.pieces.filter((p) => !remove.has(p.id));
    }
    return s;
  }
  if (a.type === 'roll') {
    begin(s, 'Dado virtual lanzado.'); s.die = { value: 1 + Math.floor(Math.random() * 6), by: id };
    s.message = 'Salió ' + s.die.value + '. Puedes usarlo como orientación o ignorarlo.'; return s;
  }
  if (a.type === 'place') {
    const spot = Number(a.spot ?? a.zone ?? a.number);
    if (!SPOTS.has(spot)) throw Error('Elige un número del 1 al 6.');
    const chosen = a.pieceId ? piece(s, a.pieceId) : s.pieces.find((p) => p.owner === id && p.spot === 'hand');
    if (!chosen) throw Error('No tienes fichas en la mano.');
    if (chosen.owner !== id) throw Error('Esa ficha pertenece a otro usuario.');
    begin(s, 'Ficha colocada en ' + spotLabel(spot) + '.'); chosen.animal = selectedAnimal(s, id); chosen.spot = spot; return s;
  }
  if (a.type === 'move') {
    const target = piece(s, a.pieceId);
    const spot = a.spot === 'hand' ? 'hand' : Number(a.spot ?? a.zone);
    if (target.owner !== id) throw Error('Esa ficha pertenece a otro usuario.');
    if (spot !== 'hand' && !SPOTS.has(spot)) throw Error('Destino no válido.');
    begin(s, 'Ficha movida a ' + spotLabel(spot) + '.'); target.spot = spot; return s;
  }
  if (a.type === 'eat_spot') {
    if (!SPOTS.has(a.spot) || a.spot === 6) throw Error('Elige un corral del 1 al 5.');
    const taken = s.pieces.filter(f => f.spot === a.spot);
    if (!taken.length) throw Error('Ya no hay fichas para comer.');
    begin(s, 'Se recogieron las fichas del corral ' + a.spot + '.');
    for (const f of taken) {
      f.spot = 'hand';
      f.owner = id;
      f.animal = selectedAnimal(s, id);
    }
    return s;
  }
  if (a.type === 'pass') { begin(s, 'Pasaste de forma orientativa; puedes seguir cuando quieras.'); s.passes += 1; return s; }
  if (a.type === 'undo') {
    if (!s.history.length) throw Error('No hay nada que deshacer.');
    const previous = s.history.pop(); const history = s.history;
    Object.assign(s, copy(previous), { history, board: s.board, players: s.players }); s.message = 'Última acción deshecha.'; return s;
  }
  throw Error('Acción no reconocida.');
}

export function view(s, id) {
  const players = s.players.map((p) => ({ ...p, animal: selectedAnimal(s, p.id), count: s.pieces.filter((f) => f.owner === p.id).length }));
  return {
    game: s.game, board: s.board, you: id, players, selected: { ...s.selected },
    pieces: s.pieces.map((p) => ({ ...p })), die: s.die ? { ...s.die } : null,
    initial: s.initial, maxInitial: maxInitial(s.players.length), passes: s.passes, message: s.message, canUndo: s.history.length > 0
  };
}
