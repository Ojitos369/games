// Dominó en 3D: fichas de marfil con dorso granate sobre un tapete con marco de madera. El acomodo llega resuelto en model.
import { THREE, canvasTexture, slab } from './escena.js';
import { INKS, pips } from '../domino.js';
import { piles } from './domino-acomodo.js';
const THICK = 0.44; // grosor de una ficha de 1×2
const RIM = 1.5;
const RACK = 0.62; // tamaño de las fichas de los rivales
const UP = new THREE.Vector3(0, 1, 0);

/** Capa granate abajo y marfil arriba, en una sola geometría con color por vértice. */
function tileGeometry() {
  const parts = [[slab(0.97, THICK * 0.42, 1.95, 0.15), 0, '#7d2030'], [slab(0.97, THICK * 0.6, 1.95, 0.15), THICK * 0.4, '#f3e8cd']]; const positions = []; const normals = []; const colors = [];
  for (const [geometry, y, tone] of parts) { geometry.translate(0, y, 0); const { position, normal } = geometry.attributes; const color = new THREE.Color(tone); for (let i = 0; i < position.count; i++) { positions.push(position.getX(i), position.getY(i), position.getZ(i)); normals.push(normal.getX(i), normal.getY(i), normal.getZ(i)); colors.push(color.r, color.g, color.b); } geometry.dispose(); }
  const all = new THREE.BufferGeometry(); all.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3)); all.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3)); all.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3)); return all;
}
/** Atlas de 4×3: del 0 al 9 y, en la celda 10, la línea con su perno de latón. */
const atlas = (colored) => canvasTexture(`domino-${colored}`, 1024, 768, (ctx) => {
  for (let value = 0; value < 10; value++) for (const [x, y, r] of pips(value)) {
    const k = 2.56; const cx = (value % 4) * 256 + x * k; const cy = Math.floor(value / 4) * 256 + y * k; const radius = r * k;
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(cx, cy + 4, radius + 1.5, 0, 7); ctx.fill(); ctx.fillStyle = colored ? INKS[value] : INKS[0]; ctx.beginPath(); ctx.arc(cx, cy, radius, 0, 7); ctx.fill();
    const shade = ctx.createLinearGradient(0, cy - radius, 0, cy + radius); shade.addColorStop(0, 'rgba(0,0,0,.6)'); shade.addColorStop(0.55, 'rgba(0,0,0,0)'); shade.addColorStop(1, 'rgba(255,255,255,.28)'); ctx.fillStyle = shade; ctx.fill();
  }
  const [x, y] = [2 * 256 + 128, 2 * 256 + 128]; ctx.fillStyle = '#857655'; ctx.fillRect(x - 100, y - 5, 200, 7); ctx.fillStyle = '#fff'; ctx.fillRect(x - 100, y + 2, 200, 4);
  const brass = ctx.createRadialGradient(x - 7, y - 8, 2, x, y, 22); brass.addColorStop(0, '#fff3c0'); brass.addColorStop(0.45, '#e0b04a'); brass.addColorStop(1, '#8a5d14'); ctx.fillStyle = brass; ctx.beginPath(); ctx.arc(x, y, 21, 0, 7); ctx.fill();
});
/** Cara de arriba: dos mitades y la línea central, con a hacia -z. */
function faceGeometry([a, b]) {
  const positions = []; const uvs = []; const index = [];
  const quad = (cell, z0, z1, y) => { const at = positions.length / 3; const u = (cell % 4) / 4; const v = 1 - Math.floor(cell / 4) / 3; positions.push(-0.47, y, z0, 0.47, y, z0, -0.47, y, z1, 0.47, y, z1); uvs.push(u, v, u + 0.25, v, u, v - 1 / 3, u + 0.25, v - 1 / 3); index.push(at, at + 2, at + 1, at + 1, at + 2, at + 3); };
  quad(a, -0.95, -0.01, THICK + 0.004); quad(b, 0.01, 0.95, THICK + 0.004); quad(10, -0.47, 0.47, THICK + 0.008);
  const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3)); geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); geometry.setIndex(index); geometry.computeVertexNormals(); return geometry;
}
const wood = () => canvasTexture('domino-madera', 512, 512, (ctx, w, t) => { ctx.fillStyle = '#8a5b38'; ctx.fillRect(0, 0, w, t); for (let i = 0; i < 190; i++) { const y = (i * 97.3) % t; ctx.strokeStyle = i % 3 ? `rgba(54,28,12,${0.08 + (i % 5) * 0.03})` : 'rgba(255,214,160,.08)'; ctx.lineWidth = 1 + (i % 4); ctx.beginPath(); ctx.moveTo(0, y); for (let x = 0; x <= w; x += 32) ctx.lineTo(x, y + Math.sin(x / 70 + i) * 5); ctx.stroke(); } });
const cloth = () => canvasTexture('domino-tapete', 512, 512, (ctx, w, t) => { ctx.fillStyle = '#1f7350'; ctx.fillRect(0, 0, w, t); for (let i = 0; i < 9000; i++) { ctx.fillStyle = i % 2 ? 'rgba(255,255,255,.035)' : 'rgba(0,0,0,.06)'; ctx.fillRect((i * 73.7) % w, (i * 191.3) % t, 2, 2); } });

export function create(stage) {
  const { scene } = stage; const tiles = new Map(); const faces = new Map(); const extras = []; let built = null; let seen = null; let round = null; let painted = '';
  const shared = (node) => { node.userData.shared = true; return node; }; const body = tileGeometry(); const bodyMaterial = stage.material(0xffffff, { vertexColors: true, roughness: 0.34 }); const ink = stage.material(0xffffff, { transparent: true, roughness: 0.5, depthWrite: false });
  const ghostBody = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.72, emissive: 0xffb300, emissiveIntensity: 0.16 });
  const hotBody = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.92, emissive: 0xffd24a, emissiveIntensity: 0.36 });
  const gold = new THREE.MeshBasicMaterial({ color: 0xffc928 }); const hotGold = new THREE.MeshBasicMaterial({ color: 0xfff08a }); const unseen = new THREE.MeshBasicMaterial();
  const halo = slab(1.3, 0.06, 2.28, 0.28); const hitBox = new THREE.BoxGeometry(1, 1, 1); const disc = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const face = (pair) => { const key = pair.join(); if (!faces.has(key)) faces.set(key, faceGeometry(pair)); return faces.get(key); };
  const make = (pair, material = bodyMaterial) => { const node = new THREE.Group(); const solid = shared(new THREE.Mesh(body, material)); solid.castShadow = material === bodyMaterial; solid.receiveShadow = true; node.add(solid); if (pair) { const top = shared(new THREE.Mesh(face(pair), ink)); top.receiveShadow = true; top.renderOrder = 1; node.add(top); } return node; };
  const lying = (piece) => new THREE.Quaternion().setFromAxisAngle(UP, piece.cross ? Math.atan2(-piece.dy, piece.dx) : Math.atan2(piece.dx, piece.dy));
  /** De pie, con la cara hacia su dueño (ox, oy). */
  const standing = (ox, oy) => { const out = new THREE.Vector3(ox, 0, oy); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(out, UP), out, UP)); };
  const facedown = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI);
  const keep = (node) => { scene.add(node); extras.push(node); return node; };

  function build({ mesa, seats, shape }) {
    const { W, H } = mesa; const grain = wood(); grain.wrapS = grain.wrapT = THREE.RepeatWrapping; grain.repeat.set(0.07, 0.07); const felt = cloth(); felt.wrapS = felt.wrapT = THREE.RepeatWrapping; felt.repeat.set(0.1, 0.1);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(W + 30, H + 30).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.22 })); ground.position.y = -0.88; ground.receiveShadow = true; scene.add(ground);
    const frame = new THREE.Mesh(slab(W + RIM * 2, 1, H + RIM * 2, 1.5), stage.material(0xc69a72, { map: grain, roughness: 0.5 })); frame.position.y = -0.86; frame.castShadow = true;
    const mat = new THREE.Mesh(slab(W, 0.1, H, 0.7), stage.material(0xa9bfae, { map: felt, roughness: 1 })); for (const node of [frame, mat]) { node.receiveShadow = true; scene.add(node); }
    const trim = new THREE.Mesh(slab(W + 0.24, 0.09, H + 0.24, 0.8), stage.material(0xc99a3f, { roughness: 0.35, metalness: 0.25 })); trim.position.y = 0.05; scene.add(trim); mat.position.y = 0.07;
    const count = (max) => { const node = new THREE.InstancedMesh(body, bodyMaterial, max); node.castShadow = node.receiveShadow = true; node.frustumCulled = false; node.count = 0; scene.add(node); return node; };
    const plates = seats.map((seat) => { const node = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 1.15).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true })); node.position.set(seat.x + seat.ox * (0.9 + RIM / 2), 0.2, seat.y + seat.oy * (0.9 + RIM / 2)); node.rotation.y = seat.side === 'R' ? -Math.PI / 2 : seat.side === 'L' ? Math.PI / 2 : 0; scene.add(node); return node; });
    const pool = new THREE.Mesh(hitBox, unseen); pool.visible = false; pool.scale.set(9, 1.6, 2.6); pool.position.set(mesa.pool.x, 0.8, mesa.pool.y); scene.add(pool); const ring = new THREE.Mesh(slab(7.6, 0.05, 2.1, 0.5), gold); ring.position.set(mesa.pool.x, 0.17, mesa.pool.y); scene.add(ring);
    const badge = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true })); badge.position.set(mesa.pool.x + 4.7, 0.2, mesa.pool.y); scene.add(badge);
    built = { hands: count(60), pool: count(60), plates, zone: pool, ring, badge };
    stage.frame({ width: W + RIM * 1.9, depth: H + RIM * 1.9, height: 1.4, tilt: shape === 'tall' ? 72 : shape === 'flat' ? 66 : 64, y: 0 });
  }
  const FLOOR = 0.17; // altura del tapete
  function instances(mesh, list) { const at = new THREE.Matrix4(); list.forEach(({ position, quaternion, scale }, i) => mesh.setMatrixAt(i, at.compose(position, quaternion, new THREE.Vector3().setScalar(scale)))); mesh.count = list.length; mesh.instanceMatrix.needsUpdate = true; }
  /** Dónde está la mano de alguien: su lugar en la mesa, o el borde cercano si es la tuya. */
  function seatSpot(model, id) { const seat = model.seats.find((item) => item.id === id); return seat ? { position: new THREE.Vector3(seat.x, FLOOR + 0.7, seat.y), quaternion: standing(seat.ox, seat.oy) } : { position: new THREE.Vector3(0, FLOOR + 1.5, model.mesa.H / 2 + 2.4), quaternion: standing(0, 1) }; }
  const poolSpot = (model) => new THREE.Vector3(model.mesa.pool.x, FLOOR + 1.2, model.mesa.pool.y);
  function fly(model, id, from, delay = 0) { const node = make(null); const to = seatSpot(model, id); node.position.copy(from); node.quaternion.copy(facedown); node.scale.setScalar(delay ? 0.001 : 0.8); scene.add(node); stage.tween(node, { position: to.position, quaternion: to.quaternion, scale: RACK }, { ms: 460, arc: 2, delay, done: () => node.removeFromParent() }); }
  function shout(model, id) {
    const map = canvasTexture('domino-paso', 256, 128, (ctx) => { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.roundRect(6, 14, 244, 100, 50); ctx.fill(); ctx.fillStyle = '#7a1f2b'; ctx.font = '800 64px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('Paso', 128, 68); });
    const node = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false })); const holder = new THREE.Group(); node.scale.set(5, 2.5, 1); node.renderOrder = 9; holder.add(node); const at = seatSpot(model, id).position; holder.position.set(at.x * 0.82, 2, id === model.me ? model.mesa.H / 2 - 4 : at.z * 0.8); holder.scale.setScalar(0.01); scene.add(holder);
    stage.tween(holder, { scale: 1 }, { ms: 260, done: () => stage.tween(holder, { scale: 0.01 }, { ms: 240, delay: 1700, done: () => { holder.removeFromParent(); node.material.dispose(); } }) });
  }
  function plate(mesh, seat) {
    const color = `#${stage.css(`--p${seat.index % 12}`).getHexString()}`; const label = seat.tag ? `${seat.tag} ${seat.name}` : seat.name;
    const key = `domino-${label}-${color}-${seat.active}-${seat.out}`; if (mesh.userData.key === key) return; mesh.userData.key = key;
    mesh.material.map = canvasTexture(key, 512, 112, (ctx) => { ctx.font = '700 60px system-ui, sans-serif'; let text = label; while (ctx.measureText(text).width > 390) text = `${text.slice(0, text.endsWith('…') ? -2 : -1)}…`; const w = Math.max(150, ctx.measureText(text).width + 76); ctx.globalAlpha = seat.out ? 0.45 : 1; ctx.fillStyle = color; ctx.beginPath(); ctx.roundRect(256 - w / 2, 10, w, 92, 46); ctx.fill(); ctx.lineWidth = seat.active ? 11 : 3; ctx.strokeStyle = seat.active ? '#ffd24a' : 'rgba(255,255,255,.35)'; ctx.stroke(); ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, 256, 59); }); mesh.material.needsUpdate = true;
  }

  return {
    update(model) {
      if (!built) build(model); const first = seen === null; const newRound = round !== null && round !== model.round;
      const fresh = !first && model.last && (model.last.n > seen || newRound); seen = model.last?.n ?? 0; const s = model.place.scale;
      if (painted !== String(model.colored)) { painted = String(model.colored); ink.map = atlas(model.colored); ink.needsUpdate = true; }
      for (const node of extras.splice(0)) { node.removeFromParent(); node.traverse((part) => { if (part.userData.own) part.material.dispose(); }); }
      // Cadena: cada ficha se desliza a su lugar; la nueva llega desde la mano de quien la jugó. Si el estado retrocede, no repite animaciones viejas.
      if (round !== model.round) { for (const node of tiles.values()) node.removeFromParent(); tiles.clear(); round = model.round; }
      const present = new Set(); const chosen = new Set(model.backs.filter((item) => item.chosen).map((item) => item.id));
      model.chain.forEach((item, i) => {
        present.add(item.id); const piece = model.place.pieces[i]; const to = { position: new THREE.Vector3(piece.x, FLOOR + (chosen.has(item.id) ? 0.7 : 0), piece.y), quaternion: lying(piece), scale: s }; const facing = `${item.a},${item.b}`; let node = tiles.get(item.id);
        if (node && node.userData.facing !== facing) { node.removeFromParent(); node = null; }
        if (!node) { node = make([item.a, item.b]); node.userData.facing = facing; tiles.set(item.id, node); scene.add(node); if (!first && fresh) { const from = seatSpot(model, item.owner); node.position.copy(from.position); node.quaternion.copy(from.quaternion); node.scale.setScalar(item.owner === model.me ? 1.2 : RACK); stage.tween(node, to, { ms: 560, arc: 2.2 }); } else { node.position.copy(to.position); node.quaternion.copy(to.quaternion); node.scale.setScalar(s); } }
        else if (!node.userData.to || !node.userData.to.position.equals(to.position) || node.userData.to.scale !== s || !node.userData.to.quaternion.equals(to.quaternion)) stage.tween(node, to, { ms: 360 });
        node.userData.to = to;
      });
      for (const [id, node] of tiles) if (!present.has(id)) { tiles.delete(id); stage.tween(node, { scale: 0.01 }, { ms: 200, done: () => node.removeFromParent() }); }
      // Rivales y pozo.
      const standingTiles = []; model.seats.forEach((seat, i) => { const size = Math.min(RACK, seat.len / Math.max(1, seat.count) / 1.06); const turn = standing(seat.ox, seat.oy); for (let n = 0; n < seat.count; n++) { const shift = (n - (seat.count - 1) / 2) * size * 1.06; standingTiles.push({ position: new THREE.Vector3(seat.x + (seat.ox ? 0 : shift), FLOOR + size, seat.y + (seat.ox ? shift : 0)), quaternion: turn, scale: size }); } plate(built.plates[i], seat); });
      instances(built.hands, standingTiles);
      instances(built.pool, piles(model.pool).map(([x, level], i) => ({ position: new THREE.Vector3(model.mesa.pool.x + x * 0.95, FLOOR + (level + 1) * THICK * 0.82, model.mesa.pool.y), quaternion: new THREE.Quaternion().setFromAxisAngle(UP, Math.sin(i * 7.1) * 0.05).multiply(facedown), scale: 0.82 })));
      built.ring.visible = model.urge && model.pool > 0; built.badge.visible = model.pool > 0;
      built.badge.material.map = canvasTexture(`domino-pozo-${model.pool}`, 96, 96, (ctx) => { ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.beginPath(); ctx.arc(48, 48, 44, 0, 7); ctx.fill(); ctx.fillStyle = '#fff'; ctx.font = '800 50px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(model.pool), 48, 52); }); built.badge.material.needsUpdate = true;
      if (model.pool) stage.button(built.zone, { key: 'pool', label: `Robar del pozo: ${model.pool} fichas`, disabled: !model.draw, run: () => model.draw?.() });
      // Extremos abiertos y fichas fantasma (hot al arrastrar una ficha sobre ese extremo).
      for (const mark of model.marks) { const node = keep(new THREE.Mesh(disc, new THREE.MeshBasicMaterial({ transparent: true, map: canvasTexture(`domino-fin-${mark.value}`, 128, 128, (ctx) => { ctx.fillStyle = '#ffd24a'; ctx.beginPath(); ctx.arc(64, 64, 60, 0, 7); ctx.fill(); ctx.fillStyle = '#2a1c00'; ctx.font = '800 84px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(mark.value), 64, 70); }) }))); node.userData.own = true; node.scale.setScalar(Math.max(1, s * 1.1)); node.position.set(mark.x, FLOOR + 0.02, mark.y); }
      for (const ghost of model.ghosts) {
        const node = keep(make(ghost.pair, ghost.hot ? hotBody : ghostBody)); node.position.set(ghost.x, FLOOR + (ghost.hot ? 0.28 : 0.16), ghost.y); node.quaternion.copy(lying(ghost)); node.scale.setScalar(s * (ghost.hot ? 1.07 : 1));
        const rim = shared(new THREE.Mesh(halo, ghost.hot ? hotGold : gold)); rim.position.y = ghost.hot ? -0.24 : -0.14; if (ghost.hot) rim.scale.setScalar(1.1); node.add(rim);
        const zone = keep(shared(new THREE.Mesh(hitBox, unseen))); zone.visible = false; zone.scale.set(Math.max(2.7, s * 2), 0.5, Math.max(2.7, s * 2)); zone.position.set(ghost.x, FLOOR + 0.5, ghost.y); stage.button(zone, { key: `end-${ghost.side}`, label: ghost.label, run: ghost.run });
      }
      for (const item of model.backs) stage.button(tiles.get(item.id), { key: `back-${item.id}`, label: item.label, run: item.run });
      if (!fresh) return; const { type, by } = model.last;
      if (type === 'draw') fly(model, by, poolSpot(model)); if (type === 'pass') shout(model, by);
      if (type === 'deal') for (const [i, id] of [...model.seats.map((seat) => seat.id), ...(model.watch ? [] : [model.me])].entries()) for (let n = 0; n < 3; n++) fly(model, id, new THREE.Vector3(0, FLOOR + 1, 0), 1 + i * 70 + n * 130);
    },
    dispose() { for (const geometry of faces.values()) geometry.dispose(); for (const item of [body, halo, hitBox, disc, bodyMaterial, ghostBody, hotBody, ink, gold, hotGold, unseen]) item.dispose(); },
  };
}
