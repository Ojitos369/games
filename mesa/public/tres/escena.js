// Escena compartida de las vistas 3D: cámara, luz, giro, toques accesibles, animación y piezas comunes.
// Unidades libres; el eje Y es arriba y el jugador mira desde +Z. Solo se dibuja cuando algo cambia.
import * as THREE from './three.js';
import { h } from '../ui.js';
export { THREE };
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const ease = (t) => 1 - (1 - t) ** 3;

/** Losa con esquinas redondeadas, acostada: ancho X, alto Y, fondo Z. */
export function slab(width, height, depth, radius = 0.1) {
  const x = width / 2; const z = depth / 2; const r = Math.min(radius, x, z); const shape = new THREE.Shape();
  shape.moveTo(-x + r, -z); shape.lineTo(x - r, -z); shape.quadraticCurveTo(x, -z, x, -z + r); shape.lineTo(x, z - r); shape.quadraticCurveTo(x, z, x - r, z); shape.lineTo(-x + r, z); shape.quadraticCurveTo(-x, z, -x, z - r); shape.lineTo(-x, -z + r); shape.quadraticCurveTo(-x, -z, -x + r, -z);
  const bevel = Math.min(height * 0.3, r * 0.5); const geometry = new THREE.ExtrudeGeometry(shape, { depth: height - bevel * 2, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: 6 });
  return geometry.rotateX(-Math.PI / 2).translate(0, bevel, 0);
}
/** Peón torneado de radio 1 y unos 2.6 de alto, con la base en y=0. */
export const pawnGeometry = () => new THREE.LatheGeometry([[0, 0], [1, 0], [1, 0.25], [0.82, 0.45], [0.5, 0.75], [0.38, 1.35], [0.62, 1.5], [0.4, 1.6], [0.58, 1.85], [0.6, 2.1], [0.45, 2.4], [0.2, 2.55], [0, 2.58]].map(([x, y]) => new THREE.Vector2(x, y)), 24);
/** Textura dibujada con canvas: draw(ctx, w, h). Las texturas con clave se reutilizan. */
const textures = new Map();
export function canvasTexture(key, width, height, draw) {
  if (key && textures.has(key)) return textures.get(key);
  const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height; draw(canvas.getContext('2d'), width, height);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4; if (key) textures.set(key, texture); return texture;
}
/** Plano acostado con texto, mirando hacia arriba. */
export function label(text, size, color, weight = 800) {
  const texture = canvasTexture(`t|${text}|${color}|${weight}`, 128, 128, (ctx) => { ctx.fillStyle = color; ctx.font = `${weight} ${text.length > 2 ? 54 : 84}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, 64, 68); });
  return new THREE.Mesh(new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }));
}
/** Modelos propios del usuario (gato, perro): geometría con la base en y=0 y su mayor medida en 1. */
const models = new Map();
export function loadModel(name) {
  if (!models.has(name)) models.set(name, fetch(new URL(`./modelos/${name}.bin`, import.meta.url)).then((response) => { if (!response.ok) throw new Error(`Modelo ${name}`); return response.arrayBuffer(); }).then((data) => {
    const [points, faces] = new Uint32Array(data, 0, 2); const positions = Float32Array.from(new Int16Array(data, 8, points * 3), (value) => value / 32767);
    const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3)); geometry.setIndex(new THREE.BufferAttribute(new Uint16Array(data, 8 + points * 6, faces * 3), 1).clone().setUsage(THREE.StaticDrawUsage));
    // Los modelos multicolor guardan RGB por vértice después de los índices.
    const offset = 8 + (points + faces) * 6;
    if (data.byteLength === offset + points * 3) {
      const rgb = Float32Array.from(new Uint8Array(data, offset), value => value <= 10 ? value / 3294.6 : ((value / 255 + 0.055) / 1.055) ** 2.4);
      geometry.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
    }
    geometry.setDrawRange(0, faces * 3); geometry.rotateX(-Math.PI / 2); geometry.computeVertexNormals(); return geometry;
  }));
  return models.get(name);
}

export function createStage(box, onRefresh, onLost) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.domElement.setAttribute('aria-hidden', 'true');
  const keys = h('div', { class: 'stage3d-keys' }); box.replaceChildren(renderer.domElement, keys);
  const scene = new THREE.Scene(); const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 500);
  const sky = new THREE.HemisphereLight(0xffffff, 0x8a938f, 1.9); const sun = new THREE.DirectionalLight(0xffffff, 2.1); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02; scene.add(sky, sun, sun.target);
  let pad = { top: 0, bottom: 0, left: 0, right: 0 }; let chase = null; let blend = 0; let clock = 0; // pad: orillas que tapan los controles; chase: pieza que sigue la cámara
  let view = { width: 10, depth: 10, tilt: 52, y: 0 }; let turn = 0; let lean = 0; let frameId = 0; let closed = false; let hits = []; const tweens = new Map();

  function aim() {
    const free = { x: Math.max(0.3, 1 - (pad.left + pad.right) / (box.clientWidth || 1)), y: Math.max(0.3, 1 - (pad.top + pad.bottom) / (box.clientHeight || 1)) };
    const tall = THREE.MathUtils.clamp((1.1 - (camera.aspect * free.x) / free.y) * 32, 0, 16); // en pantallas altas se mira más desde arriba: la mesa aprovecha el alto
    const tilt = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(view.tilt + Math.min(tall, Math.max(0, 78 - view.tilt)) + lean, 22, 88)); const direction = new THREE.Vector3(Math.sin(turn) * Math.cos(tilt), Math.sin(tilt), Math.cos(turn) * Math.cos(tilt));
    const target = new THREE.Vector3(0, view.y, 0); let distance = 1; camera.position.copy(target).addScaledVector(direction, 10); camera.up.set(0, 1, 0); camera.lookAt(target); camera.updateMatrixWorld();
    const inverse = camera.matrixWorld.clone().setPosition(0, 0, 0).invert(); const v = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)); // distancia mínima que deja ver las cuatro esquinas
    for (const x of [-1, 1]) for (const z of [-1, 1]) for (const y of [0, view.height || 0]) { const p = new THREE.Vector3((x * view.width) / 2, y - view.y, (z * view.depth) / 2).applyMatrix4(inverse); distance = Math.max(distance, p.z + Math.abs(p.y) / (v * free.y), p.z + Math.abs(p.x) / (v * camera.aspect * free.x)); }
    camera.position.copy(target).addScaledVector(direction, distance * 1.02); camera.lookAt(target);
  }
  const soft = () => blend * blend * (3 - 2 * blend);
  /** Mezcla la vista de la mesa con la de tercera persona: detrás de la pieza y un poco arriba. */
  function ride(now) {
    const dt = Math.min(64, now - clock); clock = now; if (!chase) return;
    if (!chase.object.parent) chase.on = false; const at = chase.object.getWorldPosition(new THREE.Vector3()); const step = at.clone().sub(chase.last).setY(0); chase.last.copy(at);
    if (step.length() > 1e-4) { chase.dir.lerp(step.normalize(), 1 - Math.exp(-dt / 160)); if (chase.dir.length() < 0.05) chase.dir.copy(step); chase.dir.normalize(); }
    chase.at.lerp(at.setY(chase.ground), 1 - Math.exp(-dt / 90)); blend = THREE.MathUtils.clamp(blend + (chase.on ? dt : -dt) / 520, 0, 1); if (!blend && !chase.on) { chase = null; lens(); return; }
    const k = soft(); const home = camera.position.clone(); const gaze = camera.quaternion.clone(); const { at: spot, dir, size } = chase;
    camera.position.copy(spot).addScaledVector(dir, -5 * size).add(new THREE.Vector3(0, 3.1 * size, 0)); camera.lookAt(spot.clone().addScaledVector(dir, 2.2 * size).add(new THREE.Vector3(0, 0.5 * size, 0)));
    camera.position.lerpVectors(home, camera.position.clone(), k); camera.quaternion.slerpQuaternions(gaze, camera.quaternion.clone(), k); lens();
  }
  function draw(now) {
    frameId = 0; if (closed) return;
    for (const [object, tween] of tweens) { const t = Math.min(1, (now - tween.at) / tween.ms); if (t < 0) continue; const k = ease(t); if (tween.to.position) { object.position.lerpVectors(tween.from.position, tween.to.position, k); object.position.y += Math.sin(Math.PI * k) * tween.arc; } if (tween.to.quaternion) object.quaternion.slerpQuaternions(tween.from.quaternion, tween.to.quaternion, k); if (tween.to.scale !== undefined) object.scale.setScalar(tween.from.scale + (tween.to.scale - tween.from.scale) * k); if (t >= 1) { tweens.delete(object); tween.done?.(); } }
    aim(); ride(now); renderer.render(scene, camera); if (tweens.size || chase) invalidate();
  }
  const invalidate = () => { if (!frameId && !closed) frameId = requestAnimationFrame(draw); };
  let near = null; // {k, x, y} de zoom.js: se dibuja solo esa parte del cuadro completo
  function lens() { const { clientWidth: w, clientHeight: t } = box; if (!w || !t) return; camera.aspect = w / t; const far = 1 - soft(); const k = 1 + ((near?.k || 1) - 1) * far; const x = near && k > 1 ? near.x : 0.5; const y = near && k > 1 ? near.y : 0.5;
    const dx = ((pad.left - pad.right) / 2) * far; const dy = ((pad.top - pad.bottom) / 2) * far; camera.setViewOffset(w * k, t * k, (x * k - 0.5) * w - dx * k, (y * k - 0.5) * t - dy * k, w, t); camera.updateProjectionMatrix(); invalidate(); } // la mesa se centra en el hueco que dejan los controles
  const resize = new ResizeObserver(() => { const { clientWidth: w, clientHeight: t } = box; if (!w || !t) return; renderer.setSize(w, t, false); lens(); }); resize.observe(box);
  const scheme = matchMedia('(prefers-color-scheme: dark)'); const recolor = () => stage.refresh(); scheme.addEventListener('change', recolor);

  // Un toque corto activa la pieza; arrastrarla la lleva si tiene grab; en el fondo, arrastrar gira la mesa solo si la vista lo permite (stage.turns). Acercar y mover viven en zoom.js.
  let down = null; let held = null; const floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const groundAt = (event) => { const r = renderer.domElement.getBoundingClientRect(); caster.setFromCamera(new THREE.Vector2(((event.clientX - r.left) / r.width) * 2 - 1, 1 - ((event.clientY - r.top) / r.height) * 2), camera); return caster.ray.intersectPlane(floor, new THREE.Vector3()); };
  const lift = (event, grab) => { held = grab; down.moved = true; clearTimeout(down.timer); try { canvas.setPointerCapture(event.pointerId); } catch { /* el dedo ya se levantó */ } canvas.style.cursor = 'grabbing'; navigator.vibrate?.(8); grab.start?.(groundAt(event), [event.clientX, event.clientY]); invalidate(); };
  const letGo = () => { clearTimeout(down?.timer); down = null; held = null; canvas.style.cursor = ''; };
  const caster = new THREE.Raycaster();
  const hitAt = (event, skip) => { const r = renderer.domElement.getBoundingClientRect(); caster.setFromCamera(new THREE.Vector2(((event.clientX - r.left) / r.width) * 2 - 1, 1 - ((event.clientY - r.top) / r.height) * 2), camera); const found = caster.intersectObjects(hits.filter((hit) => !skip || hit.grab !== skip).map((hit) => hit.object), true)[0]; if (!found) return null; for (let node = found.object; node; node = node.parent) { const hit = hits.find((item) => item.object === node); if (hit) return hit; } return null; };
  const canvas = renderer.domElement;
  canvas.addEventListener('webglcontextlost', (event) => { event.preventDefault(); if (!closed) onLost(new Error('Se perdió el contexto 3D')); });
  canvas.addEventListener('pointerdown', (event) => { if (event.button || !event.isPrimary) return; const grab = hitAt(event)?.grab; down = { x: event.clientX, y: event.clientY, turn, lean, moved: false, grab }; if (grab?.hold) down.timer = setTimeout(() => { if (down && !down.moved) lift(event, grab); }, 320); });
  canvas.addEventListener('pointermove', (event) => { if (down && event.pointerType === 'mouse' && !event.buttons) { const grab = held; letGo(); grab?.cancel?.(); invalidate(); return; } if (!down) { canvas.style.cursor = event.pointerType === 'mouse' && hitAt(event) ? 'pointer' : ''; return; } if (held) { held.move?.(groundAt(event), [event.clientX, event.clientY]); invalidate(); return; } const dx = event.clientX - down.x; const dy = event.clientY - down.y; if (!down.moved && Math.hypot(dx, dy) < 8) return; if (!down.moved && down.grab && !down.grab.hold) { lift(event, down.grab); return; } clearTimeout(down.timer); if (!stage.turns) { down.moved = true; return; } if (!down.moved) { down.moved = true; canvas.setPointerCapture(event.pointerId); } turn = THREE.MathUtils.clamp(down.turn - dx * 0.006, -1.2, 1.2); lean = THREE.MathUtils.clamp(down.lean + dy * 0.2, -30, 36); invalidate(); });
  canvas.addEventListener('pointerup', (event) => { if (held) { const grab = held; const over = hitAt(event, grab); event.used = true; letGo(); grab.drop?.(groundAt(event), over?.key ?? null, [event.clientX, event.clientY]); invalidate(); return; } const tap = down && !down.moved; letGo(); const hit = tap && hitAt(event); if (hit?.run) { event.used = true; hit.run(); } });
  canvas.addEventListener('pointercancel', () => { const grab = held; letGo(); grab?.cancel?.(); });

  const stage = {
    THREE, scene, camera, box, invalidate, zoom(next) { near = next; lens(); },
    /** La vista pone turns = true si se puede girar e inclinar la cámara (tableros que se recorren). Las demás solo se acercan y se mueven. */
    turns: false,
    get holding() { return Boolean(held || (down?.grab && !down.moved)); },
    /** Orillas en píxeles que tapan los controles. */
    inset(next) { pad = { ...pad, ...next }; lens(); },
    /** Lo que hay bajo un punto de la pantalla: {key, point}; null fuera de la mesa. */
    under(x, y) { const r = canvas.getBoundingClientRect(); if (x < r.left || x > r.right || y < r.top || y > r.bottom) return null; const event = { clientX: x, clientY: y }; return { key: hitAt(event)?.key ?? null, point: groundAt(event) }; },
    /** La cámara se pone detrás de una pieza y la acompaña mientras se mueve. size: tamaño de una casilla; dir: hacia dónde mira al empezar. leave() la regresa a la mesa. */
    follow(object, { size = 1, dir, hold = 650 } = {}) {
      if (calm()) return { leave() {} }; const at = object.getWorldPosition(new THREE.Vector3()); const mine = { object, size, on: true, ground: at.y, last: at.clone(), at: at.clone(), dir: dir ? dir.clone().setY(0).normalize() : at.clone().setY(0).negate().normalize() }; if (!mine.dir.length()) mine.dir.set(0, 0, -1);
      if (chase) { mine.at = chase.at; } chase = mine; clock = performance.now(); invalidate(); return { leave() { setTimeout(() => { mine.on = false; invalidate(); }, hold); } };
    },
    orbit(more, tip) { if (!stage.turns) return; if (more === undefined) turn = lean = 0; else { turn = THREE.MathUtils.clamp(turn + more, -1.2, 1.2); lean = THREE.MathUtils.clamp(lean + tip, -30, 36); } invalidate(); },
    spot(x, y, z) { aim(); camera.updateMatrixWorld(); const p = new THREE.Vector3(x, y, z).applyMatrix4(camera.matrixWorldInverse); const v = -p.z * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * 2; return [0.5 + p.x / (v * camera.aspect) + (pad.left - pad.right) / 2 / (box.clientWidth || 1), 0.5 - p.y / v + (pad.top - pad.bottom) / 2 / (box.clientHeight || 1)]; },
    refresh() { if (closed) return; hits = []; const key = keys.contains(document.activeElement) ? document.activeElement.dataset.k : null; keys.replaceChildren(); onRefresh(); if (key) [...keys.children].find((node) => node.dataset.k === key)?.focus({ preventScroll: true }); invalidate(); },
    /** Encuadra una mesa de width×depth (y height sobre ella) en el hueco libre de la pantalla. */
    frame(next) { view = { ...view, ...next }; const reach = Math.max(view.width, view.depth); sun.position.set(-reach * 0.35, reach * 1.1, reach * 0.3); Object.assign(sun.shadow.camera, { left: -reach * 0.75, right: reach * 0.75, top: reach * 0.75, bottom: -reach * 0.75, near: 0.1, far: reach * 3 }); sun.shadow.camera.updateProjectionMatrix(); invalidate(); },
    /** Registra algo que se toca. Crea también su botón real para teclado y lectores (data-k). Se vacía en cada refresh.
     *  grab: se arrastra → {hold (hay que mantenerlo presionado), start(punto), move(punto), drop(punto, clave de lo que hay debajo), cancel()}; punto es el lugar en la mesa (y=0) o null. */
    button(object, { key, label: text, run, disabled = false, grab }) { if (!disabled || grab) hits.push({ object, run: disabled ? null : run, key, grab }); keys.append(h('button', { type: 'button', 'data-k': key, 'aria-label': text, 'aria-disabled': disabled ? 'true' : undefined, onclick: () => { if (!disabled) run(); } })); },
    /** Anima hacia {position, quaternion, scale}. arc levanta la pieza a mitad del camino. */
    tween(object, to, { ms = 420, arc = 0, delay = 0, done } = {}) { if (calm()) { if (to.position) object.position.copy(to.position); if (to.quaternion) object.quaternion.copy(to.quaternion); if (to.scale !== undefined) object.scale.setScalar(to.scale); done?.(); invalidate(); return; } tweens.set(object, { at: performance.now() + delay, ms, arc, done, to, from: { position: object.position.clone(), quaternion: object.quaternion.clone(), scale: object.scale.x } }); invalidate(); },
    /** Color de una variable CSS del tema actual, por ejemplo css('--p0'). */
    css(name) { const probe = h('i', { style: `color:var(${name})`, hidden: true }); box.append(probe); const color = new THREE.Color(); const canvas2d = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); canvas2d.fillStyle = getComputedStyle(probe).color; canvas2d.fillRect(0, 0, 1, 1); const [r, g, b] = canvas2d.getImageData(0, 0, 1, 1).data; color.setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace); probe.remove(); return color; },
    material: (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0, ...extra }),
    /** Libera geometrías y materiales de un objeto retirado. Las texturas compartidas se conservan. */
    free(object) { tweens.delete(object); object.removeFromParent(); object.traverse((node) => { if (!node.userData.shared) { node.geometry?.dispose(); for (const material of [node.material].flat()) material?.dispose?.(); } }); },
    dispose() { closed = true; letGo(); cancelAnimationFrame(frameId); resize.disconnect(); scheme.removeEventListener('change', recolor); tweens.clear(); scene.traverse((node) => { node.geometry?.dispose(); for (const material of [node.material].flat()) material?.dispose?.(); }); textures.clear(); renderer.dispose(); renderer.forceContextLoss(); box.replaceChildren(); },
  };
  return stage;
}
