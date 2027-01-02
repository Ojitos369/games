// Catán en 3D: la isla sobre la mesa. La partida, los lugares que se tocan y lo que hacen llegan en model (islas.js); aquí solo se dibuja.
// Geometría de islas-mapa.js: un hexágono mide 1 del centro a la punta. El mar está en y=0.
import { THREE, canvasTexture, pawnGeometry, slab } from './escena.js';
import { ART, TONE, pipsOf } from './islas-mapa.js';

const SAND = 0.1; const TOP = 0.2; // altura de la playa (caminos y pueblos) y de los terrenos
const TOKEN = 0.27; // la ficha va al frente del hexágono para que el relieve no la tape
const ROLL = 780; // lo que tardan los dados en detenerse
const UP = new THREE.Vector3(0, 1, 0);
const FACES = [[3, 1, 0, 0], [4, -1, 0, 0], [1, 0, 1, 0], [6, 0, -1, 0], [2, 0, 0, 1], [5, 0, 0, -1]]; // valor y dirección de cada cara de BoxGeometry
const PIPS = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [-1, 0], [-1, 1], [1, -1], [1, 0], [1, 1]] };
const noise = (seed) => { const v = Math.sin(seed * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); }; // igual en todas las pantallas
/** Colorea cada vértice: paint(x, y, z) devuelve un color. Así cada adorno es una sola malla. */
function tinted(geometry, paint) {
  const { position } = geometry.attributes; const colors = new Float32Array(position.count * 3); const color = new THREE.Color();
  for (let i = 0; i < position.count; i++) color.set(paint(position.getX(i), position.getY(i), position.getZ(i))).toArray(colors, i * 3);
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3)); return geometry;
}
const lathe = (points, sides, paint) => tinted(new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), sides), paint);
function rock(radius, height) {
  const geometry = new THREE.ConeGeometry(radius, height, 7, 4).translate(0, height / 2, 0); const { position } = geometry.attributes;
  for (let i = 0; i < position.count; i++) { const y = position.getY(i); if (y > height * 0.95) continue; const k = 0.82 + 0.36 * noise(Math.round(position.getX(i) * 90) + Math.round(position.getZ(i) * 70) * 3 + Math.round(y * 50)); position.setX(i, position.getX(i) * k); position.setZ(i, position.getZ(i) * k); }
  geometry.computeVertexNormals(); return tinted(geometry, (x, y) => (y > height * 0.68 ? '#ffffff' : y > height * 0.3 ? '#8d98a6' : '#6b7684'));
}
const outline = (points, depth) => new THREE.ExtrudeGeometry(new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y))), { depth, bevelEnabled: true, bevelSize: 0.014, bevelThickness: 0.014, bevelSegments: 2 }).translate(0, 0.01, -depth / 2);
const hexRing = (inner, outer) => new THREE.RingGeometry(inner, outer, 6, 1, Math.PI / 6).rotateX(-Math.PI / 2);

/** Adornos por terreno: [qué, x, z, tamaño]. */
const DECOR = {
  madera: [['tree', -0.5, -0.2, 1], ['tree', -0.27, -0.44, 1.15], ['tree', 0.02, -0.66, 1], ['tree', 0.3, -0.43, 1.2], ['tree', 0.54, -0.18, 1], ['tree', 0.02, -0.27, 1.25], ['tree', -0.6, 0.18, 0.9], ['tree', 0.62, 0.2, 0.85], ['tree', -0.27, -0.13, 0.9], ['tree', 0.3, -0.12, 0.95]],
  mineral: [['rock', 0, -0.36, 1.1], ['rock', -0.44, -0.12, 0.72], ['rock', 0.44, -0.14, 0.82], ['rock', -0.62, 0.2, 0.34], ['rock', 0.64, 0.2, 0.3]],
  arcilla: [['mound', -0.3, -0.34, 1.05], ['mound', 0.3, -0.26, 1.25], ['mound', -0.62, 0.1, 0.55], ['brick', 0.58, 0.18, 1], ['brick', 0.02, -0.64, 1], ['brick', -0.05, -0.12, 1]],
  lana: [['hill', 0.28, -0.36, 1], ['hill', -0.42, -0.22, 0.75], ['sheep', -0.3, -0.42, 1], ['sheep', 0.5, -0.02, 1], ['sheep', 0.04, -0.2, 1], ['sheep', -0.58, 0.16, 0.85]],
  trigo: Array.from({ length: 52 }, (_, i) => { const row = Math.floor(i / 13); return ['wheat', -0.66 + (i % 13) * 0.11, -0.52 + row * 0.16, 0.85 + 0.3 * noise(i)]; }).filter(([, x, z]) => Math.abs(z) < 0.84 - Math.abs(x) * 0.577 && !(z > -0.12 && Math.abs(x) < 0.34)),
  desierto: [['cactus', -0.34, -0.3, 1], ['cactus', 0.42, -0.1, 0.75], ['dune', 0.18, -0.42, 1], ['dune', -0.5, 0.12, 0.7], ['dune', 0.3, 0.42, 0.8]],
};
function decorShapes() {
  const fleece = (x, y) => (y > 0.1 ? '#ffffff' : '#ded8cc');
  const sheep = new THREE.IcosahedronGeometry(0.1, 2).scale(1.3, 1, 0.95).translate(0, 0.13, 0);
  return {
    tree: lathe([[0, 0], [0.035, 0], [0.035, 0.1], [0.155, 0.1], [0.075, 0.26], [0.12, 0.26], [0.05, 0.39], [0.08, 0.39], [0, 0.55]], 9, (x, y) => (y < 0.1 && Math.hypot(x, 0) < 0.04 ? '#6b4526' : y < 0.27 ? '#1f5c33' : y < 0.4 ? '#2b7340' : '#3b8a4d')),
    rock: rock(0.36, 0.66),
    mound: lathe([[0, 0], [0.27, 0], [0.25, 0.1], [0.19, 0.11], [0.17, 0.2], [0.11, 0.21], [0.09, 0.27], [0, 0.28]], 10, (x, y) => (y < 0.105 ? '#a8481f' : y < 0.205 ? '#c96538' : '#e08a5c')),
    brick: tinted(slab(0.2, 0.09, 0.12, 0.015), () => '#8f3a19'),
    hill: tinted(new THREE.SphereGeometry(0.3, 18, 10, 0, 7, 0, Math.PI / 2).scale(1, 0.34, 0.8), () => '#79b340'),
    sheep: tinted(sheep, fleece), face: tinted(new THREE.SphereGeometry(0.052, 12, 10).scale(1.15, 1, 0.9).translate(-0.15, 0.16, 0.01), () => '#38343a'),
    wheat: lathe([[0, 0], [0.014, 0], [0.014, 0.14], [0.042, 0.19], [0.034, 0.28], [0, 0.34]], 6, (x, y) => (y < 0.15 ? '#b98a1c' : '#ffd24d')),
    cactus: tinted(new THREE.CapsuleGeometry(0.055, 0.3, 4, 10).translate(0, 0.2, 0), () => '#4f8a48'), arm: tinted(new THREE.CapsuleGeometry(0.036, 0.1, 4, 8).translate(0.115, 0.24, 0), () => '#5b9852'), bar: tinted(new THREE.CapsuleGeometry(0.03, 0.08, 3, 8).rotateZ(Math.PI / 2).translate(0.07, 0.18, 0), () => '#4f8a48'),
    dune: tinted(new THREE.SphereGeometry(0.28, 18, 8, 0, 7, 0, Math.PI / 2).scale(1, 0.26, 0.55), () => '#ecd59a'),
  };
}
const WITH = { sheep: ['face'], cactus: ['arm', 'bar'] };
const disc = (ctx, color) => { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(128, 128, 126, 0, 7); ctx.fill(); };
const tokenTexture = (number) => canvasTexture(`islas#${number}`, 256, 256, (ctx) => {
  disc(ctx, '#8b6a3c'); ctx.fillStyle = '#fbf0d6'; ctx.beginPath(); ctx.arc(128, 128, 114, 0, 7); ctx.fill(); const red = number === 6 || number === 8; ctx.fillStyle = red ? '#c1121f' : '#2a2118';
  ctx.font = `${red ? 900 : 800} 142px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(number), 128, 112);
  const dots = pipsOf(number); for (let i = 0; i < dots; i++) { ctx.beginPath(); ctx.arc(128 + (i - (dots - 1) / 2) * 25, 198, 9.5, 0, 7); ctx.fill(); }
});
const portTexture = (kind) => canvasTexture(`islas@${kind}`, 256, 256, (ctx) => {
  disc(ctx, '#6b4526'); ctx.fillStyle = kind === 'any' ? '#fff7e6' : TONE[kind]; ctx.beginPath(); ctx.arc(128, 128, 112, 0, 7); ctx.fill(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  if (kind === 'any') { ctx.fillStyle = '#2a2118'; ctx.font = '900 112px system-ui, sans-serif'; ctx.fillText('3:1', 128, 134); return; }
  ctx.save(); ctx.translate(62, 20); ctx.scale(5.5, 5.5); for (const [color, path] of ART[kind]) { ctx.fillStyle = color; ctx.fill(new Path2D(path)); } ctx.restore();
  ctx.font = '900 76px system-ui, sans-serif'; ctx.lineWidth = 14; ctx.lineJoin = 'round'; ctx.strokeStyle = '#2a2118'; ctx.strokeText('2:1', 128, 190); ctx.fillStyle = '#ffffff'; ctx.fillText('2:1', 128, 190);
});
const seaTexture = () => canvasTexture('islas-mar', 1024, 1024, (ctx, w) => {
  const deep = ctx.createRadialGradient(w / 2, w / 2, w * 0.3, w / 2, w / 2, w * 0.52); deep.addColorStop(0, '#6fd0dc'); deep.addColorStop(0.35, '#35a3c4'); deep.addColorStop(1, '#1d6f9f'); ctx.fillStyle = deep; ctx.fillRect(0, 0, w, w);
  ctx.strokeStyle = 'rgba(255,255,255,.34)'; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
  for (let i = 0; i < 150; i++) { const x = noise(i) * w; const y = noise(i + 500) * w; ctx.beginPath(); ctx.moveTo(x - 15, y); ctx.quadraticCurveTo(x - 7, y - 8, x, y); ctx.quadraticCurveTo(x + 7, y - 8, x + 15, y); ctx.stroke(); }
});
const dieTexture = (value) => canvasTexture(`islas-dado${value}`, 128, 128, (ctx) => { ctx.fillStyle = '#fffaf0'; ctx.fillRect(0, 0, 128, 128); ctx.fillStyle = value === 1 ? '#c1121f' : '#1f2a30'; for (const [x, y] of PIPS[value]) { ctx.beginPath(); ctx.arc(64 + x * 33, 64 + y * 33, value === 1 ? 17 : 13, 0, 7); ctx.fill(); } });

export function create(stage) {
  const { scene } = stage; stage.turns = true; const canvas = stage.box.querySelector('canvas');
  const shapes = { road: new THREE.BoxGeometry(0.66, 0.13, 0.13).translate(0, 0.065, 0), town: outline([[-0.15, 0], [0.15, 0], [0.15, 0.19], [0, 0.34], [-0.15, 0.19]], 0.26).scale(1.25, 1.2, 1.15).rotateY(0.5), city: outline([[-0.27, 0], [0.27, 0], [0.27, 0.22], [0.02, 0.22], [0.02, 0.42], [-0.125, 0.56], [-0.27, 0.42]], 0.3).scale(1.2, 1.2, 1.15).rotateY(0.35) };
  const rims = { road: new THREE.BoxGeometry(0.71, 0.11, 0.2).translate(0, 0.05, 0), town: shapes.town.clone().scale(1.17, 1.07, 1.17), city: shapes.city.clone().scale(1.12, 1.05, 1.12) }; const rim = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.BackSide }); // orilla blanca: cada pieza se distingue de su terreno
  const marks = { edge: [new THREE.PlaneGeometry(0.62, 0.22), new THREE.PlaneGeometry(0.55, 0.13)].map((g) => g.rotateX(-Math.PI / 2)), node: [new THREE.CircleGeometry(0.19, 24), new THREE.CircleGeometry(0.135, 24)].map((g) => g.rotateX(-Math.PI / 2)), town: [new THREE.RingGeometry(0.28, 0.4, 32), new THREE.RingGeometry(0.31, 0.37, 32)].map((g) => g.rotateX(-Math.PI / 2)), hex: [hexRing(0.72, 0.93), hexRing(0.77, 0.88)] };
  let land = null; let landKey = ''; let model = null; let tick = null; let dice = []; let marked = []; const pieces = new Map(); const paints = new Map(); let robber = null; let carried = false; let shown = ''; let ghost = null; let pointer = null;
  const pad = new THREE.Mesh(new THREE.PlaneGeometry(40, 40).rotateX(-Math.PI / 2).translate(0, SAND, 0), new THREE.MeshBasicMaterial()); pad.visible = false; scene.add(pad);
  const solid = (geometry, material, x = 0, y = 0, z = 0, into = scene) => { const node = new THREE.Mesh(geometry, material); node.position.set(x, y, z); node.castShadow = node.receiveShadow = true; into.add(node); return node; };
  const many = (geometry, material, places, into) => { const node = new THREE.InstancedMesh(geometry, material, places.length); const at = new THREE.Object3D(); places.forEach(([x, y, z, size = 1, turn = 0], i) => { at.position.set(x, y, z); at.rotation.y = turn; at.scale.setScalar(size); at.updateMatrix(); node.setMatrixAt(i, at.matrix); }); into.add(node); return node; };
  const paint = (id) => { const index = model.g.players.findIndex((p) => p.id === id); if (!paints.has(index)) paints.set(index, stage.material(0xffffff, { roughness: 0.42 })); return paints.get(index); };

  function build({ map, g }) {
    if (land) stage.free(land); land = new THREE.Group(); scene.add(land); const big = map.n === 3; const reach = Math.sqrt(3) * map.n + 1.95;
    const wood = stage.material(0xb98a55, { roughness: 0.7 }); const plank = stage.material(0x8a5f35, { roughness: 0.8 });
    solid(new THREE.CylinderGeometry(reach + 0.2, reach + 0.28, 0.4, 6).rotateY(Math.PI / 6), wood, 0, -0.26, 0, land);
    solid(new THREE.CylinderGeometry(reach, reach, 0.3, 6).rotateY(Math.PI / 6), [wood, stage.material(0xffffff, { map: seaTexture(), roughness: 0.35 }), wood], 0, -0.15, 0, land);
    many(new THREE.CylinderGeometry(1.1, 1.2, 0.05, 6), new THREE.MeshBasicMaterial({ color: 0xbfeaf0, transparent: true, opacity: 0.5, depthWrite: false }), map.hexes.map(({ x, z }) => [x, -0.005, z]), land); // espuma
    many(new THREE.CylinderGeometry(1, 1.05, SAND + 0.05, 6), stage.material(0xf0d9a0, { roughness: 0.95 }), map.hexes.map(({ x, z }) => [x, (SAND - 0.05) / 2, z]), land).receiveShadow = true;
    const tops = many(new THREE.CylinderGeometry(0.885, 0.915, TOP - SAND, 6), stage.material(0xffffff, { roughness: 0.9 }), map.hexes.map(({ x, z }) => [x, (TOP + SAND) / 2, z]), land); tops.receiveShadow = true;
    g.hexes.forEach((hex, i) => tops.setColorAt(i, new THREE.Color(TONE[hex.t]).offsetHSL(0, 0, (noise(i) - 0.5) * 0.04))); tops.instanceColor.needsUpdate = true;
    const places = {}; g.hexes.forEach((hex, i) => DECOR[hex.t].forEach(([what, x, z, size], j) => { const turn = what === 'sheep' ? (noise(i * 7 + j) - 0.5) * 2 : what === 'cactus' ? 0 : noise(i * 7 + j) * 6.3; for (const part of [what, ...(WITH[what] || [])]) (places[part] ||= []).push([map.hexes[i].x + x, TOP, map.hexes[i].z + z, size * (what === 'wheat' ? 1 : 0.92 + 0.16 * noise(i + j * 5)), turn]); }));
    const decor = stage.material(0xffffff, { vertexColors: true, roughness: 0.85, flatShading: false }); const faceted = stage.material(0xffffff, { vertexColors: true, roughness: 0.9, flatShading: true }); const shape = decorShapes();
    for (const [what, geometry] of Object.entries(shape)) { if (!places[what]) { geometry.dispose(); continue; } const node = many(geometry, ['rock', 'tree', 'mound'].includes(what) ? faceted : decor, places[what], land); node.castShadow = what !== 'face'; node.receiveShadow = true; }
    const size = big ? 0.37 : 0.34; const chips = g.hexes.flatMap((hex, i) => (hex.n ? [[map.hexes[i].x, TOP, map.hexes[i].z + TOKEN]] : [])); many(new THREE.CylinderGeometry(size, size, 0.06, 32).translate(0, 0.03, 0), stage.material(0xe2c892), chips, land).castShadow = true;
    const face = new THREE.CircleGeometry(size, 32).rotateX(-Math.PI / 2); g.hexes.forEach((hex, i) => { if (hex.n) solid(face, new THREE.MeshBasicMaterial({ map: tokenTexture(hex.n) }), map.hexes[i].x, TOP + 0.064, map.hexes[i].z + TOKEN, land).castShadow = false; });
    const raft = new THREE.CylinderGeometry(0.4, 0.34, 0.12, 24); const sign = new THREE.CircleGeometry(0.385, 32).rotateX(-Math.PI / 2); const pier = new THREE.BoxGeometry(1, 0.05, 0.1);
    for (const { edge, kind } of g.ports) {
      const { x, z, a, b } = map.edges[edge]; const { out } = map.coast.find((side) => side.edge === edge); const [u, v] = [x + out[0] * 0.72, z + out[1] * 0.72];
      solid(raft, plank, u, 0.06, v, land); solid(sign, new THREE.MeshBasicMaterial({ map: portTexture(kind) }), u, 0.125, v, land).castShadow = false;
      for (const end of [a, b]) { const { x: ex, z: ez } = map.nodes[end]; const bridge = solid(pier, plank, (u + ex) / 2, 0.06, (v + ez) / 2, land); bridge.scale.x = Math.hypot(u - ex, v - ez) - 0.3; bridge.rotation.y = Math.atan2(-(v - ez), u - ex); }
    }
    const grow = big ? 1.3 : 1; const corner = [-reach * 0.83, reach * 0.66]; if (!dice.length) dice = [0, 1].map(() => { const order = FACES.map(([value]) => stage.material(0xffffff, { map: dieTexture(value), roughness: 0.35 })); const node = solid(new THREE.BoxGeometry(0.62, 0.62, 0.62), order); node.scale.setScalar(grow); return node; });
    dice.forEach((node, i) => { node.userData.home = new THREE.Vector3(corner[0] + i * 0.78 * grow, 0.31 * grow - 0.4, corner[1] + i * 0.34 * grow); node.position.copy(node.userData.home); });
    stage.frame({ width: reach * 2, depth: reach * 1.8, height: 0.2, tilt: 62, y: big ? -0.6 : -0.45 });
  }
  const faceUp = (value, yaw) => { const [, x, y, z] = FACES.find(([face]) => face === value); return new THREE.Quaternion().setFromAxisAngle(UP, yaw).multiply(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(x, y, z), UP)); };
  /** Caen rodando desde fuera de la mesa y siempre terminan con la cara pedida. */
  function throwDice(values) {
    dice.forEach((node, i) => {
      const { home } = node.userData; const rnd = () => new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6)); const path = [[1.5, 0, 260, 0], [0.75, 0.9, 260, 0.9], [0.2, 0.3, 160, 0.3]];
      node.position.copy(home).add(new THREE.Vector3(2.6 + i * 0.5, 3.2, 1.2)); node.quaternion.copy(rnd());
      const go = (at) => { const last = at === path.length; const [away, , ms, arc] = path[at] || [0, 0, 100, 0]; stage.tween(node, { position: home.clone().add(new THREE.Vector3(away, 0, away * 0.3)), quaternion: last || at === path.length - 1 ? faceUp(values[i], 0.25 + i * 0.5) : rnd() }, { ms, arc, done: last ? undefined : () => go(at + 1) }); }; go(0);
    });
  }
  const spotAt = ({ t, i }) => { const { x, z } = model.map[t === 'edge' ? 'edges' : t === 'hex' ? 'hexes' : 'nodes'][i]; return [x, z]; };
  function place(key, kind, id, x, z, turn) {
    let node = pieces.get(key); if (node && (node.userData.kind !== kind || node.userData.id !== id)) { stage.free(node); node = null; }
    if (!node) { node = solid(shapes[kind], paint(id), x, SAND, z); node.userData = { kind, id, shared: true }; const edge = new THREE.Mesh(rims[kind], rim); edge.userData.shared = true; node.add(edge); node.rotation.y = turn; pieces.set(key, node); if (tick !== null && model.g.tick > tick) { node.position.y = 2.4; stage.tween(node, { position: new THREE.Vector3(x, SAND, z) }, { ms: 420 }); } }
    node.material = paint(id);
  }
  const ray = new THREE.Raycaster();
  /** Lugar válido más cercano al dedo: así basta tocar cerca, también en pantallas pequeñas. */
  function nearest() {
    if (!pointer || !model?.spots.length) return null; const r = canvas.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2(((pointer[0] - r.left) / r.width) * 2 - 1, 1 - ((pointer[1] - r.top) / r.height) * 2), stage.camera); const hit = ray.intersectObject(pad)[0]; if (!hit) return null;
    let best = null; let least = model.spots[0].t === 'hex' ? 1 : 0.8; for (const spot of model.spots) { const [x, z] = spotAt(spot); const far = Math.hypot(hit.point.x - x, hit.point.z - z); if (far < least) { least = far; best = spot; } } return best;
  }
  function preview() {
    const spot = nearest(); if (ghost) ghost.visible = false; if (!spot) { stage.invalidate(); return; } const shape = model.shape === 'hex' ? robber.geometry : shapes[model.shape]; if (!shape) return;
    ghost ||= solid(shape, stage.material(0xffffff, { transparent: true, opacity: 0.82 })); ghost.userData.shared = true; ghost.geometry = shape; const [x, z] = spotAt(spot); ghost.visible = true; ghost.scale.setScalar(spot.t === 'hex' ? robber.scale.x : 1.06); ghost.rotation.y = spot.t === 'edge' ? model.map.edges[spot.i].turn : 0;
    ghost.position.set(x + (spot.t === 'hex' ? 0.42 : 0), spot.t === 'hex' ? TOP : SAND, z + (spot.t === 'hex' ? 0.12 : 0)); ghost.material.color.copy(spot.t === 'hex' ? robber.material.color : stage.css(`--p${model.me % 12}`)); stage.invalidate();
  }
  const track = (event) => { if (!event.isPrimary) return; pointer = [event.clientX, event.clientY]; if (event.type === 'pointerdown' || event.pointerType === 'mouse') preview(); };
  canvas.addEventListener('pointerdown', track); canvas.addEventListener('pointermove', track); canvas.addEventListener('pointerleave', () => { pointer = null; if (ghost?.visible) { ghost.visible = false; stage.invalidate(); } });

  function mark() {
    for (const node of marked) node.removeFromParent(), node.material.dispose(), node.dispose(); marked = []; const { spots, shape, me } = model; if (!spots.length) return;
    const style = spots[0].t === 'node' && shape === 'city' ? 'town' : spots[0].t; const colors = [new THREE.Color(0xffffff), style === 'hex' ? new THREE.Color(0xffb703) : stage.css(`--p${me % 12}`)];
    marked = ['edge', 'node', 'hex'].flatMap((t) => { const list = spots.filter((spot) => spot.t === t); if (!list.length) return []; return marks[t === 'node' ? (style === 'town' ? 'town' : 'node') : t].map((geometry, layer) => { const node = many(geometry, new THREE.MeshBasicMaterial({ color: colors[layer], transparent: true, opacity: 0.92, depthTest: false }), list.map((spot) => { const [x, z] = spotAt(spot); return [x, 0.27 + layer * 0.01, z, 1, t === 'edge' ? model.map.edges[spot.i].turn : 0]; }), scene); node.renderOrder = 3 + layer; return node; }); });
  }
  let glow = [];
  function shine(hexes, delay) {
    for (const node of glow) stage.free(node); glow = [];
    for (const i of hexes) { const { x, z } = model.map.hexes[i]; const node = new THREE.Mesh(hexRing(0.8, 0.98), new THREE.MeshBasicMaterial({ color: 0xffe066, depthTest: false, transparent: true })); node.renderOrder = 6; node.position.set(x, 0.3, z); node.scale.setScalar(0.001); scene.add(node); glow.push(node); stage.tween(node, { scale: 1 }, { ms: 380, delay, done: () => stage.tween(node, { scale: 1.06 }, { ms: 1100, done: () => stage.free(node) }) }); }
  }
  return {
    update(next) {
      model = next; const { g, map } = model; const key = JSON.stringify([g.hexes, g.ports]); if (key !== landKey) { build(model); landKey = key; }
      for (let i = 0; i < g.players.length; i++) { paint(g.players[i].id).color.copy(stage.css(`--p${i % 12}`)).multiplyScalar(1.12); }
      const live = new Set(); for (const [at, id] of Object.entries(g.edges)) { const { x, z, turn } = map.edges[at]; place(`e${at}`, 'road', id, x, z, turn); live.add(`e${at}`); }
      for (const [at, { p, city }] of Object.entries(g.nodes)) { const { x, z } = map.nodes[at]; place(`n${at}`, city ? 'city' : 'town', p, x, z, 0); live.add(`n${at}`); }
      for (const [id, node] of pieces) if (!live.has(id)) { stage.free(node); pieces.delete(id); }
      const den = map.hexes[g.robber]; const post = new THREE.Vector3(den.x + 0.42, TOP, den.z + 0.12);
      if (!robber) { robber = solid(pawnGeometry(), stage.material(0x2b2d33, { roughness: 0.5 })); robber.scale.setScalar(0.2); robber.position.copy(post); } else if (!carried && !robber.position.equals(post)) stage.tween(robber, { position: post }, { ms: 900, arc: 1.4 });
      if (ghost) ghost.visible = false; mark();
      const fresh = tick !== null && g.tick > tick; const rolled = fresh && g.events.find((event) => event.type === 'roll');
      const faces = String(g.dice); if (rolled) throwDice(rolled.dice); else if (faces !== shown) dice.forEach((node, i) => node.quaternion.copy(faceUp(g.dice?.[i] ?? [3, 4][i], 0.25 + i * 0.5)));
      shown = faces; if (fresh) for (const event of g.events) if (event.type === 'gain') shine(event.hexes, rolled ? ROLL : 0);
      tick = g.tick;
      if (model.roll) dice.forEach((node, i) => stage.button(node, { key: `dado${i}`, label: 'Tirar los dados', run: model.roll }));
      if (model.spots.length) stage.button(pad, { key: 'isla', label: 'Isla', disabled: false, run: () => nearest()?.run() });
      if (model.shape === 'hex') stage.button(robber, { key: 'ladron', label: 'Ladrón', run: () => nearest()?.run(), grab: { // también se lleva arrastrando
        start() { carried = true; }, move(p) { if (p) robber.position.set(p.x, TOP + 0.7, p.z); preview(); }, cancel() { carried = false; stage.refresh(); },
        drop() { carried = false; const spot = nearest(); if (spot) spot.run(); else stage.refresh(); } } });
      for (const spot of model.spots) stage.button(new THREE.Object3D(), { key: `${spot.t}${spot.i}`, label: spot.label, run: spot.run });
      model.link.at = (i) => { const r = canvas.getBoundingClientRect(); const { x, z } = map.hexes[i]; const p = new THREE.Vector3(x, TOP, z).project(stage.camera); return [r.left + ((p.x + 1) / 2) * r.width, r.top + ((1 - p.y) / 2) * r.height]; };
    },
    /** Lo compartido puede no estar en la escena al cerrar; lo demás lo libera stage.dispose(). */
    dispose() { for (const item of [...Object.values(shapes), ...Object.values(rims), rim, ...Object.values(marks).flat(), ...paints.values()]) item.dispose(); },
  };
}
