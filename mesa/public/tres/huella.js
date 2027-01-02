// Vista 3D de Cerditos: corrales hundidos, tomados de las curvas de tableros.js.
import { THREE, canvasTexture, label } from './escena.js';
import { figureGeometry, figureMaterial, figureSpec } from './figuras.js';
import { s } from '../pawboard.js';
import { boardOf } from '../tableros.js';
const UNIT = 1 / 80; const at = (x, y, height = 0) => new THREE.Vector3((x - 550) * UNIT, height, (y - 429) * UNIT);
const BASE = 0.55; const PLATE = 0.75; const RIM = 1; const GOLD = '#f2b632';
const SPOTS = [1, 2, 3, 4, 5, 6];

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

/** El tablero elegido llega con el primer modelo; si cambia, tres.js arma otra escena. */
export function create(stage) {
  let live = null;
  return { update(model) { live ||= build(stage, boardOf(model.variant)); live.update(model); }, dispose() { live?.dispose(); } };
}
function build(stage, { frame: border, zones: pens, stage: view, collar: nested, hole = 41, stones = [] }) {
  const { scene } = stage; let closed = false; let first = true; const [pitX, pitY] = pens[6].slots[0];
  const slotsOf = (spot) => pens[spot].relief?.slots || pens[spot].slots; const badgeOf = (spot) => pens[spot].badge; // la placa va al frente de cada corral, donde ninguna ficha la tapa
  stage.frame({ height: 1.4, tilt: 53, y: 0.5, ...view });
  const mesh = (geometry, material, parent = scene) => { const node = new THREE.Mesh(geometry, material); node.castShadow = node.receiveShadow = true; parent.add(node); return node; };
  const board = stage.material('#fff', { roughness: 0.7 }); const plate = stage.material('#fff', { roughness: 0.8 }); const badge = stage.material('#fff', { roughness: 0.7 });
  const gold = new THREE.MeshBasicMaterial({ color: GOLD }); const hidden = new THREE.MeshBasicMaterial();

  const frame = outline(`<path d="${border}"/>`, 260); const pit = outline(pens[6].pit, 64); const collar = outline(pens[6].shape, 64); // zona que se toca; en la huella, también el aro que separa el hueco 6 del corral 5
  const edges = Object.fromEntries(SPOTS.map((spot) => [spot, spot === 6 ? pit : outline(pens[spot].shape, pens[spot].shape.startsWith('<path') ? 140 : 80)]));
  mesh(extrude(shapeOf(frame, [pit]), 0, BASE, 0.04), board);
  mesh(extrude(shapeOf(frame, (nested ? [1, 2, 3, 4, 5] : SPOTS).map((spot) => edges[spot])), BASE - 0.05, RIM, 0.06), board);
  if (nested) mesh(extrude(shapeOf(collar, [pit]), BASE - 0.05, RIM, 0.05), board);
  const well = mesh(new THREE.ShapeGeometry(shapeOf(collar)).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#0c1512' })); well.position.y = 0.12; well.castShadow = false;
  const ground = mesh(new THREE.PlaneGeometry(40, 40).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.2 })); ground.castShadow = false;

  // Fondo suave de los 15 huecos: así la base de cualquier dueño contrasta, también la verde.
  const dish = stage.material('#fff', { roughness: 0.85 }); const spots = [1, 2, 3, 4, 5].flatMap((spot) => slotsOf(spot).map(([x, y]) => at(x, y, BASE + 0.01)));
  const dishes = new THREE.InstancedMesh(new THREE.CircleGeometry(0.52, 36).rotateX(-Math.PI / 2), dish, spots.length); dishes.receiveShadow = true; spots.forEach((p, i) => dishes.setMatrixAt(i, new THREE.Matrix4().setPosition(p))); scene.add(dishes);
  if (stones.length) { const path = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.11, 0.13, 0.06, 20), plate, stones.length); path.castShadow = path.receiveShadow = true; stones.forEach(([x, y], i) => path.setMatrixAt(i, new THREE.Matrix4().setPosition(at(x, y, RIM + 0.02)))); scene.add(path); }
  const zones = {}; const disc = new THREE.CylinderGeometry(0.42, 0.44, 0.1, 36).translate(0, 0.05, 0);
  for (const spot of SPOTS) {
    const group = new THREE.Group(); scene.add(group); const slots = slotsOf(spot); const inner = nested && spot === 5 ? [collar] : [];
    if (spot !== 6) mesh(extrude(shapeOf(edges[spot], [...slots.map(([x, y]) => ring(x, y, pens[spot].relief?.hole || hole)), ...inner]), BASE - 0.02, PLATE, 0.03), plate, group);
    const touch = new THREE.Mesh(new THREE.ShapeGeometry(shapeOf(spot === 6 ? collar : edges[spot], inner)).rotateX(-Math.PI / 2), hidden); touch.position.y = PLATE; touch.visible = false; group.add(touch);
    const curve = new THREE.CatmullRomCurve3(edges[spot].map((p) => new THREE.Vector3(p.x, 0, -p.y)), true);
    const halo = new THREE.Mesh(new THREE.TubeGeometry(curve, edges[spot].length, 0.07, 8, true), gold); halo.position.y = RIM; halo.visible = false; scene.add(halo);
    if (badgeOf(spot)) { const chip = mesh(disc, badge, group); chip.position.copy(at(...badgeOf(spot), RIM - 0.02)); }
    const more = new THREE.Sprite(new THREE.SpriteMaterial({ depthTest: false })); more.scale.setScalar(0.72); more.position.copy(at(slots.at(-1)[0] + 30, slots.at(-1)[1], 2)); more.renderOrder = 5; more.visible = false; if (spot !== 6) group.add(more);
    zones[spot] = { group, halo, more, number: null, text: '' };
  }
  const number = (spot, text, color) => {
    const zone = zones[spot]; const stamp = `${text}|${color}`; if (zone.text === stamp) return;
    if (zone.number) stage.free(zone.number); zone.text = stamp; zone.number = label(text, 0.98, color);
    zone.number.position.copy(at(...badgeOf(spot), RIM + 0.09)); zone.group.add(zone.number);
  };

  // Una base por dueño y una figura por animal: todo compartido entre fichas.
  const foot = new THREE.CylinderGeometry(0.41, 0.44, 0.16, 40).translate(0, 0.08, 0); const owners = new Map(); const figures = {};
  const figureOf = (name) => { const id = figureSpec(name) ? name : 'cerdito'; return figures[id] ||= { ...figureSpec(id), ready: figureGeometry(id), material: figureMaterial(stage, id) }; };
  const ownerMaterial = (owner) => { const key = owner % 8; if (!owners.has(key)) owners.set(key, stage.material(stage.css(`--p${key}`))); return owners.get(key); };
  const mark = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.06, 10, 48).rotateX(Math.PI / 2).translate(0, 0.08, 0), gold); mark.userData.shared = true;
  function makeToken(piece) {
    const token = new THREE.Group(); const figure = figureOf(piece.animal); mesh(foot, ownerMaterial(piece.owner), token).userData.shared = true;
    figure.ready.then((geometry) => { if (closed) return; const body = mesh(geometry, figure.material, token); body.userData.shared = true; body.scale.setScalar(figure.size); body.rotation.y = figure.turn; body.position.y = 0.15; stage.invalidate(); }, () => {});
    return token;
  }
  const tokens = new Map(); let seen = new Map(); // id -> ficha visible · id -> último lugar
  const remove = (item) => { item.object.remove(mark); stage.tween(item.object, { position: item.target.clone().setY(item.target.y + 1.6), scale: 0.01 }, { ms: 380, done: () => stage.free(item.object) }); };

  /** Llevar una ficha propia a otro corral, o fuera del tablero para regresarla a la mano. */
  const carry = (piece, item, onDrop) => ({
    start() { item.object.remove(mark); item.object.add(mark); },
    move(point) { if (point) { item.object.position.set(point.x, 1.7, point.z); } },
    drop(point, key) { const spot = key?.startsWith('z') ? Number(key.slice(1)) : tokens.get(key)?.spot ?? (point && frameHas(point) ? piece.spot : 'hand'); stage.tween(item.object, { position: item.target }, { ms: 260 }); if (spot !== piece.spot) onDrop(piece, spot); else item.object.remove(mark); },
    cancel() { item.object.remove(mark); stage.tween(item.object, { position: item.target }, { ms: 200 }); },
  });
  const frameHas = ({ x, z }) => { let inside = false; for (let i = 0, j = frame.length - 1; i < frame.length; j = i++) { const a = frame[i]; const b = frame[j]; if ((-a.y > z) !== (-b.y > z) && x < ((b.x - a.x) * (z + a.y)) / (a.y - b.y) + a.x) inside = !inside; } return inside; };
  function update({ pieces, active, onZone, onPiece, onDrop, selected, highlight }) {
    board.color.copy(stage.css('--board')); plate.color.copy(stage.css('--surface')); badge.color.copy(plate.color); dish.color.copy(stage.css('--raised')).lerp(board.color, 0.4); for (const [key, material] of owners) material.color.copy(stage.css(`--p${key}`));
    const ink = `#${stage.css('--ink').getHexString()}`; const paper = `#${stage.css('--bg').getHexString()}`; const kept = new Set(); const places = new Map(); let fall = 0;
    for (const spot of SPOTS) {
      const zone = zones[spot]; const here = pieces.filter((piece) => piece.spot === spot); const on = active.includes(spot);
      for (const piece of here) places.set(piece.id, spot);
      zone.halo.visible = on && (highlight || active.length === 1); if (spot !== 6) number(spot, String(spot), ink);
      stage.button(zone.group, { key: `z${spot}`, label: `${spot === 6 ? 'Salida' : `Corral ${spot}`}: ${here.length}${spot === 6 ? '' : ` de ${spot}`}`, disabled: !on, run: () => onZone(spot) });
      if (spot === 6) { // Lo que sale cae por el hueco y desaparece.
        if (!first) for (const piece of here.filter(({ id }) => seen.get(id) !== 6).slice(0, 12)) {
          const old = tokens.get(piece.id); tokens.delete(piece.id); const object = old?.object || makeToken(piece); object.remove(mark); if (!old) object.position.copy(at(pitX, pitY, 5)); zone.group.add(object);
          stage.tween(object, { position: at(pitX, pitY, 1.1) }, { ms: 520, arc: old ? 1.4 : 0, delay: fall++ * 60, done: () => stage.tween(object, { position: at(pitX, pitY, -1.8), scale: 0.7 }, { ms: 420, done: () => stage.free(object) }) });
        }
        continue;
      }
      const extra = here.length - spot; zone.more.visible = extra > 0;
      if (extra > 0) { zone.more.material.map = canvasTexture(`mas|${extra}|${ink}|${paper}`, 128, 128, (ctx) => { ctx.fillStyle = ink; ctx.beginPath(); ctx.arc(64, 64, 62, 0, 7); ctx.fill(); ctx.fillStyle = paper; ctx.font = `800 ${extra > 9 ? 50 : 62}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(`+${extra}`, 62, 68); }); zone.more.material.needsUpdate = true; }
      here.slice(0, spot).forEach((piece, index) => {
        const chosen = piece.id === selected; const target = at(...slotsOf(spot)[index], BASE + 0.01 + (chosen ? 0.45 : 0)); const look = `${piece.owner}|${piece.animal}`; let item = tokens.get(piece.id);
        if (item && item.look !== look) { remove(item); item = null; }
        if (!item) {
          item = { object: makeToken(piece), look, spot, target }; tokens.set(piece.id, item); item.object.position.copy(target);
          if (!first) { item.object.position.y += 4.5; stage.tween(item.object, { position: target }, { ms: 620, delay: fall++ * 50 }); }
        } else if (!item.target.equals(target)) { stage.tween(item.object, { position: target }, { ms: item.spot === spot ? 260 : 560, arc: item.spot === spot ? 0 : 1.8 }); }
        Object.assign(item, { spot, target }); zone.group.add(item.object); kept.add(piece.id); if (chosen) item.object.add(mark);
        if (onPiece && piece.mine) stage.button(item.object, { key: piece.id, label: `Tu ficha en el corral ${spot}`, run: () => onPiece(piece), grab: onDrop ? carry(piece, item, onDrop) : undefined });
      });
    }
    for (const [id, item] of tokens) if (!kept.has(id)) { tokens.delete(id); remove(item); }
    if (!kept.has(selected)) mark.removeFromParent();
    seen = places; first = false; stage.invalidate();
  }
  return { update, dispose() { closed = true; foot.dispose(); mark.geometry.dispose(); for (const material of [...owners.values(), ...Object.values(figures).map((figure) => figure.material), gold, hidden]) material.dispose(); } };
}
