// Cartas de Botiquín dibujadas por código: el mismo SVG sirve para la mano, la mesa plana y las texturas 3D.
export const HUES = { corazon: '#e4476b', pulmones: '#0e9f9a', ojo: '#6b52e0', muela: '#ee9a12', comodin: '#3b4560' };
const DEEP = { corazon: '#8e1436', pulmones: '#04534f', ojo: '#2f1d8c', muela: '#7c4600', comodin: '#1c2336' };
const PALE = { corazon: '#ffdbe3', pulmones: '#cdf3ef', ojo: '#e2dcff', muela: '#ffecc4', comodin: '#eef0f6' };
const ORGANS = ['corazon', 'pulmones', 'ojo', 'muela'];
export const NAMES = { corazon: 'Corazón', pulmones: 'Pulmones', ojo: 'Ojo', muela: 'Muela', comodin: 'Comodín', intercambio: 'Intercambio', mudanza: 'Mudanza', estornudo: 'Estornudo', cuarentena: 'Cuarentena', camas: 'Otra cama' };
const KINDS = { organo: '', virus: 'Virus', medicina: 'Medicina' };
export const nameOf = ({ kind, color }) => (kind === 'organo' || kind === 'cuidado' ? NAMES[color] : `${KINDS[kind]}${color === 'comodin' ? ' comodín' : ` de ${NAMES[color].toLowerCase()}`}`);
export const HELP = {
  organo: 'Ponlo en tu cuerpo: uno de cada color', virus: 'Infecta un órgano de su color; el segundo lo quita. También rompe una vacuna', medicina: 'Cura, vacuna y, con dos, protege para siempre',
  intercambio: 'Cambia dos órganos entre dos personas', mudanza: 'Llévate un órgano de otra persona', estornudo: 'Pasa tus virus a órganos libres de los demás', cuarentena: 'Los demás tiran su mano y pierden un turno', camas: 'Cambia tu cuerpo entero por el de otra persona',
};
export const helpOf = (card) => HELP[card.kind === 'cuidado' ? card.color : card.kind];

const face = (x, y, ink, k = 1, smile = true) => `<g transform="translate(${x} ${y}) scale(${k})"><circle cx="-15" cy="0" r="6.500" fill="${ink}"/><circle cx="15" cy="0" r="6.500" fill="${ink}"/><circle cx="-12.800" cy="-2.400" r="2.200" fill="#fff"/><circle cx="17.200" cy="-2.400" r="2.200" fill="#fff"/><path d="${smile ? 'M-8 9q8 9 16 0' : 'M-8 14q8-8 16 0'}" fill="none" stroke="${ink}" stroke-width="4" stroke-linecap="round"/><ellipse cx="-25" cy="9" rx="6" ry="4" fill="#fff" opacity=".4"/><ellipse cx="25" cy="9" rx="6" ry="4" fill="#fff" opacity=".4"/></g>`;
// Cada dibujo ocupa un cuadro de 160 centrado en 0,0.
const BODY = {
  corazon: (a, b) => `<path d="M-18-58c-2-14 6-22 16-22M10-56c2-12 12-16 22-12" fill="none" stroke="${b}" stroke-width="11" stroke-linecap="round"/><path d="M0 68C-46 38-68 8-62-24-56-54-20-60 0-34 20-60 56-54 62-24 68 8 46 38 0 68z" fill="${a}" stroke="${b}" stroke-width="6"/><path d="M-46-20q4-18 20-18" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity=".6"/>${face(0, -2, b, 1.1)}`,
  pulmones: (a, b) => `<path d="M0-74v40M0-36q-16 4-22 20M0-36q16 4 22 20" fill="none" stroke="${b}" stroke-width="13" stroke-linecap="round"/><path d="M-12-22c-4-26-28-26-42-4-16 26-22 62-16 80 6 14 34 10 50-2 10-8 8-40 8-74z" fill="${a}" stroke="${b}" stroke-width="6"/><path d="M12-22c4-26 28-26 42-4 16 26 22 62 16 80-6 14-34 10-50-2-10-8-8-40-8-74z" fill="${a}" stroke="${b}" stroke-width="6"/><path d="M-56-8q5-14 14-18" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity=".6"/><g fill="${b}"><circle cx="-36" cy="10" r="8"/><circle cx="36" cy="10" r="8"/></g><g fill="#fff"><circle cx="-33" cy="7" r="2.800"/><circle cx="39" cy="7" r="2.800"/></g><path d="M-46 30q10 9 20 0M26 30q10 9 20 0" fill="none" stroke="${b}" stroke-width="4" stroke-linecap="round"/>`,
  ojo: (a, b) => `<path d="M-38-54l-12-18M0-64v-16M38-54l12-18" stroke="${b}" stroke-width="9" stroke-linecap="round"/><circle r="62" fill="#fff" stroke="${b}" stroke-width="6"/><path d="M-62 0a62 62 0 0 1 124 0q-62-44-124 0z" fill="${a}" stroke="${b}" stroke-width="6" stroke-linejoin="round"/><circle cy="4" r="27" fill="${a}"/><circle cy="4" r="14" fill="${b}"/><circle cx="8" cy="-4" r="6.500" fill="#fff"/><path d="M-13 44q13 10 26 0" fill="none" stroke="${b}" stroke-width="5" stroke-linecap="round"/>`,
  muela: (a, b) => `<path d="M-58-30c0-30 32-36 58-22 26-14 58-8 58 22 0 26-12 34-16 58-3 20-6 40-17 40-14 0-10-34-25-34s-11 34-25 34c-11 0-14-20-17-40-4-24-16-32-16-58z" fill="${a}" stroke="${b}" stroke-width="6" stroke-linejoin="round"/><path d="M-42-30q2-12 14-13" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity=".7"/>${face(0, -10, b, 1.1)}`,
};
const quarters = (shape, id) => `<clipPath id="${id}">${shape}</clipPath><g clip-path="url(#${id})">${ORGANS.map((color, i) => `<rect x="${i % 2 ? 0 : -90}" y="${i > 1 ? 0 : -90}" width="90" height="90" fill="${HUES[color]}"/>`).join('')}</g>`;
function organ(color) {
  if (color !== 'comodin') return BODY[color](HUES[color], DEEP[color]);
  const star = `<path d="M0-70c12 0 16 34 26 40s44-2 48 10-24 30-26 42 18 40 8 48-38-16-50-16-46 24-56 16 10-36 8-48-30-30-26-42 38-4 48-10 8-40 20-40z" transform="translate(0 2)"/>`; // muñeco de retazos
  return `${quarters(star, 'e')}<g fill="none" stroke="${DEEP.comodin}" stroke-width="6" stroke-linejoin="round">${star}</g><path d="M0-58v34M0 32v24M-56 0h22M34 0h22" stroke="#fff" stroke-width="4" stroke-dasharray="7 6" opacity=".8"/><circle r="31" fill="#fff"/>${face(0, -3, DEEP.comodin, 0.85)}`;
}
function germ(color) {
  const eyes = { corazon: 1, pulmones: 2, ojo: 3, muela: 2, comodin: 2 }[color]; const arms = { corazon: 8, pulmones: 10, ojo: 7, muela: 12, comodin: 8 }[color]; const wild = color === 'comodin'; const ink = DEEP[color];
  const spikes = Array.from({ length: arms }, (_, i) => { const fill = wild ? HUES[ORGANS[i % 4]] : HUES[color]; return `<g transform="rotate(${(i * 360) / arms})"><path d="M0-40v-22" stroke="${ink}" stroke-width="10" stroke-linecap="round"/><circle cy="-66" r="10" fill="${fill}" stroke="${ink}" stroke-width="5"/></g>`; }).join('');
  const look = Array.from({ length: eyes }, (_, i) => { const x = (i - (eyes - 1) / 2) * 27; return `<circle cx="${x}" cy="-8" r="${eyes === 1 ? 18 : 12.5}" fill="#fff"/><circle cx="${x + 2}" cy="-5" r="${eyes === 1 ? 8 : 5.5}" fill="${ink}"/>`; }).join('');
  return `${spikes}${wild ? quarters('<circle r="47"/>', 'g') : `<circle r="47" fill="${HUES[color]}"/>`}<circle r="47" fill="none" stroke="${ink}" stroke-width="6"/>${look}<path d="M-34-26l22 7M34-26l-22 7" stroke="${ink}" stroke-width="6" stroke-linecap="round"/><path d="M-18 17q18 16 36 0l-4 9-7-3-7 6-7-6-7 3z" fill="#fff" stroke="${ink}" stroke-width="4" stroke-linejoin="round"/>`;
}
const CROSS = '<path d="M-7-18h14v11h11v14h-11v11h-14v-11h-11v-14h11z" fill="#fff"/>';
const REMEDY = {
  corazon: (a, b) => `<g transform="rotate(-38)"><rect x="-66" y="-29" width="132" height="58" rx="29" fill="#fff" stroke="${b}" stroke-width="6"/><path d="M0-29h37a29 29 0 0 1 0 58H0z" fill="${a}" stroke="${b}" stroke-width="6"/><path d="M-42-12h28" stroke="${a}" stroke-width="7" stroke-linecap="round" opacity=".45"/></g>`,
  pulmones: (a, b) => `<rect x="-22" y="-74" width="44" height="26" rx="6" fill="${b}"/><path d="M-24-48h48v14q20 8 20 28v56q0 16-16 16h-56q-16 0-16-16V-6q0-20 20-28z" fill="${a}" stroke="${b}" stroke-width="6" stroke-linejoin="round"/><rect x="-32" y="-4" width="64" height="48" rx="8" fill="#fff"/><path d="M-5 4h10v11h11v10H5v11H-5V25h-11V15h11z" fill="${a}"/>`,
  ojo: (a, b) => `<path d="M0-74c26 36 44 58 44 88a44 44 0 0 1-88 0c0-30 18-52 44-88z" fill="${a}" stroke="${b}" stroke-width="6" stroke-linejoin="round"/><path d="M-25 12a25 25 0 0 0 18 25" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round" opacity=".65"/><g transform="translate(5 10)">${CROSS}</g>`,
  muela: (a, b) => `<g transform="rotate(40)"><path d="M0-78v22" stroke="${b}" stroke-width="5" stroke-linecap="round"/><rect x="-11" y="-58" width="22" height="16" rx="4" fill="${b}"/><rect x="-23" y="-42" width="46" height="80" rx="9" fill="#fff" stroke="${b}" stroke-width="6"/><path d="M-20-8h40v43h-40z" fill="${a}"/><path d="M-20-26h13M-20-10h13M-20 6h13" stroke="${b}" stroke-width="4"/><path d="M0 40v28M-20 70h40" stroke="${b}" stroke-width="9" stroke-linecap="round"/></g>`,
};
function remedy(color) {
  if (color !== 'comodin') return REMEDY[color](HUES[color], DEEP[color]);
  const box = '<rect x="-64" y="-36" width="128" height="92" rx="16"/>';
  return `<path d="M-26-38v-14q0-12 12-12h28q12 0 12 12v14" fill="none" stroke="${DEEP.comodin}" stroke-width="10"/>${quarters(box, 'm')}<g fill="none" stroke="${DEEP.comodin}" stroke-width="6">${box}</g><circle cy="10" r="27" fill="#fff"/><path d="M-6-6H6V4h10v12H6v10H-6V16h-10V4h10z" fill="${DEEP.comodin}"/>`;
}
const mini = (color, x, y, k) => `<g transform="translate(${x} ${y}) scale(${k})">${BODY[color](HUES[color], DEEP[color])}</g>`;
const arrow = (d, tip) => `<path d="${d}" fill="none" stroke="#2c3550" stroke-width="9" stroke-linecap="round"/><path d="${tip}" fill="#2c3550"/>`;
const CARE = {
  intercambio: () => `${mini('corazon', -36, -4, 0.52)}${mini('muela', 36, 4, 0.52)}${arrow('M-34-50q34-26 62-4', 'M42-66l-3 28-22-14z')}${arrow('M34 54q-34 26-62 4', 'M-42 70l3-28 22 14z')}`,
  mudanza: () => `<path d="M-68-58h18l30 96h66" fill="none" stroke="#2c3550" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/><g transform="rotate(-17 10 0)"><rect x="-22" y="-54" width="76" height="76" rx="10" fill="#d99a5b" stroke="#6d4217" stroke-width="6"/><path d="M6-54h20v22H6z" fill="#f4d7ae"/></g>${mini('ojo', 15, -10, 0.34)}<circle cx="-14" cy="52" r="15" fill="#fff" stroke="#2c3550" stroke-width="8"/>`,
  estornudo: () => `<circle cx="-24" cy="4" r="45" fill="#ffd98c" stroke="#7c4600" stroke-width="6"/><path d="M-48-10l18 7-18 7M2-10L-14-3 2 4" fill="none" stroke="#7c4600" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><ellipse cx="-16" cy="25" rx="11" ry="9" fill="#7c4600"/><path d="M26 4q12-4 20-14M28 22h26M26 40q12 4 18 12" stroke="#69b7cf" stroke-width="8" stroke-linecap="round" fill="none"/><g transform="translate(62 -30) scale(.27)">${germ('pulmones')}</g><g transform="translate(70 22) scale(.24)">${germ('corazon')}</g><g transform="translate(58 62) scale(.24)">${germ('ojo')}</g>`,
  cuarentena: () => `<rect x="-42" y="-70" width="84" height="136" rx="8" fill="#9fb7c9" stroke="#2c3550" stroke-width="6"/><rect x="-25" y="-54" width="50" height="38" rx="6" fill="#fff" stroke="#2c3550" stroke-width="5"/>${face(0, -38, '#2c3550', 0.55, false)}<circle cx="28" cy="22" r="6" fill="#2c3550"/><g transform="rotate(-14)"><rect x="-78" y="-4" width="156" height="24" fill="#ffd23f" stroke="#2c3550" stroke-width="5"/><path d="M-60-2l-14 20M-34-2l-14 20M-8-2l-14 20M18-2L4 18M44-2L30 18M70-2L56 18" stroke="#2c3550" stroke-width="8"/></g>`,
  camas: () => [[-34, '#e4476b'], [40, '#0e9f9a']].map(([y, fill]) => `<g transform="translate(0 ${y})"><path d="M-60-24v44M60-4v24" stroke="#2c3550" stroke-width="9" stroke-linecap="round"/><rect x="-60" y="-8" width="120" height="18" rx="5" fill="#fff" stroke="#2c3550" stroke-width="5"/><path d="M-18-8q2-16 20-16h38q16 0 18 16v10h-76z" fill="${fill}" stroke="#2c3550" stroke-width="5"/><circle cx="-36" cy="-18" r="12" fill="#ffd98c" stroke="#2c3550" stroke-width="5"/></g>`).join('') + arrow('M74-34q14 34 2 62', 'M66 20l22 4-16 18z') + arrow('M-74 40q-14-34-2-62', 'M-66-14l-22-4 16-18z'),
};
/** Dibujo suelto, para iconos pequeños. */
export const glyph = ({ kind, color }) => (kind === 'organo' ? organ(color) : kind === 'virus' ? germ(color) : kind === 'medicina' ? remedy(color) : CARE[color]());
export const glyphSVG = (card) => `<svg viewBox="-84 -84 168 168" aria-hidden="true">${scoped(glyph(card))}</svg>`;
let uses = 0; // los recortes llevan id propio: en la página conviven muchas copias
const scoped = (svg) => { const mark = `q${uses++}`; return svg.replace(/id="(\w)"/g, `id="${mark}$1"`).replace(/url\(#(\w)\)/g, `url(#${mark}$1)`); };

/** Carta completa de 200×280. El nombre va arriba: las cartas de encima tapan la parte baja. */
export function cardSVG(card) {
  const { kind, color } = card; const care = kind === 'cuidado'; const hue = care ? '#2c3550' : HUES[color]; const pale = care ? '#fbf3df' : PALE[color]; const title = kind === 'organo' || care ? NAMES[color] : KINDS[kind];
  const back = kind === 'virus' ? `<rect x="9" y="9" width="182" height="262" rx="17" fill="${DEEP[color]}"/><circle cx="100" cy="158" r="88" fill="${hue}" opacity=".5"/><circle cx="36" cy="244" r="10" fill="${hue}" opacity=".6"/><circle cx="168" cy="70" r="7" fill="${hue}" opacity=".6"/>`
    : kind === 'medicina' ? `<rect x="9" y="9" width="182" height="262" rx="17" fill="#fff"/><path d="M73 78h54v52h54v54h-54v52H73v-52H19v-54h54z" fill="${pale}"/>`
      : `<rect x="9" y="9" width="182" height="262" rx="17" fill="${pale}"/><circle cx="100" cy="158" r="84" fill="#fff" opacity=".65"/>`;
  const strip = color === 'comodin' ? ORGANS.map((item, i) => `<rect x="${9 + i * 45.5}" y="9" width="46" height="47" fill="${HUES[item]}"/>`).join('') : `<rect x="9" y="9" width="182" height="47" fill="${hue}"/>`;
  const size = title.length > 9 ? 27 : 32;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 280" width="400" height="560" aria-hidden="true">${scoped(`<clipPath id="c"><rect x="9" y="9" width="182" height="262" rx="17"/></clipPath><rect width="200" height="280" rx="24" fill="#fff"/><g clip-path="url(#c)">${back}${strip}</g><text x="100" y="${33 + size * 0.34}" text-anchor="middle" font-family="system-ui,Segoe UI,sans-serif" font-weight="800" font-size="${size}" fill="#fff" ${color === 'comodin' || color === 'muela' ? `stroke="${DEEP[color]}" stroke-width="5" stroke-linejoin="round" paint-order="stroke"` : ''}>${title}</text><g transform="translate(100 160) scale(1.06)">${glyph(card)}</g>${(kind === 'virus' || kind === 'medicina') && color !== 'comodin' ? `<circle cx="164" cy="242" r="25" fill="#fff"/>${mini(color, 164, 242, 0.24)}` : ''}`)}</svg>`;
}
export const backSVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 280" width="400" height="560" aria-hidden="true"><rect width="200" height="280" rx="24" fill="#fff"/><rect x="9" y="9" width="182" height="262" rx="17" fill="#4b3a8f"/>${Array.from({ length: 24 }, (_, i) => `<path transform="translate(${32 + (i % 4) * 45} ${32 + Math.floor(i / 4) * 43})" d="M-4-11h8v7h7v8h-7v7h-8v-7h-7v-8h7z" fill="#6b58b8"/>`).join('')}<rect x="52" y="96" width="96" height="88" rx="18" fill="#ffd23f"/><path d="M82 96v-9q0-9 9-9h18q9 0 9 9v9" fill="none" stroke="#ffd23f" stroke-width="9"/><path d="M92 114h16v18h18v16h-18v18H92v-18H74v-16h18z" fill="#4b3a8f"/></svg>`;
/** Las 20 caras, para prepararlas de una vez. */
export const FACES = [...['organo', 'virus', 'medicina'].flatMap((kind) => [...ORGANS, 'comodin'].map((color) => ({ kind, color }))), ...Object.keys(CARE).map((color) => ({ kind: 'cuidado', color }))];
