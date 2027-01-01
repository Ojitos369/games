// Ambientaciones de la sala: las elige cualquiera y las ve todo el grupo, en cualquier juego. Sin DOM: lo usan el servidor y el cliente.
// colors: fondo, superficie, relieve, línea, tinta, tinta suave, acento, tinta del acento, acento suave, tapete, tablero.
const scene = (id, name, icon, dark, colors, sky, props) => ({ id, name, icon, dark, colors, sky, props });
export const SCENES = [
  { id: 'clasico', name: 'Clásico', icon: '🎲' },
  scene('playa', 'Playa', '🏖️', false, '#fdf3dc #fffdf7 #f6e6c3 #e6d3a8 #2b2213 #6b5a3a #0a6e86 #ffffff #cfeaf0 #f8e8c4 #0f7f99', 'linear-gradient(#bfe9f5, #e9f7f3 38%, #fbe9c2 62%, #f6dca6)', '🌴🐚⛱️🦀🌊🐠'),
  scene('bosque', 'Bosque', '🌲', true, '#12201a #1b2e25 #264034 #35564a #eef6ef #a9c2b2 #8fd37a #10240f #264a2c #162820 #3c7a3f', 'radial-gradient(circle at 70% 0, #3f6b46, #1a3024 55%, #0e1914)', '🌲🍄🦊🍃🦉🌿'),
  scene('espacio', 'Espacio', '🪐', true, '#0c0f24 #171b3a #232a54 #343d72 #eef0ff #a9b0dc #8fb4ff #0b1638 #26306a #11152f #4453b8', 'radial-gradient(circle at 20% 10%, #3a2f7a, #141838 50%, #080a1a)', '🪐⭐🚀🌙☄️🛸'),
  scene('nieve', 'Nieve', '❄️', false, '#edf4fa #ffffff #dfeaf3 #c5d6e4 #13212d #4b6172 #1d5fa8 #ffffff #d5e6f7 #e0ecf6 #2b6cb0', 'linear-gradient(#cfe2f3, #f2f8fd 60%, #ffffff)', '❄️⛄🐧🎿🏔️🌨️'),
  scene('dulces', 'Dulces', '🍭', false, '#fff0f6 #ffffff #ffe0ec #f6c3d6 #33121f #7a4459 #b0246a #ffffff #ffd6e7 #ffe6f0 #c43a7c', 'linear-gradient(135deg, #ffd9ea, #fff3d6 50%, #d9f3ff)', '🍭🍬🧁🍩🍪🍫'),
  scene('volcan', 'Volcán', '🌋', true, '#1d100d #2c1a15 #40261e #5d382c #fff1ea #d3ab9a #ff9457 #2d0f02 #54261a #25140f #a83f22', 'radial-gradient(circle at 50% 110%, #d9481c, #5e2013 40%, #1a0d0a 75%)', '🌋🔥🦎🪨💎🐉'),
  scene('oceano', 'Fondo del mar', '🐙', true, '#06202b #0d303f #164557 #246077 #e8fbff #9cc6d2 #4fd8cf #03272a #10505a #0a2836 #117a8b', 'linear-gradient(#1a7f9c, #0c4359 45%, #051a24)', '🐙🐠🪸🐢🫧🐳'),
  scene('desierto', 'Desierto', '🌵', false, '#faeedd #fffaf2 #f2ddc0 #dec29b #2f1d10 #71543a #9a4714 #ffffff #f8dcc2 #f4e1c6 #b2592a', 'linear-gradient(#ffcf9a, #ffe6c2 45%, #eec893)', '🌵🐪☀️🦂🏜️🌾'),
  scene('neon', 'Neón', '🕹️', true, '#0f0a1a #1a1230 #281c48 #43307a #f7f0ff #b7a5dc #ff6ad5 #2c0524 #4a1c5e #140d24 #6a2fd0', 'repeating-linear-gradient(0deg, #ff6ad51f 0 2px, #0000 2px 46px), repeating-linear-gradient(90deg, #5ad7ff1a 0 2px, #0000 2px 46px), linear-gradient(#1b0f38, #0f0a1a)', '🕹️🎧💜⚡🎶👾'),
  scene('fiesta', 'Fiesta', '🪅', false, '#fff6e5 #fffdf8 #ffe7bd #efcd92 #2a1a2e #6b4f66 #8a2f9e #ffffff #f3d9f7 #fdeccb #a13ab3', 'linear-gradient(120deg, #ffd6a0, #fff2cf 35%, #d5f2e3 70%, #ffd0dc)', '🪅🎉🎈🎺🎊🌮'),
];
export const isScene = (id) => SCENES.some((item) => item.id === id);
export const VARS = ['--bg', '--surface', '--raised', '--line', '--ink', '--muted', '--accent', '--on-accent', '--soft', '--felt', '--board'];
