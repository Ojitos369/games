// Vista 3D de Adivina quién: tablero escalonado con tarjetas abatibles hacia atrás.
import { THREE, canvasTexture, slab } from './escena.js';
import { inkOn } from '../ui.js';
import { isPicture } from '../mazos-guardados.js';

const CW = 1.70;
const CH = 2.02;
const CT = 0.13;
const HINGE_Y = 0.20;
const COL_GAP = 0.18;
const COL_STEP = CW + COL_GAP;
const ROW_STEP = 2.34;
const STEP_H = 0.58;
const BASE_H = 0.36;
const FRONT_LIP = 0.24;
const BACK_PAD = 2.22;
const TRAY_PAD_X = 0.36;
const TRAY_RIM = 0.15;
const PLATE = 0.95; // franja del frente con el letrero: de quién es el tablero

// Ángulos de bisagra (alrededor de X): negativo inclina/abate hacia atrás (-Z).
const UP_ROT = -0.32;
const CHOSEN_ROT = -0.18;
const DOWN_ROT = -1.63;

const Q_UP = new THREE.Quaternion().setFromEuler(new THREE.Euler(UP_ROT, 0, 0));
const Q_CHOSEN = new THREE.Quaternion().setFromEuler(new THREE.Euler(CHOSEN_ROT, 0, 0));
const Q_DOWN = new THREE.Quaternion().setFromEuler(new THREE.Euler(DOWN_ROT, 0, 0));

const POS_REST = new THREE.Vector3(0, 0, 0);
const POS_CHOSEN = new THREE.Vector3(0, 0.16, 0.10);
const POS_DOWN = new THREE.Vector3(0, -0.02, -0.03);

const TEX_W = 384;
const TEX_H = 468;

/** Columnas que dejan las tarjetas más grandes en el hueco de la pantalla; una fila incompleta pesa en contra. */
function gridFor(count) {
  const tall = innerHeight > innerWidth; const w = innerWidth - (tall ? 16 : 230); const h = innerHeight - (tall ? 230 : 140); let best = { score: 0 };
  for (let cols = 1; cols <= count; cols++) {
    const rows = Math.ceil(count / cols); const score = Math.min(w / (cols * COL_STEP + 0.6), h / (rows * 2.3 + 1.2)) * Math.sqrt(count / (cols * rows));
    if (score > best.score) best = { score, cols, rows };
  }
  return best;
}

function roundedRectShape(width, height, radius, yOffset = 0) {
  const x = width / 2;
  const r = Math.min(radius, x, height / 2);
  const shape = new THREE.Shape();
  shape.moveTo(-x + r, yOffset);
  shape.lineTo(x - r, yOffset);
  shape.quadraticCurveTo(x, yOffset, x, yOffset + r);
  shape.lineTo(x, yOffset + height - r);
  shape.quadraticCurveTo(x, yOffset + height, x - r, yOffset + height);
  shape.lineTo(-x + r, yOffset + height);
  shape.quadraticCurveTo(-x, yOffset + height, -x, yOffset + height - r);
  shape.lineTo(-x, yOffset + r);
  shape.quadraticCurveTo(-x, yOffset, -x + r, yOffset);
  return shape;
}

function makeCardBodyGeometry() {
  const bevel = 0.022;
  const shape = roundedRectShape(CW, CH, 0.15, 0);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: CT - bevel * 2,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelOffset: -bevel,
    bevelSegments: 2,
    curveSegments: 8,
  });
  geo.translate(0, 0, -(CT / 2 - bevel));
  return geo;
}

function makeChosenFrameGeometry() {
  const pad = 0.10;
  const innerInset = 0.03;
  const outer = roundedRectShape(CW + pad * 2, CH + pad * 2, 0.22, -pad);
  const hole = roundedRectShape(CW - innerInset * 2, CH - innerInset * 2, 0.13, innerInset);
  outer.holes.push(hole);
  const depth = CT + 0.06;
  const bevel = 0.022;
  const geo = new THREE.ExtrudeGeometry(outer, {
    depth: depth - bevel * 2,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelOffset: -bevel,
    bevelSegments: 2,
    curveSegments: 8,
  });
  geo.translate(0, 0, -(depth / 2 - bevel));
  return geo;
}

function roundRectPath(ctx, x, y, w, h, r) {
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

function fitName(ctx, name, maxWidth) { // en una línea o, si es largo, en dos: siempre completo
  const words = name.split(' '); const half = words.slice(1).map((_, at) => [words.slice(0, at + 1).join(' '), words.slice(at + 1).join(' ')]).sort((a, b) => Math.max(...a.map((line) => line.length)) - Math.max(...b.map((line) => line.length)))[0];
  for (let size = 76; ; size -= 2) {
    ctx.font = `800 ${size}px "Segoe UI Variable Text", system-ui, -apple-system, "Segoe UI", sans-serif`;
    for (const lines of [[name], size <= 48 && half].filter(Boolean)) if (size <= 26 || lines.every((line) => ctx.measureText(line).width <= maxWidth)) return { size, lines };
  }
}

/** Carta sin imagen: el nombre en varias líneas, lo más grande que quepa en toda la carta. */
function drawName(ctx, name, color) {
  const maxW = TEX_W - 40; const maxH = TEX_H - 48;
  const words = name.split(/\s+/); let size = 100; let lines;
  for (;;) {
    ctx.font = `800 ${size}px "Segoe UI Variable Text", system-ui, -apple-system, "Segoe UI", sans-serif`;
    lines = [];
    for (const word of words) {
      const last = lines.length - 1;
      if (last >= 0 && ctx.measureText(`${lines[last]} ${word}`).width <= maxW) lines[last] += ` ${word}`;
      else lines.push(word);
    }
    if (size <= 44 || (lines.length * size * 1.12 <= maxH && lines.every((line) => ctx.measureText(line).width <= maxW))) break;
    size -= 4;
  }
  // Una palabra más ancha que la carta se parte por letras.
  lines = lines.flatMap((line) => {
    const parts = [''];
    for (const letter of line) { if (parts.at(-1) && ctx.measureText(parts.at(-1) + letter).width > maxW) parts.push(''); parts[parts.length - 1] += letter; }
    return parts;
  });
  ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  lines.forEach((line, i) => ctx.fillText(line, TEX_W / 2, TEX_H / 2 + (i - (lines.length - 1) / 2) * size * 1.12));
}

function drawCardCanvas(canvas, card, palette, img) {
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, TEX_W, TEX_H);

  roundRectPath(ctx, 0, 0, TEX_W, TEX_H, 26);
  ctx.fillStyle = palette.surfaceHex;
  ctx.fill();

  if (!card.image) { drawName(ctx, card.name, palette.inkHex); return; }

  // Retrato cuadrado en la parte superior
  const sidePad = 24;
  const topPad = 16;
  const box = TEX_W - sidePad * 2; // 336×336 cuadrado exacto
  ctx.save();
  roundRectPath(ctx, sidePad, topPad, box, box, 22);
  ctx.clip();

  ctx.fillStyle = palette.portraitHex;
  ctx.fillRect(sidePad, topPad, box, box);

  if (img && img.complete && img.naturalWidth > 0) {
    const scale = Math.max(box / img.naturalWidth, box / img.naturalHeight);
    const dw = img.naturalWidth * scale;
    const dh = img.naturalHeight * scale;
    ctx.drawImage(img, sidePad + (box - dw) / 2, topPad + (box - dh) / 2, dw, dh);
  } else if (!isPicture(card.image)) {
    const cx = TEX_W / 2;
    const cy = topPad + box * 0.48;
    const grad = ctx.createRadialGradient(cx, cy, 12, cx, cy, box * 0.56);
    grad.addColorStop(0, palette.portraitGlow);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(sidePad, topPad, box, box);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '214px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", system-ui, sans-serif';
    ctx.fillText(card.image, TEX_W / 2, topPad + box / 2 + 10);
  }
  ctx.restore();

  roundRectPath(ctx, sidePad + 1.5, topPad + 1.5, box - 3, box - 3, 21);
  ctx.strokeStyle = palette.borderStroke;
  ctx.lineWidth = 3;
  ctx.stroke();

  // Nombre grande y legible a 360 px
  const nameTop = topPad + box;
  const { size, lines } = fitName(ctx, card.name, TEX_W - 28);
  ctx.fillStyle = palette.inkHex;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  lines.forEach((line, at) => ctx.fillText(line, TEX_W / 2, nameTop + (TEX_H - nameTop) / 2 + 2 + (at - (lines.length - 1) / 2) * size * 1.04, TEX_W - 28));
}

export function create(stage) {
  const root = new THREE.Group();
  const trayGroup = new THREE.Group();
  const cardsGroup = new THREE.Group();
  root.add(trayGroup, cardsGroup);
  stage.scene.add(root);

  // Geometrías compartidas
  const cardBodyGeo = makeCardBodyGeometry();
  const chosenFrameGeo = makeChosenFrameGeometry();
  const faceGeo = new THREE.PlaneGeometry(CW - 0.12, CH - 0.12);
  const hingePinGeo = new THREE.CylinderGeometry(0.055, 0.055, CW * 0.62, 12);
  hingePinGeo.rotateZ(Math.PI / 2);
  const wellGeo = new THREE.BoxGeometry(CW * 0.94, 0.02, CH - 0.08);
  const lugGeo = new THREE.BoxGeometry(0.13, 0.21, 0.18);

  // Materiales compartidos
  const trayBaseMat = stage.material(0x9a7014, { roughness: 0.74 });
  const trayStepMat = stage.material(0xb4841c, { roughness: 0.70 });
  const railMat = stage.material(0x886110, { roughness: 0.66 });
  const wellMat = stage.material(0x6d4e0c, { roughness: 0.88 });
  const hingeMat = stage.material(0x7d5a10, { roughness: 0.62 });
  const bodyUpMat = stage.material(0xfbfaf7, { roughness: 0.58 });
  const bodyOutMat = stage.material(0x7b6a48, { roughness: 0.84 });
  const chosenMat = stage.material(0x0b6e52, {
    roughness: 0.34,
    emissive: new THREE.Color(0x0b6e52),
    emissiveIntensity: 0.28,
  });

  const sharedGeos = [cardBodyGeo, chosenFrameGeo, faceGeo, hingePinGeo, wellGeo, lugGeo];
  const sharedMats = [trayBaseMat, trayStepMat, railMat, wellMat, hingeMat, bodyUpMat, bodyOutMat, chosenMat];

  const cardsMap = new Map();
  let layoutKey = '';
  let themeKey = '';
  let initialized = false;
  let palette = null;

  function readPalette() {
    const surface = stage.css('--surface');
    const ink = stage.css('--ink');
    const accent = stage.css('--accent');
    const ga = stage.css('--ga');
    const gb = stage.css('--gb');
    const gc = stage.css('--gc');
    const bg = stage.css('--bg');
    const dark = (surface.r * 0.299 + surface.g * 0.587 + surface.b * 0.114) < 0.35;

    const sig = `${surface.getHexString()}|${ink.getHexString()}|${accent.getHexString()}|${ga.getHexString()}`;
    if (sig === themeKey && palette) return { changed: false, palette };
    themeKey = sig;

    const trayBase = dark ? ga.clone().lerp(bg, 0.58) : ga.clone().lerp(ink, 0.14);
    const trayStep = dark ? ga.clone().lerp(bg, 0.48) : ga.clone().lerp(gc, 0.20);
    const railCol = dark ? ga.clone().lerp(bg, 0.36) : trayBase.clone().lerp(ink, 0.22);
    const wellCol = dark ? trayBase.clone().lerp(bg, 0.58) : trayBase.clone().lerp(ink, 0.32);
    const hingeCol = dark ? gc.clone().lerp(bg, 0.46) : trayBase.clone().lerp(ink, 0.36);
    const bodyUp = dark ? surface.clone().lerp(new THREE.Color(0xffffff), 0.10) : surface.clone().lerp(gb, 0.10);
    const bodyOut = dark ? trayBase.clone().lerp(bg, 0.42) : trayBase.clone().lerp(surface, 0.25);

    trayBaseMat.color.copy(trayBase);
    trayStepMat.color.copy(trayStep);
    railMat.color.copy(railCol);
    wellMat.color.copy(wellCol);
    hingeMat.color.copy(hingeCol);
    bodyUpMat.color.copy(bodyUp);
    bodyOutMat.color.copy(bodyOut);
    chosenMat.color.copy(accent);
    chosenMat.emissive.copy(accent);
    chosenMat.emissiveIntensity = dark ? 0.44 : 0.28;

    const portraitCol = dark ? gb.clone().lerp(bg, 0.18) : gb.clone();
    const faceTintOut = dark ? new THREE.Color(0x4b524f) : new THREE.Color(0x7d8380);

    palette = {
      dark,
      surfaceHex: `#${surface.getHexString()}`,
      inkHex: `#${ink.getHexString()}`,
      portraitHex: `#${portraitCol.getHexString()}`,
      portraitGlow: dark ? 'rgba(255,250,235,0.22)' : 'rgba(255,255,255,0.45)',
      borderStroke: dark ? 'rgba(255,255,255,0.14)' : 'rgba(18,26,23,0.11)',
      faceTintOut,
      faceTintUp: new THREE.Color(0xffffff),
    };
    return { changed: true, palette };
  }

  function computeLayout(count) {
    const { cols, rows } = gridFor(count);
    const gridW = (cols - 1) * COL_STEP + CW;
    const width = gridW + TRAY_PAD_X * 2;
    const grow = THREE.MathUtils.clamp(rows / 5, 1, 1.6); // en mazos grandes el letrero crece para seguir legible
    const depth = (rows - 1) * ROW_STEP + BACK_PAD + FRONT_LIP + TRAY_RIM * 2 + PLATE * grow;
    const zBackEdge = -depth / 2;
    const zHingeRow0 = zBackEdge + TRAY_RIM + BACK_PAD;

    const slots = [];
    for (let i = 0; i < count; i++) {
      const row = Math.floor(i / cols);
      const col = i % cols;
      const inRow = row === rows - 1 ? count - row * cols : cols;
      const rowW = (inRow - 1) * COL_STEP;
      const x = -rowW / 2 + col * COL_STEP;
      const y = BASE_H + (rows - 1 - row) * STEP_H;
      const z = zHingeRow0 + row * ROW_STEP;
      slots.push({ x, y, z, row, col });
    }

    return { cols, rows, width, depth, grow, zBackEdge, zHingeRow0, slots };
  }

  function clearTrayOwnGeos() {
    for (const child of trayGroup.children) {
      if (child.userData.ownGeo) {
        child.userData.ownGeo.dispose();
        child.userData.ownGeo = null;
      }
    }
  }

  function rebuildTray(layout) {
    while (trayGroup.children.length) stage.free(trayGroup.children[0]);

    const { rows, width, depth, zBackEdge, zHingeRow0, slots } = layout;

    // Base principal del tablero
    const baseGeo = slab(width, BASE_H, depth, 0.34);
    const baseMesh = new THREE.Mesh(baseGeo, trayBaseMat);
    baseMesh.receiveShadow = true;
    baseMesh.castShadow = true;
    baseMesh.userData.shared = true;
    baseMesh.userData.ownGeo = baseGeo;
    trayGroup.add(baseMesh);

    // Gradas escalonadas (las filas traseras van más altas)
    const innerW = width - TRAY_RIM * 2;
    const innerBackZ = zBackEdge + TRAY_RIM;
    for (let r = 0; r < rows - 1; r++) {
      const terraceFrontZ = zHingeRow0 + r * ROW_STEP + FRONT_LIP;
      const terraceDepth = terraceFrontZ - innerBackZ;
      const stepGeo = slab(innerW, STEP_H, terraceDepth, 0.22);
      const stepMesh = new THREE.Mesh(stepGeo, r % 2 === 0 ? trayStepMat : trayBaseMat);
      stepMesh.position.set(0, BASE_H + (rows - 2 - r) * STEP_H, innerBackZ + terraceDepth / 2);
      stepMesh.receiveShadow = true;
      stepMesh.castShadow = true;
      stepMesh.userData.shared = true;
      stepMesh.userData.ownGeo = stepGeo;
      trayGroup.add(stepMesh);
    }

    // Rieles frontales de bisagra en cada fila (elevan el eje para abatir hacia atrás en el hueco)
    const railGeo = new THREE.BoxGeometry(innerW - 0.16, 0.14, 0.20);
    const rails = new THREE.InstancedMesh(railGeo, railMat, rows);
    rails.receiveShadow = true;
    rails.castShadow = true;
    rails.userData.shared = true;
    rails.userData.ownGeo = railGeo;

    // Huecos de descanso detrás de cada tarjeta (InstancedMesh)
    const wells = new THREE.InstancedMesh(wellGeo, wellMat, slots.length);
    wells.receiveShadow = true;
    wells.userData.shared = true;

    // Soportes de bisagra a ambos lados de cada tarjeta (InstancedMesh)
    const lugs = new THREE.InstancedMesh(lugGeo, hingeMat, slots.length * 2);
    lugs.castShadow = true;
    lugs.receiveShadow = true;
    lugs.userData.shared = true;

    const dummy = new THREE.Object3D();
    for (let r = 0; r < rows; r++) {
      const y = BASE_H + (rows - 1 - r) * STEP_H;
      const z = zHingeRow0 + r * ROW_STEP;
      dummy.position.set(0, y + 0.07, z + 0.02);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      rails.setMatrixAt(r, dummy.matrix);
    }
    rails.instanceMatrix.needsUpdate = true;

    slots.forEach((s, idx) => {
      dummy.position.set(s.x, s.y + 0.01, s.z - CH * 0.50);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      wells.setMatrixAt(idx, dummy.matrix);

      for (let side = 0; side < 2; side++) {
        const sx = s.x + (side === 0 ? -1 : 1) * (CW * 0.37);
        dummy.position.set(sx, s.y + 0.11, s.z);
        dummy.updateMatrix();
        lugs.setMatrixAt(idx * 2 + side, dummy.matrix);
      }
    });
    wells.instanceMatrix.needsUpdate = true;
    lugs.instanceMatrix.needsUpdate = true;
    trayGroup.add(rails, wells, lugs);
  }

  /** Letrero del frente con el color de la persona. */
  let plate = null; let plateKey = '';
  function setPlate(next, { width, depth, grow }) {
    const wide = Math.min((width - 0.5) / grow, 5.2); const fill = next && `#${stage.css(`--p${next.seat % 12}`).getHexString()}`; const key = next ? `${next.text}|${fill}|${wide}|${depth}|${grow}` : '';
    if (key === plateKey) return; plateKey = key; if (plate) { plate.material.map.dispose(); stage.free(plate); plate = null; } if (!next) return;
    const map = canvasTexture(null, Math.round(wide * 128), 102, (ctx, w, h) => {
      roundRectPath(ctx, 0, 0, w, h, 34); ctx.fillStyle = fill; ctx.fill(); let size = 66; const font = () => { ctx.font = `800 ${size}px system-ui, sans-serif`; }; font(); while (size > 24 && ctx.measureText(next.text).width > w - 60) { size -= 2; font(); }
      ctx.fillStyle = inkOn(fill); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(next.text, w / 2, h / 2 + 4, w - 60);
    });
    plate = new THREE.Mesh(new THREE.PlaneGeometry(wide, 0.8), new THREE.MeshBasicMaterial({ map, transparent: true }));
    plate.scale.setScalar(grow); plate.position.set(0, BASE_H + 0.2 * grow, depth / 2 - TRAY_RIM - (PLATE / 2 - 0.05) * grow); plate.rotation.x = -1.1; root.add(plate);
  }

  function createCardEntry(card) {
    const slot = new THREE.Group();
    const pivot = new THREE.Group();
    slot.add(pivot);

    const body = new THREE.Mesh(cardBodyGeo, bodyUpMat);
    body.castShadow = true;
    body.receiveShadow = true;
    body.userData.shared = true;

    const hinge = new THREE.Mesh(hingePinGeo, hingeMat);
    hinge.position.set(0, 0, 0);
    hinge.castShadow = true;
    hinge.userData.shared = true;

    const chosenMesh = new THREE.Mesh(chosenFrameGeo, chosenMat);
    chosenMesh.visible = false;
    chosenMesh.userData.shared = true;

    const canvas = document.createElement('canvas');
    canvas.width = TEX_W;
    canvas.height = TEX_H;
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;

    const faceMat = new THREE.MeshStandardMaterial({
      map: texture,
      roughness: 0.58,
      metalness: 0,
    });
    const face = new THREE.Mesh(faceGeo, faceMat);
    face.position.set(0, CH / 2, CT / 2 + 0.005);
    face.userData.shared = true;

    pivot.add(body, hinge, face, chosenMesh);
    cardsGroup.add(slot);

    return {
      id: card.id,
      slot,
      pivot,
      body,
      face,
      faceMat,
      chosenMesh,
      canvas,
      texture,
      img: null,
      imgSrc: null,
      contentSig: '',
      out: null,
      chosen: null,
    };
  }

  function syncCardVisual(entry, card, forceRedraw) {
    const sig = `${card.name}\u0000${card.image}`;
    if (!forceRedraw && entry.contentSig === sig) return;
    entry.contentSig = sig;

    if (isPicture(card.image)) {
      if (entry.imgSrc !== card.image) {
        entry.imgSrc = card.image;
        const img = new Image();
        entry.img = img;
        img.onload = () => {
          if (entry.img !== img) return;
          drawCardCanvas(entry.canvas, card, palette, img);
          entry.texture.needsUpdate = true;
          stage.invalidate();
        };
        img.src = card.image;
      }
      drawCardCanvas(entry.canvas, card, palette, entry.img);
    } else {
      entry.img = null;
      entry.imgSrc = null;
      drawCardCanvas(entry.canvas, card, palette, null);
    }
    entry.texture.needsUpdate = true;
  }

  function destroyCardEntry(entry) {
    entry.img = null;
    entry.texture.dispose();
    entry.faceMat.dispose();
    stage.free(entry.slot);
  }

  function update(model) {
    if (!model || !Array.isArray(model.cards)) return;

    const { changed: themeChanged } = readPalette();
    const cards = model.cards;
    const layout = computeLayout(cards.length);
    const nextLayoutKey = `${cards.length}|${layout.cols}|${layout.rows}`;

    if (nextLayoutKey !== layoutKey) {
      layoutKey = nextLayoutKey;
      clearTrayOwnGeos();
      rebuildTray(layout);

      const top = BASE_H + (layout.rows - 1) * STEP_H + 0.3; // la orilla de atrás: desde la cámara, las tarjetas de esa fila no la rebasan
      stage.frame({ width: layout.width, depth: layout.depth, height: top, tilt: innerHeight > innerWidth ? 44 : 50, y: top * 0.4 });
    }
    setPlate(model.plate, layout);

    const activeIds = new Set(cards.map((c) => c.id));
    for (const [id, entry] of cardsMap) {
      if (!activeIds.has(id)) {
        destroyCardEntry(entry);
        cardsMap.delete(id);
      }
    }

    cards.forEach((card, index) => {
      const targetSlot = layout.slots[index];
      const slotPos = new THREE.Vector3(targetSlot.x, targetSlot.y + HINGE_Y, targetSlot.z);
      let entry = cardsMap.get(card.id);
      const isNew = !entry;

      if (isNew) {
        entry = createCardEntry(card);
        cardsMap.set(card.id, entry);
      }

      syncCardVisual(entry, card, themeChanged);

      const targetQuat = card.out ? Q_DOWN : card.chosen ? Q_CHOSEN : Q_UP;
      const targetPivotPos = card.out ? POS_DOWN : card.chosen ? POS_CHOSEN : POS_REST;
      const targetScale = !card.out && card.chosen ? 1.05 : 1;

      entry.body.material = card.out ? bodyOutMat : bodyUpMat;
      entry.faceMat.color.copy(card.out ? palette.faceTintOut : palette.faceTintUp);
      entry.chosenMesh.visible = Boolean(card.chosen);

      if (!initialized || isNew) {
        entry.slot.position.copy(slotPos);
        entry.pivot.position.copy(targetPivotPos);
        entry.pivot.quaternion.copy(targetQuat);
        entry.pivot.scale.setScalar(targetScale);
      } else {
        if (entry.slot.position.distanceToSquared(slotPos) > 1e-5) {
          stage.tween(entry.slot, { position: slotPos }, { ms: 320 });
        }
        if (entry.out !== card.out || entry.chosen !== card.chosen) {
          const ms = entry.out !== card.out ? 340 : 220;
          const arc = entry.out && !card.out ? 0.08 : 0;
          stage.tween(entry.pivot, {
            position: targetPivotPos.clone(),
            quaternion: targetQuat.clone(),
            scale: targetScale,
          }, { ms, arc });
        }
      }

      entry.out = card.out;
      entry.chosen = card.chosen;

      const labelText = model.tool === 'mine'
        ? `Elegir ${card.name}`
        : model.tool === 'guess'
          ? `${card.chosen ? 'Quitar selección de' : 'Adivinar'} ${card.name}`
          : `${card.out ? 'Levantar' : 'Descartar'} ${card.name}`;

      stage.button(entry.pivot, {
        key: card.id,
        label: labelText,
        run: () => model.tap(card),
        disabled: !model.active,
      });
    });

    initialized = true;
    stage.invalidate();
  }

  let disposed = false;
  function dispose() {
    if (disposed) return;
    disposed = true;
    for (const entry of cardsMap.values()) destroyCardEntry(entry);
    cardsMap.clear();
    clearTrayOwnGeos();
    while (trayGroup.children.length) stage.free(trayGroup.children[0]);
    for (const geo of sharedGeos) geo.dispose();
    for (const mat of sharedMats) mat.dispose();
    root.removeFromParent();
  }

  return { update, dispose, scene: { dispose } };
}
