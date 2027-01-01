// Vista 3D de Cerditos: la huella con corrales hundidos, tomada de las mismas curvas que el tablero plano.
import { THREE, canvasTexture, label, loadModel } from './escena.js';
import { FRAME, ZONES, s } from '../pawboard.js';
const UNIT = 1 / 80; const at = (x, y, height = 0) => new THREE.Vector3((x - 550) * UNIT, height, (y - 429) * UNIT);
const BASE = 0.55; const PLATE = 0.75; const RIM = 1; const GOLD = '#f2b632';
const SPOTS = [1, 2, 3, 4, 5, 6];
// Los números van sobre el marco, al frente de cada corral, donde ninguna ficha los tapa.
const BADGES = { 1: [235, 524], 2: [424, 374], 3: [677, 374], 4: [865, 524], 5: [550, 402] };
// En relieve los cuatro huecos del corral 4 necesitan separarse del borde: un poco más juntos y pequeños.
const SLOTS = Object.fromEntries(SPOTS.map((spot) => [spot, ZONES[spot].slots.map(([x, y]) => (spot === 4 ? [865 + (x - 865) * 0.94, 420 + (y - 420) * 0.94] : [x, y]))]));
// Los modelos del usuario miran a +X; turn los gira hacia el jugador (el perro, de tres cuartos para que se lea su largo).
const FIGURES = { gato: { color: '#f0923c', size: 1.2, turn: -1.5 }, perro: { color: '#96593a', size: 0.8, turn: -0.85 }, cerdito: { color: '#ffffff', size: 1, turn: 0 } };

const flat = (x, y) => new THREE.Vector2((x - 550) * UNIT, (429 - y) * UNIT); // Y invertida: al acostar la forma mira hacia +Z
const ring = (x, y, r, count = 40) => Array.from({ length: count }, (_, i) => { const a = (i / count) * Math.PI * 2; return flat(x + Math.cos(a) * r, y + Math.sin(a) * r); });
/** Puntos de una figura SVG. Un círculo fuera del documento no deja medirse; un trazo sí. */
function outline(markup, count) {
  const holder = s('g'); holder.innerHTML = markup; const node = holder.firstChild;
  if (node.tagName === 'circle') return ring(...['cx', 'cy', 'r'].map((name) => Number(node.getAttribute(name))), count);
  const total = node.getTotalLength(); return Array.from({ length: count }, (_, i) => { const p = node.getPointAtLength((total * i) / count); return flat(p.x, p.y); });
}
const shapeOf = (points, holes = []) => { const shape = new THREE.Shape(points); shape.holes = holes.map((hole) => new THREE.Path(hole)); return shape; };
const extrude = (shape, from, to, bevel) => new THREE.ExtrudeGeometry(shape, { depth: to - from - bevel * 2, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: 3 }).rotateX(-Math.PI / 2).translate(0, from + bevel, 0);

/** Cerdito de primitivas unido en una sola malla con color por vértice; mide 1 de alto y mira a +Z. */
function pigGeometry() {
  const pink = '#f29bb0'; const deep = '#dd7390'; const dark = '#2b1a20'; const ball = (r) => new THREE.SphereGeometry(r, 24, 16); const parts = [];
  const add = (geometry, color, [x, y, z], [sx, sy, sz] = [1, 1, 1], [rx, rz] = [0, 0]) => parts.push([geometry.scale(sx, sy, sz).rotateX(rx).rotateZ(rz).translate(x, y, z).toNonIndexed(), new THREE.Color(color)]);
  add(ball(0.36), pink, [0, 0.4, -0.08], [1, 0.92, 1.1]); add(ball(0.29), pink, [0, 0.66, 0.2]);
  add(new THREE.CylinderGeometry(0.12, 0.135, 0.14, 20), deep, [0, 0.62, 0.5], [1.15, 1, 0.9], [Math.PI / 2, 0]);
  for (const side of [-1, 1]) {
    add(ball(0.028), dark, [side * 0.05, 0.63, 0.565]); add(ball(0.042), dark, [side * 0.125, 0.76, 0.435]);
    add(new THREE.ConeGeometry(0.12, 0.24, 16), deep, [side * 0.19, 0.93, 0.16], [1, 1, 0.5], [0.25, side * -0.4]);
    for (const z of [-0.26, 0.14]) add(new THREE.CylinderGeometry(0.1, 0.09, 0.26, 14), deep, [side * 0.19, 0.13, z]);
  }
  add(new THREE.TorusGeometry(0.07, 0.025, 8, 16), deep, [0, 0.5, -0.49]);
  const join = (name) => new Float32Array(parts.flatMap(([geometry]) => [...geometry.attributes[name].array]));
  const merged = new THREE.BufferGeometry(); for (const name of ['position', 'normal']) merged.setAttribute(name, new THREE.BufferAttribute(join(name), 3));
  merged.setAttribute('color', new THREE.BufferAttribute(new Float32Array(parts.flatMap(([geometry, { r, g, b }]) => Array.from({ length: geometry.attributes.position.count }, () => [r, g, b]).flat())), 3));
  for (const [geometry] of parts) geometry.dispose(); return merged;
}

export function create(stage) {
  const { scene } = stage; let closed = false; let first = true;
  stage.frame({ width: 9.7, depth: 6.9, height: 1.4, tilt: 53, y: 0.5, aspect: 1.35 });
  const mesh = (geometry, material, parent = scene) => { const node = new THREE.Mesh(geometry, material); node.castShadow = node.receiveShadow = true; parent.add(node); return node; };
  const board = stage.material('#fff', { roughness: 0.7 }); const plate = stage.material('#fff', { roughness: 0.8 }); const badge = stage.material('#fff', { roughness: 0.7 });
  const gold = new THREE.MeshBasicMaterial({ color: GOLD }); const hidden = new THREE.MeshBasicMaterial();

  const frame = outline(`<path d="${FRAME}"/>`, 260); const pit = ring(550, 530, 62, 64); const collar = ring(550, 530, 86, 64); // aro del marco que separa el hueco 6 del corral 5
  const edges = Object.fromEntries(SPOTS.map((spot) => [spot, spot === 6 ? pit : outline(ZONES[spot].shape, spot === 5 ? 140 : 80)]));
  mesh(extrude(shapeOf(frame, [pit]), 0, BASE, 0.04), board);
  mesh(extrude(shapeOf(frame, [1, 2, 3, 4, 5].map((spot) => edges[spot])), BASE - 0.05, RIM, 0.06), board);
  mesh(extrude(shapeOf(collar, [pit]), BASE - 0.05, RIM, 0.05), board);
  const well = mesh(new THREE.CircleGeometry(1.05, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#0c1512' })); well.position.copy(at(550, 530, 0.12)); well.castShadow = false;
  const ground = mesh(new THREE.PlaneGeometry(40, 40).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.2 })); ground.castShadow = false;

  // Fondo suave de los 15 huecos: así la base de cualquier dueño contrasta, también la verde.
  const dish = stage.material('#fff', { roughness: 0.85 }); const spots = [1, 2, 3, 4, 5].flatMap((spot) => SLOTS[spot].map(([x, y]) => at(x, y, BASE + 0.01)));
  const dishes = new THREE.InstancedMesh(new THREE.CircleGeometry(0.52, 36).rotateX(-Math.PI / 2), dish, spots.length); dishes.receiveShadow = true; spots.forEach((p, i) => dishes.setMatrixAt(i, new THREE.Matrix4().setPosition(p))); scene.add(dishes);
  const zones = {}; const disc = new THREE.CylinderGeometry(0.42, 0.44, 0.1, 36).translate(0, 0.05, 0);
  for (const spot of SPOTS) {
    const group = new THREE.Group(); scene.add(group); const slots = SLOTS[spot];
    if (spot !== 6) mesh(extrude(shapeOf(edges[spot], [...slots.map(([x, y]) => ring(x, y, spot === 4 ? 36 : 41)), ...(spot === 5 ? [collar] : [])]), BASE - 0.02, PLATE, 0.03), plate, group);
    const touch = new THREE.Mesh(new THREE.ShapeGeometry(shapeOf(spot === 6 ? collar : edges[spot], spot === 5 ? [collar] : [])).rotateX(-Math.PI / 2), hidden); touch.position.y = PLATE; touch.visible = false; group.add(touch);
    const curve = new THREE.CatmullRomCurve3(edges[spot].map((p) => new THREE.Vector3(p.x, 0, -p.y)), true);
    const halo = new THREE.Mesh(new THREE.TubeGeometry(curve, edges[spot].length, 0.07, 8, true), gold); halo.position.y = RIM; halo.visible = false; scene.add(halo);
    if (BADGES[spot]) { const chip = mesh(disc, badge, group); chip.position.copy(at(...BADGES[spot], RIM - 0.02)); }
    const more = new THREE.Sprite(new THREE.SpriteMaterial({ depthTest: false })); more.scale.setScalar(0.72); more.position.copy(at(slots.at(-1)[0] + 30, slots.at(-1)[1], 2)); more.renderOrder = 5; more.visible = false; if (spot !== 6) group.add(more);
    zones[spot] = { group, halo, more, number: null, text: '' };
  }
  const number = (spot, text, color) => {
    const zone = zones[spot]; const stamp = `${text}|${color}`; if (zone.text === stamp) return;
    if (zone.number) stage.free(zone.number); zone.text = stamp; zone.number = label(text, 0.98, color);
    zone.number.position.copy(at(...BADGES[spot], RIM + 0.09)); zone.group.add(zone.number);
  };

  // Una base por dueño y una figura por animal: todo compartido entre fichas.
  const foot = new THREE.CylinderGeometry(0.41, 0.44, 0.16, 40).translate(0, 0.08, 0); const owners = new Map(); const figures = {};
  for (const [name, { color, size, turn }] of Object.entries(FIGURES)) {
    const ready = name === 'cerdito' ? Promise.resolve(pigGeometry()) : loadModel(name);
    figures[name] = { size, turn, ready, material: stage.material(color, { roughness: 0.6, vertexColors: name === 'cerdito' }) }; ready.catch(console.error);
  }
  const ownerMaterial = (owner) => { const key = owner % 8; if (!owners.has(key)) owners.set(key, stage.material(stage.css(`--p${key}`))); return owners.get(key); };
  const mark = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.06, 10, 48).rotateX(Math.PI / 2).translate(0, 0.08, 0), gold); mark.userData.shared = true;
  function makeToken(piece) {
    const token = new THREE.Group(); const figure = figures[piece.animal] || figures.cerdito; mesh(foot, ownerMaterial(piece.owner), token).userData.shared = true;
    figure.ready.then((geometry) => { if (closed) return; const body = mesh(geometry, figure.material, token); body.userData.shared = true; body.scale.setScalar(figure.size); body.rotation.y = figure.turn; body.position.y = 0.15; stage.invalidate(); }, () => {});
    return token;
  }
  const tokens = new Map(); let seen = new Map(); // id -> ficha visible · id -> último lugar
  const remove = (item) => { item.object.remove(mark); stage.tween(item.object, { position: item.target.clone().setY(item.target.y + 1.6), scale: 0.01 }, { ms: 380, done: () => stage.free(item.object) }); };

  function update({ pieces, active, onZone, onPiece, selected, highlight }) {
    board.color.copy(stage.css('--board')); plate.color.copy(stage.css('--surface')); badge.color.copy(plate.color); dish.color.copy(stage.css('--raised')).lerp(board.color, 0.4); for (const [key, material] of owners) material.color.copy(stage.css(`--p${key}`));
    const ink = `#${stage.css('--ink').getHexString()}`; const paper = `#${stage.css('--bg').getHexString()}`; const kept = new Set(); const places = new Map(); let fall = 0;
    for (const spot of SPOTS) {
      const zone = zones[spot]; const here = pieces.filter((piece) => piece.spot === spot); const on = active.includes(spot);
      for (const piece of here) places.set(piece.id, spot);
      zone.halo.visible = on && (highlight || active.length === 1); if (spot !== 6) number(spot, String(spot), ink);
      stage.button(zone.group, { key: `z${spot}`, label: `${spot === 6 ? 'Salida' : `Corral ${spot}`}: ${here.length}${spot === 6 ? '' : ` de ${spot}`}`, disabled: !on, run: () => onZone(spot) });
      if (spot === 6) { // Lo que sale cae por el hueco y desaparece.
        if (!first) for (const piece of here.filter(({ id }) => seen.get(id) !== 6).slice(0, 12)) {
          const old = tokens.get(piece.id); tokens.delete(piece.id); const object = old?.object || makeToken(piece); object.remove(mark); if (!old) object.position.copy(at(550, 530, 5)); zone.group.add(object);
          stage.tween(object, { position: at(550, 530, 1.1) }, { ms: 520, arc: old ? 1.4 : 0, delay: fall++ * 60, done: () => stage.tween(object, { position: at(550, 530, -1.8), scale: 0.7 }, { ms: 420, done: () => stage.free(object) }) });
        }
        continue;
      }
      const extra = here.length - spot; zone.more.visible = extra > 0;
      if (extra > 0) { zone.more.material.map = canvasTexture(`mas|${extra}|${ink}|${paper}`, 128, 128, (ctx) => { ctx.fillStyle = ink; ctx.beginPath(); ctx.arc(64, 64, 62, 0, 7); ctx.fill(); ctx.fillStyle = paper; ctx.font = `800 ${extra > 9 ? 50 : 62}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(`+${extra}`, 62, 68); }); zone.more.material.needsUpdate = true; }
      here.slice(0, spot).forEach((piece, index) => {
        const chosen = piece.id === selected; const target = at(...SLOTS[spot][index], BASE + 0.01 + (chosen ? 0.45 : 0)); const look = `${piece.owner}|${piece.animal}`; let item = tokens.get(piece.id);
        if (item && item.look !== look) { remove(item); item = null; }
        if (!item) {
          item = { object: makeToken(piece), look, spot, target }; tokens.set(piece.id, item); item.object.position.copy(target);
          if (!first) { item.object.position.y += 4.5; stage.tween(item.object, { position: target }, { ms: 620, delay: fall++ * 50 }); }
        } else if (!item.target.equals(target)) { stage.tween(item.object, { position: target }, { ms: item.spot === spot ? 260 : 560, arc: item.spot === spot ? 0 : 1.8 }); }
        Object.assign(item, { spot, target }); zone.group.add(item.object); kept.add(piece.id); if (chosen) item.object.add(mark);
        if (onPiece && piece.mine) stage.button(item.object, { key: piece.id, label: `Tu ficha en el corral ${spot}`, run: () => onPiece(piece) });
      });
    }
    for (const [id, item] of tokens) if (!kept.has(id)) { tokens.delete(id); remove(item); }
    if (!kept.has(selected)) mark.removeFromParent();
    seen = places; first = false; stage.invalidate();
  }
  return { update, dispose() { closed = true; foot.dispose(); mark.geometry.dispose(); for (const material of [...owners.values(), ...Object.values(figures).map((figure) => figure.material), gold, hidden]) material.dispose(); figures.cerdito.ready.then((geometry) => geometry.dispose()); } };
}
