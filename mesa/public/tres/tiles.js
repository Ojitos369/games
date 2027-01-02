// Vista 3D de la mesa de Rummi: cada grupo va en su bandeja, sobre una cuadrícula fija. Su borde de abajo la toma para cambiarla de lugar,
// o recibe las fichas elegidas. Las fichas y los grupos se arrastran; la pila roba.
import { THREE, slab, canvasTexture } from './escena.js';
import { colorOf } from '../colores.js';
import { inkOn } from '../ui.js';

const TILE_W = 0.94; const TILE_D = 1.24; const TILE_H = 0.28; const STEP = TILE_W + 0.08; const LINE = TILE_D + 0.08;
const PAD = 0.12; const LIP = 0.5; const GAP = 0.3; const EDGE = 0.22; // LIP: borde de abajo de la bandeja
const CELL = 4 * STEP - 0.08 + PAD * 2 + GAP; // una casilla lleva hasta 4 fichas: añadir una no mueve a los demás grupos
const TABLE_H = 0.34; const TRAY_H = 0.08; const TILE_Y = TABLE_H + TRAY_H; const LIFT_Y = 0.36; const CARRY = 0.9; const PILE = 1.6;
const TILT = 58; const GOLD = '#f2b632'; const COLORS = ['amarillo', 'rojo', 'verde', 'azul'];
const room = (span) => Math.floor((span * CELL - GAP - PAD * 2 + 0.08) / STEP); // fichas que caben a lo ancho de span casillas
const deep = (lines) => PAD + lines * LINE - 0.08 + LIP;

/** Acomoda los grupos en orden, de izquierda a derecha. counts: fichas de cada uno. El último lugar es el siguiente hueco libre. */
function layout(counts, cols, top) {
  const rows = [1]; let col = 0;
  const spots = [...counts, 1].map((count) => {
    let span = 1; while (span < cols && room(span) < count) span++; const across = room(span); const lines = Math.ceil(count / across);
    if (col + span > cols) { rows.push(1); col = 0; } const row = rows.length - 1; rows[row] = Math.max(rows[row], lines); const spot = { row, x: EDGE + col * CELL, across, lines, cell: span * CELL - GAP, width: Math.min(count, across) * STEP - 0.08 + PAD * 2, depth: deep(lines) }; col += span; return spot;
  });
  const starts = []; let z = top; for (const lines of rows) { starts.push(z); z += deep(lines) + GAP; }
  for (const spot of spots) { spot.z = starts[spot.row]; spot.end = spot.z + deep(rows[spot.row]); }
  return { spots, depth: z - GAP + EDGE };
}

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

/** Textura del hueco + de una jugada nueva. */
const slotTexture = (ink, w, h) => canvasTexture(`rummi-slot-${ink}`, w, h, (ctx) => {
  ctx.strokeStyle = ink; ctx.lineCap = 'round'; ctx.lineWidth = 9; ctx.setLineDash([22, 17]); ctx.beginPath(); ctx.roundRect(10, 10, w - 20, h - 20, 30); ctx.stroke();
  ctx.setLineDash([]); ctx.lineWidth = 20; ctx.beginPath(); ctx.moveTo(w / 2 - 38, h / 2); ctx.lineTo(w / 2 + 38, h / 2); ctx.moveTo(w / 2, h / 2 - 38); ctx.lineTo(w / 2, h / 2 + 38); ctx.stroke();
});

export function create(stage) {
  const root = new THREE.Group(); const carrier = new THREE.Group(); root.add(carrier); stage.scene.add(root); // root: esquina de atrás a la izquierda; carrier: lo que se lleva en la mano
  const tileGeo = slab(TILE_W, TILE_H, TILE_D, 0.13); const faceGeo = new THREE.PlaneGeometry(TILE_W * 0.86, TILE_D * 0.86).rotateX(-Math.PI / 2); const haloGeo = slab(TILE_W + 0.14, 0.075, TILE_D + 0.14, 0.17);
  const gripGeo = slab(0.6, 0.05, 0.1, 0.05); const plusGeo = new THREE.BufferGeometry(); { const a = new THREE.PlaneGeometry(0.3, 0.07).rotateX(-Math.PI / 2); const b = new THREE.PlaneGeometry(0.07, 0.3).rotateX(-Math.PI / 2); const list = [a, b].map((each) => each.toNonIndexed().getAttribute('position').array); plusGeo.setAttribute('position', new THREE.BufferAttribute(Float32Array.from([...list[0], ...list[1]]), 3)); a.dispose(); b.dispose(); }
  const slotGeo = new THREE.PlaneGeometry(CELL - GAP, deep(1)).rotateX(-Math.PI / 2); const unit = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);

  const tableMat = stage.material(0xd7e3dd, { roughness: 0.82 }); const trayMat = stage.material(0xc5d4cc, { roughness: 0.76 }); const gripMat = stage.material(0x889990); const addMat = stage.material(0x0b6e52, { roughness: 0.5 }); const backMat = stage.material(0xf3ead6, { roughness: 0.5 });
  const haloMat = stage.material(GOLD, { roughness: 0.35, emissive: new THREE.Color(GOLD), emissiveIntensity: 0.24 }); const markMat = new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: 0.6, depthWrite: false });
  const plusMat = new THREE.MeshBasicMaterial({ color: 0xffffff }); const slotMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }); const hidden = new THREE.MeshBasicMaterial();
  const bodies = Object.fromEntries([...COLORS.map((name) => [name, colorOf(name)]), ['joker', '#20242b']].map(([name, hex]) => [name, stage.material(hex, { roughness: 0.44, metalness: 0.03 })])); const faces = new Map();
  const faceOf = (tile) => { const key = `${tile.joker ? 'joker' : tile.number}-${inkFor(tile)}`; if (!faces.has(key)) faces.set(key, new THREE.MeshBasicMaterial({ map: tileFaceTexture(tile), transparent: true, depthWrite: false })); return faces.get(key); };
  const mesh = (geometry, material, parent, shadow = true) => { const node = new THREE.Mesh(geometry, material); node.userData.shared = true; node.castShadow = node.receiveShadow = shadow; parent.add(node); return node; };

  const table = mesh(slab(1, TABLE_H, 1, 0.3), tableMat, root); const mark = mesh(unit, markMat, root, false); mark.visible = false; // mark: dónde quedará lo que se lleva
  const slot = new THREE.Group(); root.add(slot); mesh(slotGeo, slotMat, slot, false); slot.visible = false;
  const pile = new THREE.Group(); root.add(pile); const stack = Array.from({ length: 6 }, (_, i) => { const node = mesh(tileGeo, backMat, pile); node.position.set(((i % 3) - 1) * STEP, Math.floor(i / 3) * (TILE_H + 0.02), 0); return node; });
  const tiles = new Map(); const trays = new Map(); const flat = new THREE.Quaternion(); const tipped = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.18, 0, 0));
  let model = null; let now = null; let size = {}; let drag = null; let first = true; let least = 0; let most = 0; let timer = 0; // most: columnas ya usadas; no se reducen para que nada se mueva solo

  function applyTheme() {
    const felt = stage.css('--felt'); const surface = stage.css('--surface'); const accent = stage.css('--accent'); const dark = stage.css('--bg').getHSL({}).l < 0.5; const shade = new THREE.Color('#0b100e');
    tableMat.color.copy(felt).lerp(accent, dark ? 0.14 : 0.42); trayMat.color.copy(surface).lerp(dark ? new THREE.Color('#fff') : felt, dark ? 0.1 : 0.5); // fieltro verde y bandejas claras
    gripMat.color.copy(trayMat.color).lerp(dark ? new THREE.Color('#fff') : shade, 0.4); addMat.color.copy(accent); plusMat.color.copy(stage.css('--on-accent')); slotMat.map = slotTexture(`#${accent.getHexString()}`, 384, 176); slotMat.needsUpdate = true;
  }
  /** Lleva un objeto a su lugar; no hace nada si ya está ahí o va en camino. */
  function put(object, position, { quat = flat, scale = 1, ms = 340, arc = 0 } = {}) {
    const goal = object.userData.goal; if (goal && goal.position.distanceToSquared(position) < 1e-6 && goal.scale === scale && goal.quat === quat) return;
    object.userData.goal = { position: position.clone(), scale, quat };
    if (first) { object.position.copy(position); object.quaternion.copy(quat); object.scale.setScalar(scale); } else stage.tween(object, { position, quaternion: quat, scale }, { ms, arc });
  }
  function makeTile(tile) {
    const object = new THREE.Group(); mesh(tileGeo, bodies[tile.joker ? 'joker' : tile.color], object); mesh(faceGeo, faceOf(tile), object, false).position.y = TILE_H + 0.004; object.userData.halo = mesh(haloGeo, haloMat, object, false); object.userData.halo.position.y = 0.025; root.add(object); return object;
  }
  function makeTray() { // origen: su esquina de atrás a la izquierda
    const object = new THREE.Group(); const base = mesh(new THREE.BufferGeometry(), trayMat, object); const touch = mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0.5, 0, 0.5), hidden, object, false); touch.visible = false; touch.position.set(-GAP / 2, 0.01, 0);
    Object.assign(object.userData, { base, touch, grip: mesh(gripGeo, gripMat, object, false), add: mesh(new THREE.BufferGeometry(), addMat, object, false), plus: mesh(plusGeo, plusMat, object, false) }); root.add(object); return object;
  }
  const dropTray = (tray) => { for (const name of ['base', 'touch', 'add']) tray.userData[name].geometry.dispose(); stage.free(tray); };

  /** Columnas con las que la mesa se ve más grande en esta pantalla. */
  function fit() {
    const w = stage.box.clientWidth || 360; const t = stage.box.clientHeight || 740; const wide = w > t; const aspect = wide ? (w - 220) / Math.max(120, t - (t < 480 ? 136 : 210)) : w / (t - 285); const sin = wide ? 0.87 : 0.98; const min = wide ? 3 : 2; if (min !== least || !model.groups.length) { least = min; most = 0; }
    const counts = model.groups.map((group) => group.tiles.length); let best = null;
    for (let cols = Math.max(min, most); cols <= 14; cols++) { const width = cols * CELL - GAP + EDGE * 2 + (wide ? PILE : 0); const top = wide ? EDGE : Math.max(1.75, (model.head * width) / w); const { depth } = layout(counts, cols, top); const need = Math.max(width / aspect, depth * sin); if (!best || need < best.need - 0.01) best = { need, cols, width, top, wide, depth: Math.max(depth, (width / aspect / sin) * 0.97) }; }
    most = best.cols; return best;
  }
  const order = () => { const list = model.groups.slice(); if (drag?.group) { const from = list.findIndex((group) => group.id === drag.group); if (from >= 0) list.splice(drag.index, 0, ...list.splice(from, 1)); } return list; };
  const arranged = (list) => layout(list.map((group) => group.tiles.length), size.cols, size.top);

  /** Pone cada cosa en su lugar, menos lo que va en la mano. */
  function place() {
    const list = order(); now = arranged(list); const carried = new Set(carrier.children);
    list.forEach((group, at) => {
      const spot = now.spots[at]; const tray = trays.get(group.id); const { base, touch, grip, add, plus } = tray.userData; const adds = !drag && [...model.picked].some((id) => !group.tileIds.includes(id)); const shape = `${spot.width}|${spot.depth}`;
      if (tray.userData.shape !== shape) { tray.userData.shape = shape; base.geometry.dispose(); base.geometry = slab(spot.width, TRAY_H, spot.depth, 0.18).translate(spot.width / 2, 0, spot.depth / 2); touch.scale.set(spot.cell + GAP, 1, spot.depth + GAP); add.geometry.dispose(); add.geometry = slab(spot.width - 0.16, 0.06, LIP - 0.12, 0.16); for (const node of [grip, add, plus]) node.position.set(spot.width / 2, TRAY_H, spot.depth - LIP / 2 + 0.02); plus.position.y += 0.065; }
      base.material = drag?.into === group.id || drag?.group === group.id ? haloMat : trayMat; grip.visible = !adds; add.visible = plus.visible = adds;
      if (!carried.has(tray)) put(tray, new THREE.Vector3(spot.x, TABLE_H, spot.z));
      group.tiles.forEach((tile, i) => {
        const object = tiles.get(tile.id); const picked = model.picked.has(tile.id); object.userData.halo.visible = picked || Boolean(drag?.ids?.includes(tile.id)); if (carried.has(object)) return;
        const position = new THREE.Vector3(spot.x + PAD + TILE_W / 2 + (i % spot.across) * STEP, TILE_Y + (picked ? LIFT_Y : 0), spot.z + PAD + TILE_D / 2 + Math.floor(i / spot.across) * LINE); const goal = object.userData.goal; const far = !goal || Math.hypot(goal.position.x - position.x, goal.position.z - position.z) > 0.02;
        put(object, position, { quat: picked ? tipped : flat, scale: picked ? 1.07 : 1, ms: far ? 360 : 220, arc: object.userData.group === group.id || !goal ? 0 : 0.55 }); object.userData.group = group.id;
      });
    });
    const next = now.spots.at(-1); slot.visible = !drag && model.picked.size > 0; slot.position.set(next.x + next.cell / 2, TABLE_H + 0.02, next.z + deep(1) / 2);
    const show = (x, z, w, d) => { mark.visible = true; mark.position.set(x + w / 2, TABLE_H + 0.005, z + d / 2); mark.scale.set(w, 0.03, d); }; mark.visible = false; if (!drag) return;
    if (drag.group) { const spot = now.spots[drag.index]; if (spot) show(spot.x, spot.z, spot.width, spot.depth); } else if (drag.index !== undefined) { const spot = now.spots[drag.index]; if (drag.index < model.groups.length) { show(Math.max(0.02, spot.x - GAP / 2 - 0.09), spot.z, 0.18, spot.depth); mark.scale.y = 0.3; } else show(spot.x, spot.z, spot.cell, spot.depth); }
  }

  // Arrastre. Los puntos llegan a la altura del piso; aquí se suben por el mismo rayo de la cámara.
  const raise = (point, height) => { const eye = stage.camera.position; return point.clone().sub(eye).multiplyScalar((eye.y - height) / eye.y).add(eye).sub(root.position); };
  /** Qué hay en ese lugar: {into: grupo}, {index: lugar de un grupo nuevo} o null fuera de la mesa. */
  function target(point) {
    if (!point) return null; const { x, z } = raise(point, TILE_Y); if (x < -0.8 || z < -0.8 || x > size.width + 0.8 || z > size.depth + 1.2) return null; const { spots } = now; const count = model.groups.length;
    for (let i = 0; i < count; i++) { const spot = spots[i]; if (z < spot.z - 0.05 || z > spot.z + spot.depth + 0.05 || x < spot.x - GAP || x > spot.x + Math.min(spot.cell, spot.width + STEP)) continue; return x < spot.x + 0.12 ? { index: i } : { into: model.groups[i].id }; }
    return { index: spots.slice(0, count).filter((spot) => spot.end < z || (spot.z <= z && spot.x < x)).length };
  }
  const aim = (point) => { const found = target(point); if (found?.into !== drag.into || found?.index !== drag.index) { drag.into = found?.into; drag.index = found?.index; place(); } return found; };
  const take = (objects, point, height) => { carrier.position.copy(raise(point, height)).setY(0); root.updateMatrixWorld(true); for (const object of objects) { carrier.attach(object); object.userData.goal = null; } };
  const settle = () => { if (!model || drag) return; for (const object of [...carrier.children]) root.attach(object); place(); stage.invalidate(); };
  /** Suelta lo que se lleva. Con wait se queda ahí hasta que responda la sala; si nada cambia, regresa. */
  const release = (wait) => { drag = null; clearTimeout(timer); if (wait) { mark.visible = false; timer = setTimeout(settle, 900); } else settle(); stage.invalidate(); };

  const dragTile = (id) => ({
    start(point) {
      clearTimeout(timer); settle(); const ids = model.picked.has(id) ? [...model.picked] : [id]; drag = { ids, main: id }; const objects = [id, ...ids.filter((other) => other !== id)].map((other) => tiles.get(other)).filter(Boolean); if (!point) return;
      take(objects, point, TABLE_H + CARRY); objects.forEach((object, i) => stage.tween(object, { position: new THREE.Vector3(i * 0.5, TABLE_H + CARRY + i * 0.06, 0), quaternion: flat, scale: 1.07 }, { ms: 160 })); place();
    },
    move(point, [x, y]) { if (!point || !drag) return; const at = raise(point, TABLE_H + CARRY); carrier.position.set(at.x, 0, at.z); if (model.hand(x, y, id)) aim(null); else aim(point); },
    drop(point, key, [x, y]) { if (!drag?.ids) { model.hand(); release(false); return; } const { ids } = drag; const home = model.hand(x, y, id); model.hand(); const found = home ? null : aim(point); release(home ? model.take(ids) : Boolean(found) && model.drop(ids, found)); },
    cancel() { model.hand(); release(false); },
  });
  const dragGroup = (id) => ({ hold: true,
    start(point) {
      clearTimeout(timer); settle(); const index = model.groups.findIndex((group) => group.id === id); const tray = trays.get(id); if (index < 0 || !point) return; drag = { group: id, index, from: index };
      take([tray, ...model.groups[index].tiles.map((tile) => tiles.get(tile.id))], point, TABLE_H + CARRY); for (const object of carrier.children) stage.tween(object, { position: object.position.clone().setY(object.position.y + CARRY) }, { ms: 200 }); drag.corner = tray.position.clone(); place();
    },
    move(point) { // se abre el hueco más cercano a lo que se lleva
      if (!point || !drag?.group) return; const at = raise(point, TABLE_H + CARRY); carrier.position.set(at.x, 0, at.z); const x = at.x + drag.corner.x; const z = at.z + drag.corner.z; const was = drag.index; let best = Infinity; let index = was;
      for (let i = 0; i < model.groups.length; i++) { drag.index = i; const spot = arranged(order()).spots[i]; const gap = Math.hypot(spot.x - x, spot.z - z); if (gap < best - 0.01) { best = gap; index = i; } } drag.index = index; if (index !== was) place();
    },
    drop() { if (!drag?.group) { release(false); return; } const { index, from } = drag; release(index !== from && model.arrange(id, index)); },
    cancel() { release(false); },
  });

  function update(next) {
    model = next; applyTheme(); const seat = fit(); const same = size.width === seat.width && size.depth === seat.depth;
    if (!same) { table.geometry.dispose(); table.geometry = slab(seat.width, TABLE_H, seat.depth, 0.5).translate(seat.width / 2, 0, seat.depth / 2); root.position.set(-seat.width / 2, 0, -seat.depth / 2); }
    size = seat; stage.frame({ width: size.width, depth: size.depth, height: TILE_Y + TILE_H, tilt: TILT });
    const loose = new Set(model.groups.flatMap((group) => group.tileIds)); const groups = new Set(model.groups.map((group) => group.id));
    for (const [id, object] of tiles) if (!loose.has(id)) { stage.free(object); tiles.delete(id); } for (const [id, tray] of trays) if (!groups.has(id)) { dropTray(tray); trays.delete(id); }
    if ((drag?.group && !groups.has(drag.group)) || (drag?.main && !loose.has(drag.main))) drag = null; else if (drag?.group) drag.index = Math.min(drag.index, model.groups.length - 1); else if (drag?.into && !groups.has(drag.into)) drag.into = undefined; if (drag?.index > model.groups.length) drag.index = model.groups.length; // otra persona cambió la mesa a medio arrastre
    for (const group of model.groups) if (!trays.has(group.id)) trays.set(group.id, makeTray());
    const { landed } = model.table;
    for (const tile of model.groups.flatMap((group) => group.tiles)) if (!tiles.has(tile.id)) { const object = makeTile(tile); tiles.set(tile.id, object); if (landed?.ids.includes(tile.id) && landed.point) { object.position.copy(raise(landed.point, TABLE_H + CARRY)); model.table.landed = null; } else object.position.set(size.width / 2, TILE_Y + 0.6, size.depth + 1.3); } // de donde se soltó, o del frente
    if (!drag) { clearTimeout(timer); for (const object of [...carrier.children]) root.attach(object); } place(); for (const tray of trays.values()) if (!tray.userData.born) { tray.userData.born = true; if (!first) { const { position } = tray.userData.goal; tray.position.copy(position); tray.userData.goal = null; tray.scale.setScalar(0.85); put(tray, position, { ms: 240 }); } }

    const many = Math.min(6, Math.ceil(model.bag / 15)); stack.forEach((node, i) => { node.visible = i < many; }); if (size.wide) pile.position.set(size.width - PILE / 2, TABLE_H, size.depth - STEP * 1.5 - 0.3); else pile.position.set(size.width - STEP * 1.5 - 0.3, TABLE_H, size.top - TILE_D / 2 - 0.25); pile.rotation.y = size.wide ? Math.PI / 2 : 0;
    const { watch } = model; if (model.bag && !watch) stage.button(pile, { key: 'bag', label: `Tomar ficha de la pila: quedan ${model.bag}`, run: model.draw });
    model.groups.forEach((group, at) => {
      const adds = [...model.picked].some((id) => !group.tileIds.includes(id)); stage.button(trays.get(group.id), { key: `a${group.id}`, label: adds ? `Añadir a la jugada ${at + 1}` : `Jugada ${at + 1}`, disabled: !adds, run: () => model.drop([...model.picked], { into: group.id }), grab: watch ? undefined : dragGroup(group.id) });
      for (const tile of group.tiles) stage.button(tiles.get(tile.id), { key: tile.id, label: tile.joker ? 'Comodín' : `${tile.number} ${tile.color}`, disabled: watch, run: () => model.toggle(tile.id), grab: watch ? undefined : dragTile(tile.id) });
    });
    if (model.picked.size) stage.button(slot, { key: 'new', label: 'Nueva jugada', run: () => model.drop([...model.picked], {}) });
  }
  let upright = null; const turned = new ResizeObserver(() => { const tall = stage.box.clientHeight > stage.box.clientWidth; if (upright !== null && tall !== upright && model) { drag = null; stage.refresh(); } upright = tall; }); turned.observe(stage.box); // al girar el teléfono cambian las columnas

  return {
    update(next) {
      /** Para lo que viene de la mano: over(punto) marca el destino y lo devuelve; sin punto, lo borra. */
      next.table.over = (point) => { if (!point) { if (drag?.hand) { drag = null; place(); stage.invalidate(); } return null; } if (!drag) { clearTimeout(timer); settle(); drag = { ids: [], hand: true }; } const found = aim(point); stage.invalidate(); return found; };
      update(next); first = false;
    },
    dispose() {
      clearTimeout(timer); turned.disconnect(); for (const tray of trays.values()) dropTray(tray);
      for (const geometry of [table.geometry, tileGeo, faceGeo, haloGeo, gripGeo, plusGeo, slotGeo, unit]) geometry.dispose(); for (const material of [tableMat, trayMat, gripMat, addMat, backMat, haloMat, markMat, plusMat, slotMat, hidden, ...Object.values(bodies), ...faces.values()]) material.dispose();
    },
  };
}
