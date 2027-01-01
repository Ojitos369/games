// Vista 3D de Adivina quién: tablero escalonado con tarjetas abatibles hacia atrás.
import { THREE, slab } from './escena.js';

const JPEG = /^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/;

const CW = 1.66;
const CH = 2.08;
const CT = 0.14;
const HINGE_Y = 0.055;
const COL_GAP = 0.22;
const COL_STEP = CW + COL_GAP;
const ROW_STEP = 2.48;
const STEP_H = 0.56;
const BASE_H = 0.38;
const FRONT_LIP = 0.24;
const BACK_PAD = 2.28;
const TRAY_PAD_X = 0.44;
const TRAY_RIM = 0.16;

const UP_ROT = -0.22;
const CHOSEN_ROT = -0.10;
const DOWN_ROT = -1.46;

const Q_UP = new THREE.Quaternion().setFromEuler(new THREE.Euler(UP_ROT, 0, 0));
const Q_CHOSEN = new THREE.Quaternion().setFromEuler(new THREE.Euler(CHOSEN_ROT, 0, 0));
const Q_DOWN = new THREE.Quaternion().setFromEuler(new THREE.Euler(DOWN_ROT, 0, 0));

const POS_REST = new THREE.Vector3(0, 0, 0);
const POS_CHOSEN = new THREE.Vector3(0, 0.14, 0.08);

const TEX_W = 384;
const TEX_H = 480;

function gridFor(count) {
  let cols = 4;
  if (count <= 3) cols = Math.max(1, count);
  else if (count === 4) cols = 2;
  else if (count <= 6) cols = 3;
  else if (count <= 8) cols = 4;
  else if (count === 9) cols = 3;
  else if (count <= 16) cols = 4;
  else if (count <= 20) cols = 5;
  else cols = 6;
  const rows = Math.max(1, Math.ceil(count / cols));
  return { cols, rows };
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
  const bevel = 0.024;
  const shape = roundedRectShape(CW, CH, 0.16, 0);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: CT - bevel * 2,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelOffset: -bevel,
    bevelSegments: 2,
    curveSegments: 8,
  });
  geo.translate(0, HINGE_Y, -(CT / 2 - bevel));
  return geo;
}

function makeChosenFrameGeometry() {
  const pad = 0.09;
  const innerInset = 0.03;
  const outer = roundedRectShape(CW + pad * 2, CH + pad * 2, 0.22, -pad);
  const hole = roundedRectShape(CW - innerInset * 2, CH - innerInset * 2, 0.13, innerInset);
  outer.holes.push(hole);
  const depth = CT + 0.05;
  const bevel = 0.02;
  const geo = new THREE.ExtrudeGeometry(outer, {
    depth: depth - bevel * 2,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelOffset: -bevel,
    bevelSegments: 2,
    curveSegments: 8,
  });
  geo.translate(0, HINGE_Y, -(depth / 2 - bevel));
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

function fitName(ctx, name, maxWidth) {
  let size = 64;
  while (size > 34) {
    ctx.font = `700 ${size}px "Segoe UI Variable Text", system-ui, -apple-system, "Segoe UI", sans-serif`;
    if (ctx.measureText(name).width <= maxWidth) return { size, text: name };
    size -= 4;
  }
  ctx.font = `700 34px "Segoe UI Variable Text", system-ui, -apple-system, "Segoe UI", sans-serif`;
  let text = name;
  while (text.length > 2 && ctx.measureText(`${text}…`).width > maxWidth) text = text.slice(0, -1);
  return { size: 34, text: text === name ? name : `${text}…` };
}

function drawCardCanvas(canvas, card, palette, img) {
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, TEX_W, TEX_H);

  // Fondo de tarjeta con esquinas redondeadas
  roundRectPath(ctx, 0, 0, TEX_W, TEX_H, 28);
  ctx.fillStyle = palette.surfaceHex;
  ctx.fill();

  // Marco cuadrado para foto o emoji
  const pad = 20;
  const box = TEX_W - pad * 2;
  ctx.save();
  roundRectPath(ctx, pad, pad, box, box, 24);
  ctx.clip();

  ctx.fillStyle = palette.portraitHex;
  ctx.fillRect(pad, pad, box, box);

  if (img && img.complete && img.naturalWidth > 0) {
    const scale = Math.max(box / img.naturalWidth, box / img.naturalHeight);
    const dw = img.naturalWidth * scale;
    const dh = img.naturalHeight * scale;
    ctx.drawImage(img, pad + (box - dw) / 2, pad + (box - dh) / 2, dw, dh);
  } else if (!JPEG.test(card.image)) {
    const grad = ctx.createRadialGradient(TEX_W / 2, pad + box * 0.48, 12, TEX_W / 2, pad + box * 0.48, box * 0.56);
    grad.addColorStop(0, palette.portraitGlow);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(pad, pad, box, box);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '210px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", system-ui, sans-serif';
    ctx.fillText(card.image, TEX_W / 2, pad + box / 2 + 10);
  }
  ctx.restore();

  // Borde sutil del cuadro de imagen
  roundRectPath(ctx, pad + 1.5, pad + 1.5, box - 3, box - 3, 23);
  ctx.strokeStyle = palette.borderStroke;
  ctx.lineWidth = 3;
  ctx.stroke();

  // Nombre legible
  const { text } = fitName(ctx, card.name, box);
  ctx.fillStyle = palette.inkHex;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, TEX_W / 2, pad + box + (TEX_H - (pad + box)) / 2 + 2);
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
  const faceGeo = new THREE.PlaneGeometry(CW - 0.14, CH - 0.14);
  const hingePinGeo = new THREE.CylinderGeometry(0.055, 0.055, CW * 0.62, 12);
  hingePinGeo.rotateZ(Math.PI / 2);
  const wellGeo = new THREE.BoxGeometry(CW * 0.94, 0.024, CH - 0.08);
  const lugGeo = new THREE.CylinderGeometry(0.072, 0.08, 0.13, 12);
  lugGeo.rotateZ(Math.PI / 2);

  // Materiales compartidos
  const trayBaseMat = stage.material(0x9a7014, { roughness: 0.72 });
  const trayStepMat = stage.material(0xb4841c, { roughness: 0.68 });
  const wellMat = stage.material(0x6d4e0c, { roughness: 0.85 });
  const hingeMat = stage.material(0x7d5a10, { roughness: 0.62 });
  const bodyUpMat = stage.material(0xffffff, { roughness: 0.48 });
  const bodyOutMat = stage.material(0x9ea5a2, { roughness: 0.78 });
  const chosenMat = stage.material(0x0b6e52, { roughness: 0.35, emissive: new THREE.Color(0x0b6e52), emissiveIntensity: 0.25 });

  const sharedGeos = [cardBodyGeo, chosenFrameGeo, faceGeo, hingePinGeo, wellGeo, lugGeo];
  const sharedMats = [trayBaseMat, trayStepMat, wellMat, hingeMat, bodyUpMat, bodyOutMat, chosenMat];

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
    const line = stage.css('--line');
    const dark = (surface.r * 0.299 + surface.g * 0.587 + surface.b * 0.114) < 0.35;

    const sig = `${surface.getHexString()}|${ink.getHexString()}|${accent.getHexString()}|${ga.getHexString()}`;
    if (sig === themeKey && palette) return { changed: false, palette };
    themeKey = sig;

    const trayBase = dark ? ga.clone().lerp(bg, 0.58) : ga.clone().lerp(ink, 0.14);
    const trayStep = dark ? ga.clone().lerp(bg, 0.48) : ga.clone().lerp(gc, 0.22);
    const wellCol = dark ? trayBase.clone().lerp(bg, 0.55) : trayBase.clone().lerp(ink, 0.28);
    const hingeCol = dark ? gc.clone().lerp(bg, 0.5) : trayBase.clone().lerp(ink, 0.36);
    const bodyUp = dark ? surface.clone().lerp(new THREE.Color(0xffffff), 0.08) : surface.clone();
    const bodyOut = dark ? surface.clone().lerp(bg, 0.45) : surface.clone().lerp(line, 0.65);

    trayBaseMat.color.copy(trayBase);
    trayStepMat.color.copy(trayStep);
    wellMat.color.copy(wellCol);
    hingeMat.color.copy(hingeCol);
    bodyUpMat.color.copy(bodyUp);
    bodyOutMat.color.copy(bodyOut);
    chosenMat.color.copy(accent);
    chosenMat.emissive.copy(accent);
    chosenMat.emissiveIntensity = dark ? 0.38 : 0.24;

    const portraitCol = dark ? gb.clone().lerp(bg, 0.22) : gb.clone();
    const faceTintOut = dark ? new THREE.Color(0x5d6562) : new THREE.Color(0x959c99);

    palette = {
      dark,
      surfaceHex: `#${surface.getHexString()}`,
      inkHex: `#${ink.getHexString()}`,
      portraitHex: `#${portraitCol.getHexString()}`,
      portraitGlow: dark ? 'rgba(255,250,235,0.22)' : 'rgba(255,255,255,0.45)',
      borderStroke: dark ? 'rgba(255,255,255,0.14)' : 'rgba(18,26,23,0.10)',
      faceTintOut,
      faceTintUp: new THREE.Color(0xffffff),
    };
    return { changed: true, palette };
  }

  function computeLayout(count) {
    const { cols, rows } = gridFor(count);
    const gridW = (cols - 1) * COL_STEP + CW;
    const width = gridW + TRAY_PAD_X * 2;
    const depth = (rows - 1) * ROW_STEP + BACK_PAD + FRONT_LIP + TRAY_RIM * 2;
    const height = BASE_H + (rows - 1) * STEP_H + HINGE_Y + CH + 0.14;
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

    return { cols, rows, width, depth, height, zBackEdge, zHingeRow0, slots };
  }

  function rebuildTray(layout) {
    while (trayGroup.children.length) stage.free(trayGroup.children[0]);

    const { rows, width, depth, zBackEdge, zHingeRow0, slots } = layout;

    // Base principal del tablero
    const baseGeo = slab(width, BASE_H, depth, 0.36);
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
      const stepGeo = slab(innerW, STEP_H, terraceDepth, 0.24);
      const stepMesh = new THREE.Mesh(stepGeo, r % 2 === 0 ? trayStepMat : trayBaseMat);
      stepMesh.position.set(0, BASE_H + (rows - 2 - r) * STEP_H, innerBackZ + terraceDepth / 2);
      stepMesh.receiveShadow = true;
      stepMesh.castShadow = true;
      stepMesh.userData.shared = true;
      stepMesh.userData.ownGeo = stepGeo;
      trayGroup.add(stepMesh);
    }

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
    slots.forEach((s, idx) => {
      dummy.position.set(s.x, s.y + 0.008, s.z - CH * 0.50);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      wells.setMatrixAt(idx, dummy.matrix);

      for (let side = 0; side < 2; side++) {
        const sx = s.x + (side === 0 ? -1 : 1) * (CW * 0.37);
        dummy.position.set(sx, s.y + HINGE_Y, s.z);
        dummy.updateMatrix();
        lugs.setMatrixAt(idx * 2 + side, dummy.matrix);
      }
    });
    wells.instanceMatrix.needsUpdate = true;
    lugs.instanceMatrix.needsUpdate = true;
    trayGroup.add(wells, lugs);
  }

  function clearTrayOwnGeos() {
    for (const child of trayGroup.children) {
      if (child.userData.ownGeo) {
        child.userData.ownGeo.dispose();
        child.userData.ownGeo = null;
      }
    }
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
    hinge.position.set(0, HINGE_Y, 0);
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
      roughness: 0.55,
      metalness: 0,
    });
    const face = new THREE.Mesh(faceGeo, faceMat);
    face.position.set(0, HINGE_Y + CH / 2, CT / 2 + 0.005);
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

    if (JPEG.test(card.image)) {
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

      const tilt = cards.length > 12 ? 56 : 53;
      const rad = THREE.MathUtils.degToRad(tilt);
      const projW = layout.width * 1.04;
      const projH = layout.depth * Math.sin(rad) + layout.height * Math.cos(rad);
      const aspect = THREE.MathUtils.clamp(projW / Math.max(1, projH), 0.85, 1.42);

      stage.frame({
        width: layout.width * 1.03,
        depth: layout.depth * 1.03,
        height: layout.height,
        tilt,
        y: layout.height * 0.42,
        aspect,
      });
    }

    const activeIds = new Set(cards.map((c) => c.id));
    for (const [id, entry] of cardsMap) {
      if (!activeIds.has(id)) {
        destroyCardEntry(entry);
        cardsMap.delete(id);
      }
    }

    cards.forEach((card, index) => {
      const targetSlot = layout.slots[index];
      const slotPos = new THREE.Vector3(targetSlot.x, targetSlot.y, targetSlot.z);
      let entry = cardsMap.get(card.id);
      const isNew = !entry;

      if (isNew) {
        entry = createCardEntry(card);
        cardsMap.set(card.id, entry);
      }

      syncCardVisual(entry, card, themeChanged);

      const targetQuat = card.out ? Q_DOWN : card.chosen ? Q_CHOSEN : Q_UP;
      const targetPivotPos = !card.out && card.chosen ? POS_CHOSEN : POS_REST;
      const targetScale = !card.out && card.chosen ? 1.04 : 1;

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
          const arc = entry.out && !card.out ? 0.06 : 0;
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
