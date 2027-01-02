import { THREE } from './escena.js';

const sphere = (add, color, position, scale, rotation) =>
  add(new THREE.SphereGeometry(1, 16, 12), color, position, scale, rotation);

const cone = (add, color, position, scale, rotation) =>
  add(new THREE.ConeGeometry(1, 1, 12), color, position, scale, rotation);

const torus = (add, color, position, scale, rotation) =>
  add(new THREE.TorusGeometry(0.5, 0.16, 8, 14), color, position, scale, rotation);

const face = (add, colors, headY, muzzleZ, eyeY = headY + 0.07) => {
  sphere(add, colors.muzzle, [0, headY - 0.08, muzzleZ], [0.14, 0.105, 0.085]);
  sphere(add, colors.nose, [0, headY - 0.045, muzzleZ + 0.075], [0.045, 0.032, 0.025]);
  for (const side of [-1, 1]) {
    sphere(add, colors.eye, [side * 0.105, eyeY, muzzleZ - 0.015], [0.042, 0.05, 0.03]);
    sphere(add, '#fffdf4', [side * 0.119, eyeY + 0.018, muzzleZ + 0.012], [0.014, 0.016, 0.009]);
  }
};

const cat = (add, colors, striped = false) => {
  // Cuerpo sentado, vientre redondo y patas juntas: base 0, coronilla 1.
  sphere(add, colors.body, [0, 0.38, -0.02], [0.27, 0.36, 0.24]);
  sphere(add, colors.chest, [0, 0.48, 0.18], [0.2, 0.25, 0.14]);
  for (const side of [-1, 1]) {
    sphere(add, colors.body, [side * 0.17, 0.2, 0.02], [0.12, 0.2, 0.15]);
    sphere(add, colors.paws, [side * 0.13, 0.105, 0.2], [0.1, 0.09, 0.12]);
    sphere(add, colors.body, [side * 0.105, 0.43, 0.245], [0.065, 0.22, 0.065]);
  }

  sphere(add, colors.body, [0, 0.74, 0.06], [0.28, 0.25, 0.25]);
  face(add, colors, 0.74, 0.29, 0.79);
  for (const side of [-1, 1]) {
    // Orejas triangulares y su interior.
    cone(add, colors.body, [side * 0.17, 0.91, 0.06], [0.12, 0.16, 0.09], [0, 0, side * -0.18]);
    cone(add, colors.innerEar, [side * 0.17, 0.91, 0.125], [0.058, 0.09, 0.035], [0, 0, side * -0.18]);
  }

  // Rayas discretas sobre frente, mejillas y costados del atigrado.
  if (striped) {
    for (const side of [-1, 1]) {
      for (const [y, z, sx] of [[0.84, 0.295, 0.065], [0.77, 0.305, 0.08], [0.68, 0.04, 0.06]]) {
        sphere(add, colors.stripe, [side * (z > 0.2 ? 0.13 : 0.22), y, z], [sx, 0.018, 0.025], [0, side * 0.35, side * 0.2]);
      }
    }
    for (const side of [-1, 1]) {
      for (const y of [0.3, 0.4, 0.5]) {
        sphere(add, colors.stripe, [side * 0.265, y, -0.01], [0.025, 0.045, 0.1], [0, 0, side * 0.18]);
      }
    }
  }

  // Cola levantada, visible en el lado izquierdo sin aumentar la altura.
  torus(add, colors.body, [-0.24, 0.5, -0.17], [0.7, 0.7, 0.7], [Math.PI / 2, 0.2, 0]);
};

const dachshund = (add, colors) => {
  // Silueta larga y baja de perrita salchicha sentada.
  sphere(add, colors.body, [0, 0.31, -0.02], [0.27, 0.23, 0.48]);
  sphere(add, colors.chest, [0, 0.34, 0.3], [0.22, 0.21, 0.19]);
  sphere(add, colors.body, [0, 0.55, 0.29], [0.22, 0.25, 0.25]);
  sphere(add, colors.muzzle, [0, 0.49, 0.48], [0.14, 0.1, 0.13]);
  sphere(add, colors.nose, [0, 0.5, 0.595], [0.05, 0.035, 0.035]);
  for (const side of [-1, 1]) {
    sphere(add, colors.body, [side * 0.19, 0.16, 0.25], [0.1, 0.16, 0.13]);
    sphere(add, colors.paws, [side * 0.17, 0.075, 0.31], [0.1, 0.07, 0.12]);
    sphere(add, colors.body, [side * 0.18, 0.18, -0.28], [0.1, 0.14, 0.14]);
    sphere(add, colors.eye, [side * 0.105, 0.59, 0.53], [0.04, 0.045, 0.028]);
    sphere(add, '#fffdf4', [side * 0.118, 0.608, 0.548], [0.013, 0.014, 0.008]);
    // Orejas largas caídas, como las de la referencia.
    sphere(add, colors.ear, [side * 0.2, 0.51, 0.34], [0.11, 0.23, 0.08], [0, side * 0.15, side * -0.22]);
    sphere(add, colors.earInner, [side * 0.205, 0.51, 0.385], [0.065, 0.16, 0.025], [0, side * 0.15, side * -0.22]);
  }
  // Cola estrecha hacia atrás.
  sphere(add, colors.body, [0, 0.35, -0.48], [0.07, 0.1, 0.16], [Math.PI / 2, 0, 0]);
};

const dogColors = (body, fire = false) => ({
  body,
  chest: fire ? '#8b3f20' : body,
  muzzle: fire ? '#9c4d25' : '#24201f',
  nose: '#211918',
  eye: '#171313',
  ear: body,
  earInner: fire ? '#b56837' : '#43302b',
  paws: fire ? '#b86632' : body,
});

/** Gata negra brillante sentada, orientada hacia +Z. */
export function gatoNegro(add) {
  cat(add, { body: '#12151a', chest: '#252a31', paws: '#0d1014', muzzle: '#31353b', nose: '#090a0c', eye: '#d8e8a8', innerEar: '#7a3d50' });
}

/** Gata blanca sentada, con detalles rosados en cara y orejas. */
export function gatoBlanco(add) {
  cat(add, { body: '#f4f1e8', chest: '#fffdf7', paws: '#eee8dc', muzzle: '#fffaf2', nose: '#8f4c58', eye: '#52677e', innerEar: '#efa8b2' });
}

/** Gata atigrada parda sentada con rayas oscuras suaves y equilibradas. */
export function gatoAtigrado(add) {
  cat(add, { body: '#8d684d', chest: '#b38a67', paws: '#806047', muzzle: '#b99170', nose: '#4a2b28', eye: '#b4c36c', innerEar: '#c17c79', stripe: '#3b2b29' }, true);
}

/** Perrita salchicha canela, sin ropa, con hocico y orejas naturales. */
export function salchichaCanela(add) {
  dachshund(add, dogColors('#9b542c'));
}

/** Perrita salchicha negra con marcas fuego en cejas, hocico y patitas. */
export function salchichaNegra(add) {
  const colors = dogColors('#171719', true);
  dachshund(add, colors);
  for (const side of [-1, 1]) {
    sphere(add, '#b86632', [side * 0.105, 0.636, 0.54], [0.035, 0.016, 0.018], [0, side * 0.12, 0]);
    sphere(add, '#b86632', [side * 0.11, 0.545, 0.565], [0.045, 0.04, 0.035]);
  }
}
