import { THREE } from './escena.js';

/** Carrito rojo deportivo de juguete; mira hacia +X y ocupa 1.05 unidades de largo. */
export function carrito(add) {
  const red = '#d71920';
  const redLight = '#f0443e';
  const redDark = '#9f1018';
  const black = '#17191c';
  const glass = '#244b67';
  const glassLight = '#79b7d6';
  const chrome = '#d7dde0';
  const yellow = '#ffe38a';

  const sphere = (color, position, scale) => add(new THREE.SphereGeometry(1, 24, 16), color, position, scale);
  const box = (color, position, scale, rotation) => add(new THREE.BoxGeometry(1, 1, 1), color, position, scale, rotation);
  const cylinder = (color, position, scale, rotation = [0, 0, 0]) => add(new THREE.CylinderGeometry(1, 1, 1, 20), color, position, scale, rotation);

  // Chasis redondeado, con el tren inferior apoyado exactamente en y=0.
  sphere(redDark, [0, 0.255, 0], [0.46, 0.255, 0.29]);
  box(black, [0, 0.105, 0], [0.78, 0.08, 0.42]);
  sphere(redLight, [0.22, 0.36, 0], [0.27, 0.14, 0.275]);
  sphere(red, [-0.12, 0.47, 0], [0.31, 0.20, 0.245]);

  // Cabina, cristales laterales y parabrisas delantero.
  box(glass, [-0.10, 0.505, 0.247], [0.38, 0.16, 0.018], [0, 0, -0.08]);
  box(glass, [-0.10, 0.505, -0.247], [0.38, 0.16, 0.018], [0, 0, 0.08]);
  box(glassLight, [0.205, 0.505, 0], [0.018, 0.16, 0.39], [0, 0.10, 0]);
  box(glass, [-0.315, 0.505, 0], [0.018, 0.14, 0.35], [0, -0.12, 0]);
  box(redLight, [-0.10, 0.625, 0], [0.36, 0.045, 0.40], [0, 0, 0]);

  // Defensas, faros y parrilla frontal en +X.
  box(redLight, [0.505, 0.245, 0], [0.04, 0.11, 0.48]);
  box(black, [0.526, 0.22, 0], [0.002, 0.07, 0.25]);
  for (const z of [-0.18, 0.18]) {
    sphere(yellow, [0.515, 0.30, z], [0.025, 0.045, 0.075]);
    cylinder(chrome, [0.528, 0.18, z], [0.012, 0.045, 0.06], [0, Math.PI / 2, 0]);
  }
  box(redDark, [-0.505, 0.25, 0], [0.04, 0.10, 0.48]);
  box(yellow, [-0.527, 0.30, -0.18], [0.002, 0.035, 0.06]);
  box(yellow, [-0.527, 0.30, 0.18], [0.002, 0.035, 0.06]);

  // Cuatro ruedas negras con tapacubos cromados.
  for (const x of [-0.30, 0.30]) for (const z of [-0.285, 0.285]) {
    cylinder(black, [x, 0.145, z], [0.145, 0.09, 0.145], [Math.PI / 2, 0, 0]);
    cylinder(chrome, [x, 0.145, z + Math.sign(z) * 0.048], [0.058, 0.012, 0.058], [Math.PI / 2, 0, 0]);
    cylinder(red, [x, 0.145, z + Math.sign(z) * 0.056], [0.022, 0.014, 0.022], [Math.PI / 2, 0, 0]);
  }

  // Alerón trasero y pequeños detalles deportivos.
  box(black, [-0.39, 0.47, 0], [0.035, 0.16, 0.09]);
  box(redDark, [-0.44, 0.58, 0], [0.12, 0.025, 0.42]);
  box(chrome, [0.36, 0.365, 0.17], [0.06, 0.018, 0.045]);
  box(chrome, [0.36, 0.365, -0.17], [0.06, 0.018, 0.045]);
}
