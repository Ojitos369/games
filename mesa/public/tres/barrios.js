// Barrios en 3D: tablero de 12×12, una textura por casilla, casas, fichas, mazos y dados. Lo que pasa llega en model (barrios.js).
import { THREE, canvasTexture, slab } from './escena.js';
import { figureGeometry, figureMaterial, figureSpec } from './figuras.js';
import { GROUPS, ICONS, iconOf, pathOf, seatIn, spotOf } from '../barrios.js';
const PAPER = '#fbf3e2'; const PEN = '#2b241d'; const WOOD = '#4a3326'; const TOP = 0.02; const DIE = 0.72;
const FACES = { 1: [0, 1, 0], 2: [0, 0, 1], 3: [1, 0, 0], 4: [-1, 0, 0], 5: [0, 0, -1], 6: [0, -1, 0] }; const ORDER = [3, 4, 1, 6, 2, 5]; // caras de BoxGeometry: +x −x +y −y +z −z
const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const UP = new THREE.Vector3(0, 1, 0); const SIDEWAYS = new Set(['gato', 'perro', 'carrito', 'moto', 'colibri']); // estos modelos miran a +X; los demás, a +Z
/** Hacia dónde se avanza entre dos casillas vecinas, y el giro que deja a la ficha mirando ahí. */
const wayOf = (from, to) => { const a = spotOf(from); const b = spotOf(to); return new THREE.Vector3(b.x - a.x, 0, b.z - a.z).normalize(); };
const facing = (way) => new THREE.Quaternion().setFromAxisAngle(UP, Math.atan2(way.x, way.z));

function stroke(ctx, d, x, y, size, color, width = 1.9) { ctx.save(); ctx.translate(x - size / 2, y - size / 2); ctx.scale(size / 24, size / 24); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = ctx.lineJoin = 'round'; ctx.stroke(new Path2D(d)); ctx.restore(); }
/** Nombre en líneas, con la letra más grande que quepa. */
function words(ctx, text, x, y, width, size, limit = 3) {
  let lines; for (; size > 12; size--) { ctx.font = `750 ${size}px system-ui, sans-serif`; lines = []; for (const word of text.split(' ')) { const last = lines.at(-1); if (last && ctx.measureText(`${last} ${word}`).width <= width) lines[lines.length - 1] = `${last} ${word}`; else lines.push(word); } if (lines.length <= limit && lines.every((line) => ctx.measureText(line).width <= width)) break; }
  lines.forEach((line, n) => ctx.fillText(line, x, y + n * size * 1.06));
}
const tileTexture = (place, at) => canvasTexture(`barrio-${at}`, at % 10 ? 192 : 288, 288, (ctx, w, t) => {
  const tone = { azar: ['#fde6cf', '#b8481f'], vecinos: ['#dcefe8', '#22706b'] }[place.kind] || [at % 10 ? PAPER : '#f1dfb9', PEN]; [ctx.fillStyle] = tone; ctx.fillRect(0, 0, w, t); ctx.textAlign = 'center'; ctx.textBaseline = 'top'; const mark = iconOf(place); const street = place.kind === 'calle';
  if (street) { ctx.fillStyle = GROUPS[place.group]; ctx.fillRect(0, 0, w, 66); ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.fillRect(0, 64, w, 4); }
  ctx.fillStyle = tone[1]; if (at % 10) { words(ctx, place.name, w / 2, street ? 82 : 20, w - 16, 35); if (mark) stroke(ctx, mark, w / 2, 160, 92, place.group ? GROUPS[place.group] : tone[1]); } else { stroke(ctx, mark, w / 2, 118, 138, { salida: '#2f7d4f', redada: '#b23a24', descanso: '#3c7a46' }[place.kind] || PEN); words(ctx, place.name, w / 2, 204, w - 30, 38, 2); }
  if (place.price || place.amount) { ctx.fillStyle = PEN; ctx.font = '720 36px system-ui, sans-serif'; ctx.fillText(`$${place.price || place.amount}`, w / 2, 216); } ctx.strokeStyle = '#8a7556'; ctx.lineWidth = 3; ctx.strokeRect(0, 0, w, t);
});
/** Plano del barrio en el centro: manzanas, río y glorieta. */
const plaza = () => canvasTexture('barrio-plaza', 1024, 1024, (ctx, w) => {
  ctx.fillStyle = '#e9dfc4'; ctx.fillRect(0, 0, w, w); const cell = 128; for (let x = 0; x < 8; x++) for (let y = 0; y < 8; y++) { ctx.fillStyle = ['#a9c295', '#9ab884', '#b6c99c', '#a3bd8d'][(x * 3 + y * 5) % 4]; ctx.beginPath(); ctx.roundRect(x * cell + 9, y * cell + 9, cell - 18, cell - 18, 14); ctx.fill(); }
  ctx.strokeStyle = '#8fc1cf'; ctx.lineWidth = 58; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-30, 760); ctx.bezierCurveTo(300, 620, 640, 1000, 1060, 700); ctx.stroke(); ctx.strokeStyle = '#a9d3de'; ctx.lineWidth = 34; ctx.stroke();
  ctx.fillStyle = '#e9dfc4'; ctx.beginPath(); ctx.arc(512, 512, 236, 0, 7); ctx.fill(); ctx.fillStyle = '#d7c9a3'; ctx.beginPath(); ctx.arc(512, 512, 216, 0, 7); ctx.fill();
  ctx.fillStyle = WOOD; ctx.beginPath(); ctx.roundRect(192, 92, 640, 150, 34); ctx.fill(); ctx.fillStyle = '#fff6e2'; ctx.font = '820 112px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('BARRIOS', 512, 172);
});
const cardBack = (deck) => canvasTexture(`barrio-${deck}`, 256, 176, (ctx, w, t) => { ctx.fillStyle = deck === 'azar' ? '#d9662b' : '#2b7f78'; ctx.fillRect(0, 0, w, t); ctx.strokeStyle = '#fff6e2'; ctx.lineWidth = 6; ctx.strokeRect(12, 12, w - 24, t - 24); stroke(ctx, ICONS[deck], w / 2, t / 2, 104, '#fff6e2'); });
const pipTexture = (value) => canvasTexture(`barrio-d${value}`, 128, 128, (ctx, w) => { ctx.fillStyle = '#fffdf7'; ctx.fillRect(0, 0, w, w); ctx.strokeStyle = '#e6dac0'; ctx.lineWidth = 8; ctx.strokeRect(0, 0, w, w); ctx.fillStyle = value === 1 ? '#b23a24' : PEN; for (const spot of PIPS[value]) { ctx.beginPath(); ctx.arc(32 + (spot % 3) * 32, 32 + Math.floor(spot / 3) * 32, value === 1 ? 17 : 12, 0, 7); ctx.fill(); } });
const hatch = () => canvasTexture('barrio-hipoteca', 128, 128, (ctx, w) => { ctx.fillStyle = 'rgba(40,30,20,.34)'; ctx.fillRect(0, 0, w, w); ctx.strokeStyle = 'rgba(40,30,20,.5)'; ctx.lineWidth = 12; for (let x = -128; x < 256; x += 32) { ctx.beginPath(); ctx.moveTo(x, 128); ctx.lineTo(x + 128, 0); ctx.stroke(); } });
/** Casa de dos aguas: perfil extruido con la base en y=0. */
function gable(width, wall, roof, depth) { const x = width / 2; const shape = new THREE.Shape([[-x, 0], [x, 0], [x, wall], [0, roof], [-x, wall]].map(([a, b]) => new THREE.Vector2(a, b))); return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false }).translate(0, 0, -depth / 2); }

export function create(stage) {
  stage.turns = true; const { scene } = stage; const at3 = ({ x, z }, y = TOP) => new THREE.Vector3(x, y, z); const turnOf = ({ turns }) => -turns * Math.PI / 2; const pawns = new Map(); const wait = new Set(); let board = null; let seen = null;
  const add = (geometry, material, x = 0, y = 0, z = 0, cast = false) => { const node = new THREE.Mesh(geometry, material); node.position.set(x, y, z); node.receiveShadow = true; node.castShadow = cast; scene.add(node); return node; };
  const flatPlane = (w, d) => new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2); const later = (ms, run) => { if (!ms) { run(); return; } const id = setTimeout(() => { wait.delete(id); run(); }, ms); wait.add(id); };

  function build(g) {
    add(slab(12.7, 0.42, 12.7, 0.35), stage.material(WOOD, { roughness: 0.5 }), 0, -0.43, 0, true); add(flatPlane(9, 9), stage.material('#ffffff', { map: plaza(), roughness: 0.9 }), 0, 0.005, 0);
    const edge = flatPlane(1, 1.5); const corner = flatPlane(1.5, 1.5); const strip = new THREE.BoxGeometry(0.94, 0.09, 0.15); const cover = new THREE.MeshBasicMaterial({ map: hatch(), transparent: true, depthWrite: false });
    const tiles = g.board.map((place, at) => { const spot = spotOf(at); const node = add(at % 10 ? edge : corner, stage.material('#ffffff', { map: tileTexture(place, at), roughness: 0.85 }), spot.x, TOP, spot.z); node.rotation.y = turnOf(spot); if (!place.price) return { node };
      const edgeSpot = spotOf(at, 0, 0.66); const owner = add(strip, stage.material('#ffffff', { roughness: 0.4 }), edgeSpot.x, 0.05, edgeSpot.z, true); owner.rotation.y = node.rotation.y; const pledge = new THREE.Mesh(edge, cover); pledge.position.set(spot.x, TOP + 0.008, spot.z); pledge.rotation.y = node.rotation.y; scene.add(pledge); return { node, owner, pledge }; });
    const many = (geometry, color, count) => { const node = new THREE.InstancedMesh(geometry, stage.material(color, { roughness: 0.45 }), count); node.castShadow = node.receiveShadow = true; node.frustumCulled = false; scene.add(node); return node; };
    const houses = many(gable(0.215, 0.2, 0.35, 0.28), '#fff1cf', 32); const hotels = many(gable(0.5, 0.34, 0.5, 0.26), '#f2a01c', 22);
    const decks = Object.fromEntries(['azar', 'vecinos'].map((deck, n) => { const node = new THREE.Group(); const pile = new THREE.Mesh(slab(1.75, 0.32, 1.2, 0.12), stage.material('#fffaf0')); pile.castShadow = pile.receiveShadow = true; const face = new THREE.Mesh(flatPlane(1.6, 1.08), stage.material('#ffffff', { map: cardBack(deck), roughness: 0.6 })); face.position.y = 0.325; node.add(pile, face); node.position.set(n ? 2.9 : -2.9, 0.01, 3.1); node.rotation.y = n ? -0.16 : 0.16; scene.add(node); return [deck, node]; }));
    // Arbolado y edificios bajos del plano: solo ambiente.
    const spots = [[-3.9, -3.9], [-3.9, -2.8], [-3.9, 0.55], [-3.3, -0.6], [3.9, -3.9], [3.9, -2.8], [3.9, 0.55], [3.3, -0.6], [-3.4, 1.6], [3.4, 1.5], [-1.1, 3.9], [1.1, 3.9]]; const tree = many(new THREE.IcosahedronGeometry(0.24, 1).translate(0, 0.4, 0), '#5d8f4e', spots.length); const trunk = many(new THREE.CylinderGeometry(0.05, 0.06, 0.24, 8).translate(0, 0.12, 0), '#7a5638', spots.length); const block = new THREE.Matrix4(); spots.forEach(([x, z], n) => { block.makeScale(1, 0.85 + (n % 3) * 0.2, 1).setPosition(x, 0, z); tree.setMatrixAt(n, block); trunk.setMatrixAt(n, block); });
    const cube = new THREE.BoxGeometry(DIE, DIE, DIE); const skins = ORDER.map((value) => stage.material('#ffffff', { map: pipTexture(value), roughness: 0.35 })); const dice = [-0.55, 0.55].map((x, n) => { const node = add(cube, skins, x, DIE / 2 + 0.01, n ? 0.1 : -0.1, true); node.quaternion.copy(rest(5 - n, n)); return node; });
    const ready = add(new THREE.TorusGeometry(1.45, 0.05, 8, 56).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffb703' }), 0, 0.03, 0); const focus = new THREE.Group(); const gold = new THREE.MeshBasicMaterial({ color: '#ffb703' }); for (const [w, d, x, z] of [[1.08, 0.07, 0, -0.75], [1.08, 0.07, 0, 0.75], [0.07, 1.5, -0.5, 0], [0.07, 1.5, 0.5, 0]]) { const bar = new THREE.Mesh(new THREE.BoxGeometry(w, 0.07, d), gold); bar.position.set(x, 0.05, z); focus.add(bar); } scene.add(focus);
    board = { tiles, houses, hotels, decks, dice, ready, focus, foot: new THREE.CylinderGeometry(0.3, 0.33, 0.11, 32).translate(0, 0.055, 0), ring: new THREE.TorusGeometry(0.36, 0.035, 8, 36).rotateX(Math.PI / 2).translate(0, 0.03, 0) };
    stage.frame({ width: 12.9, depth: 12.9, height: 0, tilt: 62, y: -0.6 });
  }
  function rest(value, n) { return new THREE.Quaternion().setFromAxisAngle(UP, n ? -0.3 : 0.25).multiply(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(...FACES[value]), UP)); }
  /** Cada dado entra rodando por un lado y queda con su número arriba. */
  function roll(values, ms) {
    board.dice.forEach((die, n) => { const end = new THREE.Vector3(n ? 0.55 + Math.random() * 0.2 : -0.55 - Math.random() * 0.2, DIE / 2 + 0.01, (Math.random() - 0.5) * 0.7); const last = rest(values[n], n); if (!ms) { die.position.copy(end); die.quaternion.copy(last); return; } const start = new THREE.Vector3(n ? 3.4 : -3.4, 2.2, 2.4); const axis = new THREE.Vector3(1, 0, n ? 1 : -1).normalize(); const hops = 4; die.position.copy(start); die.quaternion.copy(last).premultiply(new THREE.Quaternion().setFromAxisAngle(axis, hops * 2.2));
      const go = (k) => stage.tween(die, { position: start.clone().lerp(end, k / hops).setY(k === hops ? end.y : DIE * 0.62), quaternion: last.clone().premultiply(new THREE.Quaternion().setFromAxisAngle(axis, (hops - k) * 2.2)) }, { ms: (ms * 0.82) / hops, arc: 0.95 / k, done: () => { if (k < hops) go(k + 1); } }); go(1); });
  }
  const skins = new Map(); const skin = (name) => { if (!skins.has(name)) skins.set(name, figureMaterial(stage, name)); return skins.get(name); };
  function pawnOf(p, index) {
    let pawn = pawns.get(p.id); if (!pawn) { const node = new THREE.Group(); const paint = stage.material('#ffffff', { roughness: 0.35 }); const foot = new THREE.Mesh(board.foot, paint); foot.castShadow = true; const ring = new THREE.Mesh(board.ring, new THREE.MeshBasicMaterial({ color: '#ffb703' })); node.add(foot, ring); scene.add(node); node.quaternion.copy(facing(wayOf(p.position, (p.position + 1) % 40))); pawn = { node, paint, ring, run: null, ride: null }; pawns.set(p.id, pawn); }
    pawn.paint.color.copy(stage.css(`--p${index % 12}`));
    if (pawn.piece !== p.piece) { pawn.piece = p.piece; figureGeometry(p.piece).then((geometry) => { if (pawn.piece !== p.piece || !pawn.node.parent) return; pawn.model?.removeFromParent(); const { size } = figureSpec(p.piece); const model = new THREE.Mesh(geometry, skin(p.piece)); model.castShadow = true; model.scale.setScalar(size * 0.88); model.rotation.y = SIDEWAYS.has(p.piece) ? -Math.PI / 2 : 0; model.position.y = 0.1; pawn.model = model; pawn.node.add(model); stage.invalidate(); }, console.error); }
    return pawn;
  }
  /** La cámara suelta la ficha. data-ride: mientras la sigue, barrios.css esconde la mano y el aviso, que la taparían. */
  function leave(pawn) { if (!pawn.ride) return; pawn.ride.leave(); pawn.ride = null; delete stage.box.dataset.ride; }
  /** Una jugada de la ficha: camina casilla por casilla (con la cámara detrás si move.ride) o salta. run cambia si llega otra jugada o la mesa retrocede. */
  function travel(pawn, run, move, last) {
    if (pawn.run !== run) return; leave(pawn); const walk = move.k === 'walk'; const way = walk ? pathOf(move) : [move.to];
    const step = (k) => {
      if (pawn.run !== run) return; const final = last && k === way.length - 1; const to = { position: final ? pawn.end : at3(seatIn(way[k], 0, 1)), scale: final ? pawn.size : 1 }; if (walk) to.quaternion = facing(wayOf(k ? way[k - 1] : move.from, way[k]));
      stage.tween(pawn.node, to, { ms: Math.max(16, (move.go / way.length) * 0.9), arc: walk ? 0.42 : 2.2, done: () => { if (pawn.run !== run) return; if (k < way.length - 1) { step(k + 1); return; } leave(pawn); if (last) pawn.run = null; } });
    };
    if (move.ride) { const dir = wayOf(move.from, way[0]); pawn.ride = stage.follow(pawn.node, { size: 1, dir, hold: 450 }); stage.box.dataset.ride = ''; stage.tween(pawn.node, { quaternion: facing(dir), scale: 1 }, { ms: move.lead * 0.8 }); } later(move.lead, () => step(0));
  }

  return {
    update(model) {
      const { g, plan } = model; if (!board) build(g); const fresh = seen !== null && model.seq > seen; const back = seen !== null && model.seq < seen; seen = model.seq;
      if (back) { wait.forEach(clearTimeout); wait.clear(); for (const pawn of pawns.values()) { pawn.run = null; leave(pawn); pawn.key = ''; } } // se reinició el turno: cada ficha vuelve a su lugar
      const matrix = new THREE.Object3D(); let houses = 0; let hotels = 0; const tones = g.players.map((_, index) => stage.css(`--p${index % 12}`)); const indexOf = new Map(g.players.map((p, index) => [p.id, index]));
      board.tiles.forEach(({ node, owner, pledge }, at) => { stage.button(node, { key: `t-${at}`, label: model.describe(at), run: () => model.open(at) }); const deed = g.deeds[at]; if (!deed) return; owner.visible = Boolean(deed.owner); if (deed.owner) owner.material.color.copy(tones[indexOf.get(deed.owner)]); pledge.visible = deed.mortgaged;
        const put = (mesh, n, dx) => { const spot = spotOf(at, dx, -0.57); matrix.position.set(spot.x, TOP, spot.z); matrix.rotation.y = turnOf(spot); matrix.updateMatrix(); mesh.setMatrixAt(n, matrix.matrix); }; if (deed.houses === 5) put(board.hotels, hotels++, 0); else for (let n = 0; n < deed.houses; n++) if (houses < 32) put(board.houses, houses++, (n - (deed.houses - 1) / 2) * 0.235); });
      for (const [mesh, count] of [[board.houses, houses], [board.hotels, hotels]]) { mesh.count = count; mesh.instanceMatrix.needsUpdate = true; }
      board.focus.visible = model.focus !== null; if (model.focus !== null) { const spot = spotOf(model.focus); board.focus.position.set(spot.x, 0, spot.z); board.focus.rotation.y = turnOf(spot); }
      board.ready.visible = Boolean(model.roll); if (model.roll) { stage.button(board.dice[0], { key: 'dice', label: 'Tirar dados', run: model.roll }); stage.button(board.dice[1], { key: 'dice2', label: 'Tirar dados (segundo dado)', run: model.roll }); }
      if (model.draw) for (const deck of ['azar', 'vecinos']) stage.button(board.decks[deck], { key: `deck-${deck}`, label: deck === 'azar' ? 'Tomar golpe de suerte' : 'Tomar junta vecinal', run: () => model.draw(deck) });
      const thrown = fresh ? plan.list.find((item) => item.k === 'dice') : null; const shown = g.dice?.join(); if (thrown) roll(thrown.dice, thrown.ms); else if (g.dice && board.shown !== shown) roll(g.dice, 0); board.shown = shown;
      const drawn = fresh ? plan.list.find((item) => item.k === 'card') : null; if (drawn) later(drawn.at, () => { const pile = board.decks[drawn.deck]; stage.tween(pile, { position: pile.position.clone().setY(0.01) }, { ms: 380, arc: 0.5 }); });
      const groups = Map.groupBy(g.players.filter((p) => !p.out), (p) => p.position); for (const [id, pawn] of pawns) if (!g.players.some((p) => p.id === id && !p.out)) { pawn.run = null; leave(pawn); pawn.model?.removeFromParent(); pawn.node.traverse((node) => { if (node.geometry) node.userData.shared = true; }); pawn.paint.dispose(); pawn.ring.material.dispose(); stage.free(pawn.node); pawns.delete(id); }
      g.players.forEach((p, index) => {
        if (p.out) return; const first = !pawns.has(p.id); const pawn = pawnOf(p, index); const mates = groups.get(p.position); const end = at3(seatIn(p.position, mates.indexOf(p), mates.length)); const size = mates.length > 4 ? 0.52 : mates.length > 2 ? 0.62 : mates.length > 1 ? 0.76 : 1; pawn.ring.visible = p.id === g.turn; const key = `${end.x},${end.z},${size}`; if (first) { pawn.node.position.copy(end); pawn.node.scale.setScalar(size); pawn.key = key; return; }
        Object.assign(pawn, { size, end }); const moves = fresh ? plan.list.filter((item) => item.id === p.id && ['walk', 'jump'].includes(item.k)) : [];
        if (moves.length) { const run = pawn.run = {}; moves.forEach((move, n) => later(move.at, () => travel(pawn, run, move, n === moves.length - 1))); }
        else if (!pawn.run && pawn.key !== key) stage.tween(pawn.node, { position: end, scale: size, ...(back ? { quaternion: facing(wayOf(p.position, (p.position + 1) % 40)) } : {}) }, { ms: 240 });
        pawn.key = key;
      });
      model.ready();
    },
    dispose() { wait.forEach(clearTimeout); for (const material of skins.values()) material.dispose(); },
  };
}
