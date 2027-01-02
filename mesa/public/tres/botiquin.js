// Mesa de Botiquín: un tapete por persona con sus órganos, mazo y descarte. Qué se toca y qué hace llega en model.t (botiquin.js).
// Una carta mide 1×1.4. Las posiciones de un tapete son locales y se escalan con él.
import { THREE, canvasTexture, slab } from './escena.js';
import { backSVG, cardSVG, HUES, nameOf } from './botiquin-arte.js';

const W = 4.8; const D = 2.78; const STRIP = 0.6; // tapete: ancho, fondo y franja del nombre
const CARD_Z = -D / 2 + STRIP + 0.72; const THICK = 0.035; const GOLD = 0xf2b705;
const BAD = new Set(['infecta', 'extirpa', 'destruye', 'contagio', 'guante']);
const images = new Map();
const svgImage = (key, svg) => { if (!images.has(key)) images.set(key, new Promise((done, fail) => { const image = new Image(); image.onload = () => done(image); image.onerror = fail; image.src = `data:image/svg+xml,${encodeURIComponent(svg)}`; })); return images.get(key); };
const keyOf = (card) => (card ? `${card.kind}-${card.color}` : 'reverso');
const quarter = new THREE.Quaternion();
const spin = (angle) => quarter.clone().setFromAxisAngle(new THREE.Vector3(0, 1, 0), angle);

/** Elige el acomodo que deja las cartas más grandes en este lienzo. */
function arrange(rivals, width, height) {
  let best = null; const ratio = width / height;
  for (const k of [1, 0.85, 0.8, 0.72, 0.6, 0.49]) for (let cols = 1; cols <= Math.max(1, rivals); cols++) for (const piles of ['row', 'side', 'cell', 'beside']) { // beside: en una pantalla alta, mazo y descarte a un lado de los rivales apilados
    const rows = Math.ceil(rivals / cols); if ((piles === 'cell' && (rows * cols === rivals || k > 0.72)) || (piles === 'beside' && (rows < 2 || cols > 1 || ratio > 1))) continue;
    const gap = 0.2; const across = Math.max(W + (piles === 'side' ? 5 : 0), cols * W * k + (cols - 1) * gap + (piles === 'beside' ? 1.15 : 0)); const middle = piles === 'row' ? 1.25 : 0;
    const deep = rows * (D * k + gap) + middle + D; const scale = Math.min(ratio / across, 1 / (deep * 0.95)); const score = scale * (1 + (ratio < 1 ? 2 : 1.4) * k);
    if (!best || score > best.score) best = { score, k, cols, rows, piles, gap, across, deep, middle };
  }
  return best;
}

export function create(stage) {
  const { scene, box } = stage; const cards = new Map(); const mats = new Map(); const faces = new Map(); const own = new Set(); let plan = null; let table = null; let shape = ''; let seen = null; let first = true; let model = null; let extras = [];
  // Hueco que dejan los controles: decide el acomodo de los tapetes. En vertical el aviso va bajo los jugadores; el resultado, en el lugar de la mano.
  let hole = { w: 0, h: 0 }; const inset = stage.inset;
  stage.inset = (next) => {
    const over = box.closest('.game')?.querySelector('.hud-over')?.getBoundingClientRect(); const { clientWidth: w, clientHeight: h } = box;
    const pad = { top: 0, bottom: 0, left: 0, right: 0, ...next }; pad.top = innerHeight < 480 ? 46 : innerWidth < 760 && innerHeight > innerWidth ? 102 : 60; // en vertical, el lugar del aviso se reserva aunque no haya: el acomodo no salta
    if (over) pad.bottom = Math.max(16, innerHeight - over.top + 8);
    inset(pad); hole = { w: Math.max(w * 0.3, w - pad.left - pad.right), h: Math.max(h * 0.3, h - pad.top - pad.bottom) }; if (model && w) stage.refresh();
  };
  const body = slab(1, THICK, 1.4, 0.11); const flat = new THREE.PlaneGeometry(1, 1.4).rotateX(-Math.PI / 2); const rim = slab(1.13, 0.03, 1.53, 0.16); const matShape = slab(W, 0.08, D, 0.3); const matRim = slab(W + 0.16, 0.06, D + 0.16, 0.36); const bead = new THREE.SphereGeometry(0.09, 10, 8); const halo = new THREE.TorusGeometry(0.75, 0.05, 8, 40).rotateX(Math.PI / 2); const strip = new THREE.PlaneGeometry(W - 0.24, 0.52).rotateX(-Math.PI / 2); const disc = new THREE.PlaneGeometry(0.5, 0.5).rotateX(-Math.PI / 2);
  const shared = [body, flat, rim, matShape, matRim, bead, halo, strip, disc];
  const paper = stage.material(0xffffff, { roughness: 0.6 }); const glow = new THREE.MeshBasicMaterial(); const gold = new THREE.MeshBasicMaterial({ color: GOLD }); const sick = new THREE.MeshBasicMaterial({ color: 0x3a2030 });
  const fixed = [paper, glow, gold, sick];
  const mesh = (geometry, material, shadow = false) => { const node = new THREE.Mesh(geometry, material); node.castShadow = shadow; node.receiveShadow = true; node.userData.shared = true; return node; }; // geometría y materiales compartidos: los libera dispose
  const texture = (width, height, paint) => { const made = canvasTexture(null, width, height, paint); own.add(made); return made; };

  function faceOf(card, ghost = false) {
    const key = `${keyOf(card)}${ghost ? '-sombra' : ''}`; if (faces.has(key)) return faces.get(key);
    const map = ghost ? faceOf(card).map : texture(320, 448, () => {});
    const material = new THREE.MeshBasicMaterial({ map, transparent: true, ...(ghost ? { opacity: 0.6, depthWrite: false } : {}) }); faces.set(key, material);
    if (!ghost) svgImage(keyOf(card), card ? cardSVG(card) : backSVG).then((image) => { map.image.getContext('2d').drawImage(image, 0, 0, 320, 448); map.needsUpdate = true; stage.invalidate(); }).catch(console.error);
    return material;
  }
  const lockFace = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, map: texture(96, 96, (c) => { c.fillStyle = '#ffd23f'; c.strokeStyle = '#6b4a00'; c.lineWidth = 5; c.beginPath(); c.arc(48, 48, 43, 0, 7); c.fill(); c.stroke(); c.lineWidth = 8; c.beginPath(); c.arc(48, 42, 14, Math.PI, 0); c.stroke(); c.fillStyle = '#6b4a00'; c.fillRect(27, 42, 42, 30); }) }); fixed.push(lockFace);
  function makeCard(card, ghost = false) {
    const node = new THREE.Group(); const top = mesh(flat, faceOf(card, ghost)); top.position.y = THICK + 0.004; if (!ghost) node.add(mesh(body, paper, true)); node.add(top); node.userData.shared = true; scene.add(node); return node;
  }
  const drop = (node) => node.removeFromParent();

  // Franja de un tapete: color, nombre, órganos sanos y cartas en la mano.
  function paintStrip(seat, goal, turn) {
    const mat = mats.get(seat.id); const key = [seat.label, seat.healthy, seat.hand, seat.index, turn, mat.hue].join('|'); if (mat.key === key) return; mat.key = key;
    const c = mat.canvas.getContext('2d'); c.clearRect(0, 0, 900, 104); c.fillStyle = mat.hue; c.beginPath(); c.roundRect(0, 2, 900, 100, 44); c.fill(); c.fillStyle = '#fff'; c.textBaseline = 'middle'; c.font = '800 74px system-ui, sans-serif';
    c.fillText(`${turn ? '▸ ' : ''}${seat.label}`, 30, 56, 500);
    for (let i = 0; i < goal; i++) { c.beginPath(); c.arc(574 + i * 48, 52, 17, 0, 7); c.lineWidth = 5; c.strokeStyle = '#fff'; c.stroke(); if (i < seat.healthy) c.fill(); }
    c.beginPath(); c.roundRect(770, 25, 40, 54, 8); c.fill(); c.fillText(String(seat.hand), 822, 56, 60); mat.strip.material.map.needsUpdate = true;
  }
  function makeMat(seat) {
    const node = new THREE.Group(); const cloth = mesh(matShape, stage.material(0xffffff, { roughness: 0.95 }), true); const edge = mesh(matRim, glow); edge.position.y = -0.005; const map = texture(900, 104, () => {});
    const tag = mesh(strip, new THREE.MeshBasicMaterial({ map, transparent: true })); tag.position.set(0, 0.09, -D / 2 + STRIP / 2 + 0.04); node.add(edge, cloth, tag); scene.add(node);
    const mat = { node, cloth, edge, strip: tag, canvas: map.image, map, hue: '#888' }; mats.set(seat.id, mat); return mat;
  }
  function dropMat(id) { const mat = mats.get(id); drop(mat.node); mat.cloth.material.dispose(); mat.strip.material.dispose(); mat.map.dispose(); own.delete(mat.map); mats.delete(id); }

  // Lugares en el mundo.
  const seatSpot = (id) => { const { x, z, k } = plan.seats.get(id) || { x: 0, z: 0, k: 1 }; return new THREE.Vector3(x, 0.5, z - (D / 2 - STRIP / 2) * k); };
  const handSpot = (id) => (id === model.me ? new THREE.Vector3(0, 1.5, plan.deep / 2 + 1.5) : seatSpot(id));
  function cardSpot(owner, at, count, level, condition) {
    const { x, z, k } = plan.seats.get(owner); const pitch = Math.min(1.13, (W - 0.25) / count); const size = Math.min(1, pitch / 1.1); const left = (-(count - 1) / 2 + at) * pitch; let dx = 0; let dz = 0; let turn = 0; let scale = size;
    if (level) { const safe = condition === 'inmune' && level < 3; scale = size * 0.72; dx = safe ? 0 : [0, 0.12, 0.24, -0.16][Math.min(level, 3)]; dz = safe ? 0.68 + (level - 1) * 0.24 : 0.84 + (level - 1) * 0.06; turn = safe ? Math.PI / 2 : [0, -0.08, -0.22, 0.16][Math.min(level, 3)]; }
    return { position: new THREE.Vector3(x + (left + dx * size) * k, 0.12 + level * 0.05, z + (CARD_Z + dz * size) * k), quaternion: spin(turn), scale: scale * k };
  }
  const settle = (node, to) => { node.position.copy(to.position); node.quaternion.copy(to.quaternion); node.scale.setScalar(to.scale); };

  function layout(rivals) {
    const { clientWidth: w, clientHeight: t } = box; if (!w || !t) return false; const tall = hole.w < hole.h * 1.15; const p = arrange(rivals.length, hole.w || w, hole.h || t);
    const key = [p.k, p.cols, p.piles, tall, rivals.join(), model.main].join('|'); if (key === shape) return false; shape = key; const seats = new Map(); let z = -p.deep / 2; const cellW = W * p.k + p.gap;
    rivals.forEach((id, i) => { const row = Math.floor(i / p.cols); const inRow = p.piles === 'cell' ? p.cols : Math.min(p.cols, rivals.length - row * p.cols); seats.set(id, { x: p.piles === 'beside' ? (W * p.k - p.across) / 2 : ((i % p.cols) - (inRow - 1) / 2) * cellW, z: z + row * (D * p.k + p.gap) + (D * p.k) / 2, k: p.k }); });
    z += p.rows * (D * p.k + p.gap); const main = z + p.middle + D / 2; if (model.main) seats.set(model.main, { x: 0, z: main, k: 1 });
    const size = p.piles === 'cell' ? p.k * 1.5 : p.piles === 'row' ? 0.76 : 1.25; const at = p.piles === 'cell' ? [((p.cols - 1) / 2) * cellW, z - p.gap - (D * p.k) / 2, 0.62 * size] : p.piles === 'row' ? [0, z + 0.54, 0.8] : [0, main, W / 2 + 1.25];
    plan = { ...p, seats, size, deck: new THREE.Vector3(at[0] - at[2], 0, at[1]), discard: new THREE.Vector3(at[0] + at[2], 0, at[1]) };
    if (p.piles === 'beside') { const x = p.across / 2 - 0.5; const mid = (z - p.gap - p.deep / 2) / 2; plan.size = 0.92; plan.deck.set(x, 0, mid - 0.85); plan.discard.set(x, 0, mid + 0.85); }
    if (table) { drop(table); table.geometry.dispose(); table.material.dispose(); } table = new THREE.Mesh(slab(p.across + 0.7, 0.3, p.deep + 0.7, 0.6), stage.material(0xffffff, { roughness: 0.95 })); table.position.y = -0.31; table.receiveShadow = true; scene.add(table);
    stage.frame({ width: p.across + (tall ? 0.1 : 0.3), depth: p.deep + (tall ? 0.1 : 0.3), tilt: tall ? 82 : 64, y: 0, height: 0.1 }); return true;
  }

  // Mazo y descarte.
  const pile = (card) => { const node = new THREE.Group(); const block = mesh(body, paper, true); const top = mesh(flat, faceOf(card)); node.add(block, top); scene.add(node); return { node, block, top }; };
  const deck = pile(null); const discard = pile(null); const bed = new THREE.MeshBasicMaterial({ color: 0x6f6499 }); fixed.push(bed);
  const empty = (...lines) => { const node = mesh(rim, bed); const map = texture(320, 448, (c) => { c.strokeStyle = c.fillStyle = '#fff'; c.lineWidth = 9; c.setLineDash([30, 20]); c.beginPath(); c.roundRect(14, 14, 292, 420, 36); c.stroke(); c.font = '800 74px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; lines.forEach((line, i) => c.fillText(line, 160, 224 + (i - (lines.length - 1) / 2) * 84, 262)); }); const top = mesh(flat, new THREE.MeshBasicMaterial({ map, transparent: true })); top.position.y = 0.05; node.add(top); scene.add(node); return node; };
  const holes = [empty('Mazo', 'vacío'), empty('Descarte')]; const rims = [0, 1].map(() => { const node = mesh(rim, glow); scene.add(node); return node; });
  const count = (size) => { const map = texture(160, 80, () => {}); const node = mesh(new THREE.PlaneGeometry(0.72, 0.36).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false })); scene.add(node); return { node, map, value: null }; };
  const tallies = [count(), count()];
  function setPile(item, tally, at, total) {
    const tall = Math.min(1.1, total * 0.012); item.node.visible = total > 0; item.node.position.copy(at); item.node.scale.set(plan.size, 1, plan.size); item.block.scale.y = Math.max(1, tall / THICK); item.top.position.y = Math.max(THICK, tall) + 0.005;
    tally.node.visible = total > 0; tally.node.position.set(at.x, item.top.position.y + 0.03, at.z + 0.62 * plan.size); if (tally.value !== total) { tally.value = total; const c = tally.map.image.getContext('2d'); c.clearRect(0, 0, 160, 80); c.fillStyle = '#1c2336'; c.beginPath(); c.roundRect(14, 6, 132, 68, 34); c.fill(); c.fillStyle = '#fff'; c.font = '800 48px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(total), 80, 43); tally.map.needsUpdate = true; }
  }

  // Efectos: cartas que vuelan, aro y chispas.
  const toPile = (node, delay = 0) => stage.tween(node, { position: plan.discard.clone().setY(1), quaternion: spin(0), scale: plan.size }, { ms: 480, arc: 0.8, delay, done: () => drop(node) });
  function fly(card, from, stops, delay = 0) {
    const node = makeCard(card); node.position.copy(from); node.scale.setScalar(0.7); const next = () => { const stop = stops.shift(); if (!stop) { toPile(node, 260); return; } stage.tween(node, stop, { ms: 460, arc: 0.9, delay, done: next }); delay = 0; }; next();
  }
  function burst(at, color, k, delay) {
    const material = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 }); let left = 11; const end = (node) => () => { drop(node); if (!--left) material.dispose(); };
    const ring = mesh(halo, material); ring.position.copy(at).setY(0.5); ring.scale.setScalar(0.01); scene.add(ring); stage.tween(ring, { scale: 1.9 * k }, { ms: 620, delay, done: end(ring) });
    for (let i = 0; i < 10; i++) { const node = mesh(bead, material); const a = (i / 10) * Math.PI * 2; node.position.copy(at).setY(0.3); node.scale.setScalar(0.01); scene.add(node); stage.tween(node, { position: new THREE.Vector3(at.x + Math.cos(a) * 1.35 * k, 0.25, at.z + Math.sin(a) * 1.35 * k), scale: (i % 2 ? 1.5 : 0.9) * k }, { ms: 640, arc: 0.9, delay, done: end(node) }); }
  }
  function celebrate(event, spots, old) {
    const from = handSpot(event.by); const centre = { position: new THREE.Vector3(0, 2.2, plan.deep * 0.08), quaternion: spin(0), scale: 1.9 };
    const at = (event.organs || []).map((id) => spots.get(id) || old.get(id)).filter(Boolean); const tint = BAD.has(event.kind) ? HUES[event.card?.color] || '#b3321f' : event.kind === 'inmuniza' ? '#ffd23f' : '#3ecf8e';
    if (['cura', 'destruye', 'extirpa'].includes(event.kind) && at[0]) fly(event.card, from, [{ position: at[0].position.clone().setY(0.8), scale: at[0].scale * 0.8 }]);
    else if (event.card?.kind === 'cuidado') fly(event.card, from, [centre]);
    else if (event.kind === 'descarte') for (let i = 0; i < Math.min(3, event.count); i++) fly(null, from, [], i * 110);
    if (!['mueve', 'roba', 'baraja', 'deshace', 'descarte'].includes(event.kind)) at.forEach(({ position, scale }) => burst(position, tint, scale, 430));
    for (let i = 0; i < Math.min(3, event.drawn || (event.kind === 'roba' ? event.count : 0)); i++) { const node = makeCard(null); settle(node, { position: plan.deck.clone().setY(0.9), quaternion: spin(0), scale: plan.size }); stage.tween(node, { position: from, scale: 0.5 }, { ms: 480, arc: 0.8, delay: 700 + i * 130, done: () => drop(node) }); }
  }

  const watch = new ResizeObserver(() => { if (model) stage.refresh(); }); watch.observe(box);
  return {
    update(next) {
      model = next; const { g, t, seats } = model; if (!box.clientWidth) return; const moved = layout(seats.filter((seat) => seat.id !== model.main).map((seat) => seat.id)); if (!plan) return;
      const back = g.event?.kind === 'deshace' || (g.event?.n ?? 0) < (seen ?? 0); // el estado retrocedió: sin vuelos
      glow.color.copy(stage.css('--accent')); table.material.color.copy(stage.css('--wood')); const cloth = stage.css('--mat');
      for (const node of extras) drop(node); extras = [];
      for (const id of [...mats.keys()]) if (!seats.some((seat) => seat.id === id)) dropMat(id);
      const old = new Map([...cards].map(([id, { node }]) => [id, { position: node.position.clone(), scale: node.scale.x }])); const spots = new Map(); const live = new Set(); const extra = (node) => { extras.push(node); return node; };
      for (const seat of seats) {
        const mat = mats.get(seat.id) || makeMat(seat); const place = plan.seats.get(seat.id); const color = stage.css(`--p${seat.index % 12}`); mat.hue = `#${color.getHexString()}`; mat.node.position.set(place.x, 0, place.z); mat.node.scale.set(place.k, 1, place.k); mat.cloth.material.color.copy(cloth).lerp(color, 0.22).multiplyScalar(0.78); paintStrip(seat, g.goal, model.turn === seat.id);
        const target = t.bodies.has(seat.id); const won = g.winner === seat.id; mat.edge.visible = target || won; mat.edge.material = won || model.hot === seat.id ? gold : glow;
        if (target || (model.drag && seat.body.some((organ) => t.organs.has(organ.id)))) stage.button(mat.node, { key: `b-${seat.id}`, label: `Cuerpo de ${seat.label}`, run: () => t.onBody(seat.id) });
        const preview = target && t.ghost?.kind === 'organo'; const total = Math.max(4, seat.body.length + (preview ? 1 : 0));
        seat.body.forEach((organ, at) => {
          const aimed = t.organs.has(organ.id); const picked = t.picked.has(organ.id); const group = [];
          organ.cards.forEach((card, level) => {
            live.add(card.id); const to = cardSpot(seat.id, at, total, level, organ.condition); if (aimed || (t.lifted === card.id)) to.position.y += 0.22; if (!level) spots.set(organ.id, to);
            let item = cards.get(card.id); const fresh = !item; if (fresh) { item = { node: makeCard(card) }; cards.set(card.id, item); }
            const goal = [...to.position.toArray(), to.scale, to.quaternion.y].map((value) => value.toFixed(3)).join();
            if (first || moved || (fresh && back)) { settle(item.node, to); stage.tween(item.node, to, { ms: 1 }); } // el vuelo que llevaba iba al lugar anterior
             else if (fresh) { item.node.position.copy(handSpot(g.event?.by)); item.node.scale.setScalar(0.7); stage.tween(item.node, to, { ms: 560, arc: 1.2 }); } else if (item.goal !== goal) stage.tween(item.node, to, { ms: 420, arc: Math.hypot(item.node.position.x - to.position.x, item.node.position.z - to.position.z) > 1 ? 1.2 : 0 });
            item.goal = goal; group.push(item.node);
          });
          const base = spots.get(organ.id); const hot = model.hot === organ.id; const edge = hot ? gold : aimed ? glow : picked ? gold : organ.condition === 'inmune' ? gold : organ.condition === 'infectado' ? sick : null;
          if (edge) { const node = extra(mesh(rim, edge)); node.position.copy(base.position); node.position.y -= 0.015; node.scale.set(base.scale * (hot ? 1.1 : 1), 1, base.scale * (hot ? 1.07 : 1)); scene.add(node); }
          if (organ.condition === 'inmune') { const node = extra(mesh(disc, lockFace)); node.position.copy(base.position); node.position.y += 0.2; node.position.z += 1.02 * base.scale; node.scale.setScalar(base.scale); node.renderOrder = 2; scene.add(node); }
          if (aimed && t.ghost && t.ghost.kind !== 'organo') { const node = extra(makeCard(t.ghost, true)); settle(node, cardSpot(seat.id, at, total, organ.cards.length, organ.condition)); node.position.y += 0.26; group.push(node); }
          if (aimed || picked || target || model.loose) group.forEach((node, i) => stage.button(node, { key: `o-${organ.id}${i ? `.${i}` : ''}`, label: `${nameOf(organ.cards[0])} de ${seat.label}, ${organ.condition}`, run: () => model.tapOrgan(organ.id, seat.id) }));
        });
        for (let at = seat.body.length; at < total; at++) { const to = cardSpot(seat.id, at, total, 0, 'libre'); if (preview && at === seat.body.length) { const node = extra(makeCard(t.ghost, true)); settle(node, to); } else { const node = extra(mesh(flat, emptySlot)); settle(node, to); node.position.y = 0.09; scene.add(node); } }
      }
      for (const [id, { node }] of [...cards]) if (!live.has(id)) { cards.delete(id); if (first || moved || back) drop(node); else toPile(node, ['cura', 'destruye', 'extirpa'].includes(g.event?.kind) ? 480 : 0); }
      setPile(deck, tallies[0], plan.deck, g.deck); setPile(discard, tallies[1], plan.discard, g.discard.count); discard.top.material = faceOf(g.discard.top);
      holes.forEach((slot, i) => { slot.position.copy(i ? plan.discard : plan.deck).setY(0.03); slot.scale.set(plan.size * 0.94, 0.5, plan.size * 0.94); slot.visible = !(i ? g.discard.count : g.deck); }); rims.forEach((node, i) => { const run = i ? t.discard : t.deck; node.visible = Boolean(run); node.material = i && model.hot === 'discard' ? gold : glow; node.position.copy(i ? plan.discard : plan.deck); node.position.y = -0.015; node.scale.set(plan.size * 1.05, 1, plan.size * 1.05); });
      if (t.deck) stage.button(g.deck ? deck.node : holes[0], { key: 'deck', label: g.deck ? `Robar del mazo, quedan ${g.deck}` : 'Mazo vacío: barajar el descarte y robar', run: t.deck });
      if (t.discard) { stage.button(g.discard.count ? discard.node : holes[1], { key: 'discard', label: 'Tirar al descarte', run: t.discard }); }
      if (g.event && !back && g.event.n !== seen && !first) celebrate(g.event, spots, old); seen = g.event?.n ?? null; first = false;
    },
    dispose() { watch.disconnect(); for (const item of own) item.dispose(); for (const item of [...shared, ...fixed, ...faces.values()]) item.dispose(); },
  };
}
const emptySlot = new THREE.MeshBasicMaterial({ color: 0x4b3a8f, transparent: true, opacity: 0.1 });
