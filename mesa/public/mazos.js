// Barajas de los dos Unos: lo usan el servidor (games/uno.mjs) y el selector de la sala. traps = cartas de cada trampa por baraja.
// Uno: 108 cartas más las 4 especiales de la edición actual (cambio de mano y 3 comodines en blanco, aquí +2). Flip: 112 más un cambio de mano por lado.
export const DECKS = {
  colors: { zeros: true, sides: { claro: { colors: ['rojo', 'amarillo', 'verde', 'azul'], traps: { mas2: 8, reversa: 8, salta: 8, saltatodos: 0, comodin: 4, comodin4: 4, comodin2: 3, cambiomano: 1 } } } },
  flip: { zeros: false, sides: {
    claro: { colors: ['rojo', 'amarillo', 'verde', 'azul'], traps: { mas1: 8, reversa: 8, salta: 8, flip: 8, comodin: 4, comodin2: 4, comodin4: 0, cambiomano: 1 } },
    oscuro: { colors: ['rosa', 'turquesa', 'naranja', 'morado'], traps: { mas5: 8, reversa: 8, saltatodos: 8, flip: 8, comodin: 4, tomacolor: 4, comodin4: 0, cambiomano: 1 } },
  } },
};
export const NAMES = { mas1: 'toma 1', mas2: 'toma 2', mas5: 'toma 5', reversa: 'reversa', salta: 'salta', saltatodos: 'salta a todos', flip: 'flip', comodin: 'comodín', comodin2: 'comodín toma 2', comodin4: 'comodín toma 4', tomacolor: 'comodín toma un color', cambiomano: 'cambio de mano' };
export const WILD = new Set(['comodin', 'comodin2', 'comodin4', 'tomacolor', 'cambiomano']);
export const MAX_DECKS = 4; export const MAX_TRAP = 40;
const whole = (value, min, max, fallback) => (Number.isInteger(value) && value >= min && value <= max ? value : fallback);
/** Configuración completa y válida; lo que falte o no sirva queda como en la baraja oficial. */
export function normalize(game, config) {
  const decks = whole(config?.decks, 1, MAX_DECKS, 2);
  return { decks, chain: config?.chain !== false, traps: Object.fromEntries(Object.entries(DECKS[game].sides).map(([side, { traps }]) => [side, Object.fromEntries(Object.entries(traps).map(([kind, count]) => [kind, whole(config?.traps?.[side]?.[kind], 0, MAX_TRAP, count * decks)]))])) };
}
const trapsOf = (traps) => Object.values(traps).reduce((sum, count) => sum + count, 0);
/** Cartas en total. En Flip el lado con menos trampas se completa con números. */
export const sizeOf = (game, config) => config.decks * (DECKS[game].zeros ? 76 : 72) + Math.max(...Object.values(config.traps).map(trapsOf));
