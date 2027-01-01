// Cartas de Adivina quién: mazo inicial, validación (la usan cliente y servidor) y mazos guardados en este dispositivo.
export const MAX_CARDS = 64;
export const MAX_IMAGE = 80_000;
const MAX_TOTAL = 2_000_000; // todas las imágenes juntas: viajan en cada jugada
/** Dibujo de una carta de los catálogos base. */
export const drawing = (id, index) => `./catalogos/${id}-${String(index + 1).padStart(2, '0')}.webp`;
export const ORIGINALS = ['Lola', 'Bruno', 'Mina', 'Teo', 'Nora', 'Paco', 'Vera', 'Simón'].map((name, index) => [name, drawing('originales', index)]);
const EMOJI = /^(?:\p{Extended_Pictographic}|\p{Emoji_Modifier}|\p{Regional_Indicator}|\u200d|\ufe0f)+$/u;
const JPEG = /^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/; const DRAWING = /^\.\/catalogos\/[a-z]{1,20}-\d{2}\.webp$/;
/** La imagen es una foto o un dibujo, no un emoji. */
export const isPicture = (image) => JPEG.test(image) || DRAWING.test(image);
export const cleanText = (value, max) => typeof value === 'string'
  ? value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max) : '';
/** Sin imagen (''), un emoji corto, un dibujo de catálogo o un JPEG comprimido. */
const validImage = (image) => typeof image === 'string' && (image === ''
  || (image.length <= 16 && EMOJI.test(image)) || (image.length <= MAX_IMAGE && isPicture(image)));

/** Devuelve las cartas limpias o lanza el motivo por el que el mazo no sirve. */
export function checkDeck(cards) {
  if (!Array.isArray(cards) || cards.length < 2 || cards.length > MAX_CARDS) throw new Error(`El mazo debe tener entre 2 y ${MAX_CARDS} personajes.`);
  const names = new Set(); let total = 0;
  return cards.map((card) => {
    const name = cleanText(card?.name, 40); const key = name.toLocaleLowerCase('es'); const image = card?.image ?? '';
    if (!name || names.has(key)) throw new Error('Cada personaje necesita un nombre distinto.');
    if (!validImage(image)) throw new Error('Cada imagen debe ser un emoji o una foto JPEG comprimida.');
    total += image.length; if (total > MAX_TOTAL) throw new Error('Las fotos del mazo pesan demasiado; quita algunas.');
    names.add(key); return { name, image };
  });
}

// IndexedDB: las fotos no caben en localStorage.
async function store(mode, run) {
  const db = await new Promise((resolve, reject) => {
    const open = indexedDB.open('sobremesa', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('mazos', { keyPath: 'name' });
    open.onsuccess = () => resolve(open.result); open.onerror = () => reject(open.error);
  });
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction('mazos', mode); const request = run(tx.objectStore('mazos'));
      tx.oncomplete = () => resolve(request.result); tx.onabort = tx.onerror = () => reject(tx.error);
    });
  } finally { db.close(); }
}
export const listDecks = async () => (await store('readonly', (s) => s.getAll())).flatMap((deck) => {
  try { const name = cleanText(deck.name, 40); return name ? [{ name, cards: checkDeck(deck.cards) }] : []; } catch { return []; }
});
export const saveDeck = (name, cards) => store('readwrite', (s) => s.put({ name, cards }));
export const removeDeck = (name) => store('readwrite', (s) => s.delete(name));
