// Gato configurable: marcas, tamaños y líneas. Sin DOM: lo usan el servidor y el cliente.
import { ANIMALS, emojiOf, isAnimal } from './fichas.js';
/** Una marca por persona: trazo en un lienzo de 24×24. */
export const MARKS = { X: 'm5 5 14 14M19 5 5 19', O: 'M12 4a8 8 0 1 0 .01 0z', T: 'M12 4.500 20.500 19H3.500z', S: 'M5 5h14v14H5z', D: 'm12 3 8 9-8 9-8-9z', H: 'M12 3.500 19.500 7.800v8.400L12 20.500 4.500 16.200V7.800z', P: 'M12 4v16M4 12h16', V: 'M4 6.500 12 19l8-12.500' };
export const MARK_NAMES = { X: 'equis', O: 'círculo', T: 'triángulo', S: 'cuadro', D: 'rombo', H: 'hexágono', P: 'más', V: 've' };
export const ORDER = Object.keys(MARKS);
export const SIZES = [3, 8];
/** Marca válida: uno de los símbolos propios de ORDER (no lo heredado de un objeto) o un modelo o emoji. */
export const isMark = (value) => ORDER.includes(value) || isAnimal(value);
export const markName = (value) => (ORDER.includes(value) ? MARK_NAMES[value] : emojiOf(value) ?? ANIMALS.find((animal) => animal.id === value)?.name ?? '');
/** Primera línea completa de `need` marcas iguales, o null. */
export function findLine(board, size, need) {
  for (let cell = 0; cell < board.length; cell++) for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [-1, 1]]) {
    const x = cell % size; const y = Math.floor(cell / size); const endX = x + dx * (need - 1); const endY = y + dy * (need - 1);
    if (!board[cell] || endX < 0 || endX >= size || endY >= size) continue;
    const cells = Array.from({ length: need }, (_, i) => cell + i * (dx + dy * size)); if (cells.every((item) => board[item] === board[cell])) return cells;
  }
  return null;
}
