// Gato con marcas en relieve y línea ganadora.
import { ORDER, markName } from '../marcas.js';
import { THREE, slab } from './escena.js';
import { figureGeometry, figureMaterial, figureSpec } from './figuras.js';

const STEP = 2.24;
const CELL_SIZE = 1.96;
const CELL_H = 0.12;
const BASE_H = 0.42;
const MARK_H = 0.36;
const FIG_H = 1.3; // alto máximo de un modelo o emoji sobre la casilla
const FIG_FIT = 1.6; // ancho máximo: la casilla mide 1.96 y sobra margen
const TOP_Y = BASE_H;

// Contornos en el plano XZ, con extremos redondos.
function outline(points) {
  const group = new THREE.Group();
  for (let i = 1; i < points.length; i++) {
    const [x, z] = points[i - 1]; const [u, v] = points[i];
    const geo = new THREE.CapsuleGeometry(0.15, Math.hypot(u - x, v - z), 5, 12);
    geo.rotateZ(Math.PI / 2).rotateY(Math.atan2(z - v, u - x)).translate((x + u) / 2, 0.15, (z + v) / 2);
    group.add(new THREE.Mesh(geo, null));
  }
  return group;
}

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

/** Barra redondeada de unidad 1 a lo largo del eje X para unir las casillas ganadoras. */
function makeWinBarGeometry() {
  const geo = new THREE.CapsuleGeometry(0.11, 1, 10, 20);
  return geo.rotateZ(Math.PI / 2);
}

export function create(stage) {
  let board;
  return {
    update(model) { board ??= build(stage, model.size); board.update(model); },
    dispose() { board?.dispose(); },
  };
}

function build(stage, size) {
  const BASE_SIZE = STEP * size + 0.82;
  const mid = (size - 1) / 2;
  const cellPos = (i) => ({ x: (i % size - mid) * STEP, z: (Math.floor(i / size) - mid) * STEP });
  const root = new THREE.Group();
  stage.scene.add(root);

  // Geometrías compartidas
  const baseGeo = slab(BASE_SIZE, BASE_H, BASE_SIZE, 0.52);
  const cellGeo = slab(CELL_SIZE, CELL_H, CELL_SIZE, 0.24);
  const winRimGeo = slab(CELL_SIZE + 0.08, 0.045, CELL_SIZE + 0.08, 0.27);
  const shapes = {
    X: new THREE.Mesh(makeXGeometry(), null), O: new THREE.Mesh(makeOGeometry(), null),
    T: outline([[0, -0.64], [0.62, 0.52], [-0.62, 0.52], [0, -0.64]]),
    S: outline([[-0.52, -0.52], [0.52, -0.52], [0.52, 0.52], [-0.52, 0.52], [-0.52, -0.52]]),
    D: outline([[0, -0.68], [0.59, 0], [0, 0.68], [-0.59, 0], [0, -0.68]]),
    H: outline([[0, -0.64], [0.56, -0.32], [0.56, 0.32], [0, 0.64], [-0.56, 0.32], [-0.56, -0.32], [0, -0.64]]),
    P: new THREE.Mesh(makeXGeometry().rotateY(-Math.PI / 4), null),
    V: outline([[-0.6, -0.45], [0, 0.54], [0.6, -0.45]]),
  };
  const winBarGeo = makeWinBarGeometry();

  // Materiales compartidos (actualizados con el tema en cada update)
  const baseMat = stage.material(0xcad4cf, { roughness: 0.72 });
  const cellMat = stage.material(0xf6f8f7, { roughness: 0.62 });
  const winCellMat = stage.material(0xdcefe7, { roughness: 0.55 });
  const colors = ORDER.map(() => stage.material(0xffffff, { roughness: 0.48, metalness: 0.02 }));
  ORDER.forEach((key, i) => shapes[key].traverse((part) => {
    part.userData.shared = true;
    if (part.isMesh) { part.material = colors[i]; part.castShadow = part.receiveShadow = true; }
  }));
  const winBarMat = stage.material(0xf0b429, { roughness: 0.34, metalness: 0.14 });
  const winRimMat = stage.material(0x0b6e52, { roughness: 0.45 });
  const figureMats = new Map(); // por nombre: cada modelo o emoji usa uno solo
  const figureMat = (name) => { if (!figureMats.has(name)) figureMats.set(name, figureMaterial(stage, name)); return figureMats.get(name); };

  // Base del tablero
  const baseMesh = new THREE.Mesh(baseGeo, baseMat);
  baseMesh.userData.shared = true;
  baseMesh.receiveShadow = true;
  baseMesh.castShadow = true;
  root.add(baseMesh);

  // Casillas persistentes (id -> grupo)
  const cells = new Map();
  const marks = new Map();
  for (let i = 0; i < size * size; i++) {
    const { x, z } = cellPos(i);
    const group = new THREE.Group();
    group.position.set(x, TOP_Y, z);
    group.userData.targetY = TOP_Y;

    const pad = new THREE.Mesh(cellGeo, cellMat);
    pad.userData.shared = true;
    pad.receiveShadow = true;
    pad.castShadow = true;
    group.add(pad);

    const halo = new THREE.Mesh(winRimGeo, winRimMat);
    halo.userData.shared = true;
    halo.position.y = -0.02;
    halo.visible = false;
    group.add(halo);

    group.userData.pad = pad;
    group.userData.halo = halo;
    root.add(group);
    cells.set(i, group);
  }

  // Barra ganadora (se muestra y anima cuando hay línea)
  const winBar = new THREE.Mesh(winBarGeo, winBarMat);
  winBar.userData.shared = true;
  winBar.castShadow = true;
  winBar.visible = false;
  root.add(winBar);

  let first = true;
  let lastLineKey = '';
  let disposed = false;

  const goldTint = new THREE.Color(0xf2b632);
  const darkTint = new THREE.Color(0x0b100e);

  function vividColor(target, source, dark) {
    target.copy(source);
    if (!dark) return;
    const hsl = {};
    target.getHSL(hsl);
    target.setHSL(hsl.h, Math.min(1, hsl.s * 1.12), Math.min(0.46, Math.max(hsl.l, 0.34)));
  }

  function applyTheme() {
    const bg = stage.css('--bg');
    const surface = stage.css('--surface');
    const raised = stage.css('--raised');
    const line = stage.css('--line');
    const soft = stage.css('--soft');
    const accent = stage.css('--accent');
    const hsl = {};
    bg.getHSL(hsl);
    const dark = hsl.l < 0.5;

    if (dark) {
      baseMat.color.copy(bg).lerp(darkTint, 0.2);
      cellMat.color.copy(surface).lerp(raised, 0.45);
      winCellMat.color.copy(soft).lerp(accent, 0.16);
    } else {
      baseMat.color.copy(line).lerp(darkTint, 0.14);
      cellMat.color.copy(surface).lerp(raised, 0.2);
      winCellMat.color.copy(soft).lerp(accent, 0.1);
    }

    colors.forEach((mat, i) => vividColor(mat.color, stage.css(`--p${i}`), dark));
    winRimMat.color.copy(accent);
    winRimMat.emissive.copy(accent).multiplyScalar(dark ? 0.25 : 0.1);
    winBarMat.color.copy(goldTint);
    winBarMat.emissive.copy(goldTint).multiplyScalar(dark ? 0.24 : 0.16);
  }

  /** Letra: malla compartida. Modelo o emoji: la geometría llega después y se centra sobre la casilla. */
  function createMark(value, at) {
    if (ORDER.includes(value)) {
      const mesh = shapes[value].clone();
      mesh.userData.value = value;
      return mesh;
    }
    const group = new THREE.Group(); const spin = new THREE.Group(); group.userData.value = value; group.add(spin); spin.rotation.y = figureSpec(value).turn;
    figureGeometry(value).then((geometry) => {
      if (disposed || marks.get(at) !== group) return; // la casilla cambió o la vista se cerró mientras cargaba
      geometry.computeBoundingBox(); const { min, max } = geometry.boundingBox;
      const mesh = new THREE.Mesh(geometry, figureMat(value)); mesh.userData.shared = true; mesh.castShadow = mesh.receiveShadow = true;
      mesh.position.set(-(min.x + max.x) / 2, -min.y, -(min.z + max.z) / 2); // base en y=0 y centro en la casilla
      spin.scale.setScalar(Math.min(FIG_FIT / (Math.max(max.x - min.x, max.z - min.z) || 1), FIG_H / ((max.y - min.y) || 1)));
      spin.add(mesh); stage.invalidate();
    }, console.error);
    return group;
  }

  function update(model) {
    if (disposed || !model) return;
    applyTheme();
    stage.frame({ width: BASE_SIZE + 0.7, depth: BASE_SIZE + 0.7, height: 1.35, tilt: 56, aspect: 1 });

    const winSet = new Set(model.line || []);
    const hasWin = winSet.size >= 3;

    for (let i = 0; i < size * size; i++) {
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

      // Gestión incremental de marca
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
          mark = createMark(value, i);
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
        label: `Casilla ${i + 1}${value ? `: ${markName(value)}` : ''}`,
        disabled,
        run: () => model.pick(i),
      });
    }

    // Línea ganadora 3D
    const top = Math.max(MARK_H, ...model.board.filter(Boolean).map((value) => (ORDER.includes(value) ? MARK_H : FIG_H * 1.07))); // la barra pasa por encima de cualquier figura
    const lineKey = hasWin ? `${model.line.join(',')}-${top}` : '';
    if (hasWin) {
      const a = cellPos(model.line[0]);
      const c = cellPos(model.line.at(-1));
      const mx = (a.x + c.x) / 2;
      const mz = (a.z + c.z) / 2;
      const dx = c.x - a.x;
      const dz = c.z - a.z;
      const span = Math.hypot(dx, dz) + 1.15;
      const angle = Math.atan2(-dz, dx);

      if (lineKey !== lastLineKey) {
        const y = TOP_Y + 0.09 + CELL_H + top + 0.13;
        winBar.visible = true;
        winBar.position.set(mx, y, mz);
        winBar.rotation.set(0, angle, 0);
        const nextGeo = new THREE.CapsuleGeometry(0.115, Math.max(0.2, span - 0.23), 10, 20).rotateZ(Math.PI / 2);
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
    for (const shape of Object.values(shapes)) shape.traverse((part) => part.geometry?.dispose());
    for (const geo of [baseGeo, cellGeo, winRimGeo, winBar.geometry]) geo?.dispose?.();
    for (const mat of [baseMat, cellMat, winCellMat, ...colors, winBarMat, winRimMat, ...figureMats.values()]) mat?.dispose?.(); // la geometría de figuras es compartida: no se libera aquí
    cells.clear();
    marks.clear();
  }

  return { update, dispose, scene: { dispose } };
}
