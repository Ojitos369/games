// Aviso de tirada para toda la sala: quién tiró y qué le salió. Las tiradas seguidas esperan su turno.
import { dieFace, h } from './ui.js';
const ROLL = 850; const HOLD = 1200; const OUT = 150;
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = (ms) => new Promise((done) => { setTimeout(done, ms); });
const queue = []; let busy = false; let view = null; let solid = null;

function build() {
  const die = h('div', { class: 'roll-die', 'aria-hidden': 'true' }); const name = h('span', { class: 'roll-name', 'aria-hidden': 'true' }); const said = h('span', { class: 'roll-said' });
  const layer = h('div', { class: 'roll-note', role: 'status' }, h('div', { class: 'roll-card' }, die, name), said); document.body.append(layer);
  return { layer, die, name, said };
}
/** Dado 3D compartido; si no carga a tiempo o el equipo no puede, esta tirada sale en plano. */
async function loadSolid() {
  solid ??= import('./tres/dado.js').then(({ createDie }) => createDie()).catch((reason) => { console.warn(reason); return null; });
  const die = await Promise.race([solid, wait(2500)]); return die && !die.lost ? die : null;
}
async function rollFlat(value, ms) {
  const face = h('div', { class: 'roll-flat', html: dieFace(value) }); view.die.replaceChildren(face); if (!ms) return;
  face.animate([
    { transform: 'translate(-34px, -120px) rotate(-540deg)', easing: 'cubic-bezier(.5, 0, 1, .7)' },
    { transform: 'translate(-20px, 0) rotate(-250deg)', offset: 0.36, easing: 'cubic-bezier(0, .5, .6, 1)' },
    { transform: 'translate(-11px, -26px) rotate(-130deg)', offset: 0.52, easing: 'cubic-bezier(.4, 0, 1, .5)' },
    { transform: 'translate(-4px, 0) rotate(-40deg)', offset: 0.7, easing: 'cubic-bezier(0, .5, .6, 1)' },
    { transform: 'none' },
  ], { duration: ms });
  let shown = value; const steps = 7;
  for (let i = 0; i < steps; i += 1) { shown = ((shown + Math.floor(Math.random() * 5)) % 6) + 1; face.innerHTML = dieFace(shown); await wait((ms * 0.8) / steps); }
  face.innerHTML = dieFace(value); await wait(ms * 0.2);
}
async function play({ name, mine, index, value, tres }) {
  const pace = () => (queue.length > 1 ? 0.45 : 1); // con más de dos tiradas por ver (esta y las que esperan), aprisa
  const die = tres ? await loadSolid() : null; const ms = calm() ? 0 : ROLL * pace(); const who = mine ? 'Tú' : name;
  view.layer.style.setProperty('--who', `var(--p${index % 12})`); view.name.textContent = who; view.layer.classList.add('show');
  if (die) { if (die.canvas.parentNode !== view.die) view.die.replaceChildren(die.canvas); await die.roll(value, ms, getComputedStyle(view.die).color); } else await rollFlat(value, ms);
  view.said.textContent = mine ? `Te salió ${value}` : `A ${name} le salió ${value}`; view.layer.dataset.value = value;
  for (let held = 0; held < HOLD * pace(); held += 50) await wait(50); // si la cola crece mientras tanto, también se apura
  delete view.layer.dataset.value;
  if (!queue.length) { view.layer.classList.remove('show'); await wait(OUT); if (!queue.length) view.said.textContent = ''; }
}
async function drain() {
  if (busy) return; busy = true; view ??= build();
  while (queue.length) { try { await play(queue.shift()); } catch (reason) { console.error(reason); solid = null; } }
  view.layer.classList.remove('show'); busy = false;
}
/** Muestra una tirada en este dispositivo. index: asiento del jugador (color); tres: dado 3D. */
export function showRoll(roll) { if (!(roll.value >= 1 && roll.value <= 6)) return; if (document.hidden) return; queue.push(roll); if (queue.length > 8) queue.shift(); drain(); } // oculta: al volver ya no serían actuales
