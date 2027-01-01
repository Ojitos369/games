// Vista 3D de Memorama: cartas con volumen que giran al abrirse y se retiran.
import { THREE, slab, canvasTexture } from './escena.js';
import { isPicture } from '../mazos-guardados.js';

const TILE_S = 1.94;
const TILE_H = 0.14;
const TILE_R = 0.3;
const BOARD_H = 0.22;

// Mismas figuras y colores exactos que pairs.js en 2D
const SHAPES = {
  A: ['#c93648', 'circle'],
  B: ['#2f62c9', 'rect'],
  C: ['#b87a05', 'm12 2 3 6.5 7 .8-5.2 4.8 1.4 7L12 17.6 5.8 21l1.4-7L2 9.3l7-.8z'],
  D: ['#2f7d43', 'M12 3 22 20H2z'],
  E: ['#7a45b5', 'm12 2 9 10-9 10-9-10z'],
  F: ['#b02f6b', 'M12 21C5 16 2 12.5 2 8.5A5 5 0 0 1 12 6a5 5 0 0 1 10 2.5c0 4-3 7.5-10 12.5z'],
  G: ['#0f7386', 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z'],
  H: ['#5b5470', 'M17 3a9.5 9.5 0 1 0 4 13A8 8 0 0 1 17 3z'],
};

const OPEN_QUAT = new THREE.Quaternion();
const CLOSED_QUAT = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI);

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

function faceTexture(value, surfaceHex, lineHex, found) {
  const key = `pairs-f|${value || 'blank'}|${surfaceHex}|${lineHex}|${found ? 1 : 0}`;
  return canvasTexture(key, 256, 256, (ctx, w, h) => {
    ctx.fillStyle = surfaceHex;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = lineHex;
    ctx.lineWidth = 8;
    strokeRoundRect(ctx, 7, 7, w - 14, h - 14, 34);
    ctx.stroke();

    const spec = SHAPES[value];
    if (!spec) {
      if (!value) return;
      ctx.globalAlpha = found ? 0.45 : 1;
      ctx.font = '144px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(value, w / 2, h / 2, w * 0.82);
      return;
    }
    const [fill, shape] = spec;
    ctx.save();
    if (found) ctx.globalAlpha = 0.45;
    ctx.fillStyle = fill;
    // Escala el viewBox 0..24 al 58% centrado de la carta (como .pair svg en 2D)
    const size = w * 0.6;
    const pad = (w - size) / 2;
    ctx.translate(pad, pad);
    ctx.scale(size / 24, size / 24);
    if (shape === 'circle') {
      ctx.beginPath();
      ctx.arc(12, 12, 9, 0, Math.PI * 2);
      ctx.fill();
    } else if (shape === 'rect') {
      strokeRoundRect(ctx, 4, 4, 16, 16, 3);
      ctx.fill();
    } else {
      ctx.fill(new Path2D(shape));
    }
    ctx.restore();
  });
}

/** Texto en una o varias líneas que cabe en maxW × maxH; fija ctx.font. */
function fitText(ctx, text, maxW, maxH) {
  for (let size = 60; ; size -= 2) {
    ctx.font = `800 ${size}px system-ui, sans-serif`;
    const lines = [];
    for (const word of text.split(' ')) {
      const last = lines.length - 1;
      if (last >= 0 && ctx.measureText(`${lines[last]} ${word}`).width <= maxW) lines[last] += ` ${word}`;
      else lines.push(word);
    }
    if (size <= 12 || (lines.length * size * 1.15 <= maxH && lines.every((line) => ctx.measureText(line).width <= maxW))) return { size, lines };
  }
}

/** Carta del catálogo: foto o emoji centrados y nombre abajo; sin imagen, el nombre ocupa la carta. */
function drawCatalog(canvas, card, { surfaceHex, lineHex, inkHex }, found, img) {
  const ctx = canvas.getContext('2d'); const w = canvas.width;
  ctx.globalAlpha = 1; ctx.fillStyle = surfaceHex; ctx.fillRect(0, 0, w, w); // se pinta otra vez al llegar la imagen
  ctx.strokeStyle = lineHex; ctx.lineWidth = 8; strokeRoundRect(ctx, 7, 7, w - 14, w - 14, 34); ctx.stroke();
  ctx.globalAlpha = found ? 0.45 : 1; ctx.fillStyle = inkHex; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  if (!card.image) {
    const { size, lines } = fitText(ctx, card.name, w - 40, w - 48);
    lines.forEach((line, i) => ctx.fillText(line, w / 2, w / 2 + (i - (lines.length - 1) / 2) * size * 1.15, w - 40));
    return;
  }
  const box = w * 0.6; const top = w * 0.08;
  if (img) {
    const scale = Math.max(box / img.naturalWidth, box / img.naturalHeight);
    ctx.save(); strokeRoundRect(ctx, (w - box) / 2, top, box, box, 26); ctx.clip();
    ctx.drawImage(img, (w - img.naturalWidth * scale) / 2, top + (box - img.naturalHeight * scale) / 2, img.naturalWidth * scale, img.naturalHeight * scale);
    ctx.restore();
  } else if (!isPicture(card.image)) {
    ctx.font = `${box * 0.8}px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif`;
    ctx.fillText(card.image, w / 2, top + box / 2);
  }
  const { size, lines } = fitText(ctx, card.name, w - 40, w * 0.2);
  lines.forEach((line, i) => ctx.fillText(line, w / 2, w * 0.84 + (i - (lines.length - 1) / 2) * size * 1.15, w - 40));
}

function backTexture(accentHex) {
  const key = `pairs-b|${accentHex}`;
  return canvasTexture(key, 256, 256, (ctx, w, h) => {
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(255,255,255,0.24)';
    ctx.lineWidth = 7;
    strokeRoundRect(ctx, 18, 18, w - 36, h - 36, 28);
    ctx.stroke();
  });
}

export function create(stage) {
  let board;
  return {
    update(model) { board ??= build(stage, model); board.update(model); },
    dispose() { board?.dispose(); },
  };
}

function build(stage, { spots, width, depth }) {
  const boardWidth = width * TILE_S + 0.88;
  const boardDepth = depth * TILE_S + 0.88;
  function slotPosition(index) {
    const [x, z] = spots[index];
    return new THREE.Vector3(x * TILE_S, BOARD_H + TILE_H / 2 + 0.024, z * TILE_S);
  }
  const root = new THREE.Group();
  stage.scene.add(root);

  // Geometrías compartidas
  const tileBodyGeo = slab(TILE_S, TILE_H, TILE_S, TILE_R).translate(0, -TILE_H / 2, 0);
  const topFaceGeo = roundedPlane(TILE_S - 0.04, TILE_S - 0.04, TILE_R - 0.02, false).translate(0, TILE_H / 2 + 0.012, 0);
  const botFaceGeo = roundedPlane(TILE_S - 0.04, TILE_S - 0.04, TILE_R - 0.02, true).translate(0, -TILE_H / 2 - 0.012, 0);
  const wellGeo = roundedPlane(TILE_S - 0.04, TILE_S - 0.04, TILE_R - 0.02, false);

  // Materiales compartidos
  const boardMat = stage.material(0xffffff, { roughness: 0.88 });
  const wellMat = stage.material(0x000000, { roughness: 0.92, transparent: true, opacity: 0.1 });
  const tileEdgeMat = stage.material(0xeeeeee, { roughness: 0.72 });
  const backMat = new THREE.MeshStandardMaterial({ color: 0xd0d0d0, roughness: 0.78, metalness: 0 });
  const faceMats = new Map();

  // Tablero base + huecos en un solo InstancedMesh
  const boardMesh = new THREE.Mesh(slab(boardWidth, BOARD_H, boardDepth, 0.68), boardMat);
  boardMesh.receiveShadow = true;
  root.add(boardMesh);

  const wells = new THREE.InstancedMesh(wellGeo, wellMat, spots.length);
  wells.receiveShadow = true;
  const dummy = new THREE.Object3D();
  for (let i = 0; i < spots.length; i += 1) {
    const pos = slotPosition(i);
    dummy.position.set(pos.x, BOARD_H + 0.004, pos.z);
    dummy.updateMatrix();
    wells.setMatrixAt(i, dummy.matrix);
  }
  wells.instanceMatrix.needsUpdate = true;
  root.add(wells);

  const anchor = new THREE.Object3D();
  root.add(anchor);

  // Map index -> { group, top, lastValue, open, found }
  const tiles = new Map();
  let lastDeal = null;
  let initialized = false;
  let disposed = false;
  let deck = null; // catálogo de la mesa: los valores '#i' apuntan a deck[i]

  let surfaceHex = '#ffffff';
  let lineHex = '#d9dfdc';
  let accentHex = '#b02f6b';
  let inkHex = '#121a17';

  function getFaceMaterial(value, found) {
    if (deck && /^#\d+$/.test(value) && deck[Number(value.slice(1))]) return catalogMaterial(value, found);
    const key = `${value || 'blank'}|${surfaceHex}|${lineHex}|${found ? 1 : 0}`;
    if (!faceMats.has(key)) {
      faceMats.set(key, new THREE.MeshStandardMaterial({
        map: faceTexture(value, surfaceHex, lineHex, found),
        color: 0xdcdcdc,
        roughness: 0.78,
        metalness: 0,
      }));
    }
    return faceMats.get(key);
  }

  // Cartas del catálogo: textura propia (foto incluida, sin la caché global). La clave usa el valor '#i', que es
  // único dentro de un reparto; cada reparto libera lo anterior en purgeCatalog.
  function catalogMaterial(value, found) {
    const key = `${value}|${surfaceHex}|${lineHex}|${inkHex}|${found ? 1 : 0}`;
    if (!faceMats.has(key)) {
      const card = deck[Number(value.slice(1))];
      const canvas = document.createElement('canvas'); canvas.width = canvas.height = 256;
      const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4;
      const mat = new THREE.MeshStandardMaterial({ map: texture, color: 0xdcdcdc, roughness: 0.78, metalness: 0 });
      mat.userData.own = true;
      const tones = { surfaceHex, lineHex, inkHex };
      const paint = (img) => { drawCatalog(canvas, card, tones, found, img); texture.needsUpdate = true; };
      paint(null); faceMats.set(key, mat);
      if (isPicture(card.image)) {
        const img = new Image();
        img.onload = () => { if (!disposed && faceMats.get(key) === mat) { paint(img); stage.invalidate(); } };
        img.src = card.image;
      }
    }
    return faceMats.get(key);
  }

  function purgeCatalog() {
    for (const [key, mat] of faceMats) if (mat.userData.own) { mat.map.dispose(); mat.dispose(); faceMats.delete(key); }
  }

  function applyTheme() {
    const surface = stage.css('--surface');
    const felt = stage.css('--felt');
    const line = stage.css('--line');
    const accent = stage.css('--ga');
    const dark = surface.r * 0.299 + surface.g * 0.587 + surface.b * 0.114 < 0.35;

    surfaceHex = `#${surface.getHexString()}`;
    lineHex = `#${line.getHexString()}`;
    accentHex = `#${accent.getHexString()}`;
    inkHex = `#${stage.css('--ink').getHexString()}`;

    boardMat.color.copy(surface).lerp(felt, dark ? 0.24 : 0.18);
    wellMat.color.setHex(0x000000);
    wellMat.opacity = dark ? 0.28 : 0.08;
    tileEdgeMat.color.copy(surface).lerp(line, 0.38);

    const bTex = backTexture(accentHex);
    if (backMat.map !== bTex) {
      backMat.map = bTex;
      backMat.needsUpdate = true;
    }
  }

  function createTile(index, value, found) {
    const group = new THREE.Group();
    const body = new THREE.Mesh(tileBodyGeo, tileEdgeMat);
    body.castShadow = true;
    body.receiveShadow = true;
    body.userData.shared = true;
    const top = new THREE.Mesh(topFaceGeo, getFaceMaterial(value, found));
    top.receiveShadow = true;
    top.userData.shared = true;
    const bot = new THREE.Mesh(botFaceGeo, backMat);
    bot.receiveShadow = true;
    bot.userData.shared = true;
    group.add(body, top, bot);
    root.add(group);
    return { group, top, lastValue: value, open: Boolean(value), found: Boolean(found) };
  }

  function update(model) {
    if (disposed || !model) return;
    applyTheme();
    deck = model.deck ?? null;
    stage.frame({ width: boardWidth + 0.35, depth: boardDepth + 0.35, height: 1.35, tilt: 58, aspect: boardWidth / boardDepth });

    const reset = !initialized || lastDeal !== model.deal;
    if (reset) {
      for (const entry of tiles.values()) stage.free(entry.group);
      tiles.clear();
      purgeCatalog();
    }

    for (const card of model.cards) {
      const existing = tiles.get(card.index);
      const isUp = Boolean(card.value);
      const basePos = slotPosition(card.index);

      if (card.removed) {
        if (existing) {
          tiles.delete(card.index);
          if (reset) {
            stage.free(existing.group);
          } else {
            const away = new THREE.Vector3(basePos.x * 1.15, BOARD_H + 1.8, basePos.z - 2.6);
            const spin = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.6, 0.5, Math.PI * 0.75));
            stage.tween(existing.group, { position: away, quaternion: spin, scale: 0.01 }, {
              ms: 420,
              arc: 1.1,
              done: () => stage.free(existing.group),
            });
          }
        }
        stage.button(anchor, { key: `c${card.index}`, label: card.label, run: () => {}, disabled: true });
        continue;
      }

      let entry = existing;
      if (!entry) {
        entry = createTile(card.index, card.value, card.found);
        tiles.set(card.index, entry);
        entry.group.position.copy(basePos);
        if (card.found) entry.group.position.y -= 0.025;
        entry.group.quaternion.copy(isUp ? OPEN_QUAT : CLOSED_QUAT);
        entry.group.scale.setScalar(card.found ? 0.9 : 1);
      } else {
        // Conserva la figura visible mientras la carta gira de abierta a boca abajo
        if (card.value) entry.lastValue = card.value;
        entry.top.material = getFaceMaterial(card.value || entry.lastValue, card.found);

        const targetPos = basePos.clone();
        if (card.found) targetPos.y -= 0.025;
        const targetQuat = isUp ? OPEN_QUAT : CLOSED_QUAT;
        const targetScale = card.found ? 0.9 : 1;

        const flipped = entry.open !== isUp;
        const becameFound = !entry.found && card.found;
        if (flipped) {
          stage.tween(entry.group, { position: targetPos, quaternion: targetQuat, scale: targetScale }, {
            ms: isUp ? 390 : 350,
            arc: isUp ? 1.18 : 0.95,
          });
        } else if (becameFound) {
          stage.tween(entry.group, { position: targetPos, quaternion: targetQuat, scale: targetScale }, {
            ms: 340,
            arc: 0.55,
          });
        } else if (entry.found !== card.found) {
          stage.tween(entry.group, { position: targetPos, quaternion: targetQuat, scale: targetScale }, { ms: 260 });
        }
        entry.open = isUp;
        entry.found = card.found;
      }

      stage.button(entry.group, {
        key: `c${card.index}`,
        label: card.label,
        run: () => model.pick(card.index),
        disabled: card.disabled,
      });
    }

    initialized = true;
    lastDeal = model.deal;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    for (const entry of tiles.values()) stage.free(entry.group);
    tiles.clear();
    tileBodyGeo.dispose();
    topFaceGeo.dispose();
    botFaceGeo.dispose();
    wellGeo.dispose();
    tileEdgeMat.dispose();
    backMat.dispose();
    for (const mat of faceMats.values()) { if (mat.userData.own) mat.map.dispose(); mat.dispose(); }
    faceMats.clear();
  }

  return { update, dispose, scene: { dispose } };
}
