// Figuras de las fichas: la comparten Cerditos y No te enojes. Base en y=0, cerca de 1 de alto.
import { THREE, canvasTexture, loadModel } from './escena.js';
import { emojiOf } from '../fichas.js';
// Los modelos del usuario (gato, perro) miran a +X; turn los gira hacia el jugador. Las demás ya miran a +Z y traen su color por vértice.
export const FIGURES = { gato: { color: '#f0923c', size: 1.2, turn: -1.5 }, perro: { color: '#96593a', size: 0.8, turn: -0.85 }, cerdito: { size: 1, turn: 0 }, eevee: { size: .84, turn: -.35 }, casco: { size: 1, turn: 0.5 }, compu: { size: 1, turn: 0.35 } };
const ball = (r, ...cut) => new THREE.SphereGeometry(r, 24, 16, ...cut); const box = (x, y, z) => new THREE.BoxGeometry(x, y, z); const tube = (top, bottom, height, sides = 20) => new THREE.CylinderGeometry(top, bottom, height, sides);
const FRONT = Math.PI / 2; // en una esfera, el ángulo que mira a +Z
/** Une primitivas en una sola malla con color por vértice. add(geometría, color, lugar, escala, [giroX, giroZ, giroY]). */
function build(draw) {
  const parts = []; const tone = new THREE.Color();
  draw((geometry, color, [x, y, z], [sx, sy, sz] = [1, 1, 1], [rx = 0, rz = 0, ry = 0] = []) => parts.push([geometry.scale(sx, sy, sz).rotateX(rx).rotateZ(rz).rotateY(ry).translate(x, y, z).toNonIndexed(), tone.set(color).toArray()]));
  const merged = new THREE.BufferGeometry(); const count = parts.reduce((sum, [geometry]) => sum + geometry.attributes.position.count, 0); const colors = new Float32Array(count * 3); let at = 0;
  for (const name of ['position', 'normal']) { const all = new Float32Array(count * 3); let from = 0; for (const [geometry] of parts) { all.set(geometry.attributes[name].array, from); from += geometry.attributes[name].array.length; } merged.setAttribute(name, new THREE.BufferAttribute(all, 3)); }
  for (const [geometry, color] of parts) { for (let i = 0; i < geometry.attributes.position.count; i++, at += 3) colors.set(color, at); geometry.dispose(); }
  merged.setAttribute('color', new THREE.BufferAttribute(colors, 3)); return merged;
}
const SHAPES = {
  cerdito(add) {
    const pink = '#f29bb0'; const deep = '#dd7390'; const dark = '#2b1a20';
    add(ball(0.36), pink, [0, 0.4, -0.08], [1, 0.92, 1.1]); add(ball(0.29), pink, [0, 0.66, 0.2]);
    add(tube(0.12, 0.135, 0.14), deep, [0, 0.62, 0.5], [1.15, 1, 0.9], [Math.PI / 2]);
    for (const side of [-1, 1]) {
      add(ball(0.028), dark, [side * 0.05, 0.63, 0.565]); add(ball(0.042), dark, [side * 0.125, 0.76, 0.435]);
      add(new THREE.ConeGeometry(0.12, 0.24, 16), deep, [side * 0.19, 0.93, 0.16], [1, 1, 0.5], [0.25, side * -0.4]);
      for (const z of [-0.26, 0.14]) add(tube(0.1, 0.09, 0.26, 14), deep, [side * 0.19, 0.13, z]);
    }
    add(new THREE.TorusGeometry(0.07, 0.025, 8, 16), deep, [0, 0.5, -0.49]);
  },
  eevee(add) {
    const fur = '#bf844f', light = '#dfab74', cream = '#ffebc5', dark = '#49332a';
    const oval = (color, at, size, rotation) => add(new THREE.SphereGeometry(1,16,12), color, at, size, rotation);
    oval(fur, [0,.37,-.09], [.25,.27,.34]);
    for (const x of [-.16,.16]) for (const z of [-.27,.12]) {
      oval(fur,[x,.19,z],[.10,.19,.11]); oval(light,[x,.08,z+.025],[.105,.08,.13]);
    }
    oval(cream,[0,.51,.16],[.35,.18,.29]);
    for (const x of [-.23,0,.23]) add(new THREE.ConeGeometry(.12,.23,12),cream,[x,.43,.30],undefined,[Math.PI]);
    oval(fur,[0,.69,.23],[.30,.25,.25]); oval(light,[0,.61,.43],[.17,.12,.13]);
    oval(dark,[0,.65,.545],[.032,.021,.025]);
    for (const side of [-1,1]) {
      oval('#30262b',[side*.15,.73,.435],[.064,.087,.041]);
      oval('#fff3df',[side*.15-.015,.76,.468],[.018,.022,.013]);
      oval(fur,[side*.30,.99,.17],[.106,.32,.075],[-.15,side*-.65]);
      oval(dark,[side*.315,1.01,.221],[.071,.25,.038],[-.15,side*-.65]);
    }
    for (const x of [-.07,0,.07]) add(new THREE.ConeGeometry(.058,.13,10),fur,[x,.94,.23],undefined,[.15,.3]);
    oval(fur,[0,.39,-.43],[.17,.20,.25],[-.55]);
    oval(fur,[.16,.53,-.48],[.21,.31,.20],[-.5,-.45]);
    oval(cream,[.27,.76,-.60],[.15,.20,.16],[-.5,-.45]);
  },
  casco(add) {
    const shell = '#d8302f'; const dark = '#1b2026'; const white = '#f7f7f5'; const size = [0.92, 0.94, 1.04]; const mid = [0, 0.55, 0];
    add(ball(0.47, 0, Math.PI * 2, 0, 2.35), shell, mid, size); // calota, abierta por abajo
    add(tube(0.33, 0.35, 0.12, 32), dark, [0, 0.14, -0.02], [1, 1, 1.05]); // acolchado del cuello
    add(new THREE.TorusGeometry(0.335, 0.035, 10, 40), white, [0, 0.21, 0], [0.95, 1.08, 1], [Math.PI / 2]);
    add(ball(0.3), shell, [0, 0.32, 0.27], [1.12, 0.52, 0.86]); // mentonera
    for (const side of [-1, 0, 1]) add(box(0.09, 0.05, 0.05), dark, [side * 0.13, 0.32, 0.515 - Math.abs(side) * 0.025], undefined, [0, 0, side * 0.3]);
    add(ball(0.484, FRONT - 1.22, 2.44, 1, 0.74), white, mid, size); add(ball(0.494, FRONT - 1.14, 2.28, 1.06, 0.62), dark, mid, size); // marco y visera
    add(ball(0.499, FRONT - 0.75, 0.5, 1.13, 0.16), '#7fa6c4', mid, size); // reflejo
    add(new THREE.TorusGeometry(0.462, 0.022, 8, 32, Math.PI - 0.95), white, mid, [1.04, 0.95, 4], [0, 0.95, -Math.PI / 2]); // franja
    for (const side of [-1, 1]) add(tube(0.075, 0.075, 0.05), '#b9c2c9', [side * 0.435, 0.58, 0.06], undefined, [0, Math.PI / 2]);
  },
  compu(add) {
    const gray = '#3b444d'; const light = '#dfe4e8'; const lean = [-0.1]; const screen = (x, y, w, color) => add(box(w, 0.045, 0.012), color, [x + w / 2, y, -0.083 - (y - 0.68) * 0.1], undefined, lean);
    add(box(1.02, 0.66, 0.09), gray, [0, 0.68, -0.16], undefined, lean); add(box(0.92, 0.55, 0.02), '#15314f', [0, 0.69, -0.106], undefined, lean);
    screen(-0.38, 0.86, 0.3, '#5fd38a'); screen(-0.3, 0.77, 0.46, '#f4f7fa'); screen(-0.3, 0.68, 0.34, '#ffb84d'); screen(-0.22, 0.59, 0.4, '#6fb8ff'); screen(-0.38, 0.5, 0.16, '#5fd38a');
    add(box(0.14, 0.34, 0.06), gray, [0, 0.2, -0.23]); add(box(0.46, 0.05, 0.28), gray, [0, 0.025, -0.2]);
    add(box(0.78, 0.05, 0.28), light, [-0.08, 0.035, 0.26]); for (let row = 0; row < 3; row++) for (let key = 0; key < 9; key++) add(box(0.062, 0.03, 0.06), '#6b7680', [-0.4 + key * 0.08, 0.07, 0.18 + row * 0.08]);
    add(ball(0.075), light, [0.44, 0.04, 0.26], [0.85, 0.7, 1.25]);
  },
};
const ready = new Map();
/** Un emoji es una lámina de pie, un poco recostada para verse desde arriba. */
export const figureSpec = (name) => (emojiOf(name) ? { size: 0.95, turn: 0 } : FIGURES[name]);
const picture = (emoji) => canvasTexture(`ficha|${emoji}`, 256, 256, (ctx) => { ctx.font = '200px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(emoji, 128, 140); });
export function figureGeometry(name) { if (emojiOf(name)) name = 'emoji'; if (!ready.has(name)) ready.set(name, name === 'emoji' ? Promise.resolve(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0).rotateX(-0.45).translate(0, 0, 0.2)) : SHAPES[name] ? Promise.resolve(build(SHAPES[name])) : loadModel(name)); return ready.get(name); }
/** extra: por ejemplo traslúcido para señalar un destino. */
export const figureMaterial = (stage, name, extra) => emojiOf(name) ? stage.material('#ffffff', { map: picture(emojiOf(name)), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.9, ...extra }) : stage.material(FIGURES[name].color || '#ffffff', { roughness: name === 'casco' ? 0.3 : 0.6, vertexColors: Boolean(SHAPES[name]), ...extra });
