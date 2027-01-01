import { THREE, slab } from './escena.js';

/** Carrito rojo deportivo de juguete; mira hacia +X y ocupa 1.05 unidades de largo. */
export function carrito(add) {
  const red = '#d71920';
  const redLight = '#f0443e';
  const redDark = '#9f1018';
  const black = '#17191c';
  const glass = '#244b67';
  const chrome = '#d7dde0';
  const yellow = '#ffe38a';

  const sphere = (color, position, scale) => add(new THREE.SphereGeometry(1, 24, 16), color, position, scale);
  const box = (color, position, scale, rotation) => add(new THREE.BoxGeometry(1, 1, 1), color, position, scale, rotation);
  const cylinder = (color, position, scale, rotation = [0, 0, 0]) => add(new THREE.CylinderGeometry(1, 1, 1, 20), color, position, scale, rotation);

  add(slab(.99,.24,.56,.12),red,[0,.112,0]);
  add(slab(.96,.055,.55,.1),redDark,[0,.09,0]);
  add(slab(.56,.2,.48,.095),glass,[-.08,.34,0]);
  add(slab(.57,.06,.49,.1),redLight,[-.08,.522,0]);
  for (const side of [-1,1]) {
    box(red,[-.12,.435,side*.24],[.032,.19,.012]);
    sphere(redLight,[.15,.383,side*.264],[.048,.036,.06]);
    sphere(yellow,[.485,.274,side*.164],[.033,.053,.062]);
    sphere(redDark,[-.486,.25,side*.172],[.022,.05,.058]);
    box(chrome,[-.19,.31,side*.28],[.076,.018,.014]);
    box(chrome,[.34,.355,side*.055],[.28,.005,.04]);
    box(chrome,[-.08,.583,side*.055],[.49,.005,.04]);
  }
  box(black,[.496,.182,0],[.018,.073,.23]);
  box(chrome,[.506,.18,0],[.012,.013,.222]);

  // Cuatro ruedas negras con tapacubos cromados.
  for (const x of [-0.30, 0.30]) for (const z of [-0.285, 0.285]) {
    cylinder(black, [x, 0.145, z], [0.145, 0.09, 0.145], [Math.PI / 2, 0, 0]);
    cylinder(chrome, [x, 0.145, z + Math.sign(z) * 0.048], [0.058, 0.012, 0.058], [Math.PI / 2, 0, 0]);
    cylinder(red, [x, 0.145, z + Math.sign(z) * 0.056], [0.022, 0.014, 0.022], [Math.PI / 2, 0, 0]);
  }

}
