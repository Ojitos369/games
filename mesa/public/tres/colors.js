// Vista 3D de la mesa de Uno: mazo con grosor real, descarte con color activo y vuelos de cartas.
import { THREE, slab, canvasTexture } from './escena.js';
import { COLORS, colorOf, paletteKey } from '../colores.js';
import { inkOn } from '../ui.js';

const CARD_W = 2.6;
const CARD_D = 3.74;
const CARD_H = 0.055;
const CARD_R = 0.36;
const TABLE_W = 7;
const TABLE_D = 4.9;
const TABLE_H = 0.24;
const DECK_X = -1.6;
const DISCARD_X = 1.6;

const PALETTE = { // los colores de las cartas se agregan al armar la mesa: cada quien puede cambiarlos
  none: { bg: '#37423d', fg: '#ffffff' },
  wild: { bg: '#20242b', fg: '#ffffff' },
  back: { bg: '#2a3a34', fg: '#ffffff' },
};

function roundedRectShape(w, d, r) {
  const x = w / 2;
  const y = d / 2;
  const rr = Math.min(r, x, y);
  const s = new THREE.Shape();
  s.moveTo(-x + rr, -y);
  s.lineTo(x - rr, -y);
  s.quadraticCurveTo(x, -y, x, -y + rr);
  s.lineTo(x, y - rr);
  s.quadraticCurveTo(x, y, x - rr, y);
  s.lineTo(-x + rr, y);
  s.quadraticCurveTo(-x, y, -x, y - rr);
  s.lineTo(-x, -y + rr);
  s.quadraticCurveTo(-x, -y, -x + rr, -y);
  return s;
}

function roundedPlane(w, d, r, flip = false) {
  const geom = new THREE.ShapeGeometry(roundedRectShape(w, d, r), 6);
  const pos = geom.attributes.position;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i += 1) {
    uv[i * 2] = (pos.getX(i) + w / 2) / w;
    uv[i * 2 + 1] = (pos.getY(i) + d / 2) / d;
  }
  geom.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geom.rotateX(-Math.PI / 2);
  if (flip) geom.rotateZ(Math.PI);
  return geom;
}

function roundedRingGeometry(w, d, r, border, height) {
  const outer = roundedRectShape(w + border * 2, d + border * 2, r + border);
  const hole = roundedRectShape(w, d, r);
  outer.holes.push(hole);
  const bevel = Math.min(height * 0.25, 0.03);
  const geom = new THREE.ExtrudeGeometry(outer, {
    depth: Math.max(0.01, height - bevel * 2),
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 2,
    curveSegments: 8,
  });
  return geom.rotateX(-Math.PI / 2).translate(0, bevel, 0);
}

function strokeRoundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

const SIGNS = { // trazos en una caja de 40, iguales a los de la mano
  reversa: ['M12 30V11m-7 7 7-7 7 7M28 10v19m-7-7 7 7 7-7'], saltatodos: ['M33 14A15 15 0 1 0 35 22M34 5v10H24M12 28 28 14'],
  flip: ['M8 8h9a3 3 0 0 1 3 3v16a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V11a3 3 0 0 1 3-3z', 'M26 11h6a3 3 0 0 1 3 3v15a3 3 0 0 1-3 3H19m5-5-5 5 5 5'],
};
const TEXT = { mas1: '+1', mas2: '+2', mas5: '+5' };
const faceKey = (card) => `${card.color || 'wild'}|${card.kind}|${card.value ?? ''}|${card.side || ''}|${paletteKey()}`;
/** count: número del mazo sobre la cara que se ve por detrás en Uno Flip. */
function cardFaceTexture(card, count) {
  return canvasTexture(count === undefined ? `uno-f|${faceKey(card)}` : null, 256, 368, (ctx, w, h) => {
    paintFace(ctx, w, h, card);
    if (count !== undefined) { ctx.fillStyle = '#14171c'; strokeRoundRect(ctx, w - 128, h - 92, 104, 68, 22); ctx.fill(); ctx.fillStyle = '#ffffff'; ctx.font = '800 50px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(count), w - 76, h - 56); }
  });
}
function paintFace(ctx, w, h, card) {
    const tone = PALETTE[card.color] || PALETTE.wild;
    ctx.fillStyle = tone.bg;
    ctx.fillRect(0, 0, w, h);

    // Marco interior claro como .card:not(.back) en style.css
    ctx.strokeStyle = 'rgba(255,255,255,0.52)';
    ctx.lineWidth = 6;
    if (card.side === 'oscuro') { ctx.strokeStyle = '#14171c'; ctx.lineWidth = 22; }
    strokeRoundRect(ctx, 8, 8, w - 16, h - 16, 40);
    ctx.stroke();

    if (!card.color) {
      const tones = card.side === 'oscuro' ? ['rosa', 'turquesa', 'naranja', 'morado'] : ['rojo', 'amarillo', 'verde', 'azul'];
      const cx = w / 2;
      const cy = h / 2;
      const rad = 74;
      const slices = [
        [-Math.PI / 2, 0, PALETTE[tones[0]].bg],
        [0, Math.PI / 2, PALETTE[tones[1]].bg],
        [Math.PI / 2, Math.PI, PALETTE[tones[2]].bg],
        [Math.PI, (Math.PI * 3) / 2, PALETTE[tones[3]].bg],
      ];
      for (const [a, b, fill] of slices) {
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, rad, a, b);
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.lineWidth = 8;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
      const plus = { comodin2: '+2', comodin4: '+4', tomacolor: '+?', cambiomano: '⇄' }[card.kind];
      if (plus) { ctx.fillStyle = '#14171c'; strokeRoundRect(ctx, cx - 52, cy - 40, 104, 80, 22); ctx.fill(); ctx.fillStyle = '#ffffff'; ctx.font = '900 64px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(plus, cx, cy + 4); }
      return;
    }

    if (SIGNS[card.kind]) {
      ctx.save(); ctx.translate(w / 2 - 80, h / 2 - 80); ctx.scale(4, 4); ctx.strokeStyle = tone.fg; ctx.lineWidth = 4; ctx.lineCap = ctx.lineJoin = 'round';
      for (const path of SIGNS[card.kind]) ctx.stroke(new Path2D(path)); ctx.restore(); return;
    }

    if (card.kind === 'salta') {
      const cx = w / 2;
      const cy = h / 2;
      const rad = 60;
      ctx.strokeStyle = tone.fg;
      ctx.lineWidth = 17;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.stroke();
      const d = rad * 0.68;
      ctx.beginPath();
      ctx.moveTo(cx - d, cy + d);
      ctx.lineTo(cx + d, cy - d);
      ctx.stroke();
      return;
    }

    ctx.fillStyle = tone.fg;
    if (card.kind === 'number') {
      ctx.font = '800 54px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(String(card.value), 26, 22);
    }
    const big = TEXT[card.kind] || String(card.value);
    ctx.font = TEXT[card.kind]
      ? '900 144px system-ui, -apple-system, sans-serif'
      : '900 186px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(big, w / 2, h / 2 + 8);
}

function cardBackTexture(countText = '') {
  const key = `uno-b|${countText}`;
  return canvasTexture(countText ? null : key, 256, 368, (ctx, w, h) => { // los números cambian con cada robo: no se guardan
    ctx.fillStyle = PALETTE.back.bg;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 6;
    strokeRoundRect(ctx, 14, 14, w - 28, h - 28, 34);
    ctx.stroke();

    // Óvalo sutil central para darle identidad de reverso limpio
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.rotate(-0.32);
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 74, 112, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (countText) {
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 94px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(countText, w / 2, h / 2 + 4);
    }
  });
}

function stackSideTexture(dark) {
  return canvasTexture(`uno-side|${dark ? 'd' : 'l'}`, 64, 128, (ctx, w, h) => {
    ctx.fillStyle = dark ? '#c4c8c2' : '#ece9e1';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = dark ? 'rgba(0,0,0,0.28)' : 'rgba(0,0,0,0.18)';
    for (let y = 0; y < h; y += 16) ctx.fillRect(0, y, w, 3);
  });
}

function seatOffset(model, playerId) {
  if (!playerId || playerId === model.me || !Array.isArray(model.players) || model.players.length < 2) {
    return new THREE.Vector3(0.2, 1.5, 4.4);
  }
  const list = model.players;
  const meIdx = Math.max(0, list.findIndex((p) => p.id === model.me));
  const idx = list.findIndex((p) => p.id === playerId);
  if (idx < 0) return new THREE.Vector3(0, 1.5, -4.2);
  const rel = (idx - meIdx + list.length) % list.length;
  const angle = (rel / list.length) * Math.PI * 2;
  return new THREE.Vector3(Math.sin(angle) * 4.5, 1.5, Math.cos(angle) * 4.2);
}

export function create(stage) {
  for (const name of COLORS) PALETTE[name] = { bg: colorOf(name), fg: inkOn(colorOf(name)) };
  const root = new THREE.Group();
  stage.scene.add(root);
  const sit = new ResizeObserver(() => { root.position.z = stage.box.clientHeight > stage.box.clientWidth ? 1.2 : 0; stage.invalidate(); }); // en vertical sobra alto: baja para librar a los jugadores
  sit.observe(stage.box);

  // Geometrías compartidas
  const cardBodyGeo = slab(CARD_W, CARD_H, CARD_D, CARD_R).translate(0, -CARD_H / 2, 0);
  const topFaceGeo = roundedPlane(CARD_W - 0.04, CARD_D - 0.04, CARD_R - 0.02, false).translate(0, CARD_H / 2 + 0.002, 0);
  const botFaceGeo = roundedPlane(CARD_W - 0.04, CARD_D - 0.04, CARD_R - 0.02, true).translate(0, -CARD_H / 2 - 0.002, 0);
  const slotPadGeo = roundedPlane(CARD_W + 0.14, CARD_D + 0.14, CARD_R + 0.06, false);
  const stackGeo = new THREE.ExtrudeGeometry(roundedRectShape(CARD_W, CARD_D, CARD_R), {
    depth: 1,
    bevelEnabled: false,
    curveSegments: 6,
  }).rotateX(-Math.PI / 2);

  // Materiales compartidos (albedo suavizado para compensar la luz intensa de escena.js y empatar con la mano)
  const tableMat = stage.material(0xffffff, { roughness: 0.88 });
  const slotMat = stage.material(0x000000, { roughness: 0.92, transparent: true, opacity: 0.12 });
  const cardEdgeMat = stage.material(0xe6e4dc, { roughness: 0.72 });
  const stackSideMat = stage.material(0xe0e0e0, { roughness: 0.82 });
  const backBlankMat = new THREE.MeshStandardMaterial({ map: cardBackTexture(''), color: 0xd0d0d0, roughness: 0.78, metalness: 0 });
  const deckTopMat = new THREE.MeshStandardMaterial({ map: cardBackTexture(''), color: 0xd0d0d0, roughness: 0.78, metalness: 0 });
  const ringMat = stage.material(0xffffff, { roughness: 0.62 });
  const faceMats = new Map();

  function faceMaterial(card) {
    const key = faceKey(card);
    if (!faceMats.has(key)) {
      faceMats.set(key, new THREE.MeshStandardMaterial({ map: cardFaceTexture(card), color: 0xd6d6d6, roughness: 0.78, metalness: 0 }));
    }
    return faceMats.get(key);
  }

  function makeCard(card, { backOnly = false } = {}) {
    const group = new THREE.Group();
    const body = new THREE.Mesh(cardBodyGeo, cardEdgeMat);
    body.castShadow = true;
    body.receiveShadow = true;
    body.userData.shared = true;
    const top = new THREE.Mesh(topFaceGeo, backOnly ? backBlankMat : faceMaterial(card));
    top.receiveShadow = true;
    top.userData.shared = true;
    const bot = new THREE.Mesh(botFaceGeo, backBlankMat);
    bot.receiveShadow = true;
    bot.userData.shared = true;
    group.add(body, top, bot);
    return group;
  }

  // Mesa base
  const tableMesh = new THREE.Mesh(slab(TABLE_W, TABLE_H, TABLE_D, 0.72), tableMat);
  tableMesh.receiveShadow = true;
  root.add(tableMesh);

  // Huella del mazo (siempre presente para raycast incluso si deckCount === 0)
  const deckGroup = new THREE.Group();
  deckGroup.position.set(DECK_X, TABLE_H, 0);
  root.add(deckGroup);

  const deckSlot = new THREE.Mesh(slotPadGeo, slotMat);
  deckSlot.position.y = 0.004;
  deckSlot.receiveShadow = true;
  deckSlot.userData.shared = true;
  deckGroup.add(deckSlot);

  const deckStack = new THREE.Mesh(stackGeo, stackSideMat);
  deckStack.castShadow = true;
  deckStack.receiveShadow = true;
  deckStack.userData.shared = true;
  deckGroup.add(deckStack);

  const deckCap = new THREE.Group();
  const deckCapBody = new THREE.Mesh(cardBodyGeo, cardEdgeMat);
  deckCapBody.castShadow = true;
  deckCapBody.receiveShadow = true;
  deckCapBody.userData.shared = true;
  const deckCapTop = new THREE.Mesh(topFaceGeo, deckTopMat);
  deckCapTop.receiveShadow = true;
  deckCapTop.userData.shared = true;
  deckCap.add(deckCapBody, deckCapTop);
  deckGroup.add(deckCap);

  // Zona de descarte: aro blanco + pila inferior + mapa de cartas activas
  const discardGroup = new THREE.Group();
  discardGroup.position.set(DISCARD_X, TABLE_H, 0);
  root.add(discardGroup);

  const discardSlot = new THREE.Mesh(slotPadGeo, slotMat);
  discardSlot.position.y = 0.004;
  discardSlot.receiveShadow = true;
  discardSlot.userData.shared = true;
  discardGroup.add(discardSlot);

  const discardRing = new THREE.Mesh(roundedRingGeometry(CARD_W + 0.16, CARD_D + 0.16, CARD_R + 0.08, 0.24, 0.11), ringMat);
  discardRing.position.y = 0.002;
  discardRing.castShadow = true;
  discardRing.receiveShadow = true;
  discardGroup.add(discardRing);

  const discardStack = new THREE.Mesh(stackGeo, stackSideMat);
  discardStack.castShadow = true;
  discardStack.receiveShadow = true;
  discardStack.userData.shared = true;
  discardGroup.add(discardStack);

  // Map id -> objeto de carta en el descarte y contenedor de cartas en vuelo
  const cards = new Map();
  const flyers = new Set();

  let prev = null;
  let lastDeckText = null;
  let lifted = false;
  let disposed = false;

  const deckHeightOf = (count) => (count > 0 ? Math.min(1.3, 0.04 + count * 0.005) : 0);
  const discardHeightOf = (count) => (count > 0 ? Math.min(0.85, count * 0.005) : 0);

  function applyTheme() {
    const surface = stage.css('--surface');
    const dark = surface.r * 0.299 + surface.g * 0.587 + surface.b * 0.114 < 0.35;
    slotMat.color.setHex(0x000000);
    slotMat.opacity = dark ? 0.26 : 0.09;
    cardEdgeMat.color.set(dark ? '#d2d6d0' : '#f1efe8');
    const sideTex = stackSideTexture(dark);
    sideTex.wrapS = THREE.RepeatWrapping;
    sideTex.wrapT = THREE.RepeatWrapping;
    stackSideMat.map = sideTex;
    stackSideMat.needsUpdate = true;
  }

  function clearFlyers() {
    for (const fly of flyers) stage.free(fly);
    flyers.clear();
  }

  function spawnFlyer(card, fromPos, fromQuat, toPos, toQuat, opts) {
    const mesh = makeCard(card, { backOnly: !card });
    mesh.position.copy(fromPos);
    mesh.quaternion.copy(fromQuat);
    root.add(mesh);
    flyers.add(mesh);
    stage.tween(mesh, { position: toPos, quaternion: toQuat, scale: opts.scale }, {
      ms: opts.ms ?? 420,
      arc: opts.arc ?? 0.9,
      delay: opts.delay ?? 0,
      done() {
        flyers.delete(mesh);
        stage.free(mesh);
      },
    });
  }

  function update(model) {
    if (disposed || !model) return;
    if (model.side) model = { ...model, discardTop: { ...model.discardTop, id: `${model.discardTop.id}-${model.side}`, side: model.side } }; // la misma carta por el otro lado es otra
    applyTheme();
    stage.frame({ width: TABLE_W + 0.3, depth: TABLE_D + 0.3, height: 1.1, tilt: 58 });
    // Carta que se arrastra desde la mano (colors.js): lift levanta el aro del descarte; at es donde se soltó.
    const { landing } = model;
    landing.lift = (on) => { if (lifted === on) return; lifted = on; stage.tween(discardRing, { scale: on ? 1.09 : 1 }, { ms: 140 }); };
    landing.table = [TABLE_W / 2, TABLE_D / 2];

    const first = !prev || prev.deal !== model.deal;
    const deckH = deckHeightOf(model.deckCount);
    const discardH = discardHeightOf(model.discardCount);

    // Mazo: grosor proporcional a deckCount y número visible arriba
    const hasDeck = model.deckCount > 0;
    deckStack.visible = hasDeck && deckH > 0.03;
    deckCap.visible = hasDeck;
    if (hasDeck) {
      deckStack.scale.set(1, Math.max(0.01, deckH), 1);
      if (stackSideMat.map) stackSideMat.map.repeat.set(1, Math.max(1, Math.min(8, Math.round(model.deckCount / 9))));
      const nextText = `${model.deckCount}${model.deckBack ? `|${faceKey(model.deckBack)}` : ''}`;
      if (nextText !== lastDeckText) {
        if (deckTopMat.map !== backBlankMat.map) deckTopMat.map.dispose();
        deckTopMat.map = model.deckBack ? cardFaceTexture({ ...model.deckBack, side: model.side === 'claro' ? 'oscuro' : 'claro' }, model.deckCount) : cardBackTexture(nextText);
        deckTopMat.needsUpdate = true;
        lastDeckText = nextText;
      }
      const capTarget = new THREE.Vector3(0, deckH + CARD_H / 2, 0);
      if (first) deckCap.position.copy(capTarget);
      else stage.tween(deckCap, { position: capTarget }, { ms: 260 });
    }
    deckCapTop.material.opacity = model.ready ? 1 : 0.78;
    deckCapTop.material.transparent = !model.ready;

    // Toda la mesa lleva el color activo
    tableMat.color.set((PALETTE[model.color] || PALETTE.none).bg).multiplyScalar(0.62); // más oscura que el fondo, para distinguirla
    if (!first && prev.color !== model.color) {
      discardRing.scale.setScalar(1.07);
      stage.tween(discardRing, { scale: 1 }, { ms: 320 });
    }

    // Pila base del descarte
    discardStack.visible = discardH > 0.01;
    if (discardH > 0.01) discardStack.scale.set(1, discardH, 1);

    // Detectar qué jugador robó o jugó comparando conteo de manos
    let drawerId = null;
    let drewAmount = 0;
    let playerId = null;
    if (!first && prev.hands && model.hands) {
      for (const [pid, count] of Object.entries(model.hands)) {
        const diff = count - (prev.hands[pid] ?? 0);
        if (diff > drewAmount) { drewAmount = diff; drawerId = pid; }
        if (diff < 0) playerId = pid;
      }
    }

    const topId = model.discardTop?.id;
    const discardTopY = TABLE_H + discardH + CARD_H / 2 + 0.008;
    const discardPos = new THREE.Vector3(DISCARD_X, discardTopY, 0);
    const flatQuat = new THREE.Quaternion();

    if (first) {
      clearFlyers();
      for (const obj of cards.values()) stage.free(obj);
      cards.clear();
      if (model.discardTop) {
        const mesh = makeCard(model.discardTop);
        mesh.position.copy(discardPos);
        mesh.quaternion.copy(flatQuat);
        root.add(mesh);
        cards.set(topId, mesh);
      }
    } else {
      // 1. Al revolver: el descarte vuelve al mazo en abanico girando boca abajo
      const sameTop = topId === prev.discardTop?.id;
      const reshuffled = sameTop && model.deckCount > prev.deckCount && model.discardCount < prev.discardCount;
      if (reshuffled) {
        const burst = Math.min(6, Math.max(2, prev.discardCount));
        const fromQuat = new THREE.Quaternion();
        const toQuat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI);
        const dest = new THREE.Vector3(DECK_X, TABLE_H + deckH + CARD_H, 0);
        for (let i = 0; i < burst; i += 1) {
          const jitter = new THREE.Vector3((i - burst / 2) * 0.06, 0, (i % 2 - 0.5) * 0.08);
          spawnFlyer(null, discardPos.clone().add(jitter), fromQuat, dest, toQuat, {
            ms: 460,
            arc: 1.25 + (i % 2) * 0.35,
            delay: i * 55,
          });
        }
      }

      // 2. Al robar: una o varias cartas salen del mazo hacia el jugador
      const back = !sameTop && model.discardCount < prev.discardCount; // deshacer o reiniciar turno: la carta jugada regresa a su dueño
      const drew = !back && drewAmount > 0 && (reshuffled || model.deckCount < prev.deckCount);
      if (drew) {
        const count = Math.min(4, drewAmount);
        const start = new THREE.Vector3(DECK_X, TABLE_H + Math.max(deckH, 0.12) + CARD_H, 0);
        const dest = seatOffset(model, drawerId);
        const startQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI);
        const endQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.32, drawerId === model.me ? 0.12 : -0.25, Math.PI * 0.88));
        for (let i = 0; i < count; i += 1) {
          const spread = new THREE.Vector3((i - (count - 1) / 2) * 0.45, 0, 0);
          spawnFlyer(null, start, startQ, dest.clone().add(spread), endQ, {
            ms: 420,
            arc: 0.95,
            delay: i * 85,
            scale: 0.82,
          });
        }
      } else if (back) {
        clearFlyers();
        for (const obj of cards.values()) stage.free(obj);
        cards.clear();
        const mesh = makeCard(model.discardTop);
        mesh.position.copy(discardPos);
        root.add(mesh);
        cards.set(topId, mesh);
        const count = drawerId ? Math.min(4, prev.discardCount - model.discardCount) : 0;
        const dest = seatOffset(model, drawerId);
        const startQ = new THREE.Quaternion();
        const endQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.28, 0.2, Math.PI));
        for (let i = 0; i < count; i += 1) {
          spawnFlyer(null, discardPos, startQ, dest, endQ, { ms: 420, arc: 1.0, delay: i * 65, scale: 0.8 });
        }
      }

      // 3. Al jugar: la carta vuela y gira al descarte
      if (!back && !sameTop) {
        // Retira cartas viejas excepto la anterior inmediata, que queda debajo mientras vuela la nueva
        const prevTopId = prev.discardTop?.id;
        for (const [id, obj] of [...cards]) {
          if (id !== prevTopId && id !== topId) {
            stage.free(obj);
            cards.delete(id);
          }
        }
        const prevObj = prevTopId ? cards.get(prevTopId) : null;
        if (prevObj) prevObj.position.y = Math.max(TABLE_H + CARD_H / 2, discardTopY - CARD_H - 0.004);

        const mesh = cards.get(topId) || makeCard(model.discardTop);
        if (!cards.has(topId)) {
          root.add(mesh);
          cards.set(topId, mesh);
        }
        const origin = playerId === model.me && landing.at ? new THREE.Vector3(landing.at.x, 1.2, landing.at.z) : seatOffset(model, playerId);
        landing.at = null;
        const startQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.38, -0.85, Math.PI * 0.78));
        const endQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ((topId.charCodeAt(1) || 0) % 5 - 2) * 0.015, 0));
        mesh.position.copy(origin);
        mesh.quaternion.copy(startQuat);
        mesh.scale.setScalar(0.84);
        mesh.userData.rest = endQuat; mesh.userData.goal = discardPos.y;
        stage.tween(mesh, { position: discardPos, quaternion: endQuat, scale: 1 }, {
          ms: 460,
          arc: 1.45,
          done() {
            if (prevTopId && prevTopId !== prev.discardTop?.id && cards.has(prevTopId)) { // tras deshacer puede volver a ser la visible
              stage.free(cards.get(prevTopId));
              cards.delete(prevTopId);
            }
          },
        });
      } else if (topId && cards.has(topId)) {
        const mesh = cards.get(topId); // un tween nuevo sustituye al vuelo: solo si cambia la altura, y completo
        if (Math.abs((mesh.userData.goal ?? mesh.position.y) - discardPos.y) > 1e-4) {
          mesh.userData.goal = discardPos.y;
          stage.tween(mesh, { position: discardPos, quaternion: mesh.userData.rest ?? mesh.quaternion.clone(), scale: 1 }, { ms: 240 });
        }
      }
    }

    // Botón accesible y raycast del mazo 
    stage.button(deckGroup, {
      key: 'deck',
      label: 'Robar una carta',
      run: model.draw,
      disabled: !model.ready,
    });

    prev = {
      deal: model.deal,
      deckCount: model.deckCount,
      discardCount: model.discardCount,
      discardTop: model.discardTop ? { ...model.discardTop } : null,
      color: model.color,
      hands: model.hands ? { ...model.hands } : null,
    };
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    sit.disconnect();
    clearFlyers();
    for (const obj of cards.values()) stage.free(obj);
    cards.clear();
    cardBodyGeo.dispose();
    topFaceGeo.dispose();
    botFaceGeo.dispose();
    slotPadGeo.dispose();
    stackGeo.dispose();
    cardEdgeMat.dispose();
    stackSideMat.dispose();
    backBlankMat.dispose();
    if (deckTopMat.map !== backBlankMat.map) deckTopMat.map.dispose();
    deckTopMat.dispose();
    for (const mat of faceMats.values()) mat.dispose();
    faceMats.clear();
  }

  return { update, dispose, scene: { dispose } };
}
