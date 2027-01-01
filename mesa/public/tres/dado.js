// Dado 3D del aviso de tirada. Un solo renderer que se reutiliza; la caída está calculada, no simulada,
// así que siempre termina con la cara pedida arriba, de frente a la cámara.
import * as THREE from './three.js';
const WIDTH = 150; const HEIGHT = 190; const DROP = 45; // el dado reposa DROP px bajo el centro del lienzo
const ROUND = 0.15; const INNER = 0.5 - ROUND; const UP = new THREE.Vector3(0, 1, 0);
const NORMALS = { 1: [0, 1, 0], 2: [0, 0, 1], 3: [1, 0, 0], 4: [-1, 0, 0], 5: [0, 0, -1], 6: [0, -1, 0] }; // opuestas suman 7
const G = 0.21; const SPOTS = { 1: [[0, 0]], 2: [[-G, -G], [G, G]], 3: [[-G, -G], [0, 0], [G, G]], 4: [[-G, -G], [G, -G], [-G, G], [G, G]], 5: [[-G, -G], [G, -G], [0, 0], [-G, G], [G, G]], 6: [[-G, -G], [-G, 0], [-G, G], [G, -G], [G, 0], [G, G]] };

function roundedCube() {
  const geometry = new THREE.BoxGeometry(1, 1, 1, 16, 16, 16); const { position, normal } = geometry.attributes; const p = new THREE.Vector3(); const core = new THREE.Vector3();
  for (let i = 0; i < position.count; i += 1) {
    p.fromBufferAttribute(position, i); core.copy(p).clampScalar(-INNER, INNER); p.sub(core).normalize();
    normal.setXYZ(i, p.x, p.y, p.z); core.addScaledVector(p, ROUND); position.setXYZ(i, core.x, core.y, core.z);
  }
  return geometry;
}
function pips(material) {
  const mesh = new THREE.InstancedMesh(new THREE.CircleGeometry(0.088, 28), material, 21); const spot = new THREE.Object3D(); let index = 0;
  for (const [value, spots] of Object.entries(SPOTS)) {
    const normal = new THREE.Vector3(...NORMALS[value]); spot.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
    for (const [x, y] of spots) { spot.position.set(x, y, 0.502).applyQuaternion(spot.quaternion); spot.updateMatrix(); mesh.setMatrixAt(index, spot.matrix); index += 1; }
  }
  return mesh;
}
/** Altura del rebote sobre el apoyo: caída y dos botes cada vez menores. */
function bounce(t) {
  if (t < 0.36) return 3.4 * (1 - (t / 0.36) ** 2);
  for (const [from, to, top] of [[0.36, 0.68, 0.62], [0.68, 0.86, 0.14]]) if (t < to) { const u = (t - from) / (to - from); return top * 4 * u * (1 - u); }
  return 0;
}

export function createDie() {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(WIDTH, HEIGHT, false); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const canvas = renderer.domElement; canvas.setAttribute('aria-hidden', 'true');
  const scene = new THREE.Scene(); const camera = new THREE.PerspectiveCamera(26, WIDTH / HEIGHT, 0.1, 40); camera.setViewOffset(WIDTH, HEIGHT, 0, -DROP, WIDTH, HEIGHT);
  const sun = new THREE.DirectionalLight(0xffffff, 1.9); sun.position.set(-2.2, 6, 2.6); sun.castShadow = true; sun.shadow.mapSize.set(512, 512); sun.shadow.normalBias = 0.02; sun.shadow.radius = 4;
  Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 4, bottom: -3, near: 0.1, far: 14 }); scene.add(new THREE.HemisphereLight(0xffffff, 0x8a938f, 1.7), sun);
  const body = new THREE.MeshStandardMaterial({ roughness: 0.5 }); const dots = new THREE.MeshStandardMaterial({ roughness: 0.7 });
  const cube = new THREE.Mesh(roundedCube(), body); cube.castShadow = true; const die = new THREE.Group(); die.add(cube, pips(dots));
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(12, 12).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.24 })); floor.receiveShadow = true; scene.add(die, floor);
  const rest = new THREE.Quaternion(); const turn = new THREE.Quaternion(); const axis = new THREE.Vector3(); const side = new THREE.Vector3(); let yaw = 0; let job = 0;

  function pose(t) {
    const left = (1 - t) ** 2; // giro que falta; en 0 queda exactamente la cara pedida
    die.quaternion.copy(rest).premultiply(turn.setFromAxisAngle(UP, yaw + left * 2.4)).premultiply(turn.setFromAxisAngle(axis, left * Math.PI * 4.5));
    let reach = ROUND; for (const unit of [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) reach += INNER * Math.abs(side.set(...unit).applyQuaternion(die.quaternion).y); // nunca atraviesa la mesa
    die.position.set(-left * 1.1, reach + bounce(t), 0);
    const k = THREE.MathUtils.smoothstep(t, 0.55, 1); const tilt = THREE.MathUtils.degToRad(48 + 26 * k);
    camera.position.set(0, 0.5 + Math.sin(tilt) * 7.6, Math.cos(tilt) * 7.6); camera.lookAt(0, 0.5, 0); renderer.render(scene, camera);
  }
  return {
    canvas,
    get lost() { return renderer.getContext().isContextLost(); },
    /** Cae y se detiene en value. Resuelve al quedar quieto; ms=0 lo muestra ya detenido. */
    roll(value, ms, color, ink) {
      const mine = ++job; body.color.set(color); dots.color.set(ink);
      rest.setFromUnitVectors(side.set(...NORMALS[value]), UP); yaw = (Math.random() - 0.5) * 0.36; axis.set(0.35 * (Math.random() - 0.5), 0, 1).normalize();
      if (!ms) { pose(1); return Promise.resolve(); }
      pose(0); // compila antes de contar el tiempo
      return new Promise((done) => {
        let start = null; const end = () => { if (mine !== job) return; job += 1; clearTimeout(guard); pose(1); done(); };
        const guard = setTimeout(end, ms + 700); // pestaña oculta: sin cuadros, la tirada igual termina
        const step = (now) => { if (mine !== job) return; start ??= now; const t = (now - start) / ms; if (t >= 1) { end(); return; } pose(Math.max(0, t)); requestAnimationFrame(step); };
        requestAnimationFrame(step);
      });
    },
  };
}
