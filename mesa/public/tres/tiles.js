// Vista 3D de la mesa de Rummi: fichas gruesas de color con número blanco grande, filas autoacomodables (1 a 40 grupos),
// huecos + para añadir o crear jugada y ficha elegida levantada.
import { THREE, slab, canvasTexture } from './escena.js';
import { colorOf } from '../colores.js';
import { inkOn } from '../ui.js';

const TILE_W = 0.94;
const TILE_D = 1.24;
const TILE_H = 0.28;
const TILE_GAP = 0.08;
const TILE_STEP = TILE_W + TILE_GAP;

const TRAY_H = 0.08;
const TRAY_PAD_X = 0.18;
const TRAY_PAD_Z = 0.16;
const GROUP_D = TILE_D + TRAY_PAD_Z * 2;
const GAP_X = 0.5;
const GAP_Z = 0.42;
const ROW_STEP = GROUP_D + GAP_Z;
const NEW_W = 2.04;

const TABLE_H = 0.34;
const TRAY_Y = TABLE_H;
const TILE_Y = TABLE_H + TRAY_H;
const LIFT_Y = 0.36;
const TILT_DEG = 58;

const TILE_COLORS = ['amarillo', 'rojo', 'verde', 'azul'];

/** Dibuja una estrella de 5 puntas para el comodín. */
function drawStar(ctx, cx, cy, outerR, innerR) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
}

/** Textura nítida de número grande, en la tinta que se lee sobre su color, o estrella en el comodín. */
const inkFor = (tile) => (tile.joker ? '#ffffff' : inkOn(colorOf(tile.color)));
function tileFaceTexture(tile) {
  const ink = inkFor(tile); const key = `rummi-face-${tile.joker ? 'joker' : tile.number}-${ink}`;
  return canvasTexture(key, 192, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    if (tile.joker) {
      ctx.fillStyle = ink;
      drawStar(ctx, w / 2, h / 2, 68, 30);
      return;
    }
    const text = String(tile.number);
    const fontSize = text.length > 1 ? 128 : 156;
    ctx.font = `900 ${fontSize}px system-ui, -apple-system, "Segoe UI", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = ink === '#ffffff' ? 'rgba(0, 0, 0, 0.28)' : 'transparent';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 4;
    ctx.fillStyle = ink;
    ctx.fillText(text, w / 2, h / 2 - (text === '6' || text === '9' ? 8 : 2));
    // Pequeña marca bajo el 6 y el 9 para distinguirlos aunque el jugador gire la mesa
    if (text === '6' || text === '9') {
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;
      ctx.beginPath();
      ctx.roundRect(w / 2 - 22, h - 42, 44, 11, 5.5);
      ctx.fill();
    }
  });
}

/** Textura del hueco + (añadir a jugada o nueva jugada). */
function plusSlotTexture(accentHex, wide) {
  const key = `rummi-plus-${accentHex}-${wide ? 'w' : 'n'}`;
  const w = wide ? 320 : 192;
  const h = 256;
  return canvasTexture(key, w, h, (ctx) => {
    ctx.clearRect(0, 0, w, h);
    const pad = 16;
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 10;
    ctx.setLineDash([20, 14]);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.roundRect(pad, pad, w - pad * 2, h - pad * 2, 26);
    ctx.stroke();

    ctx.setLineDash([]);
    ctx.lineWidth = 22;
    const arm = 42;
    ctx.beginPath();
    ctx.moveTo(w / 2 - arm, h / 2);
    ctx.lineTo(w / 2 + arm, h / 2);
    ctx.moveTo(w / 2, h / 2 - arm);
    ctx.lineTo(w / 2, h / 2 + arm);
    ctx.stroke();
  });
}

/** Empaqueta ítems (grupos y botón + nuevo) en filas centradas buscando proporción equilibrada para 1..40 grupos. */
function packRows(items) {
  if (!items.length) return { rows: [], contentW: 0, contentD: 0 };

  const maxW = Math.max(...items.map((item) => item.width));
  const sumW = items.reduce((acc, item) => acc + item.width, 0) + GAP_X * Math.max(0, items.length - 1);
  const sinTilt = Math.sin(THREE.MathUtils.degToRad(TILT_DEG));
  const targetRatio = items.length > 14 ? 1.18 : 1.55;

  const wrap = (limit) => {
    const rows = [];
    let row = [];
    let width = 0;
    for (const item of items) {
      const next = row.length ? width + GAP_X + item.width : item.width;
      if (row.length && next > limit) {
        rows.push({ items: row, width });
        row = [item];
        width = item.width;
      } else {
        row.push(item);
        width = next;
      }
    }
    if (row.length) rows.push({ items: row, width });
    return rows;
  };

  let best = null;
  let bestScore = Infinity;
  const maxTry = Math.min(items.length, 14);
  const tried = new Set();

  for (let targetRows = 1; targetRows <= maxTry; targetRows++) {
    const limit = Math.max(maxW, (sumW / targetRows) * 1.12);
    const key = Math.round(limit * 10);
    if (tried.has(key)) continue;
    tried.add(key);

    const rows = wrap(limit);
    const contentW = Math.max(...rows.map((r) => r.width));
    const contentD = rows.length * GROUP_D + Math.max(0, rows.length - 1) * GAP_Z;
    const framedW = Math.max(7.6, contentW + 1.4);
    const framedD = Math.max(4.4, contentD + 1.3);
    const projRatio = framedW / Math.max(1, framedD * sinTilt);
    const ratioPenalty = Math.abs(Math.log(projRatio / targetRatio));
    // Evalúa aprovechamiento real de las filas (evita apilar 1 grupo por fila con mucho vacío lateral)
    const avgFill = rows.reduce((acc, r) => acc + r.width, 0) / (rows.length * Math.max(contentW, 7.6 - 1.4));
    const wastePenalty = (1 - Math.min(1, avgFill)) * 0.9;
    const lastFill = rows.length > 1 ? rows[rows.length - 1].width / contentW : 1;
    const orphanPenalty = rows.length > 1 && lastFill < 0.3 ? 0.25 : 0;
    const score = ratioPenalty + wastePenalty + orphanPenalty;
    if (score < bestScore) {
      bestScore = score;
      best = { rows, contentW, contentD };
    }
  }
  return best;
}

export function create(stage) {
  const root = new THREE.Group();
  stage.scene.add(root);

  // Geometrías compartidas
  const tileGeo = slab(TILE_W, TILE_H, TILE_D, 0.13);
  const faceGeo = new THREE.PlaneGeometry(TILE_W * 0.86, TILE_D * 0.86).rotateX(-Math.PI / 2);
  const haloGeo = slab(TILE_W + 0.14, 0.075, TILE_D + 0.14, 0.17);
  const addPadGeo = slab(TILE_W * 0.94, 0.12, TILE_D * 0.94, 0.13);
  const addIconGeo = new THREE.PlaneGeometry(TILE_W * 0.86, TILE_D * 0.86).rotateX(-Math.PI / 2);
  const newPadGeo = slab(NEW_W - 0.14, 0.14, TILE_D * 1.02, 0.17);
  const newIconGeo = new THREE.PlaneGeometry((NEW_W - 0.24) * 0.92, TILE_D * 0.92).rotateX(-Math.PI / 2);

  // Materiales compartidos
  const tableMat = stage.material(0xd7e3dd, { roughness: 0.82 });
  const trayMat = stage.material(0xc5d4cc, { roughness: 0.76 });
  const haloMat = stage.material(0xf2b632, { roughness: 0.35, emissive: new THREE.Color(0xf2b632), emissiveIntensity: 0.22 });
  const slotPadMat = stage.material(0xdcefe7, { roughness: 0.62, transparent: true, opacity: 0.92 });
  const addIconMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false });
  const newIconMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false });

  const tileBodyMats = Object.fromEntries(
    [...TILE_COLORS.map((name) => [name, colorOf(name)]), ['joker', '#20242b']].map(([name, hex]) => [name, stage.material(hex, { roughness: 0.44, metalness: 0.03 })]),
  );
  const faceMats = new Map();

  function faceMaterialFor(tile) {
    const key = `${tile.joker ? 'joker' : tile.number}-${inkFor(tile)}`;
    if (!faceMats.has(key)) {
      faceMats.set(key, new THREE.MeshBasicMaterial({ map: tileFaceTexture(tile), transparent: true, depthWrite: false }));
    }
    return faceMats.get(key);
  }

  // Mesa base (se reconstruye solo cuando cambia el tamaño encuadrado)
  let tableW = 9.4;
  let tableD = 5.6;
  const tableMesh = new THREE.Mesh(slab(tableW, TABLE_H, tableD, 0.6), tableMat);
  tableMesh.userData.shared = true;
  tableMesh.receiveShadow = true;
  tableMesh.castShadow = true;
  root.add(tableMesh);

  // Marco sutil de mesa vacía (visible únicamente cuando no hay grupos ni botón +)
  const emptyFrameMat = new THREE.MeshBasicMaterial({ color: 0x0b6e52, transparent: true, opacity: 0.16, depthWrite: false });
  const emptyFrame = new THREE.Mesh(new THREE.RingGeometry(1.5, 1.62, 48).rotateX(-Math.PI / 2), emptyFrameMat);
  emptyFrame.userData.shared = true;
  emptyFrame.position.y = TABLE_H + 0.005;
  emptyFrame.visible = false;
  root.add(emptyFrame);

  // Mapas persistentes: id -> objeto 3D
  const tileObjects = new Map();
  const trayObjects = new Map();
  const slotObjects = new Map();

  const flatQuat = new THREE.Quaternion();
  const pickedQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.18, 0, 0));
  const darkTint = new THREE.Color(0x0b100e);
  const goldTint = new THREE.Color(0xf2b632);
  const lightLift = new THREE.Color(0xffffff);

  let first = true;
  let disposed = false;

  function applyTheme() {
    const bg = stage.css('--bg');
    const felt = stage.css('--felt');
    const surface = stage.css('--surface');
    const raised = stage.css('--raised');
    const line = stage.css('--line');
    const accent = stage.css('--accent');
    const soft = stage.css('--soft');
    const hsl = {};
    bg.getHSL(hsl);
    const dark = hsl.l < 0.5;

    if (dark) {
      tableMat.color.copy(felt).lerp(surface, 0.42);
      trayMat.color.copy(raised).lerp(lightLift, 0.04);
      slotPadMat.color.copy(soft).lerp(accent, 0.16);
      haloMat.color.copy(goldTint);
      haloMat.emissive.copy(goldTint);
      haloMat.emissiveIntensity = 0.28;
    } else {
      tableMat.color.copy(felt).lerp(darkTint, 0.1);
      trayMat.color.copy(felt).lerp(darkTint, 0.2);
      slotPadMat.color.copy(soft).lerp(surface, 0.15);
      haloMat.color.copy(goldTint);
      haloMat.emissive.copy(goldTint);
      haloMat.emissiveIntensity = 0.2;
    }

    const accentHex = `#${accent.getHexString()}`;
    addIconMat.map = plusSlotTexture(accentHex, false);
    addIconMat.needsUpdate = true;
    newIconMat.map = plusSlotTexture(accentHex, true);
    newIconMat.needsUpdate = true;
    emptyFrameMat.color.copy(accent);
  }

  function resizeTable(nextW, nextD) {
    if (Math.abs(nextW - tableW) < 0.08 && Math.abs(nextD - tableD) < 0.08) return;
    tableW = nextW;
    tableD = nextD;
    tableMesh.geometry.dispose();
    tableMesh.geometry = slab(tableW, TABLE_H, tableD, 0.6);
  }

  function createTileObject(tile) {
    const group = new THREE.Group();
    const colorKey = tile.joker ? 'joker' : tile.color;

    const body = new THREE.Mesh(tileGeo, tileBodyMats[colorKey]);
    body.userData.shared = true;
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    const face = new THREE.Mesh(faceGeo, faceMaterialFor(tile));
    face.userData.shared = true;
    face.position.y = TILE_H + 0.004;
    group.add(face);

    const halo = new THREE.Mesh(haloGeo, haloMat);
    halo.userData.shared = true;
    halo.position.y = 0.025;
    halo.visible = false;
    group.add(halo);

    group.userData.halo = halo;
    return group;
  }

  function createSlotObject(wide) {
    const group = new THREE.Group();
    const pad = new THREE.Mesh(wide ? newPadGeo : addPadGeo, slotPadMat);
    pad.userData.shared = true;
    pad.receiveShadow = true;
    group.add(pad);

    const icon = new THREE.Mesh(wide ? newIconGeo : addIconGeo, wide ? newIconMat : addIconMat);
    icon.userData.shared = true;
    icon.position.y = (wide ? 0.14 : 0.12) + 0.004;
    group.add(icon);
    return group;
  }

  function moveOrPlace(obj, pos, { quat = null, scale = 1, ms = 360, arc = 0, immediate = false } = {}) {
    const prev = obj.userData.target;
    const samePos = prev && prev.pos.distanceToSquared(pos) < 1e-6;
    const sameScale = prev && Math.abs(prev.scale - scale) < 1e-4;
    const sameQuat = !quat || (prev?.quat && prev.quat.angleTo(quat) < 1e-4);
    if (!immediate && samePos && sameScale && sameQuat) return;

    obj.userData.target = { pos: pos.clone(), scale, quat: quat ? quat.clone() : null };
    if (immediate) {
      obj.position.copy(pos);
      if (quat) obj.quaternion.copy(quat);
      obj.scale.setScalar(scale);
    } else {
      const to = { position: pos, scale };
      if (quat) to.quaternion = quat;
      stage.tween(obj, to, { ms, arc });
    }
  }

  function update(model) {
    if (disposed || !model) return;
    applyTheme();

    const groups = model.groups || [];
    const picked = model.picked || new Set();
    const pickedList = [...picked];

    // Construye la lista de bloques que fluyen en filas
    const items = groups.map((group) => {
      const tiles = group.tiles || [];
      const hasAdd = pickedList.some((id) => !group.tileIds.includes(id));
      const count = tiles.length + (hasAdd ? 1 : 0);
      const width = Math.max(1, count) * TILE_STEP - TILE_GAP + TRAY_PAD_X * 2;
      return { kind: 'group', group, tiles, hasAdd, width };
    });
    if (picked.size > 0) {
      items.push({ kind: 'new', width: NEW_W });
    }

    const { rows, contentW, contentD } = packRows(items);
    const nextTableW = Math.max(7.6, contentW + 1.4);
    const nextTableD = Math.max(4.4, contentD + 1.3);
    resizeTable(nextTableW, nextTableD);

    const sinTilt = Math.sin(THREE.MathUtils.degToRad(TILT_DEG));
    const projAspect = (nextTableW + 0.5) / ((nextTableD + 0.5) * sinTilt + 0.75);
    const aspect = THREE.MathUtils.clamp(projAspect, 1.0, 1.65);
    stage.frame({ width: nextTableW + 0.35, depth: nextTableD + 0.35, height: TABLE_H + TRAY_H + TILE_H + LIFT_Y + 0.25, tilt: TILT_DEG, aspect });

    emptyFrame.visible = items.length === 0;

    const activeTiles = new Set();
    const activeTrays = new Set();
    const activeSlots = new Set();

    let zCursor = -contentD / 2 + GROUP_D / 2;
    for (const row of rows) {
      let xCursor = -row.width / 2;
      for (const item of row.items) {
        const cx = xCursor + item.width / 2;
        const cz = zCursor;
        xCursor += item.width + GAP_X;

        if (item.kind === 'new') {
          const key = 'new';
          activeSlots.add(key);
          let slot = slotObjects.get(key);
          const isNew = !slot;
          if (isNew) {
            slot = createSlotObject(true);
            root.add(slot);
            slotObjects.set(key, slot);
          }
          const targetPos = new THREE.Vector3(cx, TRAY_Y + 0.02, cz);
          if (isNew && !first) {
            slot.position.copy(targetPos);
            slot.scale.setScalar(0.35);
          }
          moveOrPlace(slot, targetPos, { scale: 1, ms: 240, immediate: first });
          stage.button(slot, { key, label: 'Nueva jugada', run: () => model.play() });
          continue;
        }

        // Bandeja del grupo
        const { group, tiles, hasAdd } = item;
        activeTrays.add(group.id);
        let tray = trayObjects.get(group.id);
        if (!tray) {
          tray = new THREE.Mesh(slab(item.width, TRAY_H, GROUP_D, 0.18), trayMat);
          tray.userData.shared = true; // conserva trayMat al liberar; la geometría propia se libera aparte
          tray.userData.trayW = item.width;
          tray.receiveShadow = true;
          tray.castShadow = true;
          root.add(tray);
          trayObjects.set(group.id, tray);
        } else if (Math.abs(tray.userData.trayW - item.width) > 0.02) {
          tray.geometry.dispose();
          tray.geometry = slab(item.width, TRAY_H, GROUP_D, 0.18);
          tray.userData.trayW = item.width;
        }
        const trayPos = new THREE.Vector3(cx, TRAY_Y, cz);
        if (first) {
          tray.position.copy(trayPos);
          tray.userData.target = { pos: trayPos.clone(), scale: 1, quat: null };
        } else if (!tray.userData.target) {
          tray.position.copy(trayPos);
          tray.scale.setScalar(0.85);
          moveOrPlace(tray, trayPos, { scale: 1, ms: 280 });
        } else {
          moveOrPlace(tray, trayPos, { scale: 1, ms: 340 });
        }

        // Fichas dentro del grupo
        const startX = cx - item.width / 2 + TRAY_PAD_X + TILE_W / 2;
        tiles.forEach((tile, index) => {
          activeTiles.add(tile.id);
          let obj = tileObjects.get(tile.id);
          const isNew = !obj;
          if (isNew) {
            obj = createTileObject(tile);
            root.add(obj);
            tileObjects.set(tile.id, obj);
          }

          const isPicked = picked.has(tile.id);
          obj.userData.halo.visible = isPicked;

          const tx = startX + index * TILE_STEP;
          const ty = TILE_Y + (isPicked ? LIFT_Y : 0);
          const tz = cz;
          const targetPos = new THREE.Vector3(tx, ty, tz);
          const targetQuat = isPicked ? pickedQuat : flatQuat;
          const targetScale = isPicked ? 1.07 : 1;

          const prevGroupId = obj.userData.groupId;
          obj.userData.groupId = group.id;

          if (first) {
            moveOrPlace(obj, targetPos, { quat: targetQuat, scale: targetScale, immediate: true });
          } else if (isNew) {
            // Entra volando desde el frente (la mano del jugador) hacia su jugada
            obj.position.set(tx * 0.45, TILE_Y + 0.55, nextTableD / 2 + 1.35);
            obj.quaternion.copy(flatQuat);
            obj.scale.setScalar(0.82);
            moveOrPlace(obj, targetPos, { quat: targetQuat, scale: targetScale, ms: 420, arc: 0.72 });
          } else {
            const switchedGroup = prevGroupId && prevGroupId !== group.id;
            const onlyLift = obj.userData.target && Math.hypot(obj.userData.target.pos.x - tx, obj.userData.target.pos.z - tz) < 0.02;
            moveOrPlace(obj, targetPos, {
              quat: targetQuat,
              scale: targetScale,
              ms: onlyLift ? 220 : 360,
              arc: switchedGroup ? 0.55 : onlyLift ? 0 : 0.14,
            });
          }

          stage.button(obj, {
            key: tile.id,
            label: tile.joker ? 'Comodín' : `${tile.number} ${tile.color}`,
            run: () => model.toggle(tile.id),
          });
        });

        // Hueco + al final de la jugada para añadir fichas elegidas
        if (hasAdd) {
          const slotKey = `a${group.id}`;
          activeSlots.add(slotKey);
          let slot = slotObjects.get(slotKey);
          const isNew = !slot;
          if (isNew) {
            slot = createSlotObject(false);
            root.add(slot);
            slotObjects.set(slotKey, slot);
          }
          const sx = startX + tiles.length * TILE_STEP;
          const targetPos = new THREE.Vector3(sx, TILE_Y + 0.01, cz);
          if (isNew && !first) {
            slot.position.copy(targetPos);
            slot.scale.setScalar(0.35);
          }
          moveOrPlace(slot, targetPos, { scale: 1, ms: 240, immediate: first });
          stage.button(slot, { key: slotKey, label: 'Añadir aquí', run: () => model.play(group) });
        }
      }
      zCursor += ROW_STEP;
    }

    // Retira solo fichas, bandejas y huecos que ya no están en mesa
    for (const [id, obj] of tileObjects) {
      if (!activeTiles.has(id)) {
        stage.free(obj);
        tileObjects.delete(id);
      }
    }
    for (const [id, tray] of trayObjects) {
      if (!activeTrays.has(id)) {
        tray.geometry.dispose();
        stage.free(tray);
        trayObjects.delete(id);
      }
    }
    for (const [id, slot] of slotObjects) {
      if (!activeSlots.has(id)) {
        stage.free(slot);
        slotObjects.delete(id);
      }
    }

    first = false;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    for (const tray of trayObjects.values()) tray.geometry?.dispose?.();
    for (const geo of [tableMesh.geometry, emptyFrame.geometry, tileGeo, faceGeo, haloGeo, addPadGeo, addIconGeo, newPadGeo, newIconGeo]) geo?.dispose?.();
    for (const mat of [tableMat, trayMat, haloMat, slotPadMat, addIconMat, newIconMat, emptyFrameMat, ...Object.values(tileBodyMats), ...faceMats.values()]) mat?.dispose?.();
    tileObjects.clear();
    trayObjects.clear();
    slotObjects.clear();
    faceMats.clear();
  }

  return { update, dispose, scene: { dispose } };
}
