// Catálogos base de Adivina quién y Memorama. Cada carta lleva su dibujo en ./catalogos/<catálogo>-NN.webp, en este orden.
import { drawing } from './mazos-guardados.js';
const deck = (id, name, names) => ({ id, name, cards: names.map((card, index) => [card, drawing(id, index)]) });
export const DECKS = [
  deck('potter', 'Harry Potter', [
    'Harry Potter', 'Hermione Granger', 'Ron Weasley', 'Albus Dumbledore', 'Severus Snape', 'Rubeus Hagrid',
    'Draco Malfoy', 'Lord Voldemort', 'Sirius Black', 'Minerva McGonagall', 'Luna Lovegood', 'Neville Longbottom',
    'Ginny Weasley', 'Dobby', 'Bellatrix Lestrange', 'Remus Lupin', 'Cedric Diggory', 'Cho Chang',
    'Fred Weasley', 'George Weasley', 'Lucius Malfoy', 'Dolores Umbridge', 'Alastor Moody', 'Molly Weasley',
  ]),
  deck('cocina', 'Utensilios de cocina', [
    'Cuchillo', 'Cuchara', 'Tenedor', 'Sartén', 'Olla', 'Licuadora',
    'Batidora', 'Tabla de picar', 'Colador', 'Rallador', 'Espátula', 'Rodillo',
    'Abrelatas', 'Sacacorchos', 'Embudo', 'Mortero', 'Comal', 'Exprimidor',
    'Pelador', 'Pinzas', 'Tetera', 'Taza medidora', 'Molcajete', 'Prensa de ajo',
  ]),
  deck('lugares', 'Lugares para visitar', [
    'Chichén Itzá', 'Teotihuacán', 'Cancún', 'Oaxaca', 'Guanajuato', 'Ciudad de México',
    'Guadalajara', 'Los Cabos', 'Palenque', 'Xochimilco', 'Torre Eiffel', 'Coliseo Romano',
    'Machu Picchu', 'Gran Muralla China', 'Estatua de la Libertad', 'Taj Mahal', 'Pirámides de Egipto', 'Acrópolis de Atenas',
    'Sagrada Familia', 'Monte Fuji', 'Cataratas del Niágara', 'Cristo Redentor', 'Petra', 'Ópera de Sídney',
  ]),
  deck('musica', 'Grupos de música', [
    'The Beatles', 'Queen', 'Pink Floyd', 'Led Zeppelin', 'The Rolling Stones', 'Nirvana',
    'Metallica', 'Coldplay', 'Radiohead', 'Daft Punk', 'U2', 'Red Hot Chili Peppers',
    'Café Tacvba', 'Caifanes', 'Soda Stereo', 'Maná', 'Zoé', 'Molotov',
    'Los Ángeles Azules', 'Enanitos Verdes', 'Héroes del Silencio', 'La Gusana Ciega', 'Los Tigres del Norte', 'Belanova',
  ]),
];
