// No te enojes en 3D. La partida, los textos y lo que hace cada toque llegan en model (race.js); aquí solo se dibuja.
// Una casilla mide 1 unidad: layout() usa 100. La cara de arriba del tablero está en y=0.
import { THREE, canvasTexture, pawnGeometry, slab } from './escena.js';
import { figureGeometry, figureMaterial, figureSpec } from './figuras.js';
import { emojiOf } from '../fichas.js';
import { follows } from '../tres.js';
import { inkOn } from '../ui.js';
const TOP = { cell: 0.16, home: 0.15, goal: 0.34 };
const SIZE = 0.37; // radio de un peón solo
const LIFT = 0.3; // altura del peón elegido
const TRIP = 900; // duración máxima de un recorrido
const HOPS = 12; // saltos visibles como mucho; en tramos más largos se brincan casillas
const PACE = 230; const WALK = 17; // con la cámara detrás: milisegundos por salto y saltos como mucho (4 s)
const COME = 420; const STAY = 700; // lo que la ficha espera a la cámara al salir y lo que la cámara se queda al llegar
const SINK = 0.6; // la cámara apunta más abajo que la ficha: así queda sobre el dado y no detrás
const SIDEWAYS = ['moto', 'carrito', 'colibri', 'gato', 'perro']; // modelos que miran a +X; los demás, a +Z
// Peones por casilla: [tamaño, lugares]. Con más de cuatro se ven tres y un contador.
const STACK = { 1: [1, [[0, 0]]], 2: [0.68, [[-0.25, 0], [0.25, 0]]], 3: [0.6, [[-0.23, -0.2], [0.23, -0.2], [0, 0.22]]], 4: [0.56, [[-0.23, -0.22], [0.23, -0.22], [-0.23, 0.22], [0.23, 0.22]]] };
const polygon = (points) => new THREE.ShapeGeometry(new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)))).rotateX(-Math.PI / 2);

export function create(stage) {
  // A lo alto sobra espacio: la mesa baja para que la lista de jugadores no tape una casa, sin encogerse. Acostado falta: sube hasta la orilla.
  const inset = stage.inset; stage.inset = (next) => { const list = document.querySelector('.hud-players')?.getBoundingClientRect().bottom || 0; inset({ ...next, top: innerHeight < 480 ? 12 : Math.max(next.top, Math.min(list + 4, innerHeight - next.bottom - innerWidth)) }); };
  const { scene } = stage; const pawns = new Map(); const badges = new Map(); let board = null; let dark = null; let chosen = ''; let live = null; stage.turns = true;
  const spot = ([x, z], y, dx = 0, dz = 0) => new THREE.Vector3(x / 100 + dx, y, z / 100 + dz);
  const matte = () => stage.material(0xffffff, { roughness: 0.9 });
  const mark = new THREE.MeshBasicMaterial(); // elegido y destino: color de la tinta, que contrasta con los doce
  const mesh = (geometry, material, position) => { const node = new THREE.Mesh(geometry, material); if (position) node.position.copy(position); node.receiveShadow = true; scene.add(node); return node; };
  const many = (geometry, places, y, material = matte()) => { const node = new THREE.InstancedMesh(geometry, material, places.length); const at = new THREE.Matrix4(); places.forEach((place, index) => node.setMatrixAt(index, at.setPosition(spot(place, y)))); node.receiveShadow = true; scene.add(node); return node; };
  /** Une cada casilla con la siguiente, aunque estén separadas. */
  const ribbon = (places, material) => { const node = new THREE.InstancedMesh(new THREE.BoxGeometry(1.24, 0.05, 1).translate(0, 0.02, 0), material, places.length); const at = new THREE.Object3D();
    places.forEach(([x, z], index) => { const [u, v] = places[(index + 1) % places.length]; at.position.set((x + u) / 200, 0, (z + v) / 200); at.rotation.y = Math.atan2(u - x, v - z); at.scale.z = Math.hypot(u - x, v - z) / 100; at.updateMatrix(); node.setMatrixAt(index, at.matrix); }); node.receiveShadow = true; scene.add(node); };
  const ring = (radius, tube) => { const node = mesh(new THREE.TorusGeometry(radius, tube, 10, 64).rotateX(Math.PI / 2), mark); node.visible = false; return node; };

  // Lo que se toca: volúmenes sin dibujar. Una casilla ocupada responde también en el cuerpo de sus peones.
  const disc = new THREE.CylinderGeometry(0.5, 0.5, TOP.cell, 12).translate(0, TOP.cell / 2, 0); const tall = new THREE.CylinderGeometry(0.4, 0.4, 1, 12).translate(0, 0.5, 0); const unseen = new THREE.MeshBasicMaterial();
  const zone = (place) => { const node = new THREE.Group(); node.add(new THREE.Mesh(disc, unseen), new THREE.Mesh(tall, unseen)); node.position.copy(spot(place, 0)); node.visible = false; scene.add(node); return node; };

  // Jugadores, brazos y lugar propio no cambian durante una partida: la base se construye una sola vez.
  function build({ g, map }) {
    const half = map.half / 100; const inner = map.inner / 100; const radius = inner - 0.22; const homeSize = 1.18 * map.scale;
    const body = mesh(map.square ? slab(half * 2, 0.4, half * 2, 1.3) : new THREE.CylinderGeometry(half, half - 0.12, 0.4, 96).translate(0, 0.2, 0), matte(), new THREE.Vector3(0, -0.4, 0));
    const track = matte(); const arm = slab(3.16, 0.06, g.side + 0.2, 0.5);
    if (g.track !== 'cruz') many(new THREE.CylinderGeometry(0.62, 0.62, 0.05, 32).translate(0, 0.025, 0), [...map.ring, ...map.lanes.flat()], 0, track), ribbon(map.ring, track); // la cinta sigue la forma de la pista
    else map.turns.forEach((turn) => { const out = (inner + g.side / 2 - 0.02) * 100; mesh(arm, track, spot([out * Math.sin(turn), -out * Math.cos(turn)], 0)).rotation.y = -turn; });
    const coin = new THREE.CylinderGeometry(0.42, 0.45, 0.12, 40).translate(0, 0.06, 0);
    const cells = many(coin, [...map.ring, ...g.players.flatMap((player) => map.lanes[player.arm])], TOP.cell - 0.12);
    const plate = new THREE.CylinderGeometry(homeSize, homeSize + 0.04, 0.1, 64).translate(0, 0.05, 0); const tray = new THREE.CylinderGeometry(homeSize - 0.09, homeSize - 0.09, 0.02, 64).translate(0, 0.11, 0);
    const homes = g.players.map((player) => { const at = spot(map.homes[player.arm].center, 0); return { plate: mesh(plate, matte(), at), tray: mesh(tray, matte(), at) }; });
    const slots = many(new THREE.CylinderGeometry(map.slot / 110, map.slot / 110, 0.03, 40), g.players.flatMap((player) => map.homes[player.arm].slots), TOP.home - 0.015);
    const arrowShape = polygon([[-0.05, -0.22], [0.05, -0.22], [0.05, 0.04], [0.19, 0.04], [0, 0.25], [-0.19, 0.04], [-0.05, 0.04]]);
    const arrows = g.players.map((player) => { const node = mesh(arrowShape, new THREE.MeshBasicMaterial(), spot(map.ring[player.arm * (g.ring / g.arms) + g.side + 1], TOP.cell + 0.012)); node.rotation.y = -map.heads[player.arm]; return node; });
    const goal = mesh(new THREE.CylinderGeometry(radius - 0.05, radius, TOP.goal, 72).translate(0, TOP.goal / 2, 0), matte()); goal.castShadow = true;
    const check = mesh(polygon([[-0.34, 0.02], [-0.25, 0.11], [-0.08, -0.06], [0.27, 0.29], [0.36, 0.2], [-0.08, -0.24]]), new THREE.MeshBasicMaterial(), new THREE.Vector3(0, TOP.goal + 0.012, 0)); check.scale.setScalar(inner < 2 ? 0.85 : 1.9);
    const goalTarget = ring(radius, 0.08); goalTarget.position.y = TOP.goal;
    const zones = new Map([...map.ring.map((place, cell) => [`p${cell}`, zone(place)]), ...g.players.flatMap((player, index) => map.lanes[player.arm].map((place, step) => [`l${index}-${step}`, zone(place)]))]);
    const drop = ring(0.47, 0.07);
    board = { body, drop, track, cells, homes, slots, arrows, goal, check, targets: [], goalTarget, zones, paints: g.players.map(() => stage.material(0xffffff, { roughness: 0.42 })), pawn: pawnGeometry(), foot: new THREE.CylinderGeometry(1, 1.08, 0.36, 40).translate(0, 0.18, 0), halo: new THREE.TorusGeometry(1.2, 0.17, 10, 40).rotateX(Math.PI / 2).translate(0, 0.1, 0) };
    // En tres cuartos las esquinas del tablero quedan vacías: se encuadra un poco por dentro para verlo más grande.
    stage.frame({ width: half * (map.square ? 1.86 : 1.66), depth: half * 2, height: 0.3, tilt: 60, y: half * -0.17 });
  }
  function paint({ g }) {
    const tint = stage.css('--bg'); const now = tint.r * 0.3 + tint.g * 0.59 + tint.b * 0.11 < 0.22; const colors = g.players.map((player) => player.color).join() + tint.getHexString(); if (now === dark && colors === chosen) return; dark = now; chosen = colors;
    const mix = (from, to, amount) => from.clone().lerp(to, amount); const surface = stage.css('--surface'); const ink = stage.css('--ink'); mark.color.copy(ink); const tone = g.players.map((_, index) => stage.css(`--p${index % 12}`));
    const game = stage.css('--ga'); const base = dark ? surface : mix(surface, ink, 0.2); const coin = dark ? mix(surface, ink, 0.16) : mix(surface, ink, 0.08); // la luz aclara: en claro no se parte de blanco puro
    board.body.material.color.copy(base); board.track.color.copy(dark ? mix(surface, game, 0.16) : mix(stage.css('--gc'), ink, 0.12));
    for (let cell = 0; cell < g.ring; cell++) board.cells.setColorAt(cell, coin);
    g.players.forEach((player, index) => {
      board.cells.setColorAt(player.arm * (g.ring / g.arms) + g.side + 1, tone[index]); for (let step = 0; step < g.side - 1; step++) board.cells.setColorAt(g.ring + index * (g.side - 1) + step, mix(coin, tone[index], 0.9));
      board.homes[index].plate.material.color.copy(tone[index]); board.homes[index].tray.material.color.copy(mix(base, tone[index], 0.8)); const count = g.pieces[index].length; for (let slot = 0; slot < count; slot++) board.slots.setColorAt(index * count + slot, mix(coin, tone[index], 0.14));
      board.paints[index].color.copy(tone[index]); board.arrows[index].material.color.set(player.color ? inkOn(player.color) : '#ffffff');
    });
    board.cells.instanceColor.needsUpdate = true; board.slots.instanceColor.needsUpdate = true;
    const pale = stage.css('--gb'); board.goal.material.color.copy(dark ? mix(surface, game, 0.55) : mix(pale, ink, 0.06)); board.check.material.color.copy(dark ? pale : game);
  }

  /** Lugar [x, z] de una posición del recorrido, de 0 a la meta. */
  const cellAt = ({ g, map, cellOf }, player, pos) => (pos < g.ring ? map.ring[cellOf({ player, pos })] : pos < g.max ? map.lanes[g.players[player].arm][pos - g.ring] : map.goals[g.players[player].arm]);
  const yaw = (angle) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), angle);
  /** Giro para que una figura mire hacia (x, z). Un emoji es plano: siempre da la cara a la cámara. */
  const facing = (figure, x, z, ride) => (!figure ? yaw(0) : emojiOf(figure) ? yaw(ride ? Math.atan2(-x, -z) : 0) : yaw(Math.atan2(x, z) - (SIDEWAYS.includes(figure) ? Math.PI / 2 : 0) - figureSpec(figure).turn));
  /** Cómo queda una ficha quieta: en casa hacia el jugador; en el recorrido, hacia donde sigue. */
  const rest = (model, player, pos) => { if (pos < 0) return yaw(0); const from = Math.min(pos, model.g.max - 1); const [x, z] = cellAt(model, player, from); const [u, v] = cellAt(model, player, from + 1); return facing(model.g.players[player].figure, u - x, v - z); };
  /** Casillas que pisa un peón entre dos posiciones, sin contar el destino. Volver a casa es un solo salto. */
  function steps(model, player, from, to, most) {
    if (to < 0) return []; const way = Math.sign(to - from); const list = [];
    for (let pos = from + way; pos !== to; pos += way) if (pos >= 0 && pos < model.g.max) list.push(spot(cellAt(model, player, pos), TOP.cell));
    const stride = Math.ceil((list.length + 1) / most); return list.filter((_, index) => (list.length - index) % stride === 0);
  }
  /** Un salto por punto; cada uno reparte el tiempo que queda para no pasarse aunque se pierdan cuadros. */
  function hop(pawn, delay = 0) {
    while (pawn.route.length > 1 && (pawn.until - performance.now()) / pawn.route.length < 50) pawn.route.shift(); // equipo lento: brinca casillas
    const next = pawn.route.shift(); if (!next) { arrive(pawn); return; } const left = pawn.route.length + 1; const from = pawn.node.position; const far = from.distanceTo(next); const ms = Math.max(16, Math.min(left === 1 && far > 1.6 ? 520 : pawn.ride ? PACE : 170, (pawn.until - performance.now()) / left));
    stage.tween(pawn.node, { position: next, scale: left === 1 ? pawn.size : SIZE, quaternion: left === 1 && !pawn.ride ? pawn.face : facing(pawn.figure, next.x - from.x, next.z - from.z, pawn.ride) }, { ms, delay, arc: Math.min(1.8, 0.3 + far * 0.22), done: () => hop(pawn) });
  }
  const settle = (pawn, ms) => stage.tween(pawn.node, { position: pawn.at, scale: pawn.size, quaternion: pawn.face }, { ms, done: () => arrive(pawn) });
  const leave = (pawn) => { clearTimeout(pawn.timer); pawn.ride?.leave(); pawn.ride = null; };
  /** Ya llegó: la cámara se queda un momento y vuelve a la mesa; la ficha toma su postura de reposo. */
  function arrive(pawn) { if (!pawn.ride) return; clearTimeout(pawn.timer); pawn.timer = setTimeout(() => { leave(pawn); if (!pawn.held && !pawn.route.length) settle(pawn, 420); }, STAY); }
  /** Recorre el camino hasta su nueva posición. La cámara va detrás solo si avanza. */
  function walk(model, pawn, player, from, to) {
    const ride = follows() && to > from && to > 0; pawn.route = [...steps(model, player, from, to, ride ? WALK : HOPS), pawn.at]; if (!ride) leave(pawn);
    clearTimeout(pawn.timer); const wait = ride && !pawn.ride ? COME : 0; if (wait) { const way = pawn.route[0].clone().sub(pawn.node.position); const { node } = pawn; node.add(pawn.aim ||= new THREE.Object3D()); pawn.aim.position.y = (TOP.cell - SINK - node.position.y) / node.scale.x; pawn.ride = stage.follow(pawn.aim, { size: 1.1, dir: way, hold: 0 }); }
    const ms = ride ? wait + pawn.route.length * PACE : TRIP; pawn.until = performance.now() + ms; model.busy(ms + (ride ? STAY + 500 : 0)); hop(pawn, wait);
  }

  /** Destino de una ficha suelta en un punto de la mesa: {pos, at, size}, o null si no hay nada cerca. */
  function landing({ g, map, first }, player, point) {
    if (!point) return null; const [x, z] = [point.x * 100, point.z * 100]; const gap = ([u, v]) => Math.hypot(u - x, v - z); const home = map.homes[g.players[player].arm].center;
    if (gap([0, 0]) < map.inner - 22) return { pos: g.max, at: [0, 0], y: TOP.goal, size: map.inner / 100 - 0.22 }; if (gap(home) < map.house) return { pos: -1, at: home, y: TOP.home, size: map.house / 100 };
    const all = [...map.ring.map((at, cell) => ({ at, pos: (cell - first(player) + g.ring) % g.ring })), ...map.lanes[g.players[player].arm].map((at, step) => ({ at, pos: g.ring + step }))];
    const best = all.reduce((a, b) => (gap(b.at) < gap(a.at) ? b : a)); return gap(best.at) < 90 ? { ...best, y: TOP.cell, size: 0.47 } : null;
  }
  /** Llevar una ficha: entre varias encimadas, la más cercana a donde se tocó. */
  function carry(list) {
    if (!live.drag || !list.length) return undefined; let piece = null; let pawn = null;
    const show = (to) => { board.drop.visible = Boolean(to); if (to) { board.drop.position.copy(spot(to.at, to.y)); board.drop.scale.setScalar(to.size / 0.47); } };
    const done = () => { pawn.held = false; pawn.halo.visible = live.picked(piece); show(null); };
    return {
      start(_, [x, y]) {
        const r = stage.box.getBoundingClientRect(); const away = (item) => { const p = pawns.get(`${item.player}-${item.piece}`).node.position.clone(); p.y += 0.4; p.project(stage.camera); return Math.hypot(((p.x + 1) / 2) * r.width + r.left - x, ((1 - p.y) / 2) * r.height + r.top - y); };
        piece = list.filter((item) => pawns.get(`${item.player}-${item.piece}`).node.visible).reduce((a, b) => (away(b) < away(a) ? b : a)); pawn = pawns.get(`${piece.player}-${piece.piece}`);
        leave(pawn); pawn.route = []; pawn.held = true; pawn.halo.visible = true; stage.tween(pawn.node, { scale: SIZE * 1.15 }, { ms: 120 });
      },
      move(point) { if (point) pawn.node.position.set(point.x, 0.75, point.z); show(landing(live, piece.player, point)); },
      drop(point) {
        done(); const to = landing(live, piece.player, point); if (!to || to.pos === pawn.pos || !live.drag) { settle(pawn, 240); return; }
        pawn.dropped = to.pos; stage.tween(pawn.node, { position: spot(to.pos < 0 || to.pos === live.g.max ? [pawn.node.position.x * 100, pawn.node.position.z * 100] : to.at, to.y) }, { ms: 160 }); live.drag(piece, to.pos);
        const mine = pawn; clearTimeout(mine.timer); mine.timer = setTimeout(() => { if (mine.dropped === undefined) return; mine.dropped = undefined; settle(mine, 300); }, 3000); // el servidor no lo aceptó
      },
      cancel() { done(); settle(pawn, 200); },
    };
  }
  const skins = new Map(); const skin = (name) => { if (!skins.has(name)) skins.set(name, figureMaterial(stage, name)); return skins.get(name); };
  /** Viste la ficha: peón clásico, o la figura elegida sobre una base del color de su dueño. */
  function dress(pawn, figure) {
    if (pawn.figure === figure) return; pawn.figure = figure; pawn.body.geometry = figure ? board.foot : board.pawn; pawn.model?.removeFromParent(); pawn.model = null; if (!figure) return;
    figureGeometry(figure).then((geometry) => { if (pawn.figure !== figure || !pawn.node.parent) return; const { size, turn } = figureSpec(figure); const model = new THREE.Mesh(geometry, skin(figure)); model.castShadow = model.receiveShadow = true; model.scale.setScalar(size * 2.3); model.rotation.y = turn; model.position.y = 0.34; pawn.model = model; pawn.node.add(model); stage.invalidate(); }, console.error);
  }
  /** Deja un peón en su sitio: la primera vez sin animar; después salta si avanzó o se acomoda si cambió su grupo. */
  function place(model, { player, piece, pos }, at, size, shown = true) {
    const id = `${player}-${piece}`; let pawn = pawns.get(id); const chosen = Boolean(model.same(model.sel, { player, piece })); if (chosen) at.y += LIFT; size *= SIZE * (chosen ? 1.1 : 1); const face = rest(model, player, pos);
    if (!pawn) {
      const node = new THREE.Group(); const body = new THREE.Mesh(board.pawn, board.paints[player]); body.castShadow = body.receiveShadow = true; const halo = new THREE.Mesh(board.halo, mark); node.add(body, halo); node.position.copy(at); node.scale.setScalar(size); node.quaternion.copy(face); scene.add(node);
      pawn = { node, body, halo, figure: null, pos, at, size, face, route: [] }; pawns.set(id, pawn);
    } else {
      const from = pawn.pos; const moved = from !== pos; const still = !moved && pawn.at.equals(at) && pawn.size === size && pawn.face.equals(face); Object.assign(pawn, { pos, at, size, face }); dress(pawn, model.g.players[player].figure);
      if (moved) { const dropped = pawn.dropped === pos; pawn.dropped = undefined; if (pawn.held) leave(pawn); else if (dropped) settle(pawn, 200); else walk(model, pawn, player, from, pos); } // la que solté yo ya está ahí
      else if (!still && !pawn.held && pawn.dropped === undefined) { if (pawn.route.length) pawn.route[pawn.route.length - 1] = at; else settle(pawn, 220); }
    }
    dress(pawn, model.g.players[player].figure); pawn.halo.visible = Boolean(pawn.held) || model.picked({ player, piece }); pawn.node.visible = shown; return pawn.node;
  }
  function badge(key, place, count) {
    const old = badges.get(key); if (old?.count === count) return; if (old) { stage.free(old.node); badges.delete(key); } if (!count) return;
    const map = canvasTexture(`race+${count}`, 128, 128, (ctx) => { ctx.fillStyle = '#121a17'; ctx.beginPath(); ctx.arc(64, 64, 60, 0, 7); ctx.fill(); ctx.fillStyle = '#fff'; ctx.font = `800 ${count > 9 ? 54 : 68}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(`+${count}`, 62, 68); });
    const node = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false })); node.scale.setScalar(0.62); node.renderOrder = 5; node.position.copy(spot(place, 1.05)); scene.add(node); badges.set(key, { node, count });
  }

  /** Destino número index: aro en la casilla y, si está libre, la ficha que llegaría, traslúcida. */
  function aimAt(index, place, { player }, free, figure) {
    const mark = board.targets[index] ||= { ring: ring(0.47, 0.055), ghost: mesh(board.pawn, stage.material(0xffffff, { roughness: 0.42, transparent: true, opacity: 0.5, depthWrite: false })) };
    mark.ring.position.copy(spot(place, TOP.cell)); mark.ring.visible = true; mark.ghost.position.copy(mark.ring.position); mark.ghost.scale.setScalar(SIZE); mark.ghost.material.color.copy(board.paints[player].color); mark.ghost.geometry = figure ? board.foot : board.pawn; mark.ghost.visible = free;
  }

  return {
    update(model) {
      live = model; const { g, map, picked, zones } = model; if (!board) build(model); paint(model);
      const touch = (object, { key, label, run }, list = []) => stage.button(object, { key, label, run, grab: carry(list) });
      g.players.forEach((player, index) => { if (zones.open[index]) touch(board.homes[index].plate, zones.open[index]); });
      for (const item of zones.homes) touch(place(model, item.piece, spot(map.homes[g.players[item.piece.player].arm].slots[item.piece.piece], TOP.home), map.slot / 42), item, [item.piece]);
      let aimed = 0; for (const { ring: node, ghost } of board.targets) node.visible = ghost.visible = false;
      for (const item of [...zones.ring, ...zones.lanes]) {
        const many = item.list.length > 4; const list = many ? [...item.list].sort((a, b) => picked(b) - picked(a)) : item.list; const [size, places] = STACK[many ? 4 : list.length] || [0, []];
        list.forEach((piece, index) => { const shown = !many || index < 3; const [dx, dz] = places[shown ? index : 3]; place(model, piece, spot(item.at, TOP.cell, dx, dz), size, shown); });
        badge(item.key, item.at, many ? list.length - 3 : 0); if (item.start !== undefined) board.arrows[item.start].visible = !list.length;
        for (const aim of item.aims) aimAt(aimed++, item.at, aim, !list.length, g.players[aim.player].figure);
        const node = board.zones.get(item.key); node.children[1].scale.y = list.length ? size * SIZE * 2.6 + TOP.cell : 0.01; touch(node, item, item.list);
      }
      // En la meta caben todos: cada jugador junta los suyos frente a su camino, de dos en dos.
      const reach = map.inner / 100; const gap = reach < 2 ? 0.19 : 0.3; const size = reach < 2 ? 0.5 : 0.74;
      const ranks = new Map(); // se ven cuatro por color, primero las elegidas; las demás van en el contador
      for (const piece of [...zones.goal.list].sort((a, b) => picked(b) - picked(a))) { const rank = ranks.get(piece.player) || 0; ranks.set(piece.player, rank + 1); const turn = map.turns[g.players[piece.player].arm]; const side = (rank % 2 ? 1 : -1) * gap; const out = reach - 0.3 - gap - size * SIZE + (rank % 4 < 2 ? 1 : -1) * gap; const node = place(model, piece, new THREE.Vector3(out * Math.sin(turn) + side * Math.cos(turn), TOP.goal, side * Math.sin(turn) - out * Math.cos(turn)), size, rank < 4); if (rank < 4) touch(node, { key: `g${piece.player}-${piece.piece}`, label: `Ficha ${piece.piece + 1} de ${g.players[piece.player].name}, en la meta`, run: zones.goal.run }, [piece]); }
      g.players.forEach((player, index) => badge(`goal${index}`, map.goals[player.arm], Math.max(0, (ranks.get(index) || 0) - 4)));
      board.goalTarget.visible = zones.goal.target; touch(board.goal, zones.goal);
    },
    dispose() { for (const pawn of pawns.values()) clearTimeout(pawn.timer); },
  };
}
