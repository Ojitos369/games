import { THREE } from './escena.js';

/** Perrita cocker spaniel dorada sentada, orientada hacia +Z. */
export function cocker(add) {
  const gold = '#c9893d';
  const lightGold = '#e6b66a';
  const darkGold = '#8a5428';
  const nose = '#39251f';
  const eye = '#241914';
  const shine = '#fff8e8';
  const pink = '#ef7da5';

  const ball = (color, position, scale, rotation) =>
    add(new THREE.SphereGeometry(1, 20, 14), color, position, scale, rotation);

  // Cuerpo sentado y patas delanteras.
  ball(gold, [0, 0.37, -0.03], [0.29, 0.37, 0.27]);
  ball(lightGold, [0, 0.48, 0.19], [0.25, 0.29, 0.19]);
  for (const side of [-1, 1]) {
    ball(gold, [side * 0.2, 0.2, -0.08], [0.16, 0.2, 0.2]);
    ball(lightGold, [side * 0.16, 0.13, 0.22], [0.095, 0.13, 0.12]);
    ball(lightGold, [side * 0.145, 0.3, 0.27], [0.075, 0.23, 0.075]);
  }

  // Cabeza y hocico, con la cara mirando al frente (+Z).
  ball(lightGold, [0, 0.75, 0.1], [0.29, 0.24, 0.26]);
  ball('#d89b50', [0, 0.69, 0.34], [0.17, 0.13, 0.105]);
  ball(nose, [0, 0.73, 0.432], [0.065, 0.045, 0.035]);
  ball(pink, [0, 0.638, 0.423], [0.045, 0.07, 0.025]);

  // Ojos grandes y brillantes.
  for (const side of [-1, 1]) {
    ball(eye, [side * 0.115, 0.82, 0.31], [0.052, 0.06, 0.035]);
    ball(shine, [side * 0.13, 0.844, 0.337], [0.017, 0.019, 0.012]);
  }

  // Orejas largas, onduladas, con mechones escalonados.
  for (const side of [-1, 1]) {
    ball(darkGold, [side * 0.27, 0.73, 0.12], [0.12, 0.23, 0.085], [0, 0, side * -0.2]);
    ball(gold, [side * 0.31, 0.56, 0.17], [0.11, 0.2, 0.075], [0, 0, side * -0.3]);
    ball(lightGold, [side * 0.34, 0.4, 0.2], [0.095, 0.15, 0.065], [0, 0, side * -0.4]);
  }

  // Lazo rosa junto a la oreja.
  ball(pink, [0.14, 0.945, 0.235], [0.09, 0.06, 0.025]);
  ball(pink, [0.29, 0.945, 0.235], [0.09, 0.06, 0.025]);
  ball('#d95782', [0.215, 0.945, 0.26], [0.035, 0.04, 0.025]);

  // Colita juguetona detrás, sin salir del ancho máximo.
  add(new THREE.TorusGeometry(0.08, 0.025, 10, 18, Math.PI * 1.4), lightGold, [0, 0.5, -0.3], [1, 1, 1], [Math.PI / 2]);
}
