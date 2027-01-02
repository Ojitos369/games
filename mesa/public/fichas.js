// Fichas con forma que se eligen en Cerditos y en No te enojes. Sin DOM: lo usan el servidor y el cliente.
export const ANIMALS = [
  { id: 'gatoNegro', name: 'Gato negro', src: './huella/gatoNegro.png' },
  { id: 'gatoAtigrado', name: 'Gato atigrado', src: './huella/gatoAtigrado.png' },
  { id: 'gatoBlanco', name: 'Gato blanco', src: './huella/gatoBlanco.png' },
  { id: 'salchichaCanela', name: 'Salchicha canela', src: './huella/salchichaCanela.png' },
  { id: 'salchichaNegra', name: 'Salchicha negra y fuego', src: './huella/salchichaNegra.png' },
  { id: 'perroMiel', name: 'Perro color miel', src: './huella/perroMiel.png' },
  { id: 'gengar', name: 'Gengar', src: './huella/gengar.png' },
  { id: 'squirtle', name: 'Squirtle', src: './huella/squirtle.png' },
  { id: 'gato', name: 'Gato', src: './huella/gato.png' }, { id: 'perro', name: 'Perro salchicha', src: './huella/perro.png' }, { id: 'cerdito', name: 'Cerdito', emoji: '🐷' },
  { id: 'eevee', name: 'Eevee', src: './huella/eevee.png' },
  { id: 'casco', name: 'Casco de moto', src: './huella/casco.png' }, { id: 'compu', name: 'Compu', src: './huella/compu.png' },
  { id: 'moto', name: 'Moto', src: './huella/moto.png' },
  { id: 'carrito', name: 'Carrito rojo', src: './huella/carrito.png' },
  { id: 'colibri', name: 'Colibrí', src: './huella/colibri.png' },
  { id: 'cocker', name: 'Perrita cocker', src: './huella/cocker.png' },
];
const EMOJI = 'emoji:';
/** Cualquier emoji sirve de ficha: se guarda como "emoji:🦊". */
export const emojiId = (emoji) => EMOJI + emoji;
export const emojiOf = (id) => (typeof id === 'string' && id.startsWith(EMOJI) ? id.slice(EMOJI.length) : null);
let single = null; // la bandera v no existe en navegadores viejos: solo se crea donde se valida
export const isEmoji = (text) => { single ||= new RegExp('^\\p{RGI_Emoji}$', 'v'); return typeof text === 'string' && text.length <= 40 && single.test(text); };
export const isAnimal = (id) => ANIMALS.some((animal) => animal.id === id) || isEmoji(emojiOf(id));
