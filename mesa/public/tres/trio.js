// Vista 3D de Gato (tres en raya): tablero 3x3 minimalista con X y O con volumen, caída animada y línea ganadora.
import { THREE, slab } from './escena.js';

const STEP = 2.24;
const CELL_SIZE = 1.96;
const CELL_H = 0.12;
const BASE_SIZE = 7.54;
const BASE_H = 0.42;
const MARK_H = 0.36;
const TOP_Y = BASE_H;

const cellPos = (index) => ({
  x: ((index % 3) - 1) * STEP,
  z: (Math.floor(index / 3) - 1) * STEP,
});

/** Geometría unificada de X con puntas redondeadas, esquinas interiores suaves y bisel real. */
function makeXGeometry() {
  const L = 0.74;
  const w = 0.185;
  const f = 0.075;
  const shape = new THREE.Shape();
  shape.moveTo(w + f, -w);
  shape.lineTo(L - w, -w);
  shape.absarc(L - w, 0, w, -Math.PI / 2, Math.PI / 2, false);
  shape.lineTo(w + f, w);
  shape.quadraticCurveTo(w, w, w, w + f);
  shape.lineTo(w, L - w);
  shape.absarc(0, L - w, w, 0, Math.PI, false);
  shape.lineTo(-w, w + f);
  shape.quadraticCurveTo(-w, w, -(w + f), w);
  shape.lineTo(-(L - w), w);
  shape.absarc(-(L - w), 0, w, Math.PI / 2, Math.PI * 1.5, false);
  shape.lineTo(-(w + f), -w);
  shape.quadraticCurveTo(-w, -w, -w, -(w + f));
  shape.lineTo(-w, -(L - w));
  shape.absarc(0, -(L - w), w, Math.PI, Math.PI * 2, false);
  shape.lineTo(w, -(w + f));
  shape.quadraticCurveTo(w, -w, w + f, -w);

  const bevel = 0.055;
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: MARK_H - bevel * 2,
    bevelEnabled: true,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelOffset: -bevel,
    bevelSegments: 3,
    curveSegments: 10,
  });
  return geo.rotateX(-Math.PI / 2).rotateY(Math.PI / 4).translate(0, bevel, 0);
}

/** Geometría de O torneada con volumen suave y base en y = 0. */
function makeOGeometry() {
  const tube = MARK_H / 2;
  return new THREE.TorusGeometry(0.55, tube, 22, 48).rotateX(Math.PI / 2).translate(0, tube, 0);
}

/** Barra redondeada de unidad 1 a lo largo del eje X para unir las tres casillas ganadoras. */
function makeWinBarGeometry() {
  const geo = new THREE.CapsuleGeometry(0.11, 1, 10, 20);
  return geo.rotateZ(Math.PI / 2);
}

export function create(stage) {
  const root = new THREE.Group();
  stage.scene.add(root);

  // Geometrías compartidas
  const baseGeo = slab(BASE_SIZE, BASE_H, BASE_SIZE, 0.52);
  const cellGeo = slab(CELL_SIZE, CELL_H, CELL_SIZE, 0.24);
  const ringGeo = new THREE.RingGeometry(CELL_SIZE * 0.43, CELL_SIZE * 0.47, 4).rotateX(-Math.PI / 2).rotateY(Math.PI / 4);
  const xGeo = makeXGeometry();
  const oGeo = makeOGeometry();
  const winBarGeo = makeWinBarGeometry();

  // Materiales compartidos (actualizados con el tema en cada update)
  const baseMat = stage.material(0xcad4cf, { roughness: 0.72 });
  const cellMat = stage.material(0xf6f8f7, { roughness: 0.62 });
  const winCellMat = stage.material(0xdcefe7, { roughness: 0.55 });
  const xMat = stage.material(0x0b7a5b, { roughness: 0.46, metalness: 0.03 });
  const oMat = stage.material(0xc2482e, { roughness: 0.46, metalness: 0.03 });
  const winBarMat = stage.material(0x0b6e52, { roughness: 0.35, metalness: 0.05 });
  const winRingMat = new THREE.MeshBasicMaterial({ color: 0x0b6e52, transparent: true, opacity: 0.32, depthWrite: false });

  // Base del tablero
  const baseMesh = new THREE.Mesh(baseGeo, baseMat);
  baseMesh.userData.shared = true;
  baseMesh.receiveShadow = true;
  baseMesh.castShadow = true;
  root.add(baseMesh);

  // 9 casillas persistentes (id -> grupo)
  const cells = new Map();
  const marks = new Map();
  for (let i = 0; i < 9; i++) {
    const { x, z } = cellPos(i);
    const group = new THREE.Group();
    group.position.set(x, TOP_Y, z);
    group.userData.targetY = TOP_Y;

    const pad = new THREE.Mesh(cellGeo, cellMat);
    pad.userData.shared = true;
    pad.receiveShadow = true;
    pad.castShadow = true;
    group.add(pad);

    const halo = new THREE.Mesh(ringGeo, winRingMat);
    halo.userData.shared = true;
    halo.position.y = CELL_H + 0.004;
    halo.visible = false;
    group.add(halo);

    group.userData.pad = pad;
    group.userData.halo = halo;
    root.add(group);
    cells.set(i, group);
  }

  // Barra ganadora (se muestra y anima cuando hay 3 en línea)
  const winBar = new THREE.Mesh(winBarGeo, winBarMat);
  winBar.userData.shared = true;
  winBar.castShadow = true;
  winBar.visible = false;
  root.add(winBar);

  let first = true;
  let lastLineKey = '';
  let disposed = false;

  const tmpColor = new THREE.Color();
  const darkTint = new THREE.Color(0x0c1210);
  const lightLift = new THREE.Color(0xffffff);

  function applyTheme() {
    const bg = stage.css('--bg');
    const surface = stage.css('--surface');
    const raised = stage.css('--raised');
    const line = stage.css('--line');
    const soft = stage.css('--soft');
    const accent = stage.css('--accent');
    const p0 = stage.css('--p0');
    const p1 = stage.css('--p1');
    const hsl = {};
    bg.getHSL(hsl);
    const dark = hsl.l < 0.5;

    if (dark) {
      baseMat.color.copy(bg).lerp(darkTint, 0.25);
      cellMat.color.copy(raised).lerp(lightLift, 0.05);
      winCellMat.color.copy(soft).lerp(accent, 0.22);
      xMat.color.copy(p0).lerp(lightLift, 0.2);
      oMat.color.copy(p1).lerp(lightLift, 0.16);
    } else {
      baseMat.color.copy(line).lerp(darkTint, 0.08);
      cellMat.color.copy(surface).lerp(raised, 0.12);
      winCellMat.color.copy(soft).lerp(accent, 0.08);
      xMat.color.copy(p0);
      oMat.color.copy(p1);
    }

    winBarMat.color.copy(accent);
    winBarMat.emissive.copy(accent).multiplyScalar(dark ? 0.28 : 0.14);
    winRingMat.color.copy(accent);
  }

  function createMark(value) {
    const mesh = new THREE.Mesh(value === 'X' ? xGeo : oGeo, value === 'X' ? xMat : oMat);
    mesh.userData.shared = true;
    mesh.userData.value = value;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  function update(model) {
    if (disposed || !model) return;
    applyTheme();
    stage.frame({ width: BASE_SIZE + 0.7, depth: BASE_SIZE + 0.7, height: 1.35, tilt: 56, aspect: 1 });

    const winSet = new Set(model.line || []);
    const hasWin = winSet.size === 3;

    for (let i = 0; i < 9; i++) {
      const cell = cells.get(i);
      const value = model.board[i];
      const isWin = winSet.has(i);

      // Estado visual de casilla (elevación y resalte ganador)
      cell.userData.pad.material = isWin ? winCellMat : cellMat;
      cell.userData.halo.visible = isWin;
      const targetY = isWin ? TOP_Y + 0.09 : TOP_Y;
      if (first) {
        cell.position.y = targetY;
        cell.userData.targetY = targetY;
      } else if (Math.abs(cell.userData.targetY - targetY) > 1e-4) {
        cell.userData.targetY = targetY;
        stage.tween(cell, { position: new THREE.Vector3(cell.position.x, targetY, cell.position.z) }, { ms: 300 });
      }

      // Gestión incremental de marca X / O
      const existing = marks.get(i);
      if (!value) {
        if (existing) {
          stage.free(existing);
          marks.delete(i);
        }
      } else {
        let mark = existing;
        if (mark && mark.userData.value !== value) {
          stage.free(mark);
          marks.delete(i);
          mark = null;
        }
        const isNew = !mark;
        if (isNew) {
          mark = createMark(value);
          cell.add(mark);
          marks.set(i, mark);
        }

        const targetScale = isWin ? 1.07 : hasWin ? 0.92 : 1;
        const restPos = new THREE.Vector3(0, CELL_H, 0);
        if (first) {
          mark.position.copy(restPos);
          mark.scale.setScalar(targetScale);
          mark.userData.targetScale = targetScale;
        } else if (isNew) {
          mark.position.set(0, CELL_H + 2.35, 0);
          mark.scale.setScalar(0.72);
          mark.userData.targetScale = targetScale;
          stage.tween(mark, { position: restPos, scale: targetScale }, { ms: 340 });
        } else if (Math.abs((mark.userData.targetScale ?? 1) - targetScale) > 1e-4) {
          mark.userData.targetScale = targetScale;
          stage.tween(mark, { position: restPos, scale: targetScale }, { ms: 280 });
        }
      }

      // Botón accesible + raycast
      const disabled = !model.free && (Boolean(value) || !model.mine);
      stage.button(cell, {
        key: `c${i}`,
        label: `Casilla ${i + 1}${value ? `: ${value}` : ''}`,
        disabled,
        run: () => model.pick(i),
      });
    }

    // Línea ganadora 3D
    const lineKey = hasWin ? model.line.join(',') : '';
    if (hasWin) {
      const a = cellPos(model.line[0]);
      const c = cellPos(model.line[2]);
      const mx = (a.x + c.x) / 2;
      const mz = (a.z + c.z) / 2;
      const dx = c.x - a.x;
      const dz = c.z - a.z;
      const span = Math.hypot(dx, dz) + 1.1;
      const angle = Math.atan2(-dz, dx);

      // Tono del ganador o acento
      if (model.winner === 'X') tmpColor.copy(xMat.color);
      else if (model.winner === 'O') tmpColor.copy(oMat.color);
      else tmpColor.copy(stage.css('--accent'));
      winBarMat.color.copy(tmpColor).lerp(lightLift, 0.16);
      winBarMat.emissive.copy(tmpColor).multiplyScalar(0.24);

      if (lineKey !== lastLineKey) {
        const y = TOP_Y + 0.09 + CELL_H + MARK_H + 0.14;
        winBar.visible = true;
        winBar.position.set(mx, y, mz);
        winBar.rotation.set(0, angle, 0);
        // CapsuleGeometry(0.11, 1) tiene largo total 1.22; ajustamos la geometría al span exacto
        const nextGeo = new THREE.CapsuleGeometry(0.11, Math.max(0.2, span - 0.22), 10, 20).rotateZ(Math.PI / 2);
        winBar.geometry.dispose();
        winBar.geometry = nextGeo;
        if (first) {
          winBar.scale.setScalar(1);
        } else {
          winBar.scale.setScalar(0.04);
          stage.tween(winBar, { scale: 1 }, { ms: 340, delay: 110 });
        }
      }
    } else if (winBar.visible) {
      winBar.visible = false;
    }
    lastLineKey = lineKey;
    first = false;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    for (const geo of [baseGeo, cellGeo, ringGeo, xGeo, oGeo, winBar.geometry]) geo?.dispose?.();
    for (const mat of [baseMat, cellMat, winCellMat, xMat, oMat, winBarMat, winRingMat]) mat?.dispose?.();
    cells.clear();
    marks.clear();
  }

  return { update, dispose, scene: { dispose } };
}
