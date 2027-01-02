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
  let view = { width: 10, depth: 10, tilt: 52, y: 0 }; let turn = 0; let lean = 0; let frameId = 0; let closed = false; let hits = []; const tweens = new Map();

  function aim() {
    const tilt = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(view.tilt + lean, 22, 88)); const direction = new THREE.Vector3(Math.sin(turn) * Math.cos(tilt), Math.sin(tilt), Math.cos(turn) * Math.cos(tilt));
    const target = new THREE.Vector3(0, view.y, 0); let distance = 1; camera.position.copy(target).addScaledVector(direction, 10); camera.up.set(0, 1, 0); camera.lookAt(target); camera.updateMatrixWorld();
    const inverse = camera.matrixWorld.clone().setPosition(0, 0, 0).invert(); const v = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)); // distancia mínima que deja ver las cuatro esquinas
    for (const x of [-1, 1]) for (const z of [-1, 1]) for (const y of [0, view.height || 0]) { const p = new THREE.Vector3((x * view.width) / 2, y - view.y, (z * view.depth) / 2).applyMatrix4(inverse); distance = Math.max(distance, p.z + Math.abs(p.y) / v, p.z + Math.abs(p.x) / (v * camera.aspect)); }
    camera.position.copy(target).addScaledVector(direction, distance * 1.02); camera.lookAt(target);
  }
  function draw(now) {
    frameId = 0; if (closed) return;
    for (const [object, tween] of tweens) { const t = Math.min(1, (now - tween.at) / tween.ms); if (t < 0) continue; const k = ease(t); if (tween.to.position) { object.position.lerpVectors(tween.from.position, tween.to.position, k); object.position.y += Math.sin(Math.PI * k) * tween.arc; } if (tween.to.quaternion) object.quaternion.slerpQuaternions(tween.from.quaternion, tween.to.quaternion, k); if (tween.to.scale !== undefined) object.scale.setScalar(tween.from.scale + (tween.to.scale - tween.from.scale) * k); if (t >= 1) { tweens.delete(object); tween.done?.(); } }
    aim(); renderer.render(scene, camera); if (tweens.size) invalidate();
  }
  const invalidate = () => { if (!frameId && !closed) frameId = requestAnimationFrame(draw); };
  let near = null; // {k, x, y} de zoom.js: se dibuja solo esa parte del cuadro completo
  function lens() { const { clientWidth: w, clientHeight: t } = box; if (!w || !t) return; camera.aspect = w / t; if (near?.k > 1) camera.setViewOffset(w * near.k, t * near.k, (near.x * near.k - 0.5) * w, (near.y * near.k - 0.5) * t, w, t); else camera.clearViewOffset(); camera.updateProjectionMatrix(); invalidate(); }
  const resize = new ResizeObserver(() => { const { clientWidth: w, clientHeight: t } = box; if (!w || !t) return; renderer.setSize(w, t, false); lens(); }); resize.observe(box);
  const scheme = matchMedia('(prefers-color-scheme: dark)'); const recolor = () => stage.refresh(); scheme.addEventListener('change', recolor);

  // Arrastrar gira la mesa; un toque corto activa la pieza. Acercar, mover de cerca y girar con dos dedos viven en zoom.js. En táctil el arrastre vertical sigue moviendo la página.
  let down = null; const caster = new THREE.Raycaster();
  const hitAt = (event) => { const r = renderer.domElement.getBoundingClientRect(); caster.setFromCamera(new THREE.Vector2(((event.clientX - r.left) / r.width) * 2 - 1, 1 - ((event.clientY - r.top) / r.height) * 2), camera); const found = caster.intersectObjects(hits.map((hit) => hit.object), true)[0]; if (!found) return null; for (let node = found.object; node; node = node.parent) { const hit = hits.find((item) => item.object === node); if (hit) return hit; } return null; };
  const canvas = renderer.domElement;
  canvas.addEventListener('webglcontextlost', (event) => { event.preventDefault(); if (!closed) onLost(new Error('Se perdió el contexto 3D')); });
  canvas.addEventListener('pointerdown', (event) => { if (event.button || !event.isPrimary) return; down = { x: event.clientX, y: event.clientY, turn, lean, moved: false }; });
  canvas.addEventListener('pointermove', (event) => { if (!down) { canvas.style.cursor = event.pointerType === 'mouse' && hitAt(event) ? 'pointer' : 'grab'; return; } const dx = event.clientX - down.x; const dy = event.clientY - down.y; if (!down.moved && Math.hypot(dx, dy) < 8) return; if (!down.moved) { down.moved = true; canvas.setPointerCapture(event.pointerId); } turn = THREE.MathUtils.clamp(down.turn - dx * 0.006, -1.2, 1.2); lean = THREE.MathUtils.clamp(down.lean + dy * 0.2, -30, 36); invalidate(); });
  canvas.addEventListener('pointerup', (event) => { const tap = down && !down.moved; down = null; const hit = tap && hitAt(event); if (hit) { event.used = true; hit.run(); } });
  canvas.addEventListener('pointercancel', () => { down = null; });

  const stage = {
    THREE, scene, camera, box, invalidate, zoom(next) { near = next; lens(); },
    orbit(more, tip) { if (more === undefined) turn = lean = 0; else { turn = THREE.MathUtils.clamp(turn + more, -1.2, 1.2); lean = THREE.MathUtils.clamp(lean + tip, -30, 36); } invalidate(); },
    spot(x, y, z) { aim(); camera.updateMatrixWorld(); const p = new THREE.Vector3(x, y, z).applyMatrix4(camera.matrixWorldInverse); const v = -p.z * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * 2; return [0.5 + p.x / (v * camera.aspect), 0.5 - p.y / v]; },
    refresh() { if (closed) return; hits = []; const key = keys.contains(document.activeElement) ? document.activeElement.dataset.k : null; keys.replaceChildren(); onRefresh(); if (key) [...keys.children].find((node) => node.dataset.k === key)?.focus({ preventScroll: true }); invalidate(); },
    /** Encuadra una mesa de width×depth (y height sobre ella). aspect fija la proporción del lienzo. */
    frame(next) { view = { ...view, ...next }; if (next.aspect) box.style.aspectRatio = String(next.aspect); const reach = Math.max(view.width, view.depth); sun.position.set(-reach * 0.35, reach * 1.1, reach * 0.3); Object.assign(sun.shadow.camera, { left: -reach * 0.75, right: reach * 0.75, top: reach * 0.75, bottom: -reach * 0.75, near: 0.1, far: reach * 3 }); sun.shadow.camera.updateProjectionMatrix(); invalidate(); },
    /** Registra algo que se toca. Crea también su botón real para teclado y lectores (data-k). Se vacía en cada refresh. */
    button(object, { key, label: text, run, disabled = false }) { if (!disabled) hits.push({ object, run }); keys.append(h('button', { type: 'button', 'data-k': key, 'aria-label': text, 'aria-disabled': disabled ? 'true' : undefined, onclick: () => { if (!disabled) run(); } })); },
    /** Anima hacia {position, quaternion, scale}. arc levanta la pieza a mitad del camino. */
    tween(object, to, { ms = 420, arc = 0, delay = 0, done } = {}) { if (calm()) { if (to.position) object.position.copy(to.position); if (to.quaternion) object.quaternion.copy(to.quaternion); if (to.scale !== undefined) object.scale.setScalar(to.scale); done?.(); invalidate(); return; } tweens.set(object, { at: performance.now() + delay, ms, arc, done, to, from: { position: object.position.clone(), quaternion: object.quaternion.clone(), scale: object.scale.x } }); invalidate(); },
    /** Color de una variable CSS del tema actual, por ejemplo css('--p0'). */
    css(name) { const probe = h('i', { style: `color:var(${name})`, hidden: true }); box.append(probe); const color = new THREE.Color(); const canvas2d = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); canvas2d.fillStyle = getComputedStyle(probe).color; canvas2d.fillRect(0, 0, 1, 1); const [r, g, b] = canvas2d.getImageData(0, 0, 1, 1).data; color.setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace); probe.remove(); return color; },
    material: (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0, ...extra }),
    /** Libera geometrías y materiales de un objeto retirado. Las texturas compartidas se conservan. */
    free(object) { object.removeFromParent(); object.traverse((node) => { if (!node.userData.shared) { node.geometry?.dispose(); for (const material of [node.material].flat()) material?.dispose?.(); } }); },
    dispose() { closed = true; cancelAnimationFrame(frameId); resize.disconnect(); scheme.removeEventListener('change', recolor); tweens.clear(); scene.traverse((node) => { node.geometry?.dispose(); for (const material of [node.material].flat()) material?.dispose?.(); }); textures.clear(); renderer.dispose(); renderer.forceContextLoss(); box.replaceChildren(); },
  };
  return stage;
}
