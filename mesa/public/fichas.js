// Fichas con forma que se eligen en Cerditos y en No te enojes. Sin DOM: lo usan el servidor y el cliente.
export const ANIMALS = [
  { id: 'gato', name: 'Gato', src: './huella/gato.png' }, { id: 'perro', name: 'Perro salchicha', src: './huella/perro.png' }, { id: 'cerdito', name: 'Cerdito', emoji: '🐷' }, { id: 'eevee', name: 'Eevee', src: './huella/eevee.svg' },
  { id: 'casco', name: 'Casco de moto', src: './huella/casco.png' }, { id: 'compu', name: 'Compu', src: './huella/compu.png' },
];
export const isAnimal = (id) => ANIMALS.some((animal) => animal.id === id);
